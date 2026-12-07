// Stage 98 goal 3: the 'asap' test's answers, one row per run and a count per kind of run. Reads the series' result
// files (series-93-lib.sh): each run's verify lines (after the warm-up, and at the end) carry
// `data-wc-balloon-clock` ('timer' | 'frames') and, on trial/98, `data-wc-asap-gaps`: a log of every test
// (`A|V:<how>@<ms>: <gaps>`, how = fast | steady | wait | cancel) and of asap-v2's watcher (`A:watch@<ms> …`).
//   node asap-count.mjs <block.txt ...> [--rows]
// A run counts by its clock at the end. 'timer' by the watcher: the first test said vsync and the flight's own
// frames put it right. For `firefox0` (frame_rate 0) 'timer' is right; for `firefox` / `chromium`, 'frames'.
import fs from 'node:fs';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--'));
const rows = [];
for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8');
  for (const part of txt.split('\n## ').slice(1)) {
    const label = part.split('\n')[0];
    const ver = (k) => {
      const m = part.match(new RegExp(`${k}=(\\{.*?\\})(?:\\s{2}|$)`, 'm'));
      if (!m) return null;
      try { return JSON.parse(m[1]); } catch { return null; }
    };
    const v0 = ver('verify'), v1 = ver('verify\\(end\\)');
    const clock = v1?.balClock ?? v0?.balClock ?? null;
    const log = v1?.asapGaps ?? v0?.asapGaps ?? '';
    // stage 96's gap recorder (bench/96-feat e0e37402) wrote `A|V@<ms>` without the how
    const tests = [...log.matchAll(/([AV])(?::(fast|steady|wait|cancel))?@(\d+)/g)].map((m) => `${m[1]}:${m[2] ?? '?'}`);
    const watch = (log.match(/A:watch@(\d+)/) ?? [])[1];
    const client = (label.match(/\b(firefox0|firefox|chromium)\b/) ?? [])[1] ?? '?';
    const words = label.split(' ');
    const arm = words.at(-1);
    const profile = /^(balanced|performance|power-saver)$/.test(words[words.indexOf(client) - 1] ?? '') ? words[words.indexOf(client) - 1] : '';
    rows.push({ file: f, label, client, profile, arm, clock, start: v0?.balClock ?? null, tests, watch: watch ? Number(watch) : null, invalid: /# INVALID/.test(part) });
  }
}
if (args.includes('--rows'))
  for (const r of rows) console.log(`${r.label} | start ${r.start} end ${r.clock} | tests ${r.tests.join(' ') || '–'}${r.watch ? ` | watch @${r.watch} ms` : ''}${r.invalid ? ' | INVALID' : ''}`);
const groups = new Map();
for (const r of rows) {
  const k = `${r.profile ? r.profile + ' ' : ''}${r.client} ${r.arm}`;
  const g = groups.get(k) ?? { runs: 0, timer: 0, frames: 0, none: 0, byWatch: 0, firstV: 0, firstVwait: 0, firstVsteady: 0 };
  g.runs++;
  if (r.clock === 'timer') g.timer++; else if (r.clock === 'frames') g.frames++; else g.none++;
  if (r.watch) g.byWatch++;
  if (r.tests[0]?.startsWith('V')) { g.firstV++; if (r.tests[0] === 'V:wait') g.firstVwait++; if (r.tests[0] === 'V:steady') g.firstVsteady++; }
  groups.set(k, g);
}
console.log('[profile] client arm | runs | timer | frames | none | timer by the watcher | first test vsync (wait / steady)');
for (const [k, g] of groups) console.log(`${k} | ${g.runs} | ${g.timer} | ${g.frames} | ${g.none} | ${g.byWatch} | ${g.firstV} (${g.firstVwait} / ${g.firstVsteady})`);
