// M61 (stage 101 goal 3, ADR 0203): the six endless animations shown alone, main against the change, reduced. The
// blocks are run-m61.sh's (`m61-<arm>-r<n>`, arm main = dist-me101 or feat = dist-fe101), each a file of
// endless-101.mjs's lines; this reads their `JSON {...}` lines.
// Per browser and state, main and feat: package W (mean, min–max, n), the browser's CPU % (mean), the verify facts
// (the endless animations' play state and moves a second, the page's rAF a second, the quiet page's counters; from
// the verify after the measured window, all runs), and the state minus its baseline per side (import, account and
// keycap over `start`, the start page with its sky frozen (?skyFreeze), as theirs is; reel, poster and perf over
// `cockpit`, nothing endless; `start-sky`, the start page with its sky running, over `start`: the sky's cost; `start`
// over `cockpit`: should be near 0). In `start`, `import`, `account` and `keycap` the sky must be `frozen:hidden` and
// draw nothing (c2d 0 a second); `start-sky` must be `run`.
// The verdict, fixed in advance (r9): on W, feat − main is `different` only when the two sides' runs do not overlap
// (feat's max below main's min, or the other way), else `same`; with one run a side (the default Firefox and Chromium
// checks, r1 only) it is only a `check (n=1)`. A state measured locked or on battery is dropped (and named).
// Expected (the checks):
//   main: each CSS loop `running`, its time moving at the browser's rate (frame_rate 0: far above 20 a second;
//     default Firefox and Chromium: about 60); the reel's and #perf's rAF at that rate.
//   feat: each CSS loop `paused` (taken by the quiet page; the poster's by its own) and moving about 20 times a
//     second; the reel's rAF about 20 (at most ~23), #perf's at most 20; the baselines as on main.
//   node notes/research/latency/reduce-m61.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s101, or $M61_ROOT)
import fs from 'node:fs';

const ROOT = (process.env.M61_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s101') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m61.mjs m61-main-r1 m61-feat-r1 m61-feat-r2 m61-main-r2');
  process.exit(2);
}
const BASE = { import: 'start', account: 'start', keycap: 'start', reel: 'cockpit', poster: 'cockpit', perf: 'cockpit', 'start-sky': 'start', start: 'cockpit' };
const ORDER = ['import', 'account', 'keycap', 'reel', 'poster', 'perf', 'start-sky', 'start', 'cockpit'];
const BROWSERS = ['firefox0', 'firefox', 'chromium'];

const runs = [], dropped = [];
for (const b of blocks) {
  const f = `${ROOT}${b}.txt`;
  if (!fs.existsSync(f)) { console.log(`# ${b}: no ${f}`); continue; }
  const arm = b.match(/-(main|feat)-r\d+$/)?.[1] ?? b.match(/(main|feat)/)?.[1] ?? '?';
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.startsWith('JSON ')) continue;
    let r;
    try { r = JSON.parse(line.slice(5)); } catch { continue; }
    r.arm = arm; r.block = b;
    const m = r.machine ?? {};
    if (m.locked !== 'no' || /Discharging/.test(m.bat ?? '')) { dropped.push(`${b} ${r.browser} ${r.state} (locked ${m.locked}, battery ${m.bat})`); continue; }
    runs.push(r);
  }
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const sgn = (x) => (Number.isFinite(x) ? (x >= 0 ? '+' : '') + x.toFixed(2) : '-');
const of = (browser, state, arm) => runs.filter((r) => r.browser === browser && r.state === state && r.arm === arm);
const W = (rs) => rs.map((r) => Number(r.watts));

/** The verify facts of a side's runs: per animation its play states and moves a second (min–max), the rAF a second. */
function facts(rs) {
  if (!rs.length) return '-';
  const an = new Map();
  for (const r of rs) {
    for (const t of String(r.verify?.after?.anims ?? '-').split(' ')) {
      if (t === '-') continue;
      const [name, play, moves] = t.split(':');
      const e = an.get(name) ?? { plays: new Set(), moves: [] };
      e.plays.add(play); e.moves.push(Number(moves));
      an.set(name, e);
    }
  }
  const raf = rs.map((r) => r.verify?.after?.raf).filter(Number.isFinite);
  const q = rs.map((r) => r.verify?.after?.quiet).filter(Boolean);
  const sky = [...new Set(rs.map((r) => r.verify?.after?.sky ?? '-'))].join('/');
  const c2d = rs.map((r) => r.verify?.after?.c2d).filter(Number.isFinite);
  const other = [...new Set(rs.flatMap((r) => String(r.verify?.after?.other ?? '-').split(' ')))].filter((x) => x !== '-').join(' ') || '-';
  const a = [...an].map(([n, e]) => `${n} ${[...e.plays].join('/')} ${Math.min(...e.moves)}–${Math.max(...e.moves)}/s`).join(', ') || 'no endless anims';
  return `${a}; raf ${raf.length ? `${Math.min(...raf)}–${Math.max(...raf)}` : '-'}/s; sky ${sky} c2d ${c2d.length ? `${Math.min(...c2d)}–${Math.max(...c2d)}` : '-'}/s; other running ${other}${q.length ? `; quiet stepped ${q.map((x) => x.stepped).join(',')}` : ''}`;
}

function verdict(m, f) {
  if (!m.length || !f.length) return '-';
  if (m.length < 2 || f.length < 2) return 'check (n=1)';
  return Math.max(...f) < Math.min(...m) || Math.max(...m) < Math.min(...f) ? 'DIFFERENT' : 'same';
}

console.log(`# M61 reduced ${new Date().toISOString()}  blocks ${blocks.join(' ')}  runs ${runs.length}${dropped.length ? `  dropped ${dropped.length}` : ''}`);
for (const d of dropped) console.log(`# DROPPED ${d}`);
const sizes = [...new Set(runs.map((r) => `${r.browser} ${r.size} ${r.version ?? ''}`))];
for (const s of sizes) console.log(`# window ${s}`);
for (const br of BROWSERS) {
  const states = ORDER.filter((s) => runs.some((r) => r.browser === br && r.state === s));
  if (!states.length) continue;
  console.log(`\n## ${br}`);
  console.log(`${'state'.padEnd(8)} ${'main W mean (min–max) n'.padEnd(26)} ${'feat W mean (min–max) n'.padEnd(26)} ${'feat−main'.padEnd(10)} ${'verdict'.padEnd(12)} ${'CPU % main/feat'.padEnd(16)} state − baseline W main / feat`);
  for (const s of states) {
    const m = W(of(br, s, 'main')), f = W(of(br, s, 'feat'));
    const cell = (a) => (a.length ? `${f2(mean(a))} (${f2(Math.min(...a))}–${f2(Math.max(...a))}) ${a.length}` : '-');
    const cpu = (arm) => f1(mean(of(br, s, arm).map((r) => Number(r.cpu))));
    const b = BASE[s];
    const over = (arm) => (b ? sgn(mean(W(of(br, s, arm))) - mean(W(of(br, b, arm)))) : '');
    console.log(`${s.padEnd(8)} ${cell(m).padEnd(26)} ${cell(f).padEnd(26)} ${sgn(mean(f) - mean(m)).padEnd(10)} ${verdict(m, f).padEnd(12)} ${`${cpu('main')} / ${cpu('feat')}`.padEnd(16)} ${b ? `${over('main')} / ${over('feat')} (over ${b})` : ''}`);
  }
  console.log('verify (after the window, all runs):');
  for (const s of states) {
    console.log(`  ${s.padEnd(8)} main: ${facts(of(br, s, 'main'))}`);
    console.log(`  ${''.padEnd(8)} feat: ${facts(of(br, s, 'feat'))}`);
  }
}
