// TRIAL99B (stage 99 goal 2; trial code): a headless smoke of the balloon flags: each switches (the loop's counts,
// the lock, the rig at rest, the flight's easing) and none throws. No timing of the product is read as a result.
//   PORT=5503 node notes/research/balloons/pacing/smoke-99b.mjs     (the trial worktree's dev server; never 5173)
import { firefox } from '@playwright/test';

const port = process.env.PORT ?? '5503';
if (port === '5173') throw new Error('5173 is the owner\'s');
const ARMS = (process.env.ARMS ?? 'bal-clock:timer;bal-clock:frames;bal-clock:timer,bal-lock;bal-clock:timer,bal-30;bal-clock:timer,bal-30,bal-lock;bal-clock:timer,bal-2x;bal-clock:timer,bal-rigstill;bal-clock:timer,bal-capfr;bal-lock').split(';');
const browser = await firefox.launch({ headless: true, firefoxUserPrefs: { 'layout.frame_rate': 0 } });
let fail = 0;
for (const arm of ARMS) {
  const flags = `bal-seed:1,${arm}`;
  const ctx = await browser.newContext({ viewport: { width: 1728, height: 1080 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
  await page.addInitScript((f) => localStorage.setItem('wc-trial', f), flags);
  await page.goto(`http://localhost:${port}/?replay`);
  await page.locator('.wc-app').waitFor();
  await page.evaluate(() => window.__wc.settings.update({ weather: { enabled: true, balloons: true } }));
  await page.locator('.wc-cockpit > .wc-balloons').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  await page.locator('.wc-input-field').fill('#weather balloon as goblin great');
  await page.keyboard.press('Enter');
  await page.locator('.wc-balloon .rig').first().waitFor({ state: 'attached', timeout: 15000 });
  await page.waitForTimeout(4000);
  const r = await page.evaluate(() => {
    const t = window.__wcT99;
    const b = document.querySelector('.wc-balloon');
    const anims = b ? b.getAnimations({ subtree: true }) : [];
    const flight = anims.find((a) => a.effect?.target === b);
    const parts = anims.filter((a) => a !== flight);
    const times = t?.times(400);
    const gaps = times?.d ? times.d.split('.').map((x) => Number(x) / 100) : [];
    const med = gaps.length ? [...gaps].sort((x, y) => x - y)[gaps.length >> 1] : null;
    return {
      clock: document.documentElement.dataset.wcBalloonClock ?? null,
      flags: t?.flags, period: t && +t.period.toFixed(2), steps: t?.steps, byTimer: t?.byTimer, byTick: t?.byTick, byWatchdog: t?.byWatchdog,
      lock: t && { ticks: t.lock.ticks, good: t.lock.good, goodTicks: t.lock.goodTicks, gaps: t.lock.lastGaps.slice(0, 4), error: t.lock.error },
      stepGapMed: med,
      flight: flight && { state: flight.playState, easing: flight.effect.getComputedTiming().easing },
      parts: { n: parts.length, running: parts.filter((a) => a.playState === 'running').length, paused: parts.filter((a) => a.playState === 'paused').length },
      far: !!document.querySelector('.wc-balloon .rig-far'),
    };
  });
  const ok = errors.length === 0 && r.clock && (r.clock === 'frames' || r.steps > 0);
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${arm.padEnd(34)} ${JSON.stringify(r)}${errors.length ? ` errors: ${errors.join(' | ')}` : ''}`);
  await ctx.close();
}
await browser.close();
process.exit(fail ? 1 : 0);
