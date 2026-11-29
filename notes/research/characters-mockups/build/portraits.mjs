// Bakes the engraved portraits (src/panes/portraits) the Characters mockups
// use, through the dev server's module serving, into build/skel/portraits.json
// as WebP data URLs. Throwaway tooling; never against 5173.
//
//   node notes/research/characters-mockups/build/portraits.mjs 5487
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const port = process.argv[2] ?? '5487';
if (port === '5173') throw new Error('never 5173');
const WANT = [
  ['tarkhnarb', 'male'],
  ['noldo', 'female'],
  ['longbeard', 'male'],
  ['eriadorian', 'male'],
  ['hilltroll', 'male'],
  ['beorning', 'male'],
  ['numenorean', 'male'],
  ['silvan', 'female'],
  ['dunadan', 'male'],
  ['harfoot', 'female'],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.goto(`http://localhost:${port}/src/panes/portraits/types.ts`);
const out = await page.evaluate(async (want) => {
  const m = await import('/src/panes/portraits/index.ts');
  const res = {};
  for (const [id, sex] of want) {
    const png = await m.portraitArt(document, id, sex, 'large', 400);
    const img = new Image();
    img.src = png;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 400;
    c.getContext('2d').drawImage(img, 0, 0);
    res[`${id}-${sex}`] = c.toDataURL('image/webp', 0.84);
  }
  return res;
}, WANT);
for (const [k, v] of Object.entries(out)) console.log(k, Math.round(v.length / 1024), 'kB');
writeFileSync(join(here, 'skel', 'portraits.json'), JSON.stringify(out));
await browser.close();
