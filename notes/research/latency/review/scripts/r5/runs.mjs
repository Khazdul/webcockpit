// node runs.mjs <block> [delta] [filter]: every run in time order: state, S(delta) median/p90, n, kinds of picked commit, dout, W, cpu, flags/running, remarks
import { names, load, states, summary, phase, f, kv } from './lib.mjs';
const [block, delta = '1.5', filt = ''] = process.argv.slice(2);
const st = states(block);
const rows = names(block).filter((n) => n.includes(filt)).map((n) => ({ n, s: st.get(n) })).sort((a, b) => (a.s?.order ?? 0) - (b.s?.order ?? 0));
for (const { n, s } of rows) {
  let d; try { d = load(block, n); } catch (e) { console.log(n, 'UNREADABLE'); continue; }
  if (!Array.isArray(d.sends)) { console.log(n, 'not a run'); continue; }
  const cr = d.mode === 'chromium' || /chromium/.test(n);
  const D = Number(delta) > 3 && cr ? 3.8 : Number(delta);
  const r = summary(d, D), p = phase(d);
  const tr = d.verify?.trial;
  const deepS = Number(kv(s?.state, 'deep')), deepE = Number(kv(s?.end, 'deep'));
  console.log(`${String(s?.order).padStart(3)} ${s?.time} ${n.padEnd(46)} ${f(r.med)} /${f(r.p90)} n${String(r.n).padStart(4)} miss ${r.miss.length} ${JSON.stringify(r.kinds)} dout${f(r.dout)} | ${f(p?.W)} W cpu${f(p?.cpu)} pics${f(p?.pics)} | prof=${kv(s?.state, 'profile')} plat=${kv(s?.state, 'platform')} dma=${kv(s?.state, 'dma')} deep+${deepE - deepS} bat=${kv(s?.state, 'bat')} lock=${kv(s?.state, 'locked')} | fl=${JSON.stringify(tr?.flags ?? null)} run=${JSON.stringify(tr?.awake?.running ?? null)} wx=${d.verify?.weather}${tr?.defer ? ' defer=' + JSON.stringify(tr.defer) : ''}${tr?.wx ? ' wxs=' + JSON.stringify(tr.wx) : ''}${tr?.macroRuns != null ? ' macro=' + tr.macroRuns : ''}${d.verifyEnd?.trial?.defer ? ' deferEnd=' + JSON.stringify(d.verifyEnd.trial.defer) : ''}${d.verifyEnd?.trial?.macroRuns != null ? ' macroEnd=' + d.verifyEnd.trial.macroRuns : ''} ${s?.remarks?.length ? '** ' + s.remarks.join('|').slice(0, 200) : ''}`);
}
