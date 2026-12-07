// M45 (stage 98): the 'asap' test's answers on main's build, one row per run and a count per client. Reads the
// series' result file (run-m45.sh): each run's verify lines (after the warm-up, and at the end) carry
// `data-wc-balloon-clock`, `data-wc-quiet-clock`, the last test's verdict on `data-wc-asap-gaps` (ADR 0197:
// `Xy@t: gaps`, X = A asap, S steady, W wait, H hidden; y = s still, m moving) and window.__wcQuiet's test count.
//   node m45-count.mjs <block.txt ...> [--rows]
import fs from 'node:fs';
const args = process.argv.slice(2);
const rows = [];
for (const f of args.filter((a) => !a.startsWith('--'))) {
  for (const part of fs.readFileSync(f, 'utf8').split('\n## ').slice(1)) {
    const label = part.split('\n')[0];
    const ver = (k) => { const m = part.match(new RegExp(`${k}=(\\{.*?\\})(?:\\s{2}|$)`, 'm')); if (!m) return null; try { return JSON.parse(m[1]); } catch { return null; } };
    const v0 = ver('verify'), v1 = ver('verify\\(end\\)') ?? v0;
    const client = (label.match(/\b(firefox0|firefox|chromium)\b/) ?? [])[1] ?? '?';
    const gaps = v1?.asapGaps ?? '';
    rows.push({ label, client, bal0: v0?.balClock ?? null, bal: v1?.balClock ?? null, quiet: v1?.q?.quietClock ?? null, last: (gaps.match(/^([ASWHC][sm])@(\d+)/) ?? []).slice(1, 3).join('@'), tests: v1?.q?.quiet?.tests ?? null, flown: v1?.trial?.bal ?? null, invalid: /# INVALID/.test(part) });
  }
}
if (args.includes('--rows')) for (const r of rows) console.log(`${r.label} | balloon ${r.bal0} -> ${r.bal} | quiet ${r.quiet} | last test ${r.last || '–'} | quiet tests ${r.tests} | flown ${r.flown}${r.invalid ? ' | INVALID' : ''}`);
const g = new Map();
for (const r of rows) {
  const k = r.client; const x = g.get(k) ?? { runs: 0, bt: 0, bf: 0, bn: 0, qt: 0, qf: 0, qn: 0, agree: 0, inv: 0 };
  x.runs++; r.bal === 'timer' ? x.bt++ : r.bal === 'frames' ? x.bf++ : x.bn++;
  r.quiet === 'timer' ? x.qt++ : r.quiet === 'frames' ? x.qf++ : x.qn++;
  if (r.bal === r.quiet) x.agree++; if (r.invalid) x.inv++;
  g.set(k, x);
}
console.log('client | runs | balloon timer / frames / none | quiet timer / frames / none | balloon = quiet | INVALID');
for (const [k, x] of g) console.log(`${k} | ${x.runs} | ${x.bt} / ${x.bf} / ${x.bn} | ${x.qt} / ${x.qf} / ${x.qn} | ${x.agree} | ${x.inv}`);
