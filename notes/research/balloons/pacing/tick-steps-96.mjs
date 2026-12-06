// Stage 96, lead 5: how evenly a balloon steps when its clocks are stepped by a timer loop (trial/96 `bal-tick:MS`,
// for Firefox with layout.frame_rate 0, where the page paints when it changes). Headed Firefox (Playwright's), a trial
// branch's dev server (PORT, default 5196; never 5173). A 2 ms interval samples the first balloon's box; a step is a
// sample whose box differs from the one before. The steps are then laid on a 60 Hz screen at every phase (0–16 ms by
// 0.5): the share of screen frames that get no step or two (a frame that repeats or skips motion). A simulation of the
// screen, not a reading of it: the compositor shows the last picture committed before its vsync.
//   node notes/research/balloons/pacing/tick-steps-96.mjs <trial flags> [secs=14] [fr0=1]
import { firefox } from '/home/ole/proj/webcockpit/node_modules/playwright/index.mjs';
const [flags = 'bal-tick:16', secs = '14', fr0 = '1'] = process.argv.slice(2);
const port = process.env.PORT ?? '5196';
const b = await firefox.launch({ headless: false, ...(fr0 === '1' ? { firefoxUserPrefs: { 'layout.frame_rate': 0 } } : {}) });
const page = await (await b.newContext({ viewport: null })).newPage();
await page.addInitScript((f) => localStorage.setItem('wc-trial', f), flags);
await page.goto(`http://localhost:${port}/?replay`);
await page.locator('.wc-app').waitFor();
await page.evaluate(() => window.__wc.settings.update({ weather: { enabled: true, balloons: true } }));
await page.locator('.wc-cockpit > .wc-balloons').first().waitFor({ state: 'attached' });
await page.waitForTimeout(2000);
await page.evaluate(() => { const s = (window.__smp = []); let last = ''; setInterval(() => { const e = document.querySelector('.wc-balloon'); if (!e) return; const r = e.getBoundingClientRect(); const k = `${r.x.toFixed(2)},${r.y.toFixed(2)},${r.width.toFixed(2)}`; if (k !== last) { s.push(performance.now()); last = k; } }, 2); });
await page.locator('.wc-input-field').fill('#weather balloon great'); await page.keyboard.press('Enter');
await page.waitForTimeout(Number(secs) * 1000);
const st = (await page.evaluate(() => window.__smp)).slice(5);
await b.close();
const d = st.slice(1).map((t, i) => t - st[i]).sort((a, c) => a - c);
const q = (p) => d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(1);
let worst = 0, sum = 0, n = 0;
for (let ph = 0; ph < 16.6; ph += 0.5) {
  const bins = new Map(); for (const t of st) { const k = Math.floor((t - ph) / (1000 / 60)); bins.set(k, (bins.get(k) ?? 0) + 1); }
  const k0 = Math.floor((st[0] - ph) / (1000 / 60)), k1 = Math.floor((st.at(-1) - ph) / (1000 / 60));
  let bad = 0; for (let k = k0 + 1; k < k1; k++) if ((bins.get(k) ?? 0) !== 1) bad++;
  const share = bad / (k1 - k0 - 1); worst = Math.max(worst, share); sum += share; n++;
}
console.log(`STEPS ${flags} fr0=${fr0}: ${st.length} steps in ${((st.at(-1) - st[0]) / 1000).toFixed(1)} s (${(st.length / ((st.at(-1) - st[0]) / 1000)).toFixed(1)}/s), spacing p10 ${q(0.1)} med ${q(0.5)} p90 ${q(0.9)} max ${d.at(-1).toFixed(1)} ms; 60 Hz frames with no step or two: mean ${(100 * sum / n).toFixed(1)} %, worst phase ${(100 * worst).toFixed(1)} %`);
