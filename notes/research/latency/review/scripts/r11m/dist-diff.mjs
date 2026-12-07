// r11 method review: compare two dists; hashed asset names (assets/NAME-XXXXXXXX.ext) and the build commit normalised.
// Files outside assets/ are compared byte for byte (after the same normalisation for text). Assets with the same stem
// are paired by the smallest normalised difference. usage: node dist-diff.mjs DIST_A DIST_B
import fs from 'node:fs';
import path from 'node:path';
const [A, B] = process.argv.slice(2);
const walk = (d, r = '') => fs.readdirSync(path.join(d, r), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d, path.join(r, e.name)) : [path.join(r, e.name)]);
const HASH = /([\w.-]+?)-[A-Za-z0-9_-]{8}\.(js|css|woff2?|wasm|png|svg)/g;
const norm = (s) => s.replace(/assets\/([\w.-]+?)-[A-Za-z0-9_-]{8}\.(js|css|woff2?|wasm|png|svg)/g, 'assets/$1-H.$2').replace(/(["'`(\/])([\w.-]+?)-[A-Za-z0-9_-]{8}\.(js|css|woff2?|wasm)/g, '$1$2-H.$3').replace(/`[0-9a-f]{8}`/g, '`C`').replace(/"commit": "[0-9a-f]{8}"/, '"commit": "C"');
const text = (f) => /\.(js|css|html|json|txt|md|mjs)$|_headers$/.test(f);
const stem = (f) => f.startsWith('assets/') ? f.replace(/-[A-Za-z0-9_-]{8}(\.\w+)$/, '-H$1') : f;
const group = (d) => { const m = new Map(); for (const f of walk(d)) { const k = stem(f); if (!m.has(k)) m.set(k, []); m.get(k).push(f); } return m; };
const ga = group(A), gb = group(B);
const read = (d, f) => text(f) ? norm(fs.readFileSync(path.join(d, f), 'utf8')) : fs.readFileSync(path.join(d, f)).toString('base64');
const out = { onlyA: [], onlyB: [], same: 0, differ: [] };
for (const k of new Set([...ga.keys(), ...gb.keys()])) {
  const fa = ga.get(k) ?? [], fb = [...(gb.get(k) ?? [])];
  if (fa.length !== fb.length) { (fa.length > fb.length ? out.onlyA : out.onlyB).push(`${k} (${fa.length} vs ${fb.length})`); }
  for (const f of fa) {
    if (!fb.length) break;
    const ca = read(A, f);
    let best = -1, bd = Infinity;
    fb.forEach((g, i) => { const cb = read(B, g); const d = ca === cb ? 0 : Math.abs(ca.length - cb.length) + 1; if (d < bd) { bd = d; best = i; } });
    const g = fb.splice(best, 1)[0];
    if (bd === 0) out.same++; else out.differ.push(`${f} ~ ${g} (${fs.statSync(path.join(A, f)).size} -> ${fs.statSync(path.join(B, g)).size} B)`);
  }
}
console.log(JSON.stringify(out, null, 1));
