// Pictures of the map in 3D without the app, in some seconds: node tools/map3d/look.mjs <folder> <shots.json>
// (MAP=<file.mm2>: another map than the program's own; LOOSE=1: the programs as Windows has them; a list of page.ts `Shot`, each with a `name`; `-`: from stdin). Drawn by the graphics card in a hidden Chromium.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.resolve(here, '../../..');
const [out, list] = process.argv.slice(2);
spawnSync(path.join(here, '../measure.sh'), ['wait']); // (Somebody measures: the card is theirs.)
const shots = JSON.parse(fs.readFileSync(list === '-' ? 0 : list, 'utf8'));
const js = (await build({ entryPoints: [path.join(here, 'page.ts')], bundle: true, format: 'esm', target: 'es2024', write: false, sourcemap: false, define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', 'import.meta.glob': 'Object' }, loader: { '.css': 'empty' } })).outputFiles[0].text;
const fonts = [['Cinzel', 400, 'Cinzel-Medium-latin'], ['Cinzel', 700, 'Cinzel-Bold-latin'], ['Hack', 400, 'hack-regular'], ['Hack', 700, 'hack-bold'],
  ['Cormorant Garamond', 700, 'CormorantGaramond-SemiBold-latin'], ['Cormorant Garamond', '700;font-style:italic', 'CormorantGaramond-SemiBoldItalic-latin']];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(path.join(root, 'public')).filter((f) => /\.(woff2|ttf|otf)$/.test(f));
const css = fonts.map(([f, w, n]) => { const p = files.find((x) => path.basename(x).toLowerCase().startsWith(n.toLowerCase())); return p ? `@font-face{font-family:'${f}';font-weight:${w};src:url(/${path.relative(path.join(root, 'public'), p)})}` : ''; }).join('');
const server = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (u === '/') return s.setHeader('content-type', 'text/html'), s.end(`<style>${css}body{margin:0;background:#000}</style><canvas></canvas><script type=module src=/page.js></script>`);
  if (u === '/page.js') return s.setHeader('content-type', 'text/javascript'), s.end(js);
  if (process.env.MAP && u.endsWith('/arda.mm2')) return s.end(fs.readFileSync(process.env.MAP));
  const f = path.join(root, 'public', path.normalize(u));
  if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
  s.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('page:', e.message));
const said = new Set(); // (A fault says itself at every frame.)
page.on('console', (m) => m.type() !== 'debug' && !said.has(m.text()) && (said.add(m.text()), console.log('page:', m.text().slice(0, 600))));
await page.goto(`http://127.0.0.1:${server.address().port}/${process.env.LOOSE ? '?loose' : ''}`);
await page.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 30000 });
console.log(await page.title(), await page.evaluate(() => window.gpu()));
fs.mkdirSync(out, { recursive: true });
for (const { name, ...o } of shots) {
  try {
    // (`"profile": true`: where the time went, <name>.cpuprofile, for Chromium's own tools or tools/map3d/ready.mjs.)
    const cdp = o.profile && (await page.context().newCDPSession(page));
    if (cdp) for (const [m, a] of [['Profiler.enable'], ['Profiler.setSamplingInterval', { interval: 250 }], ['Profiler.start']]) await cdp.send(m, a);
    console.log(name, JSON.stringify(await page.evaluate((v) => window.shot(v), o)));
    if (cdp) fs.writeFileSync(path.join(out, `${name}.cpuprofile`), JSON.stringify((await cdp.send('Profiler.stop')).profile));
    if (o.lands) {
      fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(await page.evaluate((v) => window.lands(v), o.sky ?? {})));
      continue;
    }
    if (o.zooms) {
      fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(await page.evaluate(([v, z]) => window.zooms(v, z), [o, o.zooms])));
      continue;
    }
    if (o.film) {
      const { seconds, fps = 30, mbit = 1.9 } = o.film;
      const to = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', `${fps}`, '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-b:v', `${mbit}M`, '-maxrate', `${mbit * 1.6}M`, '-bufsize', `${mbit * 3}M`, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, `${name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let i = 0; i < seconds * fps; i++) {
        const b = await page.evaluate(([f, n]) => window.frame(f, n), [o.film, i]);
        if (!to.stdin.write(Buffer.from(b.slice(23), 'base64'))) await once(to.stdin, 'drain');
      }
      to.stdin.end();
      await once(to, 'close');
      continue;
    }
    if (o.save === false) continue;
    const b = await page.evaluate(() => {
      const { picture } = window;
      delete window.picture;
      return picture ?? document.querySelector('canvas').toDataURL('image/png');
    });
    fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(b.slice(22), 'base64'));
  } catch (e) {
    console.log(name, String(e.message).split('\n').slice(0, 3).join(' | '));
  }
}
await browser.close();
server.close();
