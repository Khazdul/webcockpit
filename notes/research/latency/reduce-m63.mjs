// Stage 101 M63: the reduced table of run-m63.sh's blocks (s101/m63/m63-<arm>-r<n>.txt, JSON lines of
// sky-clock-101.mjs). Per browser: A (main) and B (the sky's probe) W and CPU as mean (min–max) n, B − A, r9's verdict
// (DIFFERENT when the ranges do not overlap and |B − A| > 1 W; n = 1 a side: check), and per run the verify after the
// window: the sky's clock, its weather and tier, the page's rAF a second, the sky's steps a second and each canvas's
// repaints a second, the frames' spacing (p10 / p50 / p90 ms), MozAfterPaint a second, and the machine.
//   node notes/research/latency/reduce-m63.mjs [dir = ~/.cache/webcockpit-latency/s101/m63]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = process.argv[2] ?? path.join(os.homedir(), '.cache/webcockpit-latency/s101/m63');
const runs = [];
for (const f of fs.readdirSync(dir).filter((x) => /^m63-[AB]-r\d\.txt$/.test(x)).sort()) {
  const arm = f.split('-')[1];
  for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) if (l.startsWith('JSON ')) runs.push({ arm, file: f, ...JSON.parse(l.slice(5)) });
}
const stat = (xs) => (xs.length ? { mean: xs.reduce((a, b) => a + b, 0) / xs.length, min: Math.min(...xs), max: Math.max(...xs), n: xs.length } : null);
const fmt = (s) => (s ? `${s.mean.toFixed(2)} (${s.min.toFixed(2)}–${s.max.toFixed(2)}) ${s.n}` : '-');
console.log(`# M63 reduced ${new Date().toISOString()}  runs ${runs.length}  from ${dir}`);
for (const browser of [...new Set(runs.map((r) => r.browser))]) {
  const vs = runs.find((r) => r.browser === browser)?.version;
  console.log(`\n## ${browser} (${vs})`);
  console.log('state      A main W              B fix W               B−A     verdict     CPU % A / B     machine');
  for (const state of [...new Set(runs.map((r) => r.state))]) {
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
  console.log(' verify after the window (each run: W, CPU, clock, weather/tier, raf/s, sky steps/s, canvases/s, gaps p10/p50/p90 ms, paints/s; before the window: clock):');
  for (const r of runs.filter((x) => x.browser === browser).sort((x, y) => (x.state + x.arm + x.file).localeCompare(y.state + y.arm + y.file))) {
    const v0 = r.verify.before, v1 = r.verify.after, sd = v1.skyData ?? {};
    const cv = Object.entries(v1.cv).filter(([k]) => k !== 'off').map(([k, n]) => `${k} ${n}`).join(' ');
    console.log(`  ${r.arm} ${r.file.slice(4, -4).padEnd(5)} ${String(r.watts).padStart(6)} W ${String(r.cpu).padStart(6)} %  ${v1.sky}  ${sd.skyWeather}/${sd.skyQuality}  raf ${v1.raf}/s  steps ${v1.steps}/s  ${cv}  gaps ${v1.gaps.p10}/${v1.gaps.p50}/${v1.gaps.p90}  paints ${v1.paints}/s  (before: ${v0.sky})  ${v1.size}`);
  }
}
