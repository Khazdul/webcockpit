// node work-50/crop.mjs "<page>?query" <out.png> x y w h [scale]   a zoomed clip of the scene
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
const [target, out, x, y, w, h, s = '3'] = process.argv.slice(2);
const [file, query = ''] = target.split('?');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: Number(s) });
await page.goto(`${pathToFileURL(path.resolve(file))}?${query}&bare`);
await page.waitForSelector('body[data-ready]');
await page.mouse.move(600, 500);
await page.screenshot({ path: out, clip: { x: +x, y: +y, width: +w, height: +h } });
await browser.close();
