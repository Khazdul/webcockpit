// Stage 97 lead 1 (M38; stage 98: the fixed-box recorder's track-0 lines): smoothness of the balloon's flight from glass-cap's recording (one line per frame the
// compositor rendered, the markers' centroids in device px). Frames are put on the screen's 60 Hz grid by their
// timestamps; a refresh with no frame recorded showed the picture before (a repeat). Per marker, along each
// tracked stretch, the motion is fitted by a local quadratic (±W refreshes), and each refresh's step (along the
// motion) is read against the fit's speed there, where the balloon moves at least MIN px a refresh:
//   still  a refresh where it did not move (step < 0.35 × the expected one): a picture shown twice;
//   double a refresh where it moved about twice (step > 1.65 × expected and at least 1 px more);
//   bad    still + double, % of the refreshes read;
//   cv     the steps' spread (sd / mean of step ÷ expected);
//   lag    the picture's place against the fit, as time (|residual| ÷ speed, ms): p50 / p90 / p99.
// Firefox snaps a translated layer to whole device pixels, so a step of 2.4 px shows as 2 or 3: the bounds above
// leave that alone (MIN 1.5 px keeps 0 out of reach of rounding).
//   node glass-metrics.mjs <glass.txt ...> [--json] [--marker=m|c] [--min=1.5] [--w=12]
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const files = args.filter((a) => !a.startsWith('--'));
const MIN = Number(opt('min', 1.5)), W = Number(opt('w', 12)), MARK = opt('marker', 'm');
const P = 1000 / 60.001;

export function analyse(text, marker = MARK) {
  const rows = text.split('\n').filter((l) => /^\d/.test(l)).map((l) => l.split(' ').map(Number));
  if (rows.length < 30) return null;
  // ready got req track rx ry mx my mw cx cy cw
  const xi = marker === 'c' ? 9 : 6;
  const t0 = rows[0][0] / 1e6;
  const kOf = (r) => Math.round((r[0] / 1e6 - t0) / P);
  // the refreshes the compositor rendered (any track's frame): a refresh between two of them showed the picture before
  const rendered = new Set(rows.map(kOf));
  const late = rows.map((r) => (r[1] - r[0]) / 1e6);
  // per track: its place at each refresh it was seen (timestamps jitter by the render's time, well under half a refresh)
  const tracks = new Map();
  for (const r of rows) {
    // stage 98's recorder: track 0 is a refresh rendered with no balloon read (it counts only in `rendered`)
    if (r[3] === 0) continue;
    const k = kOf(r);
    let m = tracks.get(r[3]);
    if (!m) tracks.set(r[3], (m = new Map()));
    if (!m.has(k)) m.set(k, r[xi + 2] > 0 ? [r[xi], r[xi + 1]] : null);
  }
  // stretches: refreshes from a track's first sighting to its last, a refresh with no frame keeping the last place
  // (a repeat); cut where the marker is lost or jumps
  const segs = [];
  let repeats = 0, refreshes = 0;
  for (const m of tracks.values()) {
    const ks = [...m.keys()].sort((a, b) => a - b);
    let cur = null, last = null;
    for (let k = ks[0]; k <= ks.at(-1); k++) {
      let p, rep = false;
      if (m.has(k)) p = m.get(k);
      else if (rendered.has(k)) p = null; // rendered, but this track had no frame there: unknown
      else { p = last; rep = true; }
      if (!p) { if (cur) segs.push(cur); cur = null; last = null; continue; }
      if (cur && last && Math.hypot(p[0] - last[0], p[1] - last[1]) > 40) { segs.push(cur); cur = null; }
      (cur ??= []).push({ k, x: p[0], y: p[1], rep });
      last = p;
    }
    if (cur) segs.push(cur);
  }
  let n = 0, still = 0, dbl = 0, stillRep = 0, moved = 0;
  const ratios = [], lags = [], speeds = [], paces = [];
  // stage 99: every refresh read, for uneven-99.mjs (k: the refresh on the grid from the first frame; r: step ÷ expected)
  const events = [];
  for (const [si, s] of segs.entries()) {
    if (s.length < 2 * W + 5) continue;
    let lastNew = -1; // the last refresh with a new place of the balloon (pace: the move since it ÷ the fit's move over the refreshes between)
    for (let i = W + 1; i < s.length - W; i++) {
      // local quadratic fit of x(k), y(k) over i±W (least squares, centred)
      const fit = (key) => {
        let S0 = 0, S1 = 0, S2 = 0, S3 = 0, S4 = 0, T0 = 0, T1 = 0, T2 = 0;
        for (let j = i - W; j <= i + W; j++) { const u = j - i, v = s[j][key]; S0++; S1 += u; S2 += u * u; S3 += u ** 3; S4 += u ** 4; T0 += v; T1 += u * v; T2 += u * u * v; }
        // symmetric window: S1 = S3 = 0
        const c = (T2 * S0 - S2 * T0) / (S4 * S0 - S2 * S2), a = (T0 - c * S2) / S0, b = T1 / S2;
        return { a, b, c };
      };
      const fx = fit('x'), fy = fit('y');
      // the expected step from i-1 to i: the fit's displacement over that refresh (at u = -0.5, derivative b - c)
      const ex = fx.b - fx.c, ey = fy.b - fy.c, e = Math.hypot(ex, ey);
      if (e < MIN) continue;
      const ux = ex / e, uy = ey / e;
      const d = (s[i].x - s[i - 1].x) * ux + (s[i].y - s[i - 1].y) * uy;
      n++;
      speeds.push(e);
      const r = d / e;
      ratios.push(r);
      events.push({ k: s[i].k, r, e, rep: s[i].rep, seg: si });
      if (r >= 0.35) {
        moved++;
        if (lastNew >= 0 && i - lastNew <= 6) {
          const g = i - lastNew;
          const dd = (s[i].x - s[lastNew].x) * ux + (s[i].y - s[lastNew].y) * uy;
          paces.push(dd / (e * g));
        }
        lastNew = i;
      }
      if (r < 0.35) { still++; if (s[i].rep) stillRep++; }
      else if (r > 1.65 && d - e >= 1) dbl++;
      const res = (s[i].x - fx.a) * ux + (s[i].y - fy.a) * uy;
      lags.push((Math.abs(res) / e) * P);
    }
  }
  for (const s of segs) for (const p of s) { refreshes++; if (p.rep) repeats++; }
  const tracked = refreshes;
  const mean = ratios.reduce((a, b) => a + b, 0) / (ratios.length || 1);
  const sd = Math.sqrt(ratios.reduce((a, b) => a + (b - mean) ** 2, 0) / (ratios.length || 1));
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * p))] : NaN; };
  const span = (rows.at(-1)[0] - rows[0][0]) / 1e9;
  const pm = paces.reduce((a, b) => a + b, 0) / (paces.length || 1);
  const psd = Math.sqrt(paces.reduce((a, b) => a + (b - pm) ** 2, 0) / (paces.length || 1));
  return {
    frames: rendered.size, secs: span, fps: rendered.size / span,
    tracks: tracks.size, tracked, repeatShare: refreshes ? repeats / refreshes : NaN,
    n, still, stillRep, dbl, bad: n ? (still + dbl) / n : NaN, stillPct: n ? still / n : NaN, dblPct: n ? dbl / n : NaN,
    cv: sd / mean, glassFps: n ? (60.001 * moved) / n : NaN, paceCv: psd / pm, lag50: q(lags, 0.5), lag90: q(lags, 0.9), lag99: q(lags, 0.99), speed50: q(speeds, 0.5),
    capLate50: q(late, 0.5), capLate99: q(late, 0.99),
    t0, P, events,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = [];
  for (const f of files) {
    const r = analyse(fs.readFileSync(f, 'utf8'));
    if (!r) { console.log(`${f}: too short`); continue; }
    const { events: _ev, ...agg } = r;
    out.push({ file: f, ...agg });
    if (!args.includes('--json'))
      console.log(`${f.split('/').pop().replace(/\.glass\.txt$/, '')}\n  ${r.frames} frames ${r.secs.toFixed(1)} s (${r.fps.toFixed(1)}/s), ${r.tracks} tracks, repeats ${(100 * r.repeatShare).toFixed(1)} % of ${r.tracked} tracked refreshes; read ${r.n} (speed p50 ${r.speed50.toFixed(2)} px): bad ${(100 * r.bad).toFixed(2)} % (still ${r.still} [${r.stillRep} on repeats], double ${r.dbl}), cv ${r.cv.toFixed(3)}, new places ${r.glassFps.toFixed(1)}/s, pace cv ${r.paceCv.toFixed(3)}, lag p50/p90/p99 ${r.lag50.toFixed(2)}/${r.lag90.toFixed(2)}/${r.lag99.toFixed(2)} ms; recorder late p50/p99 ${r.capLate50.toFixed(1)}/${r.capLate99.toFixed(1)} ms`);
  }
  if (args.includes('--json')) console.log(JSON.stringify(out));
}
