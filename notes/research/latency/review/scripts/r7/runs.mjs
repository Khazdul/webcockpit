// Every run of a block in log order: state line (locked, bat, profile, load, busy), INVALID lines, flags at start and
// end, the weather's path and frames by rate, balloons flown, sends without a commit, main rule median / p90, W, CPU.
//   node runs.mjs <block>
import { runs, figures, seriesLog, field, med, p90, fx } from './lib.mjs';
const [block] = process.argv.slice(2);
const log = seriesLog(block);
const rows = [];
for (const run of runs(block)) {
  const o = figures(block, run), L = log.get(run.replace(/_profile$/, '') ) ?? log.get(run) ?? {};
  const v = o.d.verify?.trial, e = o.d.verifyEnd?.trial;
  const st = L.start ?? '', en = L.end ?? '';
  const wx = e?.wx?.x95;
  rows.push({ order: L.start?.slice(2, 10) ?? '?', line: [
    (L.start?.slice(2, 10) ?? '?'), run.replace(block + '_', '').padEnd(48),
    `lk=${field(st, 'locked')}/${field(en, 'locked')} bat=${field(st, 'bat')}/${field(en, 'bat')} pr=${field(st, 'profile')}/${field(en, 'profile')} plat=${field(st, 'platform')} load=${field(st, 'load')} busy=${field(st, 'busy')}`,
    `inv=${L.invalid?.length ?? '?'}`,
    `flags=${v?.flags === e?.flags ? 'same' : 'DIFF'}:${e?.flags ?? '-'}`,
    `weather=${o.d.verifyEnd?.weather}/${o.d.verifyEnd?.weatherLayers} period=${o.d.verifyEnd?.clock?.period}`,
    wx ? `path=${wx.path} pageFr=${wx.pageFrames}/${e.wx.frames} rate=${JSON.stringify(wx.byRate)}${wx.diff ? ' diff' : ''}` : '',
    e?.bal != null ? `bal=${v?.bal}->${e.bal}` : '', e?.balRaf ? `balRaf=${JSON.stringify(e.balRaf).slice(0, 80)}` : '',
    `noC=${o.nocommit}/${o.rs.length}`, `${fx(med(o.main))}/${fx(p90(o.main))}`, `W=${fx(o.cost.W)} cpu=${fx(o.cost.cpu, 0, 3)}`,
  ].filter(Boolean).join(' ') });
}
for (const r of rows.sort((a, b) => a.order.localeCompare(b.order))) console.log(r.line);
