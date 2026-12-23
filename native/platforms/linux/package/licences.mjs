// The licences of what is built into the program: node licences.mjs <out.txt> [Rust's name of the system]. The rest (fonts, map,
// tokens, what the web client uses) is in THIRD_PARTY_NOTICES.md, which goes along.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../../../..');
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', process.argv[3] ?? 'x86_64-unknown-linux-gnu', '--manifest-path', path.join(root, 'native/app/Cargo.toml')], { encoding: 'utf8', maxBuffer: 1 << 28 }));
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const used = new Set();
// (Not what only builds or tests.)
const walk = (id) => {
  if (used.has(id)) return;
  used.add(id);
  for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) walk(d.pkg);
};
walk(meta.resolve.root);
const all = meta.packages.filter((p) => used.has(p.id) && p.source).map((p) => ({ name: `${p.name} ${p.version}`, says: p.license ?? 'see its text', dir: path.dirname(p.manifest_path) }));
for (const n of ['fake-indexeddb', 'wasmoon']) {
  const dir = path.join(root, 'node_modules', n);
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  all.push({ name: `${n} ${p.version}`, says: p.license, dir });
}
const texts = new Map();
const none = [];
for (const p of all) {
  const files = fs.readdirSync(p.dir).filter((f) => /^(licen[cs]e|copying|notice|copyright)/i.test(f) && fs.statSync(path.join(p.dir, f)).isFile());
  if (!files.length) none.push(`${p.name}: ${p.says}`);
  for (const f of files) {
    const t = fs.readFileSync(path.join(p.dir, f), 'utf8').trim();
    texts.set(t, [...(texts.get(t) ?? []), `${p.name} (${p.says})`]);
  }
}
// (The crate leaves out V8's own. `gh api repos/v8/v8/contents/LICENSE`.)
texts.set(fs.readFileSync(path.join(import.meta.dirname, 'licence-v8.txt'), 'utf8').trim(), ['V8 (BSD-3-Clause)']);
const line = '-'.repeat(78);
fs.writeFileSync(process.argv[2], ['Libraries built into MUME Cockpit, and their licences.', `Without a text of their own:\n${none.sort().join('\n')}`, ...[...texts].map(([t, who]) => `${[...new Set(who)].sort().join('\n')}\n\n${t}`)].join(`\n\n${line}\n\n`) + '\n');
console.log(`${all.length} libraries, ${texts.size} texts, ${none.length} without one`);
