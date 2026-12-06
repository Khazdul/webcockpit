// Stage 95, M29e: how much of a real (unseeded) sky the candidate's page path covers. A headless browser on a trial
// build (flags in WC_TRIAL, default wx-page:auto:2d), no wx-sky and no seed: the weather as it plays. The sky is set
// by GMCP on the page's bus (Event.Sun, Char.Vitals), then the worker's counters (window.__wcTrial.wx) are sampled
// every STEP s for SECS s. Prints per sample and at the end: frames by loop rate, the time at each rate (frames / rate),
// the share of time at 12 fps or less (the page path's threshold), the path switches.
//   node notes/research/latency/sky-log-95.mjs <firefox|chromium> <sun: light|dark|set|rise> <weather char: ' ' '~' "'" '*'> [SECS] [STEP]
// URL (default http://localhost:5492/?replay): a `vite preview` of the trial build.
import { chromium, firefox } from '/home/ole/proj/webcockpit/node_modules/playwright/index.mjs';
const [bname = 'firefox', sun = 'light', sky = ' ', secs = '600', step = '30'] = process.argv.slice(2);
const url = process.env.URL ?? 'http://localhost:5492/?replay';
const flags = process.env.WC_TRIAL ?? 'wx-page:auto:2d';
const b = await (bname === 'chromium' ? chromium : firefox).launch();
const page = await (await b.newContext({ viewport: { width: 1400, height: 850 } })).newPage();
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
const read = () => page.evaluate(() => { const wx = window.__wcTrial?.wx ?? {}; return { byRate: { ...(wx.x95?.byRate ?? {}) }, frames: wx.frames ?? 0, switches: wx.switches ?? 0, path: wx.shownPath ?? wx.x95?.path ?? null }; });
const secOf = (br) => Object.entries(br).reduce((a, [r, n]) => a + n / Number(r), 0);
const slowOf = (br) => Object.entries(br).reduce((a, [r, n]) => a + (Number(r) <= 12 ? n / Number(r) : 0), 0);
let prev = await read();
const t0 = Date.now(), rows = [];
while (Date.now() - t0 < Number(secs) * 1000) {
  await page.waitForTimeout(Number(step) * 1000);
  const cur = await read();
  const d = {}; for (const [r, n] of Object.entries(cur.byRate)) { const x = n - (prev.byRate[r] ?? 0); if (x) d[r] = x; }
  const s = secOf(d);
  rows.push({ t: Math.round((Date.now() - t0) / 1000), byRate: d, slowShare: s ? slowOf(d) / s : NaN, switches: cur.switches - prev.switches, path: cur.path });
  console.log(JSON.stringify(rows.at(-1)));
  prev = cur;
}
const all = {}; for (const r of rows) for (const [k, n] of Object.entries(r.byRate)) all[k] = (all[k] ?? 0) + n;
const tot = secOf(all);
console.log(`SUMMARY ${bname} sun=${sun} sky=${JSON.stringify(sky)} ${secs}s flags=${flags}: frames ${JSON.stringify(all)}; time by rate ${JSON.stringify(Object.fromEntries(Object.entries(all).map(([r, n]) => [r, +(n / Number(r)).toFixed(1)])))} s; at <= 12 fps ${(100 * slowOf(all) / tot).toFixed(1)} % of ${tot.toFixed(0)} s drawn; switches ${rows.reduce((a, r) => a + r.switches, 0)}; errors ${errs.length ? errs.slice(0, 3).join(' | ') : 'none'}`);
await b.close();
