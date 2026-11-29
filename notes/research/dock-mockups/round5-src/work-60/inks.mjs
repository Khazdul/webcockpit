// node work-60/inks.mjs : the grip's light ink per tint (oklch(from --lamp 0.74 c*0.6 h)) as rgb, read from the mock.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
const b = await chromium.launch();
const page = await b.newPage();
const out = {};
for (const t of ['black', 'red', 'green', 'blue', 'grey', 'orange', 'purple']) {
  await page.goto(`${pathToFileURL(path.resolve('work-60/page.html'))}?v=60&tint=${t}&bare`);
  await page.waitForSelector('body[data-ready]');
  out[t] = await page.evaluate(() => {
    const d = document.querySelector('.dkf');
    const e = document.createElement('i'); d.append(e);
    e.style.color = 'color-mix(in srgb, oklch(from var(--lamp) 0.74 calc(c * 0.6) h) 100%, transparent)';
    const a = getComputedStyle(e).color;
    e.style.color = 'var(--lamp)';
    return [a, getComputedStyle(e).color];
  });
}
console.log(JSON.stringify(out, null, 1));
await b.close();
