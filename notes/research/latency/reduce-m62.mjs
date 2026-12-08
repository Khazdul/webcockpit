// Stage 101 M62: the reduced table of run-m62.sh's blocks (s101/m62/m62-<arm>-r<n>.txt, JSON lines of
// start-still-101.mjs). Per browser and state: A (main) and B (the fix) W and CPU as mean (min–max) n, B − A, r9's
// verdict (DIFFERENT when the ranges do not overlap and |B − A| > 1 W; n = 1 a side: check), and the verify: the
// paints a second (before / after the window, the highest), the page's rAF a second, the sky's mode/clock, the
// sheen's play state when it was seen in a verify, and the machine (battery, lock, profile).
//   node notes/research/latency/reduce-m62.mjs [dir = ~/.cache/webcockpit-latency/s101/m62]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = process.argv[2] ?? path.join(os.homedir(), '.cache/webcockpit-latency/s101/m62');
const runs = [];
for (const f of fs.readdirSync(dir).filter((x) => /^m62-[AB]-r\d\.txt$/.test(x)).sort()) {
  const arm = f.split('-')[1];
  for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) if (l.startsWith('JSON ')) runs.push({ arm, file: f, ...JSON.parse(l.slice(5)) });
}
const stat = (xs) => (xs.length ? { mean: xs.reduce((a, b) => a + b, 0) / xs.length, min: Math.min(...xs), max: Math.max(...xs), n: xs.length } : null);
const fmt = (s) => (s ? `${s.mean.toFixed(2)} (${s.min.toFixed(2)}–${s.max.toFixed(2)}) ${s.n}` : '-');
const sheen = (v) => v.anims.filter((a) => /wc-wordmark/.test(a.target ?? '')).map((a) => a.play).join('+') || '-';
console.log(`# M62 reduced ${new Date().toISOString()}  runs ${runs.length}  from ${dir}`);
for (const browser of [...new Set(runs.map((r) => r.browser))]) {
  const vs = runs.find((r) => r.browser === browser)?.version;
  console.log(`\n## ${browser} (${vs})`);
  console.log('state      A main W              B fix W               B−A     verdict     CPU % A / B     machine');
  for (const state of ['start', 'start-sky']) {
    const a = runs.filter((r) => r.browser === browser && r.state === state && r.arm === 'A');
    const b = runs.filter((r) => r.browser === browser && r.state === state && r.arm === 'B');
    if (!a.length && !b.length) continue;
    const wa = stat(a.map((r) => r.watts)), wb = stat(b.map((r) => r.watts));
    const ca = stat(a.map((r) => r.cpu)), cb = stat(b.map((r) => r.cpu));
    const d = wa && wb ? wb.mean - wa.mean : NaN;
    const verdict = !(wa && wb) ? '-' : wa.n < 2 || wb.n < 2 ? 'check (n=1)' : (wb.max < wa.min || wa.max < wb.min) && Math.abs(d) > 1 ? 'DIFFERENT' : 'same';
    const mach = [...new Set([...a, ...b].map((r) => `${r.machine.bat}/${r.machine.locked}/${r.machine.profile}`))].join(' ');
    console.log(`${state.padEnd(10)} ${fmt(wa).padEnd(21)} ${fmt(wb).padEnd(21)} ${(d >= 0 ? '+' : '') + d.toFixed(2)}   ${verdict.padEnd(11)} ${ca ? ca.mean.toFixed(1) : '-'} / ${cb ? cb.mean.toFixed(1) : '-'}   ${mach}`);
  }
  console.log(' verify (each run: paints/s before→after, raf/s after, sky, sheen seen before/after, window):');
  for (const r of runs.filter((x) => x.browser === browser).sort((x, y) => (x.state + x.arm).localeCompare(y.state + y.arm))) {
    const v0 = r.verify.before, v1 = r.verify.after;
    console.log(`  ${r.state.padEnd(10)} ${r.arm} ${r.file.slice(4, -4).padEnd(5)} ${String(r.watts).padStart(6)} W ${String(r.cpu).padStart(6)} %  paints ${v0.paints}→${v1.paints}/s  raf ${v1.raf}/s  sky ${v1.sky}  sheen ${sheen(v0)}/${sheen(v1)}  ${v1.size}`);
  }
}
