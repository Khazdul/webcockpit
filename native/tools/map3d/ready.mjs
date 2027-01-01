// Where the time goes while a look is made ready.
// node tools/map3d/ready.mjs [land|board|parchment] [profile]: makes it without a graphics card; the time of each part, and
//   a print of all the card would have been given (the same before and after a change that is only to be quicker,
//   and with KEPT=<folder>, twice: what is kept from one start to the next).
// node tools/map3d/ready.mjs <x.cpuprofile> [lines]: a profile (that, or look.mjs with `"profile": true`):
//   what each takes with what it calls, then what each does itself; ms.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [file = 'land', lines = 40] = process.argv.slice(2);
if (!file.endsWith('.cpuprofile')) {
  const { build } = await import('esbuild');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ready-'));
  await build({ entryPoints: [path.join(import.meta.dirname, 'ready-in.ts')], bundle: true, platform: 'node', format: 'esm', target: 'es2024', outfile: `${dir}/in.mjs`, define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', 'import.meta.glob': 'Object' }, loader: { '.css': 'empty' }, logLevel: 'error' });
  const cwd = path.resolve(import.meta.dirname, '../../..');
  spawnSync(process.execPath, [...(lines === 'profile' ? ['--cpu-prof', `--cpu-prof-dir=${dir}`, '--cpu-prof-interval=250'] : []), `${dir}/in.mjs`, file], { cwd, stdio: 'inherit' });
  const made = fs.readdirSync(dir).find((f) => f.endsWith('.cpuprofile'));
  if (made) spawnSync(process.execPath, [import.meta.filename, `${dir}/${made}`, process.argv[4] ?? '40'], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true });
  process.exit();
}
const p = JSON.parse(fs.readFileSync(file, 'utf8'));
const by = new Map(p.nodes.map((n) => [n.id, { ...n, own: 0 }]));
for (const n of by.values()) for (const c of n.children ?? []) by.get(c).up = n;
p.samples.forEach((s, i) => (by.get(s).own += (p.timeDeltas[i] ?? 0) / 1000));
const [all, own] = [new Map(), new Map()];
const name = (n) => `${n.callFrame.functionName || '(nameless)'}:${n.callFrame.lineNumber + 1}`;
const add = (m, k, ms) => m.set(k, (m.get(k) ?? 0) + ms);
for (const n of by.values()) {
  if (!n.own) continue;
  const seen = new Set();
  for (let a = n; a; a = a.up) if (!seen.has(name(a))) (seen.add(name(a)), add(all, name(a), n.own));
  add(own, name(n), n.own);
}
const best = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, +lines);
const [l, r] = [best(all), best(own)];
l.forEach(([k, ms], i) => console.log(`${ms.toFixed(0).padStart(6)}  ${k.padEnd(44)}${(r[i]?.[1] ?? 0).toFixed(0).padStart(6)}  ${r[i]?.[0] ?? ''}`));
