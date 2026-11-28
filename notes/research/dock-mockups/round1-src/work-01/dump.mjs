import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
const [file, query=''] = process.argv[2].split('?');
const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1600,height:900}});
await p.goto(pathToFileURL(path.resolve(file))+'?'+query+'&bare'); await p.waitForSelector('body[data-ready]');
const r = await p.evaluate(() => [...document.querySelectorAll('.dk,.dk-edge,.dk-joint,.dk-split,.dk-pane,.dk-surface')].map(e => { const b = e.getBoundingClientRect(); const a=[...e.attributes].filter(x=>x.name!=='class').map(x=>x.name+'='+x.value.slice(0,90)).join(' '); return `${e.className} [${a}] @ ${b.x},${b.y} ${b.width}x${b.height} ` + [...e.querySelectorAll(':scope > .dk-end')].map(x=>x.className+':'+x.dataset.meets).join(' ')}).join('\n'));
console.log(r); await b.close();
