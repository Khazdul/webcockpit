// Stage 93 review (r3-method.md): shared helpers. Reads the s93 dumps, pairs marks with sends, applies rule T and stricter rules.
import fs from 'node:fs';
export const S93 = process.env.S93 ?? process.env.HOME + '/.cache/webcockpit-latency/s93/';
export const q = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const h = (s.length - 1) * p; const lo = Math.floor(h), hi = Math.ceil(h); return s[lo] + (s[hi] - s[lo]) * (h - lo); };
export const f = (x, w = 5) => (Number.isFinite(x) ? x.toFixed(1) : '-').padStart(w);
export const rect = (s, dpr = 2) => { const sc = s.startsWith('s:'); const [x, y, w, h] = s.replace('s:', '').split(',').map(Number); return sc ? [x * dpr, y * dpr, w * dpr, h * dpr] : [x, y, w, h]; };
export const runs = (block) => fs.readdirSync(S93 + block).filter((x) => x.endsWith('.json')).map((x) => x.replace('.json', '')).sort();
export const load = (block, name) => JSON.parse(fs.readFileSync(S93 + block + '/' + name + '.json', 'utf8'));
// name "M5_r1_firefox_um_map-2d" -> { block, round, client, state }
export const parse = (name) => { const [b, r, c, ...rest] = name.split('_'); return { block: b, round: r, client: c, state: rest.join('_') || '-' }; };
/** Per send (the first is dropped, as r5text does): marks relative to the send, and the main surface's commits from the send to the next send. */
export function perSend(d) {
  const br = !!d.marks, ff = d.mode === 'firefox', p = d.marks?.pane;
  const main = d.all.filter((c) => c[1] === d.main);
  const off = br ? d.marks.msg.length - d.sends.length : 0;
  // rule T's test (r5text.mjs): Firefox a whole-window damage; Chromium a damage that starts left of the output pane's right edge.
  const holdsT = (c) => !br || c[2].some((s) => { const [x, y, w] = rect(s, p[4]); return ff ? x === 0 && y === 0 && w >= 3000 : x < (p[0] + p[2]) * p[4] - 20; });
  // strict test: the damage overlaps the output pane's own rectangle by at least 40 x 30 buffer px (the input line below it does not count).
  const holdsS = (c) => !br || c[2].some((s) => { const [x, y, w, h] = rect(s, p[4]); const ox = Math.min(x + w, (p[0] + p[2]) * p[4]) - Math.max(x, p[0] * p[4]), oy = Math.min(y + h, (p[1] + p[3]) * p[4]) - Math.max(y, p[1] * p[4]); return ox >= 40 && oy >= 30; });
  const out = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 600;
    const msg = br ? d.marks.msg[i + off] - d.midnight : t, dom = br ? d.marks.dom[i + off] - d.midnight : t, dout = br && d.marks.domOut?.length ? d.marks.domOut[i + off] - d.midnight : NaN;
    const from = d.enter?.[i] ?? d.injects?.[i]?.[0] ?? t;
    const pre = main.filter((c) => c[0] >= from - 1 && c[0] < t); // commits between the key and the send (cmd scenes)
    const cs = main.filter((c) => c[0] >= t - 0.5 && c[0] < until);
    const csDom = cs.filter((c) => c[0] >= dom);
    const T = csDom.find(holdsT), A = csDom[0];
    const S = br ? cs.find((c) => c[0] >= dout && holdsS(c)) : A; // strict: first commit over the output pane at or after the output pane's own DOM mark
    out.push({ i, t, msg: msg - t, dom: dom - t, dout: dout - t, cs: cs.map((c) => [c[0] - t, c[2], holdsT(c), holdsS(c)]), A: A && A[0] - t, T: T && T[0] - t, S: S && S[0] - t, pre: pre.map((c) => c[0] - t), wait: d.injects?.[i] ? t - d.injects[i][1] : NaN, key: d.enter?.[i] ? d.enter[i] - t : NaN });
  }
  return out;
}
