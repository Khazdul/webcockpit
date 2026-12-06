// r7 review (stage 96): own helpers, written apart from r6/lib.mjs (same rule definitions, re-implemented).
// Dumps: $R7_ROOT (default ~/.cache/webcockpit-latency/s96/)<block>/<run>.json, the series log <block>.txt beside it.
import fs from 'node:fs';
export const ROOT = process.env.R7_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s96/';

export function quant(xs, p) {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const h = (s.length - 1) * p, lo = Math.floor(h);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (h - lo);
}
export const med = (xs) => quant(xs, 0.5);
export const p90 = (xs) => quant(xs, 0.9);
export const fx = (x, d = 1, w = 5) => (Number.isFinite(x) ? x.toFixed(d) : '-').padStart(w);

export const runs = (block) => fs.readdirSync(ROOT + block).filter((n) => n.endsWith('.json') && n.startsWith(block + '_')).map((n) => n.slice(0, -5)).sort();
export const dump = (block, run) => JSON.parse(fs.readFileSync(`${ROOT}${block}/${run}.json`, 'utf8'));
export function nameOf(run) {
  const [block, round, client, scene, sky, ...st] = run.split('_');
  return { block, round, client, scene, sky, state: st.join('_') };
}

/** Series log per run label: state line before, end line, INVALID lines, verify(end) raw. */
export function seriesLog(block) {
  const m = new Map();
  const p = `${ROOT}${block}.txt`;
  if (!fs.existsSync(p)) return m;
  let pending = null, cur = null;
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(l)) { pending = l; continue; }
    if (l.startsWith('## ')) { cur = { label: l.slice(3).trim(), start: pending, invalid: [], lines: [] }; m.set(cur.label.replace(/ /g, '_'), cur); continue; }
    if (!cur) continue;
    if (l.startsWith('# end ')) cur.end = l;
    else if (l.startsWith('# INVALID')) cur.invalid.push(l);
    else cur.lines.push(l);
  }
  return m;
}
export const field = (line, k) => line?.match(new RegExp(`(?:^| )${k}=(\\S*)`))?.[1];

const rect = (s, dpr) => { const scaled = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return scaled ? v.map((x) => x * dpr) : v; };

/**
 * Per send (the first dropped): the send's time, the message / DOM / output-DOM marks relative to it, and the main
 * surface's commits until the next send: t, pane (covers >= 40 x 30 buffer px of the output pane), whole (damage
 * from 0,0 at least 3000 px wide), area (damage from x 0 at least 3000 wide), the damage rects.
 */
export function replies(d) {
  const dpr = d.marks?.pane?.[4] ?? 2, P = d.marks?.pane;
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const off = d.marks ? d.marks.msg.length - d.sends.length : 0;
  const mark = (a, i, t) => (a && a[i + off] != null ? a[i + off] - d.midnight - t : NaN);
  const res = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], next = d.sends[i + 1] ?? t + 600;
    const dom = mark(d.marks?.dom, i, t);
    const dout = d.marks?.domOut?.length ? mark(d.marks.domOut, i, t) : dom;
    const cs = commits.filter((c) => c[0] >= t - 0.5 && c[0] < next).map((c) => {
      const rs = c[2].map((s) => rect(s, dpr));
      const pane = !P || rs.some(([x, y, w, h]) => Math.min(x + w, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30);
      const whole = rs.some(([x, y, w]) => x === 0 && y === 0 && w >= 3000);
      const area = rs.some(([x, , w]) => x === 0 && w >= 3000);
      return { t: c[0] - t, pane, whole, area, rs };
    });
    const prev = commits.filter((c) => c[0] < t + (Number.isFinite(dout) ? dout : 0)).at(-1);
    res.push({ i, t, gap: next - t, msg: mark(d.marks?.msg, i, t), dom, dout, cs, sincePrev: prev ? t + dout - prev[0] : NaN });
  }
  return res;
}
/** Rules: W first whole-window commit >= dout+delta; S first pane-covering commit >= dout+delta; T first commit >= dom. */
export function rule(r, name, delta = 3.6) {
  if (name === 'W') return r.cs.find((c) => c.t >= r.dout + delta && c.whole);
  if (name === 'S') return r.cs.find((c) => c.t >= r.dout + delta && c.pane);
  if (name === 'T') return r.cs.find((c) => c.t >= r.dom);
  if (name === 'any') return r.cs.find((c) => c.t >= 0);
  return undefined;
}
export const times = (rs, name, delta) => rs.map((r) => rule(r, name, delta)?.t ?? NaN);

/** Watts and CPU over the sends phase. */
export function cost(d) {
  const c = d.costs?.sends; if (!c) return {};
  const [a, b] = c, s = (b.t - a.t) / 1000, e = (k) => (b.e[k] - a.e[k]) / s;
  const W = e('package');
  return { s, W: W > 0 && W < 150 ? W : NaN, cores: e('cores'), cpu: ((b.cpu - a.cpu) / s) * 100 };
}

/** One run's figures. Firefox: W and S3 (3.6); Chromium: S2 (1.5), S3 (3.8), T~. */
export function figures(block, run) {
  const d = dump(block, run), n = nameOf(run), rs = replies(d);
  const o = { run, ...n, mode: d.mode, d, rs, cost: cost(d) };
  if (!d.marks) { o.main = times(rs, 'any'); o.nocommit = rs.filter((r) => !r.cs.length).length; return o; }
  const ff = d.mode === 'firefox';
  o.W = times(rs, 'W', 3.6); o.S3 = times(rs, 'S', ff ? 3.6 : 3.8); o.S2 = times(rs, 'S', 1.5); o.T = times(rs, 'T');
  o.dout = rs.map((r) => r.dout);
  o.nocommit = rs.filter((r) => !r.cs.length).length;
  o.differ = rs.filter((r) => { const a = rule(r, 'S', 3.6), b = rule(r, 'W', 3.6); return a && b && a !== b; }).length;
  o.main = ff ? o.W : o.S3;
  return o;
}
