// Stage 96 scratch tool (kept for the record). Run with R6_ROOT=$HOME/.cache/webcockpit-latency/s96/.
import { firefox, chromium } from '/home/ole/proj/webcockpit/node_modules/playwright/index.mjs';
const [which='firefox', fr0=''] = process.argv.slice(2);
const b = await (which === 'firefox' ? firefox : chromium).launch({ headless: false, ...(which === 'firefox' && fr0 ? { firefoxUserPrefs: { 'layout.frame_rate': 0 } } : {}) });
const page = await (await b.newContext({ viewport: null })).newPage();
await page.goto('http://localhost:5196/?replay'); await page.locator('.wc-app').waitFor(); await page.waitForTimeout(3000);
const r = await page.evaluate(() => new Promise((res) => { const t = []; let last = 0; const f = (ts) => { if (last) t.push(ts - last); last = ts; if (t.length < 30) requestAnimationFrame(f); else { t.sort((a, b) => a - b); res(t.map((x) => x.toFixed(2))); } }; requestAnimationFrame(f); }));
console.log(which, fr0 ? 'frame_rate 0' : 'default', 'idle rAF spacing sorted:', r.join(' '));
await b.close();
