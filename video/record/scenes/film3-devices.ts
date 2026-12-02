// Film 3's device act (video/manuscript-3.md act 4, stage 91): film 2's
// device takes (record/scenes/devices.ts, whose notes hold) recorded again
// on 0.31, with film 3's state (record/lib/film3-state.ts: the Default
// panes, the dock Iron · Blue · Glass, logged in, the talkers' looks) and
// the phone's new pane sequence (src/devices.ts DEVICES3): the strip opened
// on Character and held, a swipe to Group, the strip closed, Comm opened
// from its lens key and its band dragged down (taller), the tells from
// Eilwen and Hamlin arriving in it, two chats opened, Comm closed. No tells
// during the walk; no balloons (they are desktop only).
import type { CDPSession, Page, WebSocketRoute } from '@playwright/test';
import { type DevWindow, GMCP, IAC, WILL, type Step, gmcpBytes, sleep } from '../../../scripts/lib/mume-feed.ts';
import { DEVICES3 as DEVICES } from '../../src/devices.ts';
import { arrival } from '../../feeds/arrival.ts';
import { BREE_TELLS, breeAct1Comm3, commStep } from '../../feeds/comm.ts';
import { BREE_RUN, FILM_BACKUP, film3Line } from '../../feeds/film.ts';
import { applyGittanInfo, infoResponder } from '../lib/film3-info.ts';
import { CLEAR_NIGHT, FILM_PAGE } from '../lib/film-state.ts';
import { film3Server, serveFilm3 } from '../lib/film3-cloud.ts';
import { prepareFilm3 } from '../lib/film3-state.ts';
import { seeded } from '../lib/mouse.ts';
import { type Excerpt, type Run, excerptFeed, loadBackup } from '../lib/run-feed.ts';
import type { Scene } from '../lib/scene.ts';
import { Driver } from '../lib/stepped-driver.ts';
import { readCapture } from '../lib/community.ts';

type Device = 'tablet' | 'phone';

/** The run second the excerpt starts at (the pre-play ends here). */
const FROM = 119.0;
/** Where the fight's segment ends and the walk's begins: after the fur, before the first `e`. */
const WALK_FROM = 143.9;

/** The wolf (take A's cut of it, the flee dropped) to the fur; then the walk back east into Bree to the Prancing Pony's sign. */
const EXCERPT: Omit<Excerpt, 'from' | 'to'> = {
  run: BREE_RUN,
  speed: 1,
  maxGap: 1.5,
  drop: [[122.3, 125.6]],
  dropCmds: [/^get coins/, /^l$/],
  rewrite: film3Line,
};
const TO = 152.1;
/** The butchering's pause before its result, ms. */
const BUTCH_MS = 800;

/** Camera rolls, then this long before the clock's 0 (`sync`), ms. */
const LEAD_MS = 2500;

/** The game's steps on the film's clock (ms from sync): the fight, the walk from DEVICES.walk, the staged tells. */
export function deviceSteps3(runs: Map<string, Run>): Step[] {
  const fight = excerptFeed(runs, { ...EXCERPT, from: FROM, to: WALK_FROM });
  const walk = excerptFeed(runs, { ...EXCERPT, from: WALK_FROM, to: TO, speed: DEVICES.walkSpeed, maxGap: 0.8 });
  const first = walk.steps.find((s) => 'cmd' in s)!.at ?? 0;
  const shift = DEVICES.walk * 1000 - first;
  // (owner round 3) A command typed ahead of the last one's answer goes: a thumb on the compass is
  // slower than the run's typing, so it lands after the room it led to and is echoed at the end.
  // The same for a command just before the walk's last answer (the Prancing Pony's sign): its tap
  // would land after it, and the window would be left with that echo under the sign.
  const lastOut = Math.max(...walk.steps.filter((s) => 'out' in s).map((s) => s.at ?? 0));
  const walkSteps = walk.steps.filter((s, i) => !('cmd' in s && ((i > 0 && 'cmd' in walk.steps[i - 1]!) || lastOut - (s.at ?? 0) < 350)));
  const tells = BREE_TELLS.map((m, i) => ({ ...commStep(m, '*# R Mana:Hot>'), at: DEVICES.commTells[i]! * 1000 }));
  // (owner round 6, item 3) a moment between `butch corpse` and its fur, as the butchering takes
  let butch = false;
  const fightSteps = fight.steps.map((st) => {
    if ('cmd' in st) butch = /^butch/.test(st.cmd);
    return butch && 'out' in st ? { ...st, at: (st.at ?? 0) + BUTCH_MS } : st;
  });
  return [...fightSteps, ...walkSteps.map((s) => ({ ...s, at: (s.at ?? 0) + shift })), ...tells].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
}

const DIRS: Record<string, string> = { n: 'north', e: 'east', s: 'south', w: 'west', u: 'up', d: 'down' };

/** Where a finger lands on an element (CSS px): a little off the centre, as a thumb lands. */
async function aim(page: Page, selector: string, rnd: () => number): Promise<{ x: number; y: number }> {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return { x: b.x + b.width * (0.5 + (rnd() - 0.5) * 0.3), y: b.y + b.height * (0.5 + (rnd() - 0.5) * 0.3) };
}

/** A finger's press at `p` (CSS px), held `holdMs`: pointerdown, then up and the click. */
/** The take's clock: real time in setup, the frame clock's in run (owner round 6: stepped). */
let fsleep: (ms: number) => Promise<void> = sleep;
let fnow: () => number = Date.now;

async function touchAt(cdp: CDPSession, p: { x: number; y: number }, holdMs = 70): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, radiusX: 6, radiusY: 6, force: 1 }] });
  await fsleep(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const touch = async (cdp: CDPSession, page: Page, selector: string, rnd: () => number, holdMs = 70): Promise<void> =>
  touchAt(cdp, await aim(page, selector, rnd), holdMs);

/**
 * A finger pressed at `from`, held still `holdMs`, moved to `to` over `ms`,
 * lifted. The path is timed by the clock, not by steps (each touch event
 * takes a while to send): a swipe must end within 800 ms, and a move that
 * dawdles under 8 px for 400 ms would arm the lens's resize instead.
 */
async function drag(cdp: CDPSession, from: { x: number; y: number }, to: { x: number; y: number }, ms: number, holdMs = 0): Promise<void> {
  const pt = (x: number, y: number) => [{ x, y, radiusX: 6, radiusY: 6, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from.x, from.y) });
  if (holdMs) await fsleep(holdMs);
  const t0 = fnow();
  for (;;) {
    const u = Math.min(1, (fnow() - t0) / ms);
    // eased out: a finger sets off at once and settles
    const k = 1 - (1 - u) ** 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k) });
    if (u >= 1) break;
    await fsleep(1000 / 60);
  }
  await fsleep(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const okbKey = (ch: string): string => (ch === ' ' ? '.wc-ph-okb-k[data-act="space"]' : `.wc-ph-okb-k[data-ch="${ch}"]`);

function devicesScene(device: Device): Scene {
  const mobile = true;
  const viewport = { tablet: { width: 1180, height: 820 }, phone: { width: 390, height: 844 } }[device];
  /** The take runs this long past sync (a device left is only seen frozen), s. */
  const endS = { tablet: DEVICES.toPhone + 1.5, phone: DEVICES.back + 1.0 }[device];
  return {
    // the tablet at DPR 1.5: the camera goes in on it (about 1400 px wide on the frame)
    mode: device === 'tablet' ? 'intel-1.5-png' : 'intel-1.2-png',
    // (owner round 6) frame-stepped, on one clock with the touches
    stepped: { workers: 2, x: 0 },
    page: { ...FILM_PAGE, now: readCapture().capturedAt + 60_000, viewport, mobile: true },

    async setup(page) {
      await serveFilm3(page, await film3Server());
      await prepareFilm3(page, { defaultLayout: true, weather: true, finalDock: true });
      // the strip about 5 rows and its band, Comm at its least (it is dragged taller on camera)
      await page.evaluate(() => {
        const wc = (window as unknown as { __wc: { settings: { update(fn: (d: { phone: { stripRows: number | null; commRows: number | null } }) => void): void } } }).__wc;
        wc.settings.update((d) => {
          d.phone.stripRows = 10;
          d.phone.commRows = 8;
        });
      });
      await sleep(600);
      // A mocked MUME (nothing reaches mume.org): pings answered, everything else ignored.
      const info = infoResponder('*# R Mana:Hot>');
      info.spelled(true);
      let server: WebSocketRoute | null = null;
      await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
        server = ws;
        let line = '';
        ws.onMessage((m) => {
          const raw = Buffer.from(m as Buffer);
          if (raw.includes('Core.Ping')) ws.send(gmcpBytes('Core.Ping'));
          // Gittan's real info (the hidden poll): her shields with the spells on, as at the wolves
          line += raw.toString('latin1').replace(/\xff[\xfa-\xfe][\s\S]*?(\xff\xf0|$)/g, '');
          let nl: number;
          while ((nl = line.indexOf('\n')) >= 0) {
            info.line(line.slice(0, nl), ws);
            line = line.slice(nl + 1);
          }
        });
        ws.send(Buffer.from([IAC, WILL, GMCP]));
      });
      await page.goto('/?cloudtest');
      await page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label', { hasText: 'Enter MUME' }).waitFor();
      await sleep(1500);
      await page.locator('.wc-start .wc-sm-item[data-key="enter"]').tap();
      await page.waitForFunction(() => /^(login|playing)/.test(document.querySelector('.wc-app')?.getAttribute('data-status') ?? ''), null, { timeout: 20_000 });
      await sleep(800);
      const ws = server as WebSocketRoute | null;
      if (!ws) throw new Error('the client never opened its socket');
      const a = arrival({ rewrite: film3Line }, { xmlLink: true });
      ws.send('out' in a.arrive ? a.arrive.out : Buffer.alloc(0));
      await sleep(500);
      // Film 2's act 1 talk (staged, invented names; Gittan's reply too), so Messages holds it later as on the desktop
      for (const st of breeAct1Comm3('*# R Mana:Burning>')) ws.send(st.out);
      await sleep(300);
      // The run fast to the fight: its server side only, in sends of about 32 KiB.
      const runs = loadBackup(FILM_BACKUP);
      const before = excerptFeed(runs, { run: BREE_RUN, from: 0.5, to: FROM, primeFrom: 0.5, rewrite: film3Line });
      let buf: Buffer[] = [];
      let size = 0;
      for (const st of before.steps) {
        if (!('out' in st)) continue;
        buf.push(st.out);
        size += st.out.length;
        if (size > 32_768) {
          ws.send(Buffer.concat(buf));
          buf = [];
          size = 0;
          await sleep(40);
        }
      }
      if (buf.length) ws.send(Buffer.concat(buf));
      await page.locator('.wc-start').waitFor({ state: 'hidden', timeout: 20_000 }).catch(() => {});
      await page
        .locator('.wc-pane-map .wc-pane-content[data-map-state="loaded"]')
        .waitFor({ timeout: 30_000 })
        .catch(() => console.warn('  the map did not load'));
      if (mobile) await page.locator('.wc-cockpit[data-phone-game]').waitFor({ timeout: 5000 });
      await applyGittanInfo(page, true);
      // the films' clear night, as film 2's desktop take leaves it before the wolves
      await page.evaluate(async (pin) => {
        const w = window as unknown as DevWindow;
        await w.__wc!.weather();
        w.__weather!.jump(pin);
      }, CLEAR_NIGHT);
      const steps = deviceSteps3(runs).filter((s) => (s.at ?? 0) < endS * 1000);
      console.log(`  ${steps.length} steps, ${steps.filter((s) => 'cmd' in s).length} commands, the last at ${((steps.at(-1)?.at ?? 0) / 1000).toFixed(2)} s`);
      await sleep(2500);
      return { server: ws, steps };
    },

    async run({ page, marks, clock }, state) {
      if (!clock) throw new Error('the device takes run on the frame clock');
      const d = new Driver(clock);
      fsleep = d.sleep;
      fnow = d.now;
      await clock.frame();
      const mk = (k: string, l: string): void => marks.markAt(d.now(), k, l);
      const server = state.server as WebSocketRoute;
      const steps = state.steps as Step[];
      const t0 = d.now();
      mk('active', 'the take');
      const sync = t0 + LEAD_MS;
      marks.markAt(sync, 'sync', `run ${FROM} s`);
      const S = (s: number): number => sync + s * 1000;
      const until = d.until;
      const rnd = seeded(20261117);
      const cdp: CDPSession | null = await page.context().newCDPSession(page);
      let kbdUp = false;

      /** Types `cmd` so that its Enter lands at `at` (epoch ms). */
      const command = async (cmd: string, at: number): Promise<void> => {
        if (!cdp) {
          // a keyboard: 70 ms a key, as take A
          const lead = cmd.length * 70 + 40;
          await until(at - lead);
          mk('cmd', cmd);
          await page.locator('.wc-input-field').focus();
          await page.keyboard.type(cmd, { delay: 70 });
          await page.keyboard.press('Enter');
          return;
        }
        const dir = DIRS[cmd];
        if (dir && !kbdUp) {
          await until(at - 40);
          mk('cmd', cmd);
          await touch(cdp, page, `.wc-ph-key[data-cmd="${dir}"]`, rnd, 60 + rnd() * 40);
          return;
        }
        // our keyboard: a thumb's pace, about 140 ms a key, each press on its own time
        const gaps = [...cmd].map(() => 110 + rnd() * 70);
        const typing = gaps.reduce((s, g) => s + g, 0);
        const open = kbdUp ? 0 : 650;
        await until(at - typing - open);
        mk('cmd', cmd);
        if (!kbdUp) {
          await touch(cdp, page, '.wc-input-slot .wc-input-field', rnd, 80);
          if (!(await d.visible(page.locator('.wc-ph-okb'), 2000))) console.warn('  no keyboard');
          kbdUp = true;
        }
        // the keys' places, found before the first press (they stay put while the keyboard is up)
        const spots = [];
        for (const ch of cmd) spots.push(await aim(page, okbKey(ch), rnd));
        const enter = await aim(page, '.wc-ph-okb-k[data-act="enter"]', rnd);
        let tk = at - typing;
        for (const [i, p] of spots.entries()) {
          await until(tk);
          await touchAt(cdp, p, 55 + rnd() * 35);
          tk += gaps[i]!;
        }
        await until(at);
        await touchAt(cdp, enter, 70);
        mk('enter', cmd);
      };

      // the keyboard folds away a moment after a command, so the compass is back for the walk
      const fold = async (): Promise<void> => {
        if (!cdp || !kbdUp) return;
        await d.sleep(650);
        // (a held touch on Hide keyboard gives no click here: Playwright's tap does)
        await touch(cdp, page, '.wc-ph-okb-k[data-act="fold"]', rnd, 70);
        if (!(await d.waitFor(async () => !(await page.locator('.wc-ph-okb').first().isVisible().catch(() => false)), 1500))) console.warn('  the keyboard did not fold');
        kbdUp = false;
        mk('fold', 'the keyboard folds');
      };

      // Commands and server output on one clock: a command's typing runs while earlier output arrives.
      const out = async (): Promise<void> => {
        for (const st of steps) {
          if (!('out' in st)) continue;
          await until(sync + (st.at ?? 0));
          server.send(st.out);
          await new Promise((r) => setTimeout(r, 30));
        }
      };
      const cmds = async (): Promise<void> => {
        const list = steps.filter((s): s is Step & { cmd: string } => 'cmd' in s);
        for (const [i, st] of list.entries()) {
          await command(st.cmd, sync + (st.at ?? 0));
          const next = list[i + 1];
          // folded after a command unless another word follows soon
          if (kbdUp && (!next || DIRS[next.cmd] || (next.at ?? 0) - (st.at ?? 0) > 2500)) await fold();
        }
      };
      /** The lens's box now (CSS px): its centre and radius. */
      const lens = async (): Promise<{ x: number; y: number; r: number } | null> => {
        const b = await page.locator('.wc-ph-lens').first().boundingBox();
        return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 } : null;
      };
      // The tablet's own steps (owner round 2, item 4), fairly quick, by touch: the lens a little
      // down and left, held (the resize arms at 400 ms) and pulled outwards to about 1.5 times its
      // size, then four taps on the glass, each one zoom level further out and the last back to the
      // nearest (round 53k).
      const tabletLens = async (c: CDPSession): Promise<void> => {
        await until(S(DEVICES.lensMove));
        const l1 = await lens();
        if (!l1) return console.warn('  no lens on the tablet');
        console.log(`  the lens: ${(2 * l1.r).toFixed(0)} px at ${l1.x.toFixed(0)}, ${l1.y.toFixed(0)}`);
        await drag(c, { x: l1.x + 8, y: l1.y + 6 }, { x: l1.x - 90, y: l1.y + 58 }, 850);
        mk('ui', 'lens moved');
        await until(S(DEVICES.lensResize));
        const l2 = await lens();
        if (!l2) return;
        // the rim follows the finger: half the growth in diameter, out along the diagonal
        const grow = l2.r;
        const from = { x: l2.x + l2.r * 0.42, y: l2.y + l2.r * 0.34 };
        const k = grow / 2 / Math.hypot(0.42, 0.34);
        await drag(c, from, { x: from.x + 0.42 * k, y: from.y + 0.34 * k }, 900, 650);
        mk('ui', 'lens larger');
        await d.sleep(300);
        const l3 = await lens();
        if (l3) console.log(`  the lens: ${(2 * l2.r).toFixed(0)} → ${(2 * l3.r).toFixed(0)} px`);
        const level = async (): Promise<string> => (await page.locator('.wc-ph-lens-glass').first().getAttribute('aria-label').catch(() => null)) ?? '?';
        for (const at of DEVICES.lensTaps) {
          await until(S(at));
          const l = (await lens()) ?? l3!;
          await touchAt(c, { x: l.x + (rnd() - 0.5) * l.r * 0.5, y: l.y + (rnd() - 0.2) * l.r * 0.4 }, 80 + rnd() * 40);
          mk('ui', 'lens zoom');
          await d.sleep(250);
          console.log(`  the lens zoom: ${await level()}`);
        }
      };

      // The phone's own steps (src/devices.ts), each after a rest: Messages, the pane strip.
      const ui = async (): Promise<void> => {
        if (device === 'tablet' && cdp) return tabletLens(cdp);
        if (device !== 'phone' || !cdp) return;
        const tap = async (at: number, sel: string, label: string): Promise<void> => {
          await until(S(at));
          const el = page.locator(sel).first();
          await d.visible(el, 3000);
          await touch(cdp, page, sel, rnd, 80).catch((e: Error) => console.warn(`  ${label}: ${e.message.split('\n')[0]}`));
          mk('ui', label);
        };
        const comm = '.wc-ph-sat[data-sat="comm"]:visible';
        const panes = '.wc-ph-sat[data-sat="panes"]:visible';
        const chat = (name: string): string => `.wc-pane[data-pane="comm"] .wc-cm-ent[aria-label^="${name}"]:visible`;
        const stripPane = async (): Promise<string> => (await page.locator('.wc-cockpit > .wc-pane[data-phone-strip]').first().getAttribute('data-pane').catch(() => null)) ?? '?';
        // the strip opens on Character (about 5 rows), held so it can be read
        await tap(DEVICES.stripOpen, panes, 'panes open');
        await d.sleep(400);
        console.log(`  the strip shows ${await stripPane()}`);
        // a swipe left: the next page, Group (Gittan, the pony, the mercenary)
        await until(S(DEVICES.swipeGroup) - 150);
        const b = await page.locator('.wc-ph-strip').first().boundingBox();
        if (!b) console.warn('  no pane strip');
        else {
          const y = b.y + b.height * 0.55;
          await drag(cdp, { x: b.x + b.width * 0.78, y }, { x: b.x + b.width * 0.3, y: y + 6 }, 300);
          mk('ui', 'swipe to Group');
          await d.sleep(500);
          const p = await stripPane();
          if (p !== 'group') console.warn(`  the swipe shows ${p}, not group`);
        }
        await tap(DEVICES.stripClose, panes, 'panes closed');
        // Comm from its lens key (it opens at its smallest), then its band dragged down: taller
        await tap(DEVICES.commOpen, comm, 'Comm open');
        await until(S(DEVICES.commTaller) - 150);
        const grip = await page.locator('.wc-ph-comm-grip').first().boundingBox();
        const pane = async () => (await page.locator('.wc-cockpit > .wc-pane[data-pane="comm"]').first().boundingBox())?.height ?? 0;
        if (!grip) console.warn('  no Comm band');
        else {
          const before = await pane();
          const from = { x: grip.x + grip.width * 0.3, y: grip.y + grip.height / 2 };
          await drag(cdp, from, { x: from.x + 4, y: from.y + 170 }, 900, 120);
          mk('ui', 'Comm taller');
          await d.sleep(300);
          console.log(`  Comm: ${before.toFixed(0)} → ${(await pane()).toFixed(0)} px`);
        }
        await tap(DEVICES.chatA, chat(BREE_TELLS[0]!.talker), `chat ${BREE_TELLS[0]!.talker}`);
        await tap(DEVICES.chatB, chat(BREE_TELLS[1]!.talker), `chat ${BREE_TELLS[1]!.talker}`);
        await tap(DEVICES.commClose, comm, 'Comm closed');
      };
      const end = async (): Promise<void> => {
        await until(S(endS));
        mk('active-end', 'the take');
      };
      await d.run([out, cmds, ui, end]);
    },
  };
}

export const film3Tablet = devicesScene('tablet');
export const film3Phone = devicesScene('phone');
