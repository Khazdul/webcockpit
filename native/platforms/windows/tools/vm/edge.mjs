// The sky's and the 3D map's programs and pictures on Direct3D 11, without the app: Edge in the virtual machine (its ANGLE and Microsoft's
// shader compiler are what the app has too), the same page in the hidden Chromium here to lay beside.
//   node edge.mjs sky|map <shots.json> <folder> [--here] [--late] [--limit <s>]
// The shots: as for tools/sky-sheet.mjs, tools/map3d/look.mjs. The machine is started before (vm.mjs start). Said and written to the folder:
// each picture, programs.json: every program with what its compiling and linking took, its first draw, and what the compiler said.
// `--late` (sky): as the app does it: nobody waits for a program that is being linked, it is asked for between the pictures of a `film`; no times then.
// `--limit`: heard nothing for so long, or its card is lost: it is ended, and says at which picture (tools/vm/programs.mjs goes on after it).
// The map's loops are Windows' own (core/map3d/loops.ts) in both. The machine draws in software: only the building's time says anything.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const [what, list, out, ...more] = process.argv.slice(2);
const here = more.includes('--here'), late = more.includes('--late'), limit = more.includes('--limit') ? +more[more.indexOf('--limit') + 1] : 0;
const native = path.resolve(import.meta.dirname, '../../../..');
const root = path.resolve(native, '..');
let shots = JSON.parse(fs.readFileSync(list, 'utf8'));
if (!Array.isArray(shots)) shots = Object.entries(shots).map(([name, o]) => ({ name, ...o }));
fs.mkdirSync(out, { recursive: true });

// (Its name goes with each program that is linked.)
const named = { name: 'named', setup(b) {
  b.onLoad({ filter: /core\/(sky2|map3d)\/gl\.ts$/ }, (a) => ({ loader: 'ts', contents: fs.readFileSync(a.path, 'utf8').replace(/\b(gl?)\.linkProgram\(p\);/, (_, g) => `(${g} as any).named = ${a.path.includes('sky2') ? 'name' : 'this.name'}; ${g}.linkProgram(p);`) + (late && a.path.includes('sky2') ? '\n(globalThis as any).prepareSky = prepare;' : '') }));
} };
const entry = what === 'sky' ? 'core/sky2/check.ts' : 'tools/map3d/page.ts';
const js = (await build({ entryPoints: [path.join(native, entry)], bundle: true, format: 'esm', target: 'es2024', write: false, logLevel: 'warning', plugins: [named], define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', 'import.meta.glob': 'Object' }, loader: { '.css': 'empty' } })).outputFiles[0].text;

const fonts = fs.readdirSync(path.join(root, 'public'), { recursive: true }).map(String).filter((f) => /\.(woff2|ttf|otf)$/.test(f));
const face = (family, weight, file, style = 'normal') => { const f = fonts.find((x) => path.basename(x).toLowerCase().startsWith(file.toLowerCase())); return f ? `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};src:url(/${f})}` : ''; };
const css = [face('Cinzel', 400, 'Cinzel-Medium-latin'), face('Cinzel', 700, 'Cinzel-Bold-latin'), face('Hack', 400, 'hack-regular'), face('Hack', 700, 'hack-bold'),
  face('Cormorant Garamond', 700, 'CormorantGaramond-SemiBold-latin'), face('Cormorant Garamond', 700, 'CormorantGaramond-SemiBoldItalic-latin', 'italic')].join('');

/** In the page, before all else: every program timed, then the shots one by one. */
const drive = (what, shots, late) => {
  const programs = [];
  const post = (to, v) => fetch(to, { method: 'POST', body: typeof v === 'string' ? v : JSON.stringify(v) });
  for (const k of ['error', 'warn', 'log']) { const was = console[k]; console[k] = (...a) => (was(...a), post('/say', `${k}: ${a.join(' ')}`.slice(0, 1500))); }
  addEventListener('error', (e) => post('/say', `page: ${e.message}`));
  addEventListener('unhandledrejection', (e) => post('/say', `page: ${e.reason?.stack ?? e.reason}`));
  const P = WebGL2RenderingContext.prototype;
  const { linkProgram, compileShader, useProgram } = P;
  const took = new WeakMap(), first = new WeakMap(), had = new Map(); // (The same made again comes from the browser's own store.)
  P.compileShader = function (s) { const t = performance.now(); compileShader.call(this, s); this.getShaderParameter(s, this.COMPILE_STATUS); took.set(s, performance.now() - t); };
  P.linkProgram = function (p) {
    const shaders = this.getAttachedShaders(p), t = performance.now();
    linkProgram.call(this, p);
    const ok = this.getProgramParameter(p, this.LINK_STATUS);
    const e = { name: String(this.named ?? '?'), at: window.shotNow, ok, compile: Math.round(shaders.reduce((n, s) => n + (took.get(s) ?? 0), 0)), link: Math.round(performance.now() - t), draw: null,
      said: [...shaders.map((s) => this.getShaderInfoLog(s)), this.getProgramInfoLog(p)].filter((s) => s?.trim()).join('\n') };
    this.named = null;
    const key = e.name + shaders.map((s) => this.getShaderSource(s)).join();
    if (!had.has(key)) had.set(key, e), programs.push(e), post('/programs', programs);
    first.set(p, had.get(key));
  };
  let now = null;
  P.useProgram = function (p) { now = p && first.get(p); useProgram.call(this, p); };
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const was = P[k];
    P[k] = function (...a) {
      if (!now || now.draw !== null) return was.apply(this, a);
      const e = now, t = performance.now();
      was.apply(this, a);
      this.finish();
      e.draw = Math.round(performance.now() - t);
    };
  }
  if (late) {
    Object.assign(P, { compileShader, linkProgram: function (p) {
      const name = this.named, t = performance.now();
      this.getExtension('KHR_parallel_shader_compile');
      linkProgram.call(this, p), (p.asked = 0);
      p.done = () => p.asked > 1 && post('/say', `${name}: linked ${Math.round(performance.now() - t)} ms later, asked ${p.asked} times`);
    }, linking(p) {
      p.asked++;
      if (!this.getProgramParameter(p, 0x91b1)) return true; // COMPLETION_STATUS_KHR
      return p.done(), false;
    } });
  }
  window.frame = async () => { if (late) prepareSky(() => performance.now(), 4), await new Promise((r) => setTimeout(r, 16)); }; // (A film's pictures are drawn, not kept: `film` in a shot has something drawn as it comes, a land in its parts.)
  addEventListener('load', async () => {
    try {
      if (what === 'sky') console.log(await sky.start(null));
      else { while (!document.title.startsWith('ready')) await new Promise((r) => setTimeout(r, 100)); console.log(window.gpu()); }
    } catch (e) { console.log(`start: ${e.stack}`); }
    for (const { name, ...o } of shots) {
      const t = performance.now();
      window.shotNow = name;
      await post('/say', `(${name})`);
      try {
        let png, r;
        if (what === 'sky') ({ png, ...r } = await sky.shot(o));
        else { r = await window.shot(o); png = (window.picture ?? document.querySelector('canvas').toDataURL('image/png')).slice(22); delete window.picture; }
        await post(`/picture/${name}`, png);
        await post('/say', `${name}: ${Math.round(performance.now() - t)} ms, errors ${JSON.stringify(r.errors ?? r)}`.slice(0, 700));
      } catch (e) { await post('/say', `${name}: FELL ${e.stack}`); }
      await post('/programs', programs);
      if (globalThis.mapGl?.isContextLost()) { await post('/say', `${name}: LOST the card`); break; }
    }
    await post('/done', '');
  });
};
const html = `<!doctype html><style>${css}body{margin:0;background:#000}</style><canvas></canvas><script>(${drive})(${JSON.stringify(what)}, ${JSON.stringify(shots)}, ${late})</script><script type=module src=/page.js></script>`;

let done, watch, where = 'the start', hung = false;
const heard = () => { clearTimeout(watch); if (limit) watch = setTimeout(() => { console.log(`${where}: HUNG, nothing heard for ${limit} s`); hung = true; done(); }, limit * 1000); };
const finished = new Promise((r) => (done = r));
const said = new Set();
const server = http.createServer(async (q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (q.method === 'POST') {
    const all = [];
    for await (const c of q) all.push(c);
    const b = Buffer.concat(all).toString();
    heard();
    if (u === '/say' && /^\(.*\)$/.test(b)) where = b.slice(1, -1);
    else if (u === '/say') said.has(b) || (said.add(b), console.log(b));
    else if (u === '/programs') fs.writeFileSync(path.join(out, 'programs.json'), JSON.stringify(JSON.parse(b), null, 1));
    else if (u.startsWith('/picture/')) fs.writeFileSync(path.join(out, `${path.basename(u)}.png`), Buffer.from(b, 'base64'));
    s.end();
    if (u === '/done') done();
    return;
  }
  if (u === '/') return s.setHeader('content-type', 'text/html'), s.end(html);
  if (u === '/page.js') return s.setHeader('content-type', 'text/javascript'), s.end(js);
  const f = path.join(root, 'public', path.normalize(u));
  if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
  s.end(fs.readFileSync(f));
});
server.requestTimeout = 0;
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const at = `127.0.0.1:${server.address().port}/?loose`;
let end;
if (here) {
  const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'] });
  await (await b.newPage({ viewport: { width: 1800, height: 1200 } })).goto(`http://${at}`);
  end = () => b.close();
} else {
  // (A profile of its own each time: nothing that was built is kept. The guard over the graphics process would take a long building for a hang.)
  const run = (script) => { const r = spawnSync('node', [path.join(import.meta.dirname, 'vm.mjs'), 'run', '-'], { input: script, encoding: 'utf8' }); if (r.status || r.stderr) console.log(r.stdout, r.stderr); };
  const dir = `$env:TEMP\\edge-${server.address().port}`;
  run(`$a = '--headless=new','--no-first-run','--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--disable-gpu-watchdog','--disable-gpu-shader-disk-cache','--window-size=1800,1200',"--user-data-dir=${dir}",'http://${at.replace('127.0.0.1', '10.0.2.2')}'
Start-Process "\${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe" -ArgumentList $a`);
  end = () => run(`Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*edge-${server.address().port}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep 1; Remove-Item -Recurse -Force "${dir}" -ErrorAction SilentlyContinue; exit 0`);
}
heard();
await finished;
clearTimeout(watch);
await end();
server.close();
if (hung && !fs.existsSync(path.join(out, 'programs.json'))) process.exit(2);
const all = JSON.parse(fs.readFileSync(path.join(out, 'programs.json'), 'utf8'));
const sum = (p) => p.compile + p.link + (p.draw ?? 0);
console.log(`${all.length} programs, ${(all.reduce((n, p) => n + p.compile + p.link, 0) / 1000).toFixed(1)} s to build, ${(all.reduce((n, p) => n + (p.draw ?? 0), 0) / 1000).toFixed(1)} s in first draws`);
for (const p of all.toSorted((a, b) => sum(b) - sum(a))) if (!p.ok || p.said || p.compile + p.link > 300) console.log(`${p.ok ? '' : 'FAILS '}${p.name}: ${p.compile} + ${p.link} ms, first draw ${p.draw}${p.said ? `\n   ${p.said.slice(0, 900).replace(/\n/g, '\n   ')}` : ''}`);
process.exit(hung ? 2 : all.some((p) => !p.ok) ? 1 : 0);
