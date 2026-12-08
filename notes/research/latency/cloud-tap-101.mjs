// Stage 101, goal 1: the cloud flicker in Firefox. A frame tap: for every frame the page
// shows, the mean luma of a cloud region of the weather's back canvas (and of a cloud-free
// control region), with the frame's time, the path, the loop rate, the deck's phase (bPh)
// and key count.
//
// Needs the trial hook (trial/101-clouds: src/weather/worker/weather.worker.ts's 'wc-tap'
// BroadcastChannel, engine.ts's __wcTap, sky.ts's __wcDeck). Without it (a plain build) only
// the page tap runs.
//
//   WC_URL=http://localhost:5601/ node notes/research/latency/cloud-tap-101.mjs <browser> <state> <secs> <out.json>
//   browser: firefox | firefox-fr0 (layout.frame_rate 0) | chromium
//   state: day | night (MUME weather WC_SKY, default '~')
//   WC_TAP=post|pre|meta (worker tap after / before present, or facts only; default post)
//   WC_HEADED=1: a headed window. WC_SHOTS=N: N consecutive page-canvas crops saved as PNG (page path only).
//
// The page tap wraps CanvasRenderingContext2D.drawImage on the page's back canvas: after each
// ImageBitmap drawn into it, the regions are read with getImageData (the page path's frames).
// The worker tap reads the worker's back canvas (the placeholders' frames, or the page path's
// source) after `present`.
import fs from 'node:fs';
import { chromium, firefox } from 'playwright';

const [browserArg = 'firefox', state = 'day', secsArg = '20', outPath = 'tap.json'] = process.argv.slice(2);
const URL0 = process.env.WC_URL ?? 'http://localhost:5601/';
const secs = Number(secsArg);
const SKY = process.env.WC_SKY ?? '~';
const MODE = process.env.WC_TAP ?? 'post';
// Fractions of the canvas: [x0, y0, x1, y1]. Cloud: the deck (top 36 % of the height), right of the band.
// Then a 6 × 3 grid of small cells over the cloud region (a local blink a large mean would hide).
const REGIONS = JSON.parse(process.env.WC_REGIONS ?? '[[0.45,0.04,0.95,0.30],[0.45,0.40,0.95,0.46]]');
if (!process.env.WC_REGIONS) for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) REGIONS.push([0.45 + i * 0.0833, 0.04 + j * 0.0867, 0.45 + (i + 1) * 0.0833, 0.04 + (j + 1) * 0.0867]);

const isFx = browserArg.startsWith('firefox');
const prefs = browserArg === 'firefox-fr0' ? { 'layout.frame_rate': 0 } : {};
const browser = await (isFx ? firefox : chromium).launch({ headless: !process.env.WC_HEADED, firefoxUserPrefs: prefs });
const ctx = await browser.newContext(process.env.WC_HEADED && !process.env.WC_DPR ? { viewport: null } : { viewport: { width: 1600, height: 900 }, deviceScaleFactor: Number(process.env.WC_DPR ?? 1) });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));

await page.addInitScript(
  ({ regions, mode }) => {
    const rec = [];
    window.__tapRec = rec;
    const ch = new BroadcastChannel('wc-tap');
    ch.onmessage = (e) => rec.push(e.data);
    window.__tapStart = () => ch.postMessage({ mode, regions });
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    const lum = (ctx, c) =>
      regions.map(([a, b, cc, d]) => {
        const x0 = Math.floor(a * c.width), y0 = Math.floor(b * c.height), w = Math.max(1, Math.floor((cc - a) * c.width)), h = Math.max(1, Math.floor((d - b) * c.height));
        const px = ctx.getImageData(x0, y0, w, h).data;
        let L = 0, A = 0, n = 0;
        for (let i = 0; i < px.length; i += 4 * 3) {
          L += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          A += px[i + 3];
          n++;
        }
        return [L / n, A / n];
      });
    window.__tapPage = false;
    window.__tapShots = 0;
    window.__tapShotList = [];
    window.__tapEventList = [];
    window.__tapEvents = false;
    CanvasRenderingContext2D.prototype.drawImage = function (img, ...rest) {
      const r = orig.call(this, img, ...rest);
      const c = this.canvas;
      if (window.__tapPage && typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap && c.classList?.contains('wc-weather-back')) {
        const L = lum(this, c);
        const prevL = window.__tapPrevL;
        window.__tapPrevL = L[0][0];
        // WC_EVENTS: on a step of the cloud region's mean (> 0.3), the canvas before and after it as PNGs
        if (window.__tapEvents && prevL !== undefined && Math.abs(L[0][0] - prevL) > 0.3 && window.__tapEventList.length < 6) window.__tapEventList.push([window.__tapPrevPng, c.toDataURL('image/png')]);
        if (window.__tapEvents) window.__tapPrevPng = c.toDataURL('image/png');
        rec.push({ src: 'page', t: performance.now(), lum: L, w: c.width, h: c.height });
        if (window.__tapShots > 0) {
          window.__tapShots--;
          const [a, b, cc, d] = regions[0];
          const x0 = Math.floor(a * c.width), y0 = Math.floor(b * c.height), w = Math.floor((cc - a) * c.width), h = Math.floor((d - b) * c.height);
          const o = document.createElement('canvas');
          o.width = w;
          o.height = h;
          o.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h);
          window.__tapShotList.push(o.toDataURL('image/png'));
        }
      }
      return r;
    };
  },
  { regions: REGIONS, mode: MODE },
);

await page.goto(URL0 + '?' + (process.env.WC_QUERY ?? 'replay'));
await page.locator('.wc-cockpit').waitFor();
await page.evaluate(async () => {
  await window.__wc.weather();
});
await page.locator('.wc-cockpit[data-weather]').waitFor();
await page.mouse.move(800, 450);
const clock = state === 'night' ? 'night' : 'day';
await page.evaluate(
  ([clock, sky]) =>
    window.__weather.jump(
      clock === 'day' ? { clock, light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: sky, fog: '' } : { clock, light: '*', moonUp: false, moonU: -1, weather: sky, fog: '' },
    ),
  [clock, SKY],
);
// the transition (clouds coming, the crossfade) at the fast rate: let it settle
// WC_EVERY='<ms>:<js>': a script run in the page every <ms> from here on (the game's messages, say)
if (process.env.WC_EVERY) {
  const i = process.env.WC_EVERY.indexOf(':');
  await page.evaluate(([ms, js]) => setInterval(() => new Function(js)(), ms), [Number(process.env.WC_EVERY.slice(0, i)), process.env.WC_EVERY.slice(i + 1)]);
}
await page.waitForTimeout(Number(process.env.WC_SETTLE ?? 12000));
const shots = Number(process.env.WC_SHOTS ?? 0);
if (process.env.WC_EVENTS) await page.evaluate(() => (window.__tapWantEvents = true));
await page.evaluate((n) => {
  window.__tapRec.length = 0;
  window.__tapPage = true;
  window.__tapShots = n;
  window.__tapEvents = !!window.__tapWantEvents;
  window.__tapStart();
}, shots);
await page.waitForTimeout(secs * 1000);
const res = await page.evaluate(async () => {
  window.__tapPage = false;
  const st = await window.__wc.app.weather.controller.engine.stats();
  return { events: window.__tapEventList.slice(), rec: window.__tapRec.slice(), path: st.path ?? null, mods: st.mods, ua: navigator.userAgent, shots: window.__tapShotList.slice() };
});
await page.screenshot({ path: outPath.replace(/\.json$/, '.screen.png') });
const shotsOut = res.shots;
(res.events ?? []).forEach(([a, b], i) => ['a', 'b'].forEach((k, j) => [a, b][j] && fs.writeFileSync(outPath.replace(/\.json$/, `.ev${i}${k}.png`), Buffer.from([a, b][j].split(',')[1], 'base64'))));
delete res.events;
delete res.shots;
fs.writeFileSync(outPath, JSON.stringify({ browser: browserArg, state, sky: SKY, mode: MODE, regions: REGIONS, errs, ...res }, null, 0));
shotsOut.forEach((d, i) => fs.writeFileSync(outPath.replace(/\.json$/, `.shot${String(i).padStart(2, '0')}.png`), Buffer.from(d.split(',')[1], 'base64')));
await browser.close();

// summary
const sum = (src) => {
  const r = res.rec.filter((x) => x.src === src && x.lum?.length);
  if (r.length < 3) return `${src}: ${r.length} frames`;
  const L = r.map((x) => x.lum[0][0]), C = r.map((x) => x.lum[1][0]);
  const d = L.slice(1).map((v, i) => v - L[i]), dc = C.slice(1).map((v, i) => v - C[i]);
  const ad = d.map(Math.abs).sort((a, b) => a - b), adc = dc.map(Math.abs).sort((a, b) => a - b);
  const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(2);
  const dt = r.slice(1).map((x, i) => x.t - r[i].t).sort((a, b) => a - b);
  let cell = 0;
  for (let k = 2; k < r[0].lum.length; k++) for (let i = 1; i < r.length; i++) cell = Math.max(cell, Math.abs(r[i].lum[k][0] - r[i - 1].lum[k][0]));
  return `${src}: cellmax|dL|=${cell.toFixed(2)} n=${r.length} fps=${((r.length - 1) / ((r.at(-1).t - r[0].t) / 1000)).toFixed(1)} dt p50=${q(dt, 0.5)} cloud L mean=${(L.reduce((a, b) => a + b, 0) / L.length).toFixed(2)} |dL| p50=${q(ad, 0.5)} p95=${q(ad, 0.95)} max=${q(ad, 1)} ctrl |dL| p95=${q(adc, 0.95)} max=${q(adc, 1)}`;
};
console.log(`${browserArg} ${state} path=${JSON.stringify(res.path)} errs=${errs.length}`);
console.log(' ' + sum('page'));
console.log(' ' + sum('worker'));
