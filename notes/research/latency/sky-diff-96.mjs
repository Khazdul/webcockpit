// Stage 96, lead 2: how much of the weather's back canvas changes from one page-path frame to the next on a drifting
// sky (night, cloudy day). A headless browser on the trial branch's dev server (`wx-diff:N` in trial/96: every N-th
// pair of page frames is compared in the worker), the sky set by GMCP as sky-log-95.mjs does. Prints the worker's
// counters (window.__wcTrial.wx.x95.diff): pairs compared, the mean share of pixels changed, the mean share of the
// changed pixels' bounding box, pairs with no change, frames with a front layer, of all page frames.
//   node notes/research/latency/sky-diff-96.mjs <firefox|chromium> <sun: light|dark> <weather char: ' ' '~'> [SECS] [DPR]
// URL (default http://localhost:5196/?replay): the trial branch's dev server (never 5173).
import { chromium, firefox } from '/home/ole/proj/webcockpit/node_modules/playwright/index.mjs';
const [bname = 'firefox', sun = 'dark', sky = ' ', secs = '60', dpr = '2'] = process.argv.slice(2);
const url = process.env.URL ?? 'http://localhost:5196/?replay';
const flags = process.env.WC_TRIAL ?? 'wx-sky:quiet,wx-pmax:15,wx-diff:4';
const b = await (bname === 'chromium' ? chromium : firefox).launch();
const page = await (await b.newContext({ viewport: { width: 1728, height: 1000 }, deviceScaleFactor: Number(dpr) })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript((f) => localStorage.setItem('wc-trial', f), flags);
await page.goto(url);
await page.waitForFunction(() => window.__wc?.settings, null, { timeout: 30000 });
await page.evaluate(() => window.__wc.settings.update((d) => { d.weather.enabled = true; }));
await page.evaluate(([what, w]) => {
  const bus = window.__wc.app.bus;
  bus.emit('gmcp', { pkg: 'Event.Sun', key: 'event.sun', data: { what } });
  bus.emit('gmcp', { pkg: 'Char.Vitals', key: 'char.vitals', data: { weather: w, fog: ' ' } });
}, [sun, sky]);
await page.waitForTimeout(Number(secs) * 1000);
const x = await page.evaluate(() => window.__wcTrial?.wx?.x95 ?? null);
console.log(`DIFF ${bname} sun=${sun} sky=${JSON.stringify(sky)} dpr ${dpr} ${secs}s flags=${flags}: ${JSON.stringify(x)}; errors ${errs.length ? errs.slice(0, 3).join(' | ') : 'none'}`);
await b.close();
