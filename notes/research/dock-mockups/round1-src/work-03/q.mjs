import path from 'node:path'; import { chromium } from '@playwright/test';
const [file, query, sel, ...props] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('file://' + path.resolve(file) + '?' + query + '&bare'); await p.waitForSelector('body[data-ready]');
console.log(await p.evaluate(([sel, props]) => [...document.querySelectorAll(sel)].slice(0, 4).map((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return JSON.stringify({ r: [r.x, r.y, r.width, r.height], ...Object.fromEntries(props.map((k) => [k, c.getPropertyValue(k).slice(0, 90)])) }); }).join('\n'), [sel, props]));
await b.close();
