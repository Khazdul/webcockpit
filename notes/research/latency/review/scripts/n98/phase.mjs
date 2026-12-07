// n98: per send, rule W (first whole-window commit >= dout + 3.6), and whether another picture of the main surface
// came between the DOM write and that commit ("behind": the text waited for a sky picture under way), or in the
// 3.6 ms before the DOM write ("just before"). Per run: counts, latencies by class, late (> 8 ms) by class,
// the sky's cadence (median gap of non-text commits), and the phase histogram of the nearest sky commit vs dout.
import fs from 'node:fs';
import { perSend, q } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const S = process.env.HOME + '/.cache/webcockpit-latency/s97';
const blocks = (process.env.BLOCKS ?? 'm41-p-r1,m41-p-r2').split(',');
const clients = (process.env.CLIENTS ?? 'firefox0').split(',');
const skies = (process.env.SKIES ?? 'night,cloudy,day,off').split(',');
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const PH = process.env.PH === '1';
for (const c of clients) for (const sky of skies) for (const sc of ['u', 'c']) for (const b of blocks) {
  const f = `${S}/${b}/${b}_r${b.slice(-1)}_${c}_${sc}_${sky}.json`;
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const cls = { clean: [], behind: [], before: [] };
  const late = { clean: 0, behind: 0, before: 0 };
  const gaps = [], phase = [];
  let lateN = 0, all = [];
  for (const s of perSend(d)) {
    const k = s.cs.findIndex((x) => x[0] >= s.dout + 3.6 && x[2] === 'W');
    if (k < 0) continue;
    const W = s.cs[k][0];
    all.push(W);
    const between = s.cs.slice(0, k).filter((x) => x[0] > s.dout);
    const before = [...s.prev.map((p) => [p[0]]), ...s.cs.slice(0, k)].filter((x) => x[0] > s.dout - 3.6 && x[0] <= s.dout);
    const kind = between.length ? 'behind' : before.length ? 'before' : 'clean';
    cls[kind].push(W);
    if (W > 8) { late[kind]++; lateN++; }
    // nearest other commit to dout in [-20, W)
    const others = [...s.prev.map((p) => p[0]), ...s.cs.slice(0, k).map((x) => x[0])].filter((t) => t > s.dout - 20);
    if (others.length) phase.push([others.at(-1) - s.dout, W]);
    const ts = [...s.prev.map((p) => p[0]), ...s.cs.filter((_, j) => j !== k).map((x) => x[0])].sort((a, b) => a - b);
    for (let j = 1; j < ts.length; j++) gaps.push(ts[j] - ts[j - 1]);
  }
  const wx = d.verifyEnd?.trial?.wx?.x95;
  console.log(`${b} ${c} ${sc} ${sky.padEnd(6)} n ${all.length} med ${f1(q(all, .5))} p90 ${f1(q(all, .9))} late>8 ${lateN}` +
    ` | clean ${cls.clean.length} med ${f1(q(cls.clean, .5))} p90 ${f1(q(cls.clean, .9))} late ${late.clean}` +
    ` | behind ${cls.behind.length} med ${f1(q(cls.behind, .5))} late ${late.behind}` +
    ` | before ${cls.before.length} med ${f1(q(cls.before, .5))} late ${late.before}` +
    ` | gap med ${f1(q(gaps, .5))} | ${wx ? JSON.stringify(wx.byRate) + ' ' + wx.path + ' pf ' + wx.pageFrames : ''}`);
  if (PH) { const h = {}; for (const [p, W] of phase) { const bin = Math.floor(p); h[bin] ??= [0, 0]; h[bin][0]++; if (W > 8) h[bin][1]++; } console.log('   phase (other commit - dout, ms): n/late', Object.entries(h).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v[0]}/${v[1]}`).join(' ')); }
}
