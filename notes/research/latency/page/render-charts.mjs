#!/usr/bin/env node
// Renders the standalone charts (out/*.svg, made by build-latency-page.mjs) to PNG files in public/latency/,
// at twice their size (2400 px wide for a 1200 px chart), with the site's own DejaVu Sans Mono.
//   node notes/research/latency/page/render-charts.mjs
// Needs the repository's node_modules (Playwright's Chromium). Run it after every build of the page.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..', '..');
const { chromium } = await import(pathToFileURL(join(root, 'node_modules', 'playwright', 'index.mjs')).href);
const font = (file) => `data:font/woff2;base64,${readFileSync(join(root, 'public', 'fonts', file)).toString('base64')}`;
const out = join(root, 'public', 'latency');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
for (const file of readdirSync(join(here, 'out')).filter((f) => f.endsWith('.svg')).sort()) {
  const svg = readFileSync(join(here, 'out', file), 'utf8').replace(/^<\?xml[^>]*\?>\s*/, '');
  const [, w, h] = /<svg[^>]* width="(\d+)" height="(\d+)"/.exec(svg);
  const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: 2 });
  // The page's own face, and no other: a missing font would fall back without a word.
  await page.setContent(`<!doctype html><style>
@font-face { font-family: "DejaVu Sans Mono"; font-weight: 400; src: url("${font('DejaVuSansMono.woff2')}") format("woff2"); }
@font-face { font-family: "DejaVu Sans Mono"; font-weight: 700; src: url("${font('DejaVuSansMono-Bold.woff2')}") format("woff2"); }
html, body { margin: 0; background: #1a1613; } svg { display: block; }</style>${svg}`);
  const loaded = await page.evaluate(async () => {
    const faces = await Promise.all([document.fonts.load('400 13px "DejaVu Sans Mono"'), document.fonts.load('700 13px "DejaVu Sans Mono"')]);
    await document.fonts.ready;
    return faces.every((f) => f.length > 0);
  });
  if (!loaded) throw new Error('DejaVu Sans Mono did not load');
  const png = join(out, file.replace(/\.svg$/, '.png'));
  await page.screenshot({ path: png });
  console.log(`${png.slice(root.length + 1)}: ${Number(w) * 2} x ${Number(h) * 2} px`);
  await page.close();
}
await browser.close();
