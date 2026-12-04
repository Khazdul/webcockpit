import { chromium } from '/home/ole/proj/webcockpit/node_modules/playwright/index.mjs';
const dir = '/tmp/claude-1000/s/233577194273/scratchpad/r2-shots/';
const b = await chromium.launch();
for (const [w, h] of [[1280, 800], [390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto('file:///home/ole/proj/webcockpit/public/latency.html');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${dir}first-${w}.png` });
  const info = await p.evaluate(() => {
    for (const d of document.querySelectorAll('details')) d.open = true;
    const out = { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, clipped: [] };
    for (const svg of document.querySelectorAll('svg')) {
      const vb = svg.viewBox.baseVal;
      for (const t of svg.querySelectorAll('text')) {
        const bb = t.getBBox();
        if (bb.x < 0 || bb.x + bb.width > vb.width || bb.y + bb.height > vb.height) out.clipped.push([svg.getAttribute('aria-labelledby'), t.textContent, Math.round(bb.x), Math.round(bb.x + bb.width)]);
      }
      // overlapping texts on the same line
      const ts = [...svg.querySelectorAll('text')].map((t) => [t.textContent, t.getBBox()]);
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
        const a = ts[i][1], c = ts[j][1];
        if (a.x < c.x + c.width && c.x < a.x + a.width && a.y < c.y + c.height && c.y < a.y + a.height) out.clipped.push(['overlap', ts[i][0], ts[j][0]]);
      }
    }
    return out;
  });
  console.log(w, JSON.stringify(info));
  await p.screenshot({ path: `${dir}full-${w}.png`, fullPage: true });
  let i = 0;
  for (const f of await p.locator('figure').all()) await f.screenshot({ path: `${dir}fig${i++}-${w}.png` });
  await p.close();
}
await b.close();
