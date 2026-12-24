// Pictures of the app's own sky (core/sky2) without the app, in a browser with
// no window: node tools/sky-sheet.mjs <shots.json> <folder> [--over text.png]
// [--sheet columns]. The shots: { name: { state: { weather: "~", clock: "day",
// sunU: 0.5 }, after: 12, set: -20, events: [[0.2, "strike"]], panes: "floats",
// size: [900, 600], from: {…}, change: 4 } } (core/sky2/check.ts `Shot`). Beside each name: what the
// card took, and the brightest spot behind the text (under the lines, beside them, panes: WCAG luminance; grey text on it keeps 4.5 to one below 0.08).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const [file, out, ...more] = process.argv.slice(2);
const opt = (n) => (more.includes(n) ? more[more.indexOf(n) + 1] : null);
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = JSON.parse(fs.readFileSync(file, 'utf8'));
fs.mkdirSync(out, { recursive: true });
const js = (await build({ entryPoints: [path.join(here, '../core/sky2/check.ts')], bundle: true, format: 'iife', write: false, logLevel: 'warning', define: { 'import.meta.env': '{}' } })).outputFiles[0].text;
const over = opt('--over');
const server = http.createServer((q, r) => {
  if (q.url === '/over.png') return r.end(fs.readFileSync(over));
  r.setHeader('content-type', q.url === '/s.js' ? 'text/javascript' : 'text/html');
  r.end(q.url === '/s.js' ? js : '<!doctype html><script src="/s.js"></script>');
}).listen(0);
const browser = await chromium.launch({ channel: 'chromium', args: ['--headless=new', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => console.log('  page:', m.text()));
page.on('pageerror', (e) => console.log('  page:', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
console.log(await page.evaluate((o) => sky.start(o), over ? '/over.png' : null));
const names = [];
for (const [name, o] of Object.entries(shots)) {
  const r = await page.evaluate((x) => sky.shot(x), o);
  const at = path.join(out, `${name}.png`);
  fs.writeFileSync(at, Buffer.from(r.png, 'base64'));
  names.push(at);
  console.log(`${name.padEnd(18)} ${r.ms.toFixed(1).padStart(6)} ms  ${r.mean.map((v) => v.toFixed(4)).join(' ')}  ${r.errors.join('\n   ')}`);
}
await browser.close();
server.close();
if (opt('--sheet')) execFileSync('montage', [...names, '-tile', `${opt('--sheet')}x`, '-geometry', '900x+6+6', '-background', '#333', '-fill', 'white', '-label', '%t', path.join(out, 'sheet.jpg')]);
