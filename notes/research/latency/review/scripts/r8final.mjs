// The numbers the report may print (review r4): writes ../r4-numbers.json and prints the tables of r4-method.md.
//   node r8final.mjs
//   node r8final.mjs --r5   writes ../r5-numbers.json instead: the same, but the Firefox rows with the weather on (ff.* and ffs.*
//                           with clear or rain) by rule W, the first whole-window commit at or after the DOM mark + 3.6 ms
//                           (review r5, F1; stage 94, M19). Their S3 figures are kept beside, as S2 is. Every other row is r4's.
// m:        key -> { typ: [lowest run, highest run], p90: [...], runs, series, rule } (ms after the reply arrived)
//           browsers: rule S3 (first commit covering the output pane at or after the output pane's DOM mark + 3.6 ms,
//           Chromium 3.8 ms; equal to rule S2 on every still page); terminals: the first commit after the send.
// weather:  the weather keys again, split by how fast pictures flowed in the 200 ms before the reply.
// compare:  the pairs the report wants, with the gap between the runs' extremes and a verdict.
// facts:    spreads, power, pictures per second at rest, the map's own picture, the power profile's gain, MMapper's cost.
import fs from 'node:fs';
import path from 'node:path';
import { names, load, perSend, q, r1, f } from './r8lib.mjs';
import { runsByKey } from './r8keys.mjs';
import { regimes } from './r8regime.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const rng = (a) => [r1(Math.min(...a)), r1(Math.max(...a))];
const R5 = process.argv.includes('--r5'), wxFirefox = (key) => R5 && /^ffs?\.(clear|rain)\./.test(key);
const RULE_W = 'rule W (review r5, F1; stage 94, M19): with the weather\'s canvases on the page, Firefox\'s first commit over the output pane after the DOM mark is the canvases\' early composite and does not hold the text; the text is in the first whole-window commit. r4 gave this row by rule S3 (kept here as S3).';
const by = runsByKey(), m = {};
for (const key of [...by.keys()].sort()) {
  const rs = by.get(key).filter((r) => !r.lost), br = !/^(tt|mudlet)\./.test(key), wx = wxFirefox(key), w = wx ? 'RW' : br ? 'S3' : 'S2';
  m[key] = { typ: rng(rs.map((r) => r[w][0])), p90: rng(rs.map((r) => r[w][1])), runs: rs.length, series: [...new Set(rs.map((r) => r.block.toUpperCase()))].join('+'), rule: wx ? 'W' : br ? 'S3' : 'first commit', perRun: rs.map((r) => r1(r[w][0])), packageW: rng(rs.map((r) => r.W)) };
  if (br) m[key].S2 = { typ: rng(rs.map((r) => r.S2[0])), p90: rng(rs.map((r) => r.S2[1])) };
  if (wx) { m[key].S3 = { typ: rng(rs.map((r) => r.S3[0])), p90: rng(rs.map((r) => r.S3[1])) }; m[key].noW = rs.reduce((p, r) => p + r.noW, 0); m[key].ruleNote = RULE_W; }
  if (by.get(key).length > rs.length) m[key].lost = by.get(key).length - rs.length;
  if (/\.(clear|rain)\./.test(key)) m[key].note = 'mixed: the sky was quiet for a part of each run and moving for the rest; see weather';
}
// The same state measured in several series under other keys: the balanced rows of M10 are the off / direct rows.
const merge = (to, from) => { const a = m[to], b = m[from]; a.typ = rng([...a.typ, ...b.typ]); a.p90 = rng([...a.p90, ...b.p90]); a.runs += b.runs; a.series += '+M10'; a.perRun.push(...b.perRun); a.packageW = rng([...a.packageW, ...b.packageW]); if (a.S2) { a.S2.typ = rng([...a.S2.typ, ...b.S2.typ]); a.S2.p90 = rng([...a.S2.p90, ...b.S2.p90]); } };
for (const [to, from] of [['ff.off.text.own', 'ff.bal.text.own'], ['ff.off.text.cmd', 'ff.bal.text.cmd'], ['ffs.off.text.cmd', 'ffs.bal.text.cmd'], ['cr.off.text.own', 'cr.bal.text.own'], ['cr.off.text.cmd', 'cr.bal.text.cmd'], ['tt.direct.text.own', 'tt.bal.text.own'], ['tt.direct.text.cmd', 'tt.bal.text.cmd']]) merge(to, from);

const weather = regimes(false, R5);
if (R5) for (const v of Object.values(weather)) if (v.rule === 'W') v.ruleNote = RULE_W;

// Comparisons: a against b, gap between the runs' extremes; verdict by the draft's rule with spread s.
const S = { own: 1.2, room: 1.4, cmd: 2, same: 0.5, map: 1.0 };
const cmp = (a, b, s, note) => { const A = m[a], B = m[b]; const lo = r1(A.typ[0] - B.typ[1]), hi = r1(A.typ[1] - B.typ[0]); const mean = (x) => x.reduce((p, c) => p + c, 0) / x.length; const v = lo > s ? 'behind' : hi < -s ? 'ahead' : hi > s ? 'maybe-behind' : lo < -s ? 'maybe-ahead' : 'level'; return { a, b, gap: [lo, hi], meanGap: r1(mean(A.perRun) - mean(B.perRun)), p90Gap: [r1(A.p90[0] - B.p90[1]), r1(A.p90[1] - B.p90[0])], s, verdict: v, ...(note ? { note } : {}) }; };
const compare = [];
for (const t of ['tt', 'mudlet']) for (const c of ['ff', 'ffs', 'cr']) {
  compare.push(cmp(`${c}.off.text.own`, `${t}.mm.text.own`, S.own), cmp(`${c}.clear.text.own`, `${t}.mm.text.own`, S.own, 'weather on: mixed sky'));
  compare.push(cmp(`${c}.off.map.own`, `${t}.mm.room.own`, S.room), cmp(`${c}.clear.map.own`, `${t}.mm.room.own`, S.room, 'weather on: mixed sky'));
  compare.push(cmp(`${c}.off.text.cmd`, `${t}.mm.text.cmd`, S.cmd), cmp(`${c}.clear.text.cmd`, `${t}.mm.text.cmd`, S.cmd, 'weather on: mixed sky'));
  compare.push(cmp(`${c}.off.text.cmd`, `${t}.mm.room.cmd`, S.cmd, 'the browser scene is text only, the terminal scene a room: not the same scene'));
  if (c === 'ff') compare.push(cmp('ff.off.map.cmd', `${t}.mm.room.cmd`, S.cmd));
  compare.push(cmp(`${c}.off.text.own`, `${t}.direct.text.own`, S.own));
}
for (const [a, b, s] of [['tt.mm.text.own', 'tt.direct.text.own', S.own], ['tt.mm.text.cmd', 'tt.direct.text.cmd', S.own], ['tt.mm.room.own', 'tt.direct.room.own', S.own], ['tt.mm.room.cmd', 'tt.direct.room.cmd', S.own], ['mudlet.mm.text.own', 'mudlet.direct.text.own', S.own], ['mudlet.mm.text.cmd', 'mudlet.direct.text.cmd', S.own], ['mudlet.mm.room.own', 'mudlet.direct.room.own', S.own], ['mudlet.mm.room.cmd', 'mudlet.direct.room.cmd', S.own],
  ['ff.perf.text.own', 'tt.perf.text.own', S.own], ['ffs.perf.text.cmd', 'tt.perf.text.cmd', S.own], ['cr.perf.text.own', 'tt.perf.text.own', S.own], ['ff.perf.text.cmd', 'tt.perf.text.cmd', S.cmd], ['cr.perf.text.cmd', 'tt.perf.text.cmd', S.cmd],
  ['ff.perf.text.own', 'ff.bal.text.own', S.same], ['ff.perf.text.cmd', 'ff.bal.text.cmd', S.cmd], ['ffs.perf.text.cmd', 'ffs.bal.text.cmd', S.cmd], ['cr.perf.text.own', 'cr.bal.text.own', S.same], ['cr.perf.text.cmd', 'cr.bal.text.cmd', S.cmd], ['tt.perf.text.own', 'tt.bal.text.own', S.own], ['tt.perf.text.cmd', 'tt.bal.text.cmd', S.own],
  ['ff.off.text.own', 'ff.before.text.own', S.same], ['ff.off.map.own', 'ff.before.map.own', S.map], ['ff.off.text.cmd', 'ff.before.text.cmd', S.cmd], ['ffs.off.text.own', 'ffs.before.text.own', S.same], ['ffs.off.map.own', 'ffs.before.map.own', S.map], ['ffs.off.text.cmd', 'ffs.before.text.cmd', S.cmd], ['cr.off.map.own', 'cr.before.map.own', S.map],
  ...['ff', 'ffs', 'cr'].flatMap((c) => [[`${c}.blink.text.own`, `${c}.off.text.own`, S.same], [`${c}.stones.text.own`, `${c}.off.text.own`, S.same], [`${c}.nomap.text.own`, `${c}.off.text.own`, S.same], [`${c}.off.map.own`, `${c}.off.text.own`, S.map], [`${c}.clear.text.own`, `${c}.off.text.own`, S.same], [`${c}.clear.map.own`, `${c}.off.map.own`, S.map], [`${c}.clear.text.cmd`, `${c}.off.text.cmd`, S.cmd], [`${c}.rain.text.own`, `${c}.off.text.own`, S.same]]),
  ['ff.off.map.cmd', 'ff.off.text.cmd', S.cmd], ['ffs.off.text.own', 'ff.off.text.own', S.same], ['ffs.off.map.own', 'ff.off.map.own', S.map], ['ffs.off.text.cmd', 'ff.off.text.cmd', S.cmd], ['cr.off.text.own', 'ff.off.text.own', S.same], ['cr.off.text.cmd', 'ff.off.text.cmd', S.cmd], ['ffs.off.text.cmd', 'cr.off.text.cmd', S.cmd]]) compare.push(cmp(a, b, s));

// The map's own picture where the map moves (weather off): the commit after the text's (now), the map-rectangle commit (before).
const mapPic = {};
for (const [block, re, k, how] of [['m7', /firefox_um_base/, 'ff.before', 'rect'], ['m7', /firefox0_um_base/, 'ffs.before', 'rect'], ['m7', /chromium_um_base/, 'cr.before', 'rect'], ['m7', /firefox_um_built/, 'ff', 'next'], ['m9', /firefox_u_map_w-off/, 'ff', 'next'], ['m7', /firefox0_um_built/, 'ffs', 'next'], ['m9', /firefox0_u_map_w-off/, 'ffs', 'next'], ['m7', /chromium_um_built/, 'cr', 'next'], ['m9', /chromium_u_map_w-off/, 'cr', 'next']]) {
  for (const n of names(block).filter((x) => re.test(x))) {
    const d = load(block, n), fl = d.mode === 'chromium' ? 3.8 : 3.6, rs = d.mode === 'chromium' ? 's:1220,393,500,378' : '2440,816,1000,760', a = [];
    for (const s of perSend(d)) {
      if (how === 'rect') { const c = s.cs.find((c) => c[0] >= s.msg && c[2].includes(rs)); if (c) a.push(c[0]); }
      else { const i = s.cs.findIndex((c) => c[0] >= s.dout + fl && c[1]); const nx = i >= 0 ? s.cs[i + 1] : null; if (nx && nx[0] < s.cs[i][0] + 100) a.push(nx[0]); }
    }
    (mapPic[k] ??= []).push(q(a, .5));
  }
}
// Pictures per second at rest: the last 15 s of the 20 s idle phase.
const rest = {};
for (const n of names('m9').filter((x) => x.includes('idle'))) {
  const d = load('m9', n), [a, b] = d.costs.idle, from = a.t + 5000, ts = d.all.filter((c) => c[1] === d.main && c[0] >= from - 200 && c[0] < b.t).map((c) => c[0]);
  let busy = 0, upto = from; for (const x of ts) { const s = Math.max(x, upto, from), e = Math.min(x + 200, b.t); if (e > s) busy += e - s; upto = Math.max(upto, e); }
  const perS = []; for (let t = from; t < b.t - 1; t += 1000) perS.push(ts.filter((x) => x >= t && x < t + 1000).length);
  rest[n.replace('M9_idle_', '').replace('firefox', 'ff').replace('chromium', 'cr').replace('_', '.')] = { picturesPerS: r1(ts.filter((x) => x >= from).length / ((b.t - from) / 1000)), perSecond: rng(perS), within200msPct: Math.round(busy / (b.t - from) * 100) };
}
const pairGap = (a, b) => [r1(m[a].typ[0] - m[b].typ[1]), r1(m[a].typ[1] - m[b].typ[0])];
const facts = {
  'spread.firefox': { v: 0.5, what: 'run-to-run range of the typical, Firefox (both), unprompted text, still page: 0.4 over 5 runs; with the map moving 1.0 over 4' },
  'spread.chromium': { v: 0.5, what: 'the same, Chromium: 0.3 over 6 runs; with the map moving 1.1 over 4; its slow tenth 3.1' },
  'spread.terminal': { v: 1.2, what: 'the same, tt++ in kitty direct: 1.2 over 8 runs (6.8-8.0); through MMapper with rooms 1.4 over 4. Mudlet 0.1-0.4, two runs a cell only' },
  'spread.cmd': { v: [1, 2], what: 'after a command: Firefox 1.9 over 6 runs, Chromium 1.3 over 6, Firefox with the setting 0.9 over 6, tt++ 1.0 over 6, tt++ through MMapper with rooms 1.8 over 4' },
  'power.rest': { v: [2.8, 5.2], what: 'processor package W during a run, machine at rest, balanced, weather off (kitty 2.8-3.9, browsers 3.4-5.2)' },
  'power.busy': { v: [24.7, 33.4], what: 'the same during M1-M6 (another program on one core)' },
  'power.weather.ff': { v: [r1(m['ff.clear.text.own'].packageW[0] - m['ff.off.text.own'].packageW[1]), r1(m['ff.clear.text.own'].packageW[1] - m['ff.off.text.own'].packageW[0])], what: 'extra package W, weather on (clear day, mixed sky), Firefox, unprompted text', rainW: m['ff.rain.text.own'].packageW },
  'power.weather.ffs': { v: [r1(m['ffs.clear.text.own'].packageW[0] - m['ffs.off.text.own'].packageW[1]), r1(m['ffs.clear.text.own'].packageW[1] - m['ffs.off.text.own'].packageW[0])], what: 'the same, Firefox with the setting', rainW: m['ffs.rain.text.own'].packageW },
  'power.weather.cr': { v: [r1(m['cr.clear.text.own'].packageW[0] - m['cr.off.text.own'].packageW[1]), r1(m['cr.clear.text.own'].packageW[1] - m['cr.off.text.own'].packageW[0])], what: 'the same, Chromium', rainW: m['cr.rain.text.own'].packageW },
  'power.profile': { v: [1.0, 2.3], what: 'extra package W while replies come, power profile performance against balanced (M10, per client and scene)' },
  rest, 
  'fps.off': { ff: rest['ff.w-off'].picturesPerS, cr: rest['cr.w-off'].picturesPerS, what: 'pictures per second at rest, weather off, last 15 s of 20: Firefox the menu ring only; Chromium its own text caret (1 x 18 px, about 1.7 a second)' },
  'fps.clear': { quiet: [3, 10], moving: 60, what: 'weather on, clear day: 3 a second at rest and 7-10 while replies come (quiet sky), 60 a second in stretches of 25 s and more (moving sky); the share of time in each was not controlled and not measured' },
  'fps.rain': { v: [30, 60], what: 'rain: 31-35 a second, 60 in stretches' },
  'fps.blink': { v: 2.2, what: 'blinking cursor, Firefox, at rest (Chromium 3.8 with its own caret)' },
  'mapPicture.ff.before': { v: rng(mapPic['ff.before']), what: 'the map\'s own picture after the reply, machine at rest, median ms (M7), before ADR 0190' },
  'mapPicture.ff': { v: rng(mapPic.ff), what: 'the same now (M7 + M9, 4 runs)' },
  'mapPicture.ffs.before': { v: rng(mapPic['ffs.before']) }, 'mapPicture.ffs': { v: rng(mapPic.ffs) }, 'mapPicture.cr.before': { v: rng(mapPic['cr.before']) }, 'mapPicture.cr': { v: rng(mapPic.cr) },
  'profile.gain': Object.fromEntries(['ff.text.own', 'ff.text.cmd', 'ffs.text.cmd', 'cr.text.own', 'cr.text.cmd', 'tt.text.own', 'tt.text.cmd'].map((k) => { const [c, ...r] = k.split('.'); const g = pairGap(`${c}.bal.${r.join('.')}`, `${c}.perf.${r.join('.')}`); return [k, { v: g, what: 'typical, balanced minus performance, ms (M10, 2 runs each)' }]; })),
  'mm.cost': Object.fromEntries(['tt.text.own', 'tt.text.cmd', 'tt.room.own', 'tt.room.cmd', 'mudlet.text.own', 'mudlet.text.cmd', 'mudlet.room.own', 'mudlet.room.cmd'].map((k) => { const [c, ...r] = k.split('.'); return [k, { v: pairGap(`${c}.mm.${r.join('.')}`, `${c}.direct.${r.join('.')}`), p90: [r1(m[`${c}.mm.${r.join('.')}`].p90[0] - m[`${c}.direct.${r.join('.')}`].p90[1]), r1(m[`${c}.mm.${r.join('.')}`].p90[1] - m[`${c}.direct.${r.join('.')}`].p90[0])], what: 'typical through MMapper minus direct (rooms: minus the direct-rooms control), gap between the runs\' extremes, ms' }]; })),
  'ver.firefox': { v: '161.0.1' }, 'ver.chromium': { v: '158.0.8127.107' }, 'ver.kitty': { v: '0.51.1' }, 'ver.mmapper': { v: '26.06.0' }, 'ver.mudlet': { v: '5.1.2' },
  runs: { M7: 30, M7lost: 1, M8: 40, M9: 84, M10: 28, sendsCounted: 119, what: 'runs per series; each 120 replies of which the first is dropped (the 10 idle runs of M9: 30 replies)' },
  notMeasured: ['ffs.perf.text.own', 'any map, weather, MMapper or Mudlet scene under the performance profile', 'ffs and cr after a command with the map moving', 'Mudlet in M9 or M10', 'the share of time a clear day\'s sky is quiet or moving'],
};
const README = ['Review r4 of stage 93 (M7-M10): the numbers the report may print. Made by review/scripts/r8final.mjs from the dumps in ~/.cache/webcockpit-latency/s93/.', 'm: key -> typ / p90 as [lowest run, highest run], ms from the reply\'s arrival to the commit with the text. Balanced profile, machine at rest, unless the key says perf.', 'rule S3: the first commit covering the output pane at or after the output pane\'s DOM mark + 3.6 ms (Chromium 3.8). S2 (the stage\'s rule, + 1.5 ms) is kept beside it; the two differ only where pictures flow (weather, Firefox after a command with the map).', 'weather: key@quiet|mid|moving -> pooled sends by the picture rate in the 200 ms before the reply (under 20, 20-45, 45 and more a second); [median, p90]. S4 (a floor of the still page\'s median lag) is the upper figure for default Firefox in mid and moving only.', 'compare: gap = [a.low - b.high, a.high - b.low]; verdict by the draft\'s rule against s.'];
if (R5) {
  README[0] = 'Review r5 of stage 94 corrects review r4 of stage 93 (M7-M10): the numbers the report may print. Made by review/scripts/r8final.mjs --r5 from the dumps in ~/.cache/webcockpit-latency/s93/. Every row is r4\'s, except the Firefox rows with the weather on (m and weather: ff.* and ffs.* with clear or rain; rule "W"), and the comparisons that use them.';
  README.splice(3, 0, 'rule W (review r5-method.md, F1; stage 94, M19): the first commit that damages the whole window at or after the output pane\'s DOM mark + 3.6 ms. With the weather\'s canvases on the page, Firefox\'s first commit over the output pane is the canvases\' early composite and does not hold the text. With the weather off the two rules agree; Chromium is not affected. noW: sends with no such commit (none).');
  README[4] += ' Firefox keys: W = [median, p90] by rule W, the figure to print; S3 and S4 are kept for the record only.';
}
fs.writeFileSync(here + (R5 ? '/../r5-numbers.json' : '/../r4-numbers.json'), JSON.stringify({ _readme: README, m, weather, compare, facts }, null, 1));
// Tables for the review.
console.log('key'.padEnd(24), 'typ [lo, hi]   p90 [lo, hi]  runs series       (S2 typ where it differs)');
for (const [k, v] of Object.entries(m)) console.log(k.padEnd(24), f(v.typ[0]), f(v.typ[1]), '  ', f(v.p90[0]), f(v.p90[1]), ' ', String(v.runs).padStart(2), v.series.padEnd(12), v.S2 && (v.S2.typ[0] !== v.typ[0] || v.S2.typ[1] !== v.typ[1]) ? `S2 ${v.S2.typ.join('-')}` : '', v.lost ? 'LOST ' + v.lost : '');
console.log('\ncompare');
for (const c of compare) console.log(c.a.padEnd(22), 'vs', c.b.padEnd(24), 'gap', f(c.gap[0]), f(c.gap[1]), ' mean', f(c.meanGap), ' p90 gap', f(c.p90Gap[0]), f(c.p90Gap[1]), ' s', c.s, c.verdict.padEnd(13), c.note ?? '');
console.log('\nfacts'); for (const [k, v] of Object.entries(facts)) console.log(k.padEnd(22), JSON.stringify(v).slice(0, 400));
