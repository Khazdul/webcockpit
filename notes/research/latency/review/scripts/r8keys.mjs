// Every run of M7-M10 under the report's key scheme, recomputed from the dumps.
//   node r8keys.mjs [--json out.json]
// Per run: rule S2 (first output-covering commit at or after domOut + 1.5 ms; a terminal: first commit after the send)
// and rule S3 (the same with the floor at the shortest lag any text commit had on that client's still page in M10:
// Firefox 3.6 ms, Chromium 3.8 ms). Per key: [lowest run, highest run] of median and p90, the runs, the series.
// Firefox runs also carry rule W (review r5, F1: the first whole-window commit at or after domOut + 3.6 ms) as RW,
// with noW = the sends that had no such commit.
import fs from 'node:fs';
import { names, load, states, perSend, pick, pickW, phase, q, f, r1 } from './r8lib.mjs';
export const FLOOR = { firefox: 3.6, firefox0: 3.6, chromium: 3.8 };
const C = { firefox: 'ff', firefox0: 'ffs', chromium: 'cr', kitty: 'tt', mudlet: 'mudlet' };
/** run name -> key (null: not a report row). */
export function keyOf(n) {
  let m;
  if ((m = n.match(/^M7_r\d_(firefox0?|chromium)_(ut|um|ct|bu)_(base|built)$/))) { const [, c, s, b] = m; const st = b === 'base' ? 'before' : s === 'bu' ? 'blink' : 'off'; return `${C[c]}.${st}.${s === 'um' ? 'map' : 'text'}.${s === 'ct' ? 'cmd' : 'own'}`; }
  if (/^M7_r\d_kitty_ut$/.test(n)) return 'tt.direct.text.own';
  if ((m = n.match(/^M8_r\d_(kitty|mudlet)_(u|c)_(direct|mmapper)(_rooms)?$/))) return `${C[m[1]]}.${m[3] === 'direct' ? 'direct' : 'mm'}.${m[4] ? 'room' : 'text'}.${m[2] === 'u' ? 'own' : 'cmd'}`;
  if ((m = n.match(/^M8_r\d_(firefox0?)_(u|c)$/))) return `${C[m[1]]}.before.text.${m[2] === 'u' ? 'own' : 'cmd'}`;
  if ((m = n.match(/^M9_r\d_kitty_(u|c)_(direct|mmapper)(_rooms)?$/))) return `tt.${m[2] === 'direct' ? 'direct' : 'mm'}.${m[3] ? 'room' : 'text'}.${m[1] === 'u' ? 'own' : 'cmd'}`;
  if ((m = n.match(/^M9_r\d_(firefox0?|chromium)_(u|c)_(text|map)_(w-on|w-off|w-rain|blink|nomap|stones)$/))) { const st = { 'w-on': 'clear', 'w-off': 'off', 'w-rain': 'rain' }[m[4]] ?? m[4]; return `${C[m[1]]}.${st}.${m[3]}.${m[2] === 'u' ? 'own' : 'cmd'}`; }
  if ((m = n.match(/^M10_s\d_(balanced|performance)_(firefox0?|chromium)_(u|c)_text$/))) return `${C[m[2]]}.${m[1] === 'balanced' ? 'bal' : 'perf'}.text.${m[3] === 'u' ? 'own' : 'cmd'}`;
  if ((m = n.match(/^M10_s\d_(balanced|performance)_kitty_(u|c)$/))) return `tt.${m[1] === 'balanced' ? 'bal' : 'perf'}.text.${m[2] === 'u' ? 'own' : 'cmd'}`;
  return null;
}
export function runsByKey() {
  const by = new Map();
  for (const block of ['m7', 'm8', 'm9', 'm10']) {
    const st = states(block);
    for (const n of names(block)) {
      const key = keyOf(n); if (!key) continue;
      const d = load(block, n), br = !!d.marks, ps = perSend(d), fl = FLOOR[d.mode] ?? 0;
      const S2 = [], S3 = [], RW = [], kw = []; let low = 0, noW = 0; const ffx = br && /^firefox/.test(d.mode), dpr = d.marks?.pane?.[4] ?? 2;
      for (const s of ps) { const a = pick(s, br, 1.5), b = pick(s, br, fl); if (a) { S2.push(a[0]); if (br && a[0] - s.dout < fl) low++; } if (b) S3.push(b[0]); if (ffx) { const w = pickW(s, fl, dpr); if (w != null) RW.push(w); else noW++; } if (Number.isFinite(s.key) && Number.isFinite(s.wait)) kw.push(-s.key - s.wait); }
      if (!S2.length) { (by.get(key) ?? by.set(key, []).get(key)).push({ n, block, lost: true }); continue; }
      const ph = phase(d, 'sends');
      (by.get(key) ?? by.set(key, []).get(key)).push({ n, block, order: st.get(n)?.order, time: st.get(n)?.time, S2: [q(S2, .5), q(S2, .9)], S3: [q(S3, .5), q(S3, .9)], ...(ffx ? { RW: [q(RW, .5), q(RW, .9)], noW } : {}), q: [q(S2, .25), q(S2, .75)], low, W: ph.W, pics: ph.pics, kw: q(kw, .5), bat: /bat=(\S+( charging)?)/.exec(st.get(n)?.state ?? '')?.[1] });
    }
  }
  return by;
}
const rng = (a) => [Math.min(...a), Math.max(...a)];
if (import.meta.url === `file://${process.argv[1]}`) {
  const by = runsByKey(), out = {};
  const jsonOut = process.argv.indexOf('--json') > 0 ? process.argv[process.argv.indexOf('--json') + 1] : null;
  console.log('key'.padEnd(24), 'runs  S2 typ [lo, hi]   p90 [lo, hi]     S3 typ [lo, hi]   p90 [lo, hi]   per run S2 median (series)');
  for (const key of [...by.keys()].sort()) {
    const rs = by.get(key).filter((r) => !r.lost), lost = by.get(key).length - rs.length;
    const a = rng(rs.map((r) => r.S2[0])), b = rng(rs.map((r) => r.S2[1])), c = rng(rs.map((r) => r.S3[0])), e = rng(rs.map((r) => r.S3[1]));
    console.log(key.padEnd(24), String(rs.length).padStart(2), '  ', f(a[0]), f(a[1]), '  ', f(b[0]), f(b[1]), '    ', f(c[0]), f(c[1]), '  ', f(e[0]), f(e[1]), '  ', rs.map((r) => `${r.S2[0].toFixed(1)}${r.low ? `(${r.low} low)` : ''}:${r.block}`).join(' '), lost ? ` LOST ${lost}` : '', '  W', rng(rs.map((r) => r.W)).map((x) => x.toFixed(1)).join('-'), rs[0].kw === rs[0].kw ? ' key->wire ' + rs.map((r) => f(r.kw, 4)).join(' ') : '');
    out[key] = { S2: { typ: a.map(r1), p90: b.map(r1) }, S3: { typ: c.map(r1), p90: e.map(r1) }, runs: rs.length, series: [...new Set(rs.map((r) => r.block.toUpperCase()))].join('+'), perRun: rs.map((r) => ({ run: r.n, S2: r.S2.map(r1), S3: r.S3.map(r1), packageW: r1(r.W), picturesPerS: r1(r.pics) })) };
  }
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
}
