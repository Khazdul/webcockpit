// r6 review (stage 95): own helpers, written apart from r5/lib.mjs and r7text.mjs.
// Dumps: ~/.cache/webcockpit-latency/s95/<block>/<run>.json, the series log <block>.txt beside it.
import fs from 'node:fs';
export const S = process.env.R6_ROOT ?? (process.env.HOME + '/.cache/webcockpit-latency/s95/'); // R6_ROOT: another stage's dumps (stage 96)
export const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const h = (s.length - 1) * p; const lo = Math.floor(h), hi = Math.ceil(h); return s[lo] + (s[hi] - s[lo]) * (h - lo); };
export const f = (x, w = 5, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-').padStart(w);
const box = (s, dpr) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };

export const runNames = (block) => fs.readdirSync(S + block).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, -5));
export const load = (block, name) => JSON.parse(fs.readFileSync(`${S}${block}/${name}.json`, 'utf8'));

/** The series log: per run (key = the "## " line with spaces as _), its start state line, end line, order, raw lines. */
export function log(block) {
  const out = new Map(); let st = null, cur = null, k = 0;
  const p = S + block + '.txt'; if (!fs.existsSync(p)) return out;
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(l)) st = l.slice(2);
    else if (l.startsWith('# end ')) { if (cur) out.get(cur).end = l.slice(6); }
    else if (l.startsWith('## ')) { cur = l.slice(3).trim().replace(/ /g, '_'); out.set(cur, { order: ++k, state: st, lines: [] }); }
    else if (cur) out.get(cur).lines.push(l);
  }
  return out;
}
export const kv = (line, key) => line?.match(new RegExp('(?:^| )' + key + '=(\\S+)'))?.[1];

/** Parse a run name: m26_r1_firefox0_u_quiet_wx-page:auto:2d -> {round, client, scene, sky, state}. */
export function parse(name) {
  const p = name.split('_');
  return { block: p[0], round: p[1], client: p[2], scene: p[3], sky: p[4], state: p.slice(5).join('_') };
}

/**
 * Per send (the first dropped): times after the send of the message mark, DOM marks, and every commit of the main
 * surface until the next send, each with: covers the output pane (>= 40 x 30 buffer px), kind W (damage from 0,0 at
 * least 3000 wide: the whole window) / C (from x 0, at least 3000 wide, not from y 0: the content area) / o.
 */
export function sends(d) {
  const br = !!d.marks, dpr = d.marks?.pane?.[4] ?? 2, p = d.marks?.pane;
  const cov = (c) => !br || c[2].some((s) => { const [x, y, w, h] = box(s, dpr); return Math.min(x + w, (p[0] + p[2]) * dpr) - Math.max(x, p[0] * dpr) >= 40 && Math.min(y + h, (p[1] + p[3]) * dpr) - Math.max(y, p[1] * dpr) >= 30; });
  const kind = (c) => (c[2].some((s) => { const [x, y, w] = box(s, dpr); return x === 0 && y === 0 && w >= 3000; }) ? 'W' : c[2].some((s) => { const [x, , w] = box(s, dpr); return x === 0 && w >= 3000; }) ? 'C' : 'o');
  const main = d.all.filter((c) => String(c[1]) === String(d.main));
  const off = br ? d.marks.msg.length - d.sends.length : 0;
  const rel = (arr, i, t) => (arr && arr[i + off] != null ? arr[i + off] - d.midnight - t : NaN);
  const out = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 600;
    const dout = br ? (d.marks.domOut?.length ? rel(d.marks.domOut, i, t) : rel(d.marks.dom, i, t)) : 0;
    const cs = main.filter((c) => c[0] >= t - 0.5 && c[0] < until).map((c) => ({ t: c[0] - t, cov: cov(c), k: kind(c), abs: c[0] }));
    const before = main.filter((c) => c[0] < t && c[0] >= t - 250).length;
    out.push({ i, t, abs: t, gap: until - t, msg: rel(d.marks?.msg, i, t), dom: rel(d.marks?.dom, i, t), dout, cs, before });
  }
  return out;
}
/** First commit by rule: 'T' terminal (first after send), 'S' first pane-covering commit >= dout + delta, 'W' first whole-window commit >= dout + delta. */
export function pick(s, rule, delta) {
  if (rule === 'T') return s.cs.find((c) => c.t >= 0) ?? null;
  if (rule === 'S') return s.cs.find((c) => c.t >= s.dout + delta && c.cov) ?? null;
  if (rule === 'W') return s.cs.find((c) => c.t >= s.dout + delta && c.k === 'W') ?? null;
  return null;
}
export function stat(a) { return { n: a.filter(Number.isFinite).length, med: q(a, 0.5), p90: q(a, 0.9) }; }
export const ms = (st) => `${f(st.med)} /${f(st.p90)}`;

/** Watts and CPU during the sends (the bench's costs). */
export function phase(d) {
  const c = d.costs?.sends; if (!c) return {};
  const [a, b] = c, s = (b.t - a.t) / 1000, e = (k) => (b.e[k] - a.e[k]) / s;
  const W = e('package');
  return { s, W: W > 0 && W < 100 ? W : NaN, cores: e('cores'), gfx: e('graphics'), cpu: ((b.cpu - a.cpu) / s) * 100 };
}

/** Full per-run summary. Firefox: S2 (1.5), S3 (3.6), W (3.6); Chromium: S2 (1.5), S3 (3.8), and T-like first commit after the send. */
export function summarise(block, name) {
  const d = load(block, name), pn = parse(name), ss = sends(d);
  const ff = d.mode === 'firefox', br = !!d.marks;
  const col = (rule, delta) => ss.map((s) => pick(s, rule, delta)?.t ?? NaN);
  const r = { name, ...pn, mode: d.mode, n: ss.length, ss, d };
  if (!br) { r.T = stat(col('T')); return r; }
  r.S2 = stat(col('S', 1.5)); r.S3 = stat(col('S', ff ? 3.6 : 3.8)); r.W = stat(col('W', 3.6)); r.first = stat(col('T'));
  r.dout = q(ss.map((s) => s.dout), 0.5);
  r.miss = ss.filter((s) => !pick(s, 'S', 1.5)).length;
  r.differ = ss.filter((s) => { const a = pick(s, 'S', 3.6), w = pick(s, 'W', 3.6); return a && w && a !== w; }).length;
  const wx = d.verifyEnd?.trial?.wx; r.wx = wx; r.x95 = wx?.x95;
  r.flagsOk = JSON.stringify(d.verify?.trial?.flags ?? []) === JSON.stringify(d.verifyEnd?.trial?.flags ?? []);
  r.weather = d.verify?.weather; r.layers = d.verify?.weatherLayers;
  return r;
}
