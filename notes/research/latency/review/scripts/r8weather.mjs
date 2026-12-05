// Weather runs: the sends split by how fast pictures flowed in the 200 ms before the send
// (sparse: under 20 a second; mid: 20-45; full: 45 and more), and per group the rules
//   S2 (first output-covering commit at or after domOut + 1.5 ms), S3 (the same with + FLOOR ms: no commit of that
//   client carried text sooner after its DOM mark on a still page, in either power profile), S2next (the commit after S2's).
//   node r8weather.mjs m9 'w-on|w-rain' [floor]
import { names, load, states, perSend, pick, q, f } from './r8lib.mjs';
const [block, filt = 'w-on|w-rain', floorArg] = process.argv.slice(2);
const st = states(block);
const pooled = {};
const st3 = (a) => `${f(q(a, .5))} /${f(q(a, .9))}`;
console.log('run'.padEnd(34), 'group   n   dout   S2 med/p90    S3 med/p90   S2next med/p90   S2 lag<floor');
for (const n of names(block).filter((x) => new RegExp(filt).test(x)).sort((a, b) => st.get(a).order - st.get(b).order)) {
  const d = load(block, n), br = !!d.marks, FLOOR = Number(floorArg ?? (d.mode === 'chromium' ? 3.8 : 3.6));
  const g = {};
  for (const s of perSend(d)) {
    const rate = s.prev.filter((x) => x >= -200).length * 5;
    const k = rate < 20 ? 'sparse' : rate < 45 ? 'mid' : 'full';
    const a = pick(s, br, 1.5), b = pick(s, br, FLOOR);
    const o = (g[k] ??= { dout: [], S2: [], S3: [], S2n: [], low: 0 });
    o.dout.push(s.dout);
    if (a) { o.S2.push(a[0]); if (a[0] - s.dout < FLOOR) o.low++; o.S2n.push(s.cs[a[1] + 1]?.[0] ?? NaN); }
    if (b) o.S3.push(b[0]);
  }
  const key = n.replace(/^M\d+_(r\d|idle)_/, '');
  for (const [k, o] of Object.entries(g)) {
    console.log(n.padEnd(34), k.padEnd(6), String(o.S2.length).padStart(3), f(q(o.dout, .5)), '  ', st3(o.S2), '  ', st3(o.S3), '  ', st3(o.S2n), '   ', o.low);
    const P = ((pooled[key] ??= {})[k] ??= { dout: [], S2: [], S3: [], S2n: [], low: 0, runs: 0 });
    P.dout.push(...o.dout); P.S2.push(...o.S2); P.S3.push(...o.S3); P.S2n.push(...o.S2n); P.low += o.low; P.runs++;
  }
}
console.log('\npooled over runs');
for (const [key, gs] of Object.entries(pooled)) for (const [k, o] of Object.entries(gs)) console.log(key.padEnd(26), k.padEnd(6), 'runs', o.runs, 'n', String(o.S2.length).padStart(3), 'dout', f(q(o.dout, .5)), '  S2', st3(o.S2), '  S3', st3(o.S3), '  S2next', st3(o.S2n), '  low', o.low);
