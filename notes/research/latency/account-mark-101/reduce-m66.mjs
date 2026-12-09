#!/usr/bin/env node
// Stage 101 M66 (a copy of reduce-m65.mjs, the M66 folder): the reduced table from s101/m66/m66-<arm>-r<n>.txt (account-mark-101.mjs's JSON lines).
// Per browser and state: main (A) and feat (B) mean W (min–max) n, CPU, feat − main, and r9's verdict (different
// when the ranges do not overlap and |d| > 0.3 W; check with n = 1); then the mark's own cost (dialog − nomark).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const DIR = process.argv[2] ?? path.join(os.homedir(), '.cache/webcockpit-latency/s101/m66');
const runs = [];
for (const f of fs.readdirSync(DIR).filter((f) => /^m6[56]-[AB]-r\d\.txt$/.test(f)).sort()) {
  const arm = f[4];
  for (const l of fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')) if (l.startsWith('JSON ')) runs.push({ arm, f, ...JSON.parse(l.slice(5)) });
}
const g = new Map();
for (const r of runs) { const k = `${r.browser}|${r.state}|${r.arm}`; (g.get(k) ?? g.set(k, []).get(k)).push(r); }
const st = (a, f) => { const v = a.map(f); return { m: v.reduce((x, y) => x + y, 0) / v.length, lo: Math.min(...v), hi: Math.max(...v), n: v.length }; };
const fmt = (s) => s ? `${s.m.toFixed(2)} (${s.lo.toFixed(2)}–${s.hi.toFixed(2)}) ${s.n}` : '-';
const out = [`# M66 reduced ${new Date().toISOString()}  runs ${runs.length}  from ${DIR}`];
for (const b of ['sys0', 'sys', 'chromium']) {
  out.push('', `## ${b}`, 'state          main W (min–max) n         feat W (min–max) n         feat−main  verdict      CPU % main/feat  paints/s main/feat  blur under veil main/feat');
  const mean = {};
  for (const s of ['dialog', 'dialog-nomark']) {
    const A = g.get(`${b}|${s}|A`), B = g.get(`${b}|${s}|B`);
    if (!A && !B) continue;
    const a = A && st(A, (r) => r.watts), bb = B && st(B, (r) => r.watts);
    mean[s] = { a, b: bb };
    const d = a && bb ? bb.m - a.m : NaN;
    const verdict = !(a && bb) ? '-' : a.n < 2 || bb.n < 2 ? 'check (n=1)' : (bb.hi < a.lo || bb.lo > a.hi) && Math.abs(d) > 0.3 ? 'DIFFERENT' : 'same';
    const c = (X) => X ? st(X, (r) => r.cpu).m.toFixed(1) : '-';
    const p = (X) => X ? X.map((r) => r.verify.after.paints).join(',') : '-';
    const bl = (X) => X ? X.map((r) => r.verify.after.blurUnder).join(',') : '-';
    out.push(`${s.padEnd(14)} ${fmt(a).padEnd(26)} ${fmt(bb).padEnd(26)} ${Number.isFinite(d) ? (d > 0 ? '+' : '') + d.toFixed(2) : '-'}`.padEnd(82) + ` ${verdict.padEnd(12)} ${c(A)} / ${c(B)}`.padEnd(30) + ` ${p(A)} / ${p(B)}`.padEnd(20) + ` ${bl(A)} / ${bl(B)}`);
  }
  if (mean.dialog && mean['dialog-nomark']) {
    const own = (k) => mean.dialog[k] && mean['dialog-nomark'][k] ? (mean.dialog[k].m - mean['dialog-nomark'][k].m).toFixed(2) : '-';
    out.push(`the mark's own cost (dialog − nomark): main +${own('a')} W, feat +${own('b')} W`);
  }
}
out.push('', 'verify (after each window):');
for (const r of runs) out.push(`  ${r.arm} ${r.browser.padEnd(8)} ${r.state.padEnd(13)} ${r.watts} W cpu ${r.cpu} %  paints ${r.verify.after.paints}/s  mark ${r.verify.after.mark} ${r.verify.after.anims.join(',')}  quiet ${r.verify.after.quiet ? r.verify.after.quiet.stepped : '-'}  blur ${r.verify.after.blur}/${r.verify.after.blurUnder}  dialog ${r.verify.after.dialog}  sky ${r.verify.after.sky}  ${r.verify.after.size}  ${r.machine.bat} ${r.machine.locked} ${r.machine.profile}  ${r.version}`);
console.log(out.join('\n'));
