// node work-base-crop.mjs <page?query> <outdir> <name> <x> <y> <w> <h> [scale] [zoom]  — a zoomed crop of the scene
import { chromium } from '@playwright/test'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const [target, outdir, name, x, y, w, h, scale = 1, zoom = 4] = process.argv.slice(2);
const [file, q = ''] = target.split('?');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: +scale });
await p.goto(`${pathToFileURL(path.resolve(file))}?${q}&bare`); await p.waitForSelector('body[data-ready]'); await p.mouse.move(600, 500);
const png = (await p.screenshot({ clip: { x: +x, y: +y, width: +w, height: +h } })).toString('base64');
await p.setViewportSize({ width: w * zoom, height: h * zoom });
await p.setContent(`<body style="margin:0;background:#000"><img src="data:image/png;base64,${png}" style="width:${w * zoom}px;height:${h * zoom}px;image-rendering:pixelated;display:block">`);
await b.newPage({ viewport: { width: w * zoom, height: h * zoom }, deviceScaleFactor: 1 }).then(async (p2) => { await p2.setContent(await p.content()); await p2.screenshot({ path: path.join(outdir, name + '.png') }); });
await b.close(); console.log(name);
