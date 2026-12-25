// What the graphics card's compiler makes of the 3D map's programs (Intel, Mesa): node tools/map3d/simd.mjs <style> [out.json]
// or node tools/map3d/simd.mjs <list.json> ([name, vertex, fragment][]). For each: v or f, how many corners or dots at once
// (a fragment program with no SIMD16 is slow for its size: it needs too many registers), instructions, cycles, spills, sends.
// The first way writes the programs' sources to out.json, to be changed and tried in the second. No card time to speak of.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.resolve(here, '../../..');
const [what, out] = process.argv.slice(2);
const args = ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'];
const open = async () => {
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args });
  return [browser, await browser.newPage()];
};

if (process.env.SIMD_LIST) { // (Started by itself, below: the compiler's words come on the browser's error stream.)
  const [browser, page] = await open();
  for (const [name, v, f] of JSON.parse(fs.readFileSync(process.env.SIMD_LIST, 'utf8'))) {
    const fault = await page.evaluate(([v, f]) => {
      const g = (window.g ??= document.createElement('canvas').getContext('webgl2'));
      const p = g.createProgram();
      for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); }
      g.linkProgram(p);
      return g.getProgramParameter(p, g.LINK_STATUS) ? '' : [...g.getAttachedShaders(p)].map((s) => g.getShaderInfoLog(s)).join(' ').slice(0, 600) || '?';
    }, [v, f]);
    if (fault) console.log(name, 'FAILS', fault);
  }
  await browser.close();
  process.exit();
}

let list = what;
if (!what.endsWith('.json')) {
  const js = (await build({ entryPoints: [path.join(here, 'page.ts')], bundle: true, format: 'esm', target: 'es2024', write: false, define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', 'import.meta.glob': 'Object' }, loader: { '.css': 'empty' } })).outputFiles[0].text;
  const spy = 'window.S=[];const L=WebGL2RenderingContext.prototype,a=L.shaderSource,b=L.attachShader;L.shaderSource=function(s,t){s.t=t;a.call(this,s,t)};L.attachShader=function(p,s){(p.t??=[]).push(s.t);if(p.t.length===2)S.push(p.t);b.call(this,p,s)}';
  const server = http.createServer((q, s) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (u === '/') return s.setHeader('content-type', 'text/html'), s.end(`<canvas></canvas><script>${spy}</script><script type=module src=/page.js></script>`);
    if (u === '/page.js') return s.setHeader('content-type', 'text/javascript'), s.end(js);
    const f = path.join(root, 'public', path.normalize(u));
    if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
    s.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const [browser, page] = await open();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 60000 });
  await page.evaluate((style) => window.shot({ style, at: [0, 0], px: 12, w: 64, h: 40, dpr: 1 }), what);
  const all = await page.evaluate(() => S);
  await browser.close();
  server.close();
  list = out ?? path.join(fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'simd-')), 'list.json');
  fs.writeFileSync(list, JSON.stringify(all.map(([v, f], i) => [`${i}`, v, f])));
}
const r = spawnSync(process.execPath, [import.meta.filename], { env: { ...process.env, SIMD_LIST: list, INTEL_DEBUG: 'fs,vs', MESA_SHADER_CACHE_DISABLE: 'true', DEBUG: 'pw:browser' }, maxBuffer: 1 << 30, encoding: 'utf8' });
if (r.stdout.trim()) console.log(r.stdout.trim());
const by = new Map();
let at = [];
for (const m of r.stderr.matchAll(/Native code for unnamed (\w+) shader GLSL(\d+)|(SIMD\d+) shader: (\d+) inst.*? (\d+) loops\. (\d+) cycles\. (\S+) spills:fills, (\d+) sends/g)) {
  if (m[2]) by.set(+m[2], (at = by.get(+m[2]) ?? [])), (at.kind = m[1][0]);
  else at.push(`${at.kind} ${m[3]} ${m[4]}i ${m[6]}c ${m[7]} ${m[8]}s`);
}
// (The browser builds some small ones of its own before and after: they are left out, and where the count does not come out even no names are given.)
const names = JSON.parse(fs.readFileSync(list, 'utf8')).map(([n]) => n);
const own = [...by].sort(([a], [b]) => a - b).filter(([, l]) => l.some((s) => +/ (\d+)i /.exec(s)[1] > (out || !what.endsWith('.json') ? 0 : 150)));
own.forEach(([, l], i) => console.log((own.length === names.length ? names[i] : '?').padEnd(12), [...new Set(l)].join(' | ')));
