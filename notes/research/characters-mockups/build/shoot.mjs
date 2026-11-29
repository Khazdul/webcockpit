// Screenshots of every screen of round1.html (or round2.html with `2`) into ../img/ (headless Chromium).
//   node notes/research/characters-mockups/build/shoot.mjs [2|3] [filter]
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const RN = ['2', '3'].includes(process.argv[2]) ? process.argv[2] : '1';
const R2 = RN !== '1';
const file = pathToFileURL(path.join(here, '..', `round${RN}.html`)).href;
const out = path.join(here, '..', 'img');
const D = [1440, 900], P = [804, 844];
const SHOTS = [
  ['start', 'a.start', D],
  ['a-overview', 'a.overview', D],
  ['a-page-stats', 'a.page.rasta.stats', D],
  ['a-page-lore', 'a.page.rasta.lore', D],
  ['a-page-chron', 'a.page.rasta.chron', D],
  ['a-page-hallas', 'a.page.hallas.stats', D],
  ['a-picker', 'a.picker.rasta.stats', D],
  ['a-phone', 'a.phone.rasta.stats', P],
  ['a-phone-scroll', 'a.phone.rasta.stats.scroll', P],
  ['b-overview', 'b.overview', D],
  ['b-page', 'b.page.rasta', D],
  ['b-page-hallas', 'b.page.hallas', D],
  ['b-picker', 'b.picker.rasta', D],
  ['b-phone', 'b.phone.rasta', P],
  ['b-phone-scroll', 'b.phone.rasta.stats.scroll', P],
];
const SHOTS2 = [
  ['r2-start', 'start', D],
  ['r2-overview', 'overview', D],
  ['r2-page', 'page.rasta', D],
  ['r2-page-hallas', 'page.hallas', D],
  ['r2-page-brokkr', 'page.brokkr', D],
  ['r2-picker', 'picker.rasta', D],
  ...(RN === '3' ? [['r2-picker-phone', 'phone.rasta.picker', P]] : []),
  ['r2-phone', 'phone.rasta', P],
  ['r2-phone-scroll', 'phone.rasta.scroll', P],
];
const only = process.argv[R2 ? 3 : 2];
const browser = await chromium.launch();
for (const [name, hash, [w, h]] of R2 ? SHOTS2.map(([n, ...r]) => [n.replace('r2-', `r${RN}-`), ...r]) : SHOTS) {
  if (only && !name.includes(only)) continue;
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(`${file}#${hash}.bare`);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 86 });
  await page.close();
  console.log(name);
}
await browser.close();
