// Stage 93 review r4 (M7-M10): shared helpers. Independent of r7text.mjs on purpose (r7text is checked against this).
import fs from 'node:fs';
export const S93 = process.env.S93 ?? process.env.HOME + '/.cache/webcockpit-latency/s93/';
export const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const h = (s.length - 1) * p; const lo = Math.floor(h), hi = Math.ceil(h); return s[lo] + (s[hi] - s[lo]) * (h - lo); };
export const f = (x, w = 5, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-').padStart(w);
export const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
const rect = (s, dpr) => { const sc = s.startsWith('s:'); const [x, y, w, h] = s.replace('s:', '').split(',').map(Number); return sc ? [x * dpr, y * dpr, w * dpr, h * dpr] : [x, y, w, h]; };
export const names = (block) => fs.readdirSync(S93 + block).filter((x) => x.endsWith('.json')).map((x) => x.replace('.json', '')).sort();
export const load = (block, name) => JSON.parse(fs.readFileSync(S93 + block + '/' + name + '.json', 'utf8'));
/** The series' text file: per run name (spaces as _) the state line before it, its order, and INVALID/NOTE lines. */
export function states(block) {
  const out = new Map(); let st = null, k = 0, cur = null;
  for (const l of fs.readFileSync(S93 + block + '.txt', 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(l)) st = l.slice(2);
    else if (l.startsWith('## ')) { cur = l.slice(3).trim().replace(/[ /]/g, '_'); out.set(cur, { order: ++k, state: st, time: st?.slice(0, 8), remarks: [], lines: [] }); }
    else if (cur) { out.get(cur).lines.push(l); if (/^# (INVALID|NOTE)/.test(l)) out.get(cur).remarks.push(l); }
  }
  return out;
}
/** Does a commit's damage cover the output pane (40 x 30 buffer px at least)? Terminals: always. */
export function covers(d) {
  if (!d.marks) return () => true;
  const p = d.marks.pane, dpr = p[4] ?? 2;
  return (c) => c[2].some((s) => { const [x, y, w, h] = rect(s, dpr); const ox = Math.min(x + w, (p[0] + p[2]) * dpr) - Math.max(x, p[0] * dpr), oy = Math.min(y + h, (p[1] + p[3]) * dpr) - Math.max(y, p[1] * dpr); return ox >= 40 && oy >= 30; });
}
/** Rule W (review r5, F1): does a commit damage the whole window (a rectangle at 0,0 at least 3000 buffer px wide)? */
export const wholeWindow = (rects, dpr = 2) => rects.some((s) => { const [x, y, w] = rect(s, dpr); return x === 0 && y === 0 && w >= 3000; });
/** Rule W: the first whole-window commit at or after domOut + delta. Returns its time or null. */
export function pickW(s, delta, dpr = 2) { const c = s.cs.find((c) => c[0] >= s.dout + delta && wholeWindow(c[2], dpr)); return c ? c[0] : null; }
/** Per send (the first dropped): marks relative to the send, the main surface's commits [t - send, covers] until the next send. */
export function perSend(d) {
  const br = !!d.marks, cov = covers(d);
  const main = d.all.filter((c) => c[1] === d.main);
  const off = br ? d.marks.msg.length - d.sends.length : 0;
  const out = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 600;
    const msg = br ? d.marks.msg[i + off] - d.midnight - t : 0, dom = br ? d.marks.dom[i + off] - d.midnight - t : 0;
    const dout = br ? (d.marks.domOut?.length ? d.marks.domOut[i + off] - d.midnight - t : dom) : 0;
    const prev = main.filter((c) => c[0] < t && c[0] >= t - 400).map((c) => c[0] - t);
    const cs = main.filter((c) => c[0] >= t - 0.5 && c[0] < until).map((c) => [c[0] - t, cov(c), c[2]]);
    out.push({ i, t, gap: until - t, msg, dom, dout, cs, prev, wait: d.injects?.[i] ? t - d.injects[i][1] : NaN, key: d.enter?.[i] != null ? d.enter[i] - t : NaN });
  }
  return out;
}
/** Rule S(delta): the first output-covering commit at or after domOut + delta (terminal: first commit after the send). Returns [time, index] or null. */
export function pick(s, br, delta) { const k = br ? s.cs.findIndex((c) => c[0] >= s.dout + delta && c[1]) : s.cs.findIndex((c) => c[0] >= 0); return k < 0 ? null : [s.cs[k][0], k]; }
export function summary(d, delta = 1.5) {
  const br = !!d.marks, ps = perSend(d);
  const S2 = [], S2n = [], lag = [], miss = [];
  for (const s of ps) { const p = pick(s, br, delta); if (!p) { miss.push(s.i); continue; } S2.push(p[0]); lag.push(p[0] - s.dout); if (s.cs[p[1] + 1]) S2n.push(s.cs[p[1] + 1][0]); }
  return { ps, S2, S2n, lag, miss, med: q(S2, 0.5), p90: q(S2, 0.9), p25: q(S2, 0.25), p75: q(S2, 0.75), n: S2.length };
}
export function phase(d, ph) {
  const c = d.costs?.[ph]; if (!c) return null; const [a, b] = c, s = (b.t - a.t) / 1000;
  const main = d.all.filter((x) => x[1] === d.main && x[0] >= a.t && x[0] < b.t).map((x) => x[0]);
  const all = d.commits.filter((x) => x >= a.t && x < b.t);
  let busy = 0, upto = a.t; for (const x of main) { const from = Math.max(x, upto), to = Math.min(x + 200, b.t); if (to > from) busy += to - from; upto = Math.max(upto, to); }
  return { s, W: (b.e.package - a.e.package) / s, cpu: (b.cpu - a.cpu) / s * 100, pics: main.length / s, picsAll: all.length / s, n: main.length, within200: busy / (b.t - a.t) * 100 };
}
