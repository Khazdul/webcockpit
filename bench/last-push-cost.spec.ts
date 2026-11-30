// The cost of the prepared last push in play (stage 89, ADR 0184,
// "Addendum: cost in play"). Run with bench/last-push-cost.config.ts.
//
// A logged-in live game against the e2e fake of the account API (as
// tests/e2e/sync-last-push.spec.ts): today's Comm is built to N messages
// in quick bursts, the page settles, then for WC_LP_MEASURE_S seconds a
// steady stream comes in (a tell every 500 ms, a timers refresh line
// every 3 s, so `comm` and `timers` are both written all along). Over that
// window:
//
// - main-thread long tasks (PerformanceObserver `longtask`, Chromium only),
// - rAF frame gaps over 16.7 ms and over 50 ms (both browsers),
// - each LastPush preparation's wall time (`wc-last-push-prepare`, the
//   probe `window.__wcLastPushProbe = {measure: true}`),
//
// with the last push on, and off (`{off: true}`: nothing is prepared).
// Results go to the console and, as JSON lines, to WC_LP_OUT.

import { appendFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NAME, PASSWORD } from '../tests/e2e/account-pages';
import { FakeAccountServer, fakeAccountApi, seedAccount } from '../tests/e2e/cloud-account-fake';
import { logIn } from '../tests/e2e/sync-pages';
import { stubTurnstile } from '../tests/e2e/turnstile-stub';

test.use({ viewport: { width: 1440, height: 900 } });

const MODES = (process.env.WC_LP_MODES ?? 'off,on').split(',');
const SIZES = (process.env.WC_LP_SIZES ?? '1000,3000').split(',').map(Number);
const MEASURE_S = Number(process.env.WC_LP_MEASURE_S ?? 45);
const OUT = process.env.WC_LP_OUT;

const IAC = 255;
const WILL = 251;
const SB = 250;
const SE = 240;
const GMCP = 201;
const gmcp = (pkg: string, data: unknown): Buffer => Buffer.concat([Buffer.from([IAC, SB, GMCP]), Buffer.from(`${pkg} ${JSON.stringify(data)}`), Buffer.from([IAC, SE])]);

// Chat-like text that compresses as chat does (not one repeated line).
const WORDS = 'the a to you over here orc troll north south east west gate bree fornost tharbad hobbit warg ranger kill flee rent bless armour heal mana moves lvl xp gold where are we group follow me wait now later inn shop mithril sword dagger ok yes no lol come back door bridge river mountain'.split(' ');
const TALKERS = ['Gibur', 'Frodo', 'Elrond', 'Tasha', 'Merry', 'Pippin', 'Arwen', 'Haldir', 'Grishnak', 'Lugdush'];
let seed = 7;
const rnd = (n: number): number => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed % n;
};
function tell(i: number): Buffer {
  const talker = TALKERS[rnd(TALKERS.length)]!;
  const words = Array.from({ length: 6 + rnd(14) }, () => WORDS[rnd(WORDS.length)]).join(' ');
  const channel = i % 3 === 0 ? 'narrates' : 'tells';
  const text = channel === 'tells' ? `${talker} tells you '${words} ${i}'` : `${talker} narrates '${words} ${i}'`;
  return gmcp('Comm.Channel.Text', { channel, talker, 'talker-type': 'player', text });
}
const line = (s: string): Buffer => Buffer.from(`${s}\r\n`);

interface Stats {
  frames: number;
  gaps17: number;
  gaps50: number;
  maxGap: number;
  longTasks: number;
  longTotal: number;
  longMax: number;
  longSupported: boolean;
  prepares: number[];
  probe: { last?: { kind: string; key: string; bytes: number }[]; skipped?: string[] };
}

for (const n of SIZES) {
  for (const mode of MODES) {
    test(`last push ${mode}, ${n} Comm messages today`, async ({ browser }, info) => {
      const server = new FakeAccountServer();
      server.flags = { accounts: true, sync: true };
      await seedAccount(server, NAME, PASSWORD);
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await page.addInitScript((off: boolean) => {
        const w = window as unknown as Record<string, unknown>;
        w.__wcLastPushProbe = { measure: true, off };
        const lp: { long: { start: number; duration: number }[]; gaps: { at: number; gap: number }[]; longSupported: boolean } = { long: [], gaps: [], longSupported: false };
        w.__lpCost = lp;
        try {
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) lp.long.push({ start: e.startTime, duration: e.duration });
          }).observe({ type: 'longtask', buffered: true });
          lp.longSupported = PerformanceObserver.supportedEntryTypes.includes('longtask');
        } catch {
          // Firefox: no long tasks.
        }
        let last = 0;
        const tick = (t: number): void => {
          if (last) lp.gaps.push({ at: t, gap: t - last });
          last = t;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, mode === 'off');
      await fakeAccountApi(page, { server });
      await stubTurnstile(page, { auto: true });
      let ws: import('@playwright/test').WebSocketRoute | null = null;
      await page.routeWebSocket('wss://mume.org/ws-play/', (route) => {
        ws = route;
        route.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('\r\nBy what name do you wish to be known? ')]));
      });
      await logIn(page);
      await page.mouse.move(1, 1);
      await page.locator('.wc-start .wc-sm-item[data-key="enter"]').click();
      await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
      ws!.send(gmcp('Char.Name', { name: 'Testchar', fullname: 'Testchar the Tester' }));
      await expect(page.locator('.wc-pane[data-pane="comm"]')).toHaveAttribute('data-active', '');
      ws!.send(line('A blue transparent wall slowly appears around you.'));

      // Build today's Comm: bursts of 50 messages.
      const built = n - Math.round((MEASURE_S * 1000) / 500);
      for (let i = 0; i < built; i += 50) {
        ws!.send(Buffer.concat(Array.from({ length: Math.min(50, built - i) }, (_, k) => tell(i + k))));
        await page.waitForTimeout(150);
      }
      // Settle: the build's writes, a first preparation of the whole day (when on), the starting syncs.
      await page.waitForTimeout(15_000);

      const t0 = await page.evaluate(() => performance.now());
      const end = Date.now() + MEASURE_S * 1000;
      let i = built;
      let k = 0;
      while (Date.now() < end) {
        ws!.send(tell(i++));
        if (++k % 6 === 0) ws!.send(line('Your magic armour is revitalised.'));
        await page.waitForTimeout(500);
      }
      const s: Stats = await page.evaluate((from) => {
        const lp = (window as unknown as { __lpCost: { long: { start: number; duration: number }[]; gaps: { at: number; gap: number }[]; longSupported: boolean } }).__lpCost;
        const gaps = lp.gaps.filter((g) => g.at >= from).map((g) => g.gap);
        const long = lp.long.filter((l) => l.start >= from).map((l) => l.duration);
        const prepares = performance.getEntriesByName('wc-last-push-prepare').filter((e) => e.startTime >= from).map((e) => e.duration);
        return {
          frames: gaps.length,
          gaps17: gaps.filter((g) => g > 1000 / 60 + 1).length,
          gaps50: gaps.filter((g) => g > 50).length,
          maxGap: Math.max(0, ...gaps),
          longTasks: long.length,
          longTotal: long.reduce((a, b) => a + b, 0),
          longMax: Math.max(0, ...long),
          longSupported: lp.longSupported,
          prepares,
          probe: (window as unknown as { __wcLastPushProbe: { last?: { kind: string; key: string; bytes: number }[]; skipped?: string[] } }).__wcLastPushProbe,
        };
      }, t0);
      const sorted = [...s.prepares].sort((a, b) => a - b);
      const q = (p: number): number => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]! : NaN);
      const row = {
        browser: info.project.name,
        mode,
        messages: i,
        seconds: MEASURE_S,
        frames: s.frames,
        gapsOver17: s.gaps17,
        gapsOver50: s.gaps50,
        maxGapMs: +s.maxGap.toFixed(1),
        longTasks: s.longSupported ? s.longTasks : null,
        longTotalMs: s.longSupported ? +s.longTotal.toFixed(0) : null,
        longMaxMs: s.longSupported ? +s.longMax.toFixed(0) : null,
        prepares: s.prepares.length,
        prepareMedianMs: +q(0.5).toFixed(1),
        prepareMaxMs: +(sorted.at(-1) ?? NaN).toFixed(1),
        lastPrepared: s.probe.last?.map((p) => `${p.kind}:${p.key}=${p.bytes}`).join(' ') ?? null,
        skipped: s.probe.skipped ?? null,
      };
      console.log(JSON.stringify(row));
      if (OUT) appendFileSync(OUT, `${JSON.stringify(row)}\n`);
      if (mode === 'off') expect(s.prepares).toEqual([]);
      else expect(s.prepares.length).toBeGreaterThan(0);
      await ctx.close();
    });
  }
}
