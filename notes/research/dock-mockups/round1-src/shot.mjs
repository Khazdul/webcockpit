// node shot.mjs "<page.html>?query" <outdir> <name> [--scale 2] [--page]
// A screenshot of the scene (1600 x 900 CSS px) in Chromium; --scale 2 for device scale 2,
// --page for the whole page with its controls. Query: v, tint, border, clear, behind, layout,
// accent, grips (see BRIEF.md). Playwright comes from the repository's node_modules.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return undefined; return args.splice(i, n === '--page' ? 1 : 2)[1] ?? true; };
const scale = Number(flag('--scale') ?? 1), whole = flag('--page') !== undefined;
const [target, outdir, name] = args;
if (!target || !outdir || !name) { console.error('usage: node shot.mjs "<page.html>?query" <outdir> <name> [--scale 2] [--page]'); process.exit(1); }
const [file, query = ''] = target.split('?');
const url = `${pathToFileURL(path.resolve(file))}?${query}${whole ? '' : `${query ? '&' : ''}bare`}`;

fs.mkdirSync(outdir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: whole ? { width: 1640, height: 1100 } : { width: 1600, height: 900 }, deviceScaleFactor: scale });
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`${m.type()}:`, m.text()); });
await page.goto(url);
await page.waitForSelector('body[data-ready]');
// Off the docks, so no heading shows its hover buttons by accident (the grips state shows one set).
if (!whole) await page.mouse.move(600, 500);
await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
const out = path.join(outdir, `${name}.png`);
if (whole) await page.screenshot({ path: out, fullPage: true });
else await page.locator('#scene').screenshot({ path: out });
await browser.close();
console.log(out);
