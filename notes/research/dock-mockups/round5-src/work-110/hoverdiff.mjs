// node work-110/hoverdiff.mjs <page.html> NNN [query]   (in round5-src/)
// For each heading that carries data-hover (Comm, Map): shoots its row (scale 3) with hover=on and
// hover=off, writes both and reports the pixels that differ, outside the hover buttons and outside
// the mark's own box (the head's ::after). Anything reported is a hover change that is not the mark.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
const [file, id, extra = 'bg=glass&behind=weather'] = process.argv.slice(2);
const S = 3;
const browser = await chromium.launch();
const shoot = async (hover) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: S });
  await page.goto(`${pathToFileURL(path.resolve(file))}?v=${id}&${extra}&hover=${hover}&bare`);
  await page.waitForSelector('body[data-ready]');
  await page.mouse.move(600, 500);
  await page.waitForTimeout(300);
  const heads = await page.evaluate(() => [...document.querySelectorAll('.dk-pane')].map((p) => {
    const h = p.querySelector('.dk-head'); const r = h.getBoundingClientRect();
    const a = getComputedStyle(h, '::after');
    return { pane: p.dataset.pane, x: r.x, y: r.y, w: r.width, h: r.height, markW: parseFloat(a.width) || 0, markH: parseFloat(a.height) || 0 };
  }));
  const out = [];
  for (const hd of heads.filter((h) => ['comm', 'map'].includes(h.pane))) {
    const clip = { x: hd.x, y: Math.max(0, hd.y - 2), width: hd.w, height: hd.h + 4 };
    const buf = await page.screenshot({ clip });
    out.push({ hd, clip, buf });
  }
  const btn = await page.evaluate(() => [...document.querySelectorAll('.dk-pane')].map((p) => { const b = p.querySelector('.dk-btns').getBoundingClientRect(); return { pane: p.dataset.pane, x: b.x, w: b.width }; }));
  await page.close();
  return { out, btn };
};
const on = await shoot('on'), off = await shoot('off');
for (let i = 0; i < on.out.length; i++) {
  const { hd, clip, buf } = on.out[i];
  const b = on.btn.find((x) => x.pane === hd.pane);
  const A = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const B = await sharp(off.out[i].buf).raw().toBuffer();
  await sharp(buf).toFile(`work-${id}/hd-${hd.pane}-on.png`);
  await sharp(off.out[i].buf).toFile(`work-${id}/hd-${hd.pane}-off.png`);
  const { width: W, height: H, channels: ch } = A.info;
  const mx0 = (hd.w / 2 - hd.markW / 2 - 2) * S, mx1 = (hd.w / 2 + hd.markW / 2 + 2) * S;
  const bx0 = (b.x - hd.x) * S;
  let n = 0, nm = 0, xs = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * ch; let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(A.data[k + c] - B[k + c]));
    if (d <= 2) continue;
    if (x >= bx0 && b.w > 0) continue;
    if (x >= mx0 && x <= mx1) { nm++; continue; }
    n++; xs.push(x);
  }
  console.log(`${id} ${extra} ${hd.pane}: mark px ${nm}, other px ${n}${n ? ` at x ${Math.min(...xs) / S}..${Math.max(...xs) / S}` : ''}`);
}
await browser.close();
