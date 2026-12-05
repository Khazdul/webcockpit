// The map's own picture in the scenes where the map moves (WC_GMCP=1), ms after the send, median / p90:
// a client that damages in parts (Chromium; Firefox before ADR 0190): the first commit after the message whose damage
// covers the map's canvas and is not the text's commit unless it is the only one; Firefox with ADR 0190 (every commit the
// whole window): the commit after the text's (rule S3), when there is one within 100 ms.
import { load, names, perSend, pick, q, f } from './r8lib.mjs';
import { FLOOR, keyOf } from './r8keys.mjs';
for (const block of ['m7', 'm9']) for (const n of names(block)) {
  const key = keyOf(n); if (!key || !/\.map\./.test(key)) continue;
  const d = load(block, n), p = d.marks.pane, dpr = p[4] ?? 2, mr = d.marks.map;
  const text = [], map = [], both = []; let two = 0, tot = 0;
  for (const s of perSend(d)) {
    const a = pick(s, true, FLOOR[d.mode]); if (!a) continue; tot++;
    text.push(a[0]);
    const nx = s.cs[a[1] + 1];
    if (nx && nx[0] < a[0] + 100) { two++; map.push(nx[0]); both.push(nx[0]); } else both.push(a[0]);
  }
  const kinds = {}; for (const s of perSend(d)) for (const c of s.cs.slice(0, 3)) { const k = c[2].join(';'); kinds[k] = (kinds[k] ?? 0) + 1; }
  console.log(n.padEnd(30), key.padEnd(20), 'text', f(q(text, .5)), '/', f(q(text, .9)), '  commit after the text\'s', f(q(map, .5)), '/', f(q(map, .9)), `in ${two} of ${tot}`, '  map rect', JSON.stringify(mr), ' damage kinds', Object.entries(kinds).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} x${v}`).join('  '));
}
