// Stage 99 M48 (goal 1): does the start sky on a timer paint the same pictures as on animation frames? Headless, on a
// fake clock (Playwright's page.clock: requestAnimationFrame then fires every 16 ms of fake time, setTimeout exactly on
// time), Math.random seeded, the sky pinned by URL (hour, month, day, year, weather, quality). Arms (localStorage
// 'wc-trial'): `base` (the loop on animation frames) and `sky-tick:MS` (the loop on the trial timer). At fixed fake
// times every arm's three sky canvases are read (getImageData) and compared with arm A's: pixels that differ, max
// channel delta. Also the times each canvas was drawn (clearRect/drawImage calls on it, fake ms), so a difference can be
// told apart: the same draw times and different pixels = a different picture; different draw times = the clock.
//   node notes/research/latency/sky-pix-99.mjs <firefox|chromium> <day|night> [ARMS=base,base,sky-tick:16,sky-tick:16.667]
// URL (default http://localhost:5501/): a preview of the trial build (never 5173).
import { chromium, firefox } from '/home/ole/proj/webcockpit/node_modules/playwright/index.mjs';
const [bname = 'firefox', state = 'night', armsArg = 'base,base,sky-tick:16,sky-tick:16.667'] = process.argv.slice(2);
const url = process.env.URL ?? 'http://localhost:5501/';
const Q = {
  day: 'skyHour=13&skyMonth=6&skyDay=10&skyYear=3020&skyWeather=fair&skyQuality=high',
  night: 'skyHour=23&skyMonth=6&skyDay=10&skyYear=3020&skyWeather=clear&skyQuality=high',
  cloudy: 'skyHour=13&skyMonth=6&skyDay=10&skyYear=3020&skyWeather=clouds&skyQuality=high',
}[state];
const AT = (process.env.AT ?? '3000,6016,9008,15000,30000').split(',').map(Number); // fake ms after the clock starts
const T0 = Date.UTC(2026, 11, 8, 2, 0, 0);
const b = await (bname === 'chromium' ? chromium : firefox).launch();

async function runArm(flag) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1000);
  await page.addInitScript((f) => {
    localStorage.setItem('wc-trial', f);
    // a seeded Math.random (mulberry32), the same sequence in every arm
    let s = 0x9e3779b9;
    Math.random = () => {
      s |= 0; s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    // the fake time each sky canvas was drawn on (clearRect or drawImage on its context)
    const draws = (window.__pixDraws = new Map());
    const P = CanvasRenderingContext2D.prototype;
    for (const m of ['clearRect', 'drawImage', 'fillRect']) {
      const o = P[m];
      P[m] = function (...a) {
        const c = this.canvas;
        if (c && c.isConnected && c.closest?.('.wc-start-sky')) {
          let l = draws.get(c); if (!l) draws.set(c, (l = []));
          const t = Math.round(performance.now() * 1000) / 1000;
          if (l[l.length - 1] !== t) l.push(t);
        }
        return o.apply(this, a);
      };
    }
  }, flag);
  await page.goto(`${url}?${Q}`);
  // the page loads on paused fake time; step until the sky is ready
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => document.querySelector('.wc-start-sky')?.dataset.skyReady === '1')) break;
    await page.clock.runFor(16);
  }
  const start = await page.evaluate(() => performance.now());
  const shots = [];
  let at = start;
  for (const t of AT) {
    await page.clock.runFor(start + t - at);
    at = start + t;
    shots.push(await page.evaluate(() => {
      const cs = [...document.querySelectorAll('.wc-start-sky canvas')];
      return cs.map((c) => {
        const d = c.width > 1 ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : new Uint8ClampedArray(4);
        const l = window.__pixDraws.get(c) ?? [];
        return { w: c.width, h: c.height, px: Array.from(d), draws: l.length, last: l.slice(-6) };
      });
    }));
  }
  const info = await page.evaluate(() => ({ sky: { ...document.querySelector('.wc-start-sky')?.dataset }, trial: window.__wcTrial99 ? { ...window.__wcTrial99 } : null, start: performance.now() }));
  await ctx.close();
  return { flag, shots, info, errs, start };
}

const arms = armsArg.split(',');
const res = [];
for (const a of arms) res.push(await runArm(a));
const A = res[0];
console.log(`SKYPIX ${bname} ${state} ${Q}  at ${AT.join(',')} ms; arm 0 = ${A.flag}`);
for (const [i, r] of res.entries()) {
  console.log(`arm ${i} ${r.flag}: start ${r.start.toFixed(1)} ms; ${JSON.stringify(r.info.sky)}; trial ${JSON.stringify(r.info.trial)}; errors ${r.errs.length ? r.errs.slice(0, 2).join(' | ') : 'none'}`);
  for (const [k, shot] of r.shots.entries()) {
    const parts = shot.map((c, j) => {
      const a = A.shots[k][j];
      let n = 0, mx = 0;
      if (!a || a.px.length !== c.px.length) return `c${j} ${c.w}x${c.h} SIZE≠`;
      for (let p = 0; p < c.px.length; p += 4) {
        let d = 0;
        for (let q = 0; q < 4; q++) d = Math.max(d, Math.abs(c.px[p + q] - a.px[p + q]));
        if (d) { n++; if (d > mx) mx = d; }
      }
      const sameDraws = JSON.stringify(c.last) === JSON.stringify(a.last);
      return `c${j} ${c.w}x${c.h} diff ${n} px (max ${mx}) draws ${c.draws} last [${c.last.map((x) => (x - r.start).toFixed(1)).join(' ')}]${sameDraws ? ' =A' : ''}`;
    });
    console.log(`  @${AT[k]}: ${parts.join(' | ')}`);
  }
}
await b.close();
