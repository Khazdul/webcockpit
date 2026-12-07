// n98: each send's cause class. Rule W (first whole-window commit >= dout + 3.6). The sky's local cadence: the
// median gap between the main surface's other commits within 250 ms of the send ("fast" < 25 ms: a shooting
// star or other 30-60 fps spell; "slow" otherwise). "behind": another commit came after the DOM write and before
// the text's. "lateDom": dout > 2.5 ms (the main thread was busy when the reply came).
// Prints per run the late (> 8 ms) sends by class and the slow tenth with each class's late sends set to the
// run's clean median (what removing that cause would give, at most).
import fs from 'node:fs';
import { perSend, q } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const S = process.env.HOME + '/.cache/webcockpit-latency/s97';
const blocks = (process.env.BLOCKS ?? 'm41-p-r1,m41-p-r2').split(',');
const clients = (process.env.CLIENTS ?? 'firefox0').split(',');
const skies = (process.env.SKIES ?? 'night,cloudy,day,off').split(',');
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const V = process.env.V === '1';
for (const c of clients) for (const sky of skies) for (const sc of ['u', 'c']) for (const b of blocks) {
  const f = `${S}/${b}/${b}_r${b.slice(-1)}_${c}_${sc}_${sky}.json`;
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const main = d.all.filter((x) => x[1] === d.main).map((x) => x[0]);
  const rows = [];
  for (const s of perSend(d)) {
    const k = s.cs.findIndex((x) => x[0] >= s.dout + 3.6 && x[2] === 'W');
    if (k < 0) continue;
    const W = s.cs[k][0], tW = s.t + W;
    const near = main.filter((t) => Math.abs(t - s.t) < 250 && Math.abs(t - tW) > 0.01);
    const g = []; for (let j = 1; j < near.length; j++) g.push(near[j] - near[j - 1]);
    const fast = q(g, 0.5) < 25;
    const behind = s.cs.slice(0, k).some((x) => x[0] > s.dout);
    const lateDom = s.dout > 2.5;
    const cls = fast ? 'fast' : lateDom ? 'lateDom' : behind ? 'behind' : 'other';
    const sky = s.cs.slice(0, k).filter((x) => x[0] > s.dout).at(-1);
    rows.push({ i: s.i, W, cls, dout: s.dout, sky: sky ? sky[0] : NaN });
  }
  const all = rows.map((r) => r.W), clean = rows.filter((r) => r.cls === 'other').map((r) => r.W), cm = q(clean, 0.5);
  const late = (k) => rows.filter((r) => r.cls === k && r.W > 8).length, n = (k) => rows.filter((r) => r.cls === k).length;
  const fix = (ks) => q(rows.map((r) => (ks.includes(r.cls) && r.W > 8 ? cm : r.W)), 0.9);
  const after = rows.filter((r) => r.cls === 'behind').map((r) => r.W - r.sky);
  console.log(`${b.slice(4)} ${c} ${sc} ${sky.padEnd(6)} p50 ${f1(q(all, .5))} p90 ${f1(q(all, .9))} late ${rows.filter((r) => r.W > 8).length}` +
    ` | fast ${n('fast')}/${late('fast')} behind ${n('behind')}/${late('behind')} lateDom ${n('lateDom')}/${late('lateDom')} other ${n('other')}/${late('other')}` +
    ` | behind: sky commit-dout med ${f1(q(rows.filter((r) => r.cls === 'behind').map((r) => r.sky - r.dout), .5))} text-sky med ${f1(q(after, .5))}` +
    ` | p90 if no fast ${f1(fix(['fast']))}, no behind ${f1(fix(['behind']))}, neither ${f1(fix(['fast', 'behind']))}, + lateDom ${f1(fix(['fast', 'behind', 'lateDom']))}`);
  if (V) console.log('   late:', rows.filter((r) => r.W > 8).map((r) => `${r.i}:${r.cls}:${f1(r.W)}`).join(' '));
}
