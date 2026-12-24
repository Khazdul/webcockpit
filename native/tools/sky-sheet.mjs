// Pictures of the app's own sky (core/sky2) without the app, in a browser with
// no window: node tools/sky-sheet.mjs <shots.json> <folder> [--over text.png]
// [--sheet columns]. The shots: { name: { state: { weather: "~", clock: "day",
// sunU: 0.5 }, after: 12, set: -20, events: [[0.2, "strike"]], panes: "floats",
// size: [900, 600], from: {…}, change: 4,
// film: { seconds: 12, crop: [x, y, w, h] } } } (core/sky2/check.ts `Shot`). Beside each name: what the
// card took, the light behind the window's three parts (left, middle, panes: WCAG luminance, the brightest hundredth), and
// what it does to the game's words: their contrast on the brightest place behind them, for the plain text, the dim, the dark
// green and the dark blue, and what they have on the bare page. It fails when a word keeps less than three quarters of that,
// or when something over the panes hides more than a quarter of one,
// or lies at large over the panes with more than half (panes: what covers their most covered twentieth).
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
let film = null;
let frames = 0;
await page.exposeFunction('frame', (b) => fs.writeFileSync(path.join(film, `${String(frames++).padStart(5, '0')}.jpg`), Buffer.from(b, 'base64')));
const names = [];
// (The page's colours in the app: native/app/src/look.rs.)
const TEXT = { plain: 0.527, dim: 0.098, green: 0.154, blue: 0.016 };
const against = (l, back) => (l + 0.05) / (back + 0.05);
let bad = 0;
for (const [name, o] of Object.entries(shots)) {
  if (o.film) {
    film = fs.mkdtempSync(path.join(out, 'film-'));
    frames = 0;
  }
  const r = await page.evaluate((x) => sky.shot(x), o);
  if (o.film) {
    // (For a phone: H.264, no wider than 1280.)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(film, '%05d.jpg'), '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-crf', '21', '-g', '900', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, `${name}.mp4`)]);
    fs.rmSync(film, { recursive: true });
  }
  const at = path.join(out, `${name}.png`);
  fs.writeFileSync(at, Buffer.from(r.png, 'base64'));
  names.push(at);
  const kept = 0.05 / (0.05 + r.text);
  const fails = kept < 0.75 || r.hidden > 0.25 || r.panes > 0.5;
  if (fails) bad++;
  console.log(`${name.padEnd(18)} ${r.ms.toFixed(1).padStart(6)} ms  ${r.mean.map((v) => v.toFixed(3)).join(' ')}  text ${Object.values(TEXT).map((l) => against(l, r.text).toFixed(1)).join(' ')}, kept ${(kept * 100).toFixed(0)} %, hidden ${(r.hidden * 100).toFixed(0)} %, panes ${(r.panes * 100).toFixed(0)} %${fails ? '  TOO MUCH BEHIND THE TEXT' : ''}  ${r.errors.join('\n   ')}`);
  if (r.errors.length) bad++;
}
console.log(`on the bare page     text ${Object.values(TEXT).map((l) => against(l, 0).toFixed(1)).join(' ')}`);
await browser.close();
server.close();
if (opt('--sheet')) execFileSync('montage', [...names, '-tile', `${opt('--sheet')}x`, '-geometry', '900x+6+6', '-background', '#333', '-fill', 'white', '-label', '%t', path.join(out, 'sheet.jpg')]);
process.exitCode = bad ? 1 : 0;
