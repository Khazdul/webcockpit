// Stage 99 goal 2: why the 60 Hz timer's balloon is uneven on the glass (notes/research/balloons/uneven-99.md).
// For each run: the glass recording (glass-metrics.mjs: each refresh read as still / double / normal) and the run's
// Wayland log (the client's wl_surface.commit times, client side). The two clocks are tied by the offset of
// CLOCK_REALTIME from CLOCK_MONOTONIC (--offset ms, `python3 -c 'import time; print((time.clock_gettime_ns(0) -
// time.clock_gettime_ns(1)) / 1e6)'`, constant while the machine has not slept), then by the latch shift S: a commit at c
// is shown at the first refresh whose compositor timestamp is at or after c + S, S searched in ±40 ms for the best
// agreement of commits per refresh with the glass (0: still, 1: normal, 2+: double). Then each commit's margin
// (ms from the commit to the latch deadline of the refresh it made) is read in bins of time against the bad refreshes.
// Note: wl_buffer.release is logged when Mesa dispatches it, inside the next swap (always ~0.7 ms before a commit):
// it says nothing about the compositor's timing and is not used.
//   node uneven-99.mjs --offset=MS <run.glass.txt ...>   [--bin=180 refreshes] [--edge=2 ms] [--rows]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { analyse } from './glass-metrics.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const O = Number(opt('offset', NaN)), BIN = Number(opt('bin', 180)), EDGE = Number(opt('edge', 2));
if (!Number.isFinite(O)) { console.error('--offset=MS (realtime - monotonic) is needed'); process.exit(2); }
const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) * p)] : NaN; };
const tot = { edgeBins: [0, 0], midBins: [0, 0] };
for (const g of args.filter((a) => !a.startsWith('--'))) {
  const base = g.replace(/\.glass\.txt$/, '');
  const j = JSON.parse(fs.readFileSync(base + '.json', 'utf8'));
  const log = zlib.gunzipSync(fs.readFileSync(base + '.wayland.log.gz')).toString().split('\n');
  const ms = (l) => { const m = l.match(/^\[(\d+):(\d+):(\d+\.\d+)\]/); return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000 + j.midnight - O : NaN; };
  const commits = [];
  for (const l of log) if (l.includes(`-> wl_surface#${j.main}.commit()`) && l.includes('mesa egl surface')) commits.push(ms(l));
  const a = analyse(fs.readFileSync(g, 'utf8'));
  if (!a) continue;
  const t0 = a.t0, P = a.P, K = Math.round((a.secs * 1000) / P);
  const ev = new Map();
  for (const e of a.events) { const c = e.r < 0.35 ? 'S' : e.r > 1.65 && e.r * e.e - e.e >= 1 ? 'D' : 'N'; const o = ev.get(e.k); if (!o || o === 'N') ev.set(e.k, c); }
  const cin = commits.filter((c) => c > t0 && c < t0 + K * P);
  let best = { s: 0, ok: -1 };
  for (let s = -40; s <= 40; s += 0.25) {
    const n = new Map(); for (const c of cin) { const k = Math.ceil((c + s - t0) / P); n.set(k, (n.get(k) ?? 0) + 1); }
    let ok = 0, all = 0; for (const [k, c] of ev) { const m = n.get(k) ?? 0; all++; if ((c === 'S' && m === 0) || (c === 'N' && m === 1) || (c === 'D' && m >= 2)) ok++; }
    if (ok / all > best.ok) best = { s, ok: ok / all };
  }
  const S = best.s;
  const kOf = (c) => Math.ceil((c + S - t0) / P);
  const margin = (c) => { const x = (c + S - t0) / P; return (Math.ceil(x) - x) * P; };
  const per = new Map(); for (const c of cin) per.set(kOf(c), (per.get(kOf(c)) ?? 0) + 1);
  const byc = { S: [0, 0, 0], N: [0, 0, 0], D: [0, 0, 0] };
  for (const [k, c] of ev) byc[c][Math.min(2, per.get(k) ?? 0)]++;
  const ci = cin.slice(1).map((c, i) => c - cin[i]);
  const name = g.split('/').pop().replace('.glass.txt', '');
  console.log(`${name}\n  bad ${(100 * a.bad).toFixed(1)} % (still ${a.still}, double ${a.dbl}, of ${a.n} read); commits ${(cin.length / a.secs).toFixed(1)}/s; latch shift S ${S} ms, agreement ${(100 * best.ok).toFixed(1)} %`);
  console.log(`  commits latched in still refreshes 0/1/2+: ${byc.S.join('/')}; normal ${byc.N.join('/')}; double ${byc.D.join('/')}; commit interval p10/50/90 ${[0.1, 0.5, 0.9].map((p) => q(ci, p).toFixed(1)).join('/')} ms`);
  const rows = [];
  for (let b = 0; b * BIN < K; b++) {
    const m = cin.filter((c) => kOf(c) >= b * BIN && kOf(c) < (b + 1) * BIN).map(margin);
    const h = new Array(9).fill(0); for (const v of m) h[Math.min(8, Math.floor(v / 2))]++;
    const edge = m.filter((v) => v < EDGE || v > P - EDGE).length / (m.length || 1);
    // the commit cluster: the 2 ms bin with most commits, its centre as margin
    const peak = h.indexOf(Math.max(...h)) * 2 + 1;
    let bad = 0, read = 0; for (const [k, c] of ev) if (k >= b * BIN && k < (b + 1) * BIN) { read++; if (c !== 'N') bad++; }
    if (read >= 30) { const t = edge > 0.25 ? tot.edgeBins : edge < 0.1 ? tot.midBins : null; if (t) { t[0] += bad; t[1] += read; } }
    rows.push(`    ${(b * BIN * P / 1000).toFixed(0).padStart(3)} s  read ${String(read).padStart(3)} bad ${String(bad).padStart(3)}  peak margin ${String(peak).padStart(2)} ms  within ${EDGE} ms of the deadline ${(100 * edge).toFixed(0).padStart(3)} %  | margin 0-2..16: ${h.map((x) => String(x).padStart(3)).join(' ')}`);
  }
  if (args.includes('--rows')) console.log(rows.join('\n'));
}
const pct = (t) => (t[1] ? `${(100 * t[0] / t[1]).toFixed(1)} % of ${t[1]}` : '–');
console.log(`\nall bins with >= 30 refreshes read: commits within ${EDGE} ms of the deadline > 25 %: bad ${pct(tot.edgeBins)}; < 10 %: bad ${pct(tot.midBins)}`);
