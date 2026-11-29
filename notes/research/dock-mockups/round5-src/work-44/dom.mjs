import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
const [file, q] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto(`${pathToFileURL(path.resolve(file))}?${q}&bare`); await p.waitForSelector('body[data-ready]');
console.log(await p.evaluate(() => [...document.querySelectorAll('.dk-edge:not([data-arm])')].map(e => { const o = getComputedStyle(e.querySelector('.dk-edge-orn')); const r=e.getBoundingClientRect(); return `${e.closest('.dk')?.dataset.dock} side=${e.dataset.side} toward=${e.dataset.toward} a=${e.dataset.meetsA} b=${e.dataset.meetsB} box=${r.x|0},${r.y|0},${r.width|0}x${r.height|0} orn=${o.display} ${o.backgroundImage.slice(0,60)}`; }).join('\n')));
await b.close();
