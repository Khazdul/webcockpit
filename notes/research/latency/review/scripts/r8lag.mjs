// Histogram (1 ms bins, 0-24) of the lag from the output pane's DOM mark to each output-covering commit of the main surface
// that follows it within 40 ms, for sends in a given flow group (all|sparse|mid|full), pooled over the runs that match.
// Also: where the DOM mark falls between the commit before it and the commit after it (phase), for the full group.
//   node r8lag.mjs m9 'firefox_u_text_w-on' full
import { names, load, perSend, f, q } from './r8lib.mjs';
const [block, filt, group = 'all'] = process.argv.slice(2);
const first = Array(25).fill(0), second = Array(25).fill(0), msgPhase = Array(18).fill(0); let n = 0; const douts = [], period = [];
for (const name of names(block).filter((x) => new RegExp(filt).test(x))) {
  const d = load(block, name);
  for (const s of perSend(d)) {
    const rate = s.prev.filter((x) => x >= -200).length * 5; const k = rate < 20 ? 'sparse' : rate < 45 ? 'mid' : 'full';
    if (group !== 'all' && k !== group) continue;
    n++; douts.push(s.dout);
    const after = s.cs.filter((c) => c[1] && c[0] >= s.dout - 1).map((c) => c[0] - s.dout);
    if (after[0] !== undefined) first[Math.max(0, Math.min(24, Math.floor(after[0] + 1)))]++;
    if (after[1] !== undefined) second[Math.max(0, Math.min(24, Math.floor(after[1] + 1)))]++;
    const all = [...s.prev, ...s.cs.map((c) => c[0])].sort((a, b) => a - b); const before = all.filter((x) => x < s.msg).pop();
    if (before !== undefined) msgPhase[Math.min(17, Math.floor(s.msg - before))]++;
    if (after[1] !== undefined) period.push(after[1] - after[0]);
  }
}
console.log(`${filt} [${group}] sends ${n}, domOut median ${f(q(douts, .5))}; bins are ms from domOut - 1 (bin 0 = -1..0, bin 1 = 0..1, ...; last = 23 and more)`);
console.log(' 1st commit after domOut-1:', first.join(' '));
console.log(' 2nd                      :', second.join(' '));
console.log(' 2nd - 1st median', f(q(period, .5)), ' message after the commit before it, ms bins 0..17+:', msgPhase.join(' '));
