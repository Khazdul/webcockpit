// Stage 99 M48b (ADR 0199): the start sky on the glass, reduced. Reads glass-cap --sky recordings (glass-sky-99.sh:
// one line per frame the compositor rendered: ready_ns ... changed maxdiff) and tells per run how evenly the box's
// pictures changed: the refreshes between two changed pictures (1, 2, 3, 4+), the share off the run's most common
// spacing ("off"), the changes a second, and the refreshes the recorder saw (a still box gives no frame: the spacing
// is read from the frames' times, on the screen's refresh grid).
// On a 60 Hz screen with frames, the night's stars (bodies ~30 Hz) change every second refresh: spacing 2, off near 0.
// The timer's phase against the scan-out shows as spacings of 1 and 3 around the 2s (ADR 0196's held and skipped
// pictures). Main under frame_rate 0 repaints the layers every ~28 ms of a spinning loop (36 Hz): 1s and 2s mixed.
//   node notes/research/balloons/pacing/glass/sky-glass-99.mjs <dir|file.glass.txt ...>   (dirs: every *.glass.txt)
import fs from 'node:fs';
import path from 'node:path';

const MIN_CHANGED = Number(process.env.MIN_CHANGED ?? 1); // device px that must change for a picture to count as new
const files = process.argv.slice(2).flatMap((a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith('.glass.txt')).map((f) => path.join(a, f)) : [a]));
if (!files.length) { console.error('usage: sky-glass-99.mjs <dir|file.glass.txt ...>'); process.exit(2); }

const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const pct = (x) => (Number.isFinite(x) ? (100 * x).toFixed(1).padStart(5) : '    -');

function read(f) {
  const t = [], ch = [];
  let sky = false;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (line.startsWith('# sky:')) sky = true;
    if (!/^\d/.test(line)) continue;
    const v = line.split(' ');
    t.push(Number(v[0]) / 1e6); // ms
    ch.push(Number(v[6]));
  }
  return { sky, t, ch };
}

function analyse(f) {
  const { sky, t, ch } = read(f);
  if (!sky) return { f, error: 'not a --sky recording' };
  if (t.length < 60) return { f, error: `${t.length} frames` };
  const span = (t[t.length - 1] - t[0]) / 1000;
  // the refresh period: the median spacing of frames one refresh apart (12-22 ms)
  const d = t.slice(1).map((x, i) => x - t[i]).filter((x) => x > 12 && x < 22);
  const P = d.length > 20 ? med(d) : 1000 / 60;
  const ev = [];
  for (let i = 1; i < t.length; i++) if (ch[i] >= MIN_CHANGED) ev.push(Math.round((t[i] - t[0]) / P));
  const sp = ev.slice(1).map((k, i) => k - ev[i]).filter((x) => x > 0);
  const hist = [0, 0, 0, 0];
  for (const s of sp) hist[Math.min(4, s) - 1]++;
  const n = sp.length;
  const mode = hist.indexOf(Math.max(...hist)) + 1;
  const off = n ? (n - hist[mode - 1]) / n : NaN;
  return { f, frames: t.length, fps: t.length / span, P, changes: ev.length / span, n, hist: hist.map((h) => (n ? h / n : NaN)), mode, off, changedMed: med(ch.filter((x) => x > 0)) };
}

/** The arm from the file name: <block>-<k><m|f>_r1_<client>_<state>_1.glass.txt */
const arm = (f) => {
  const b = path.basename(f).match(/-\d([mf])_r\d+_(\w+?)_(day|night)_/);
  return b ? `${b[1] === 'm' ? 'main' : 'feat'} ${b[2]} ${b[3]}` : path.basename(f);
};

const rows = files.map(analyse);
console.log(`# sky glass (MIN_CHANGED ${MIN_CHANGED} px): frames/s seen, refresh ms, new pictures/s, spacing in refreshes 1 / 2 / 3 / 4+ (% of n), mode, off-mode %, changed px median`);
for (const r of rows) {
  if (r.error) { console.log(`${arm(r.f).padEnd(24)} ${r.error} (${r.f})`); continue; }
  console.log(`${arm(r.f).padEnd(24)} ${r.fps.toFixed(1).padStart(5)}/s ${r.P.toFixed(3)} ms ${r.changes.toFixed(1).padStart(5)}/s | ${r.hist.map(pct).join(' ')} (n ${r.n}) | mode ${r.mode} off ${pct(r.off)} % | ${r.changedMed} px`);
}
const by = new Map();
for (const r of rows.filter((x) => !x.error)) (by.get(arm(r.f)) ?? by.set(arm(r.f), []).get(arm(r.f))).push(r);
console.log('\n# per arm (median of runs): new pictures/s, spacing 1 / 2 / 3 / 4+ %, off-mode % (each run)');
for (const [a, g] of [...by].sort()) {
  console.log(`${a.padEnd(24)} ${med(g.map((r) => r.changes)).toFixed(1).padStart(5)}/s | ${[0, 1, 2, 3].map((i) => pct(med(g.map((r) => r.hist[i])))).join(' ')} | off ${pct(med(g.map((r) => r.off)))} % (${g.map((r) => pct(r.off).trim()).join(', ')})`);
}
