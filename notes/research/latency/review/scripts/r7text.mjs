// The text's commit per run, for the report (stage 93, block M9 on): r5text.mjs with the reviewer's rules of r6lib.mjs / r6cmd.mjs.
//
//   node r7text.mjs <dump directory> [filter] [--delta 1.5] [--json out.json]
//
// Per run (the first send is dropped, as r5text and r6lib do), each as median / p90 / p25 / p75 / mean, ms after the send:
//   T        rule T (r5text): the first commit at or after the page's DOM mark whose damage is the whole window (Firefox)
//            or starts left of the output pane's right edge (Chromium). A terminal: the first commit after the send.
//   S2       the first commit whose damage covers the output pane (40 x 30 buffer px of it at least) at or after the
//            output pane's own DOM mark (marks.domOut) + delta ms (r6cmd.mjs: a commit that leaves within delta of
//            the DOM change was composited before it). A terminal: the first commit after the send.
//   S2next   the main surface's next commit after S2's, before the next send: an upper bound for when the text
//            is in a picture while weather frames flow (S2's commit may be a frame begun before the text).
//   map      (WC_GMCP=1 runs with the map pane) the first commit at or after the message whose damage covers the map's
//            canvas (marks.map). Only a client that damages in parts tells it apart (Chromium); where the damage is the
//            whole window (Firefox) it is the first whole-window commit, and `map=S2` says how often it is S2's own.
//   key->wire, key->S2 minus the actual wait (loop runs): the key from the client's own wl_keyboard line (XTEST: the injection).
// And: package watts and client CPU during the sends, pictures per second during the sends and during the idle phase
// (WC_IDLE), the share of the idle phase that lies within 200 ms after a commit, the verify value, and the INVALID /
// NOTE lines the series wrote for the run (from <dump directory>.txt beside it).
// --json writes one JSON with every run (the report's page generator reads it).
import fs from 'node:fs';
import path from 'node:path';
import { q, f, rect } from './r6lib.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); if (i < 0) return dflt; const v = args[i + 1]; args.splice(i, 2); return v; };
const D = Number(opt('--delta', '1.5'));
const jsonOut = opt('--json', null);
const [dirArg, filt = ''] = args;
if (!dirArg || !fs.existsSync(dirArg)) { console.error('usage: node r7text.mjs <dump directory> [filter] [--delta 1.5] [--json out.json]'); process.exit(1); }
const dir = dirArg.replace(/\/?$/, '/');

const stat = (a) => { const v = a.filter(Number.isFinite); return { n: v.length, median: q(v, 0.5), p90: q(v, 0.9), p25: q(v, 0.25), p75: q(v, 0.75), mean: v.length ? v.reduce((x, y) => x + y, 0) / v.length : NaN }; };
const show = (s) => `${f(s.median)} /${f(s.p90)} (${f(s.p25)}-${f(s.p75)}, mean${f(s.mean)}, n ${String(s.n).padStart(3)})`;
const round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * 100) / 100 : null) : v)));

/** The series' remarks per run name, from the block's text file beside the dump directory. */
function remarks() {
  const out = new Map();
  const txt = dir.replace(/\/$/, '') + '.txt';
  if (!fs.existsSync(txt)) return out;
  let name = null;
  for (const l of fs.readFileSync(txt, 'utf8').split('\n')) {
    if (l.startsWith('## ')) name = l.slice(3).trim().replace(/[ /]/g, '_');
    else if (name && /^# (INVALID|NOTE)/.test(l)) out.set(name, [...(out.get(name) ?? []), l.slice(2)]);
  }
  return out;
}

/** Overlap of a damage rectangle with a CSS rectangle [left, top, width, height], in buffer px: [x, y]. */
const overlap = (s, r, dpr) => { const [x, y, w, h] = rect(s, dpr); return [Math.min(x + w, (r[0] + r[2]) * dpr) - Math.max(x, r[0] * dpr), Math.min(y + h, (r[1] + r[3]) * dpr) - Math.max(y, r[1] * dpr)]; };

function analyse(name, d, notes) {
  const br = !!d.marks, ff = d.mode === 'firefox', p = d.marks?.pane, dpr = p?.[4] ?? 2;
  const main = d.all.filter((c) => c[1] === d.main);
  const off = br ? d.marks.msg.length - d.sends.length : 0;
  const hasOut = br && Array.isArray(d.marks.domOut) && d.marks.domOut.length > 0;
  const holdsT = (c) => !br || c[2].some((s) => { const [x, y, w] = rect(s, dpr); return ff ? x === 0 && y === 0 && w >= 3000 : x < (p[0] + p[2]) * dpr - 20; });
  const holdsS = (c) => !br || c[2].some((s) => { const [ox, oy] = overlap(s, p, dpr); return ox >= 40 && oy >= 30; });
  const mapRect = br && d.env?.WC_GMCP === '1' ? d.marks.map ?? null : null;
  const holdsM = (c) => c[2].some((s) => { const [ox, oy] = overlap(s, mapRect, dpr); return ox >= 40 && oy >= 30; });
  const A = [], T = [], S2 = [], S2n = [], M = [], dout = [], dom = [], msg = [], kw = [], ks = [], per45 = [];
  let mapSame = 0, mapN = 0, notText = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 600;
    const tMsg = br ? d.marks.msg[i + off] - d.midnight : t, tDom = br ? d.marks.dom[i + off] - d.midnight : t;
    const tOut = hasOut ? d.marks.domOut[i + off] - d.midnight : br ? tDom : t;
    const cs = main.filter((c) => c[0] >= t - 0.5 && c[0] < until);
    const csDom = cs.filter((c) => c[0] >= tDom);
    if (br) { msg.push(tMsg - t); dom.push(tDom - t); dout.push(tOut - t); }
    if (csDom.length) { A.push(csDom[0][0] - t); if (!holdsT(csDom[0])) notText++; }
    per45.push(csDom.filter((c) => c[0] < tDom + 45).length);
    const cT = csDom.find(holdsT);
    if (cT) T.push(cT[0] - t);
    const k = br ? cs.findIndex((c) => c[0] >= tOut + D && holdsS(c)) : cs.findIndex((c) => c[0] >= t);
    const cS = k >= 0 ? cs[k] : null;
    if (cS) {
      S2.push(cS[0] - t);
      if (cs[k + 1]) S2n.push(cs[k + 1][0] - t);
      if (d.enter?.[i] !== undefined && d.enter?.[i] !== null && d.injects?.[i]) ks.push(cS[0] - d.enter[i] - (t - d.injects[i][1]));
    }
    if (d.enter?.[i] !== undefined && d.enter?.[i] !== null && d.injects?.[i]) kw.push(d.injects[i][1] - d.enter[i]);
    if (mapRect) {
      const cM = cs.find((c) => c[0] >= tMsg && holdsM(c));
      if (cM) { M.push(cM[0] - t); mapN++; if (cM === cS) mapSame++; }
    }
  }
  const phase = (ph) => {
    const c = d.costs?.[ph];
    if (!c) return null;
    const [a, b] = c, s = (b.t - a.t) / 1000;
    const times = d.commits.filter((x) => x >= a.t && x < b.t);
    // The share of the phase within 200 ms after a commit (the union of those spans).
    let busy = 0, upto = a.t;
    for (const x of times) { const from = Math.max(x, upto), to = Math.min(x + 200, b.t); if (to > from) busy += to - from; upto = Math.max(upto, to); }
    return { seconds: s, packageW: (b.e.package - a.e.package) / s, coresW: (b.e.cores - a.e.cores) / s, psysW: (b.e.psys - a.e.psys) / s, clientCpuPct: ((b.cpu - a.cpu) / s) * 100, mmapperCpuPct: Number.isFinite(b.mm) ? ((b.mm - a.mm) / s) * 100 : null, pictures: times.length, picturesPerS: times.length / s, within200msPct: (busy / (b.t - a.t)) * 100 };
  };
  const h = {};
  for (const x of per45) h[Math.min(x, 4)] = (h[Math.min(x, 4)] ?? 0) + 1;
  return {
    name, mode: d.mode, sends: d.sends.length - 1, loop: !!d.injects?.length, env: d.env ?? {},
    A: stat(A), T: stat(T), S2: stat(S2), S2next: stat(S2n), firstNotTextPct: A.length ? (notText / A.length) * 100 : NaN,
    msg: br ? stat(msg) : null, dom: br ? stat(dom) : null, domOut: hasOut ? stat(dout) : null,
    map: mapRect ? { ...stat(M), sameAsS2Pct: mapN ? (mapSame / mapN) * 100 : NaN } : null,
    keyToWire: kw.length ? stat(kw) : null, keyToS2MinusWait: ks.length ? stat(ks) : null,
    commitsWithin45ms: h, sendsPhase: phase('sends'), idlePhase: phase('idle'),
    verify: d.verify ?? null, verifyEndSame: JSON.stringify(d.verifyEnd ?? null) === JSON.stringify(d.verify ?? null), verifyEnd: d.verifyEnd ?? null,
    info: d.info ?? null, mmapper: d.mmapper ? { version: d.mmapper.version, windows: d.mmapper.windows, windowsEnd: d.mmapper.windowsEnd ?? null, mapState: d.mmapper.mapState, xml: d.mmapper.xml, gmcp: d.mmapper.gmcp, lines: d.mmapper.lines, other: d.mmapper.other } : null,
    remarks: notes.get(name) ?? [],
  };
}

const notes = remarks();
const names = fs.readdirSync(dir).filter((x) => x.endsWith('.json')).map((x) => x.replace(/\.json$/, '')).filter((x) => x.includes(filt)).sort();
const out = [];
for (const n of names) {
  let d;
  try { d = JSON.parse(fs.readFileSync(dir + n + '.json', 'utf8')); } catch (e) { console.log(n, 'unreadable:', String(e).slice(0, 80)); continue; }
  if (!Array.isArray(d.sends) || !Array.isArray(d.all)) { console.log(n, 'not a run dump'); continue; }
  const r = analyse(n, d, notes);
  out.push(r);
  console.log(`${n}${r.remarks.length ? '   ** ' + r.remarks.join(' | ') : ''}`);
  console.log(`   T      ${show(r.T)}    first commit not the text's ${f(r.firstNotTextPct)} %`);
  console.log(`   S2     ${show(r.S2)}${r.domOut ? `    domOut ${f(r.domOut.median)} /${f(r.domOut.p90)}` : ''}`);
  console.log(`   S2next ${show(r.S2next)}`);
  if (r.map) console.log(`   map    ${show(r.map)}    map=S2 ${f(r.map.sameAsS2Pct)} %`);
  if (r.keyToWire) console.log(`   key->wire ${show(r.keyToWire)}\n   key->S2 minus wait ${show(r.keyToS2MinusWait)}`);
  const s = r.sendsPhase, i = r.idlePhase;
  if (s) console.log(`   sends ${f(s.seconds, 4)} s: package ${f(s.packageW)} W  client CPU ${f(s.clientCpuPct)} %${s.mmapperCpuPct !== null ? `  mmapper CPU ${f(s.mmapperCpuPct)} %` : ''}  pictures ${f(s.picturesPerS)} /s   commits within 45 ms of the DOM mark ${JSON.stringify(r.commitsWithin45ms)}`);
  if (i) console.log(`   idle  ${f(i.seconds, 4)} s: package ${f(i.packageW)} W  client CPU ${f(i.clientCpuPct)} %  pictures ${f(i.picturesPerS)} /s (${i.pictures})   within 200 ms after a commit ${f(i.within200msPct)} % of the time`);
  if (r.verify !== null) console.log(`   verify ${JSON.stringify(r.verify)} ${r.verifyEndSame ? '(same at the end)' : 'END: ' + JSON.stringify(r.verifyEnd)}`);
  if (r.mmapper) console.log(`   mmapper ${r.mmapper.version}: ${r.mmapper.windows}${r.mmapper.windowsEnd && r.mmapper.windowsEnd !== r.mmapper.windows ? `, at the end ${r.mmapper.windowsEnd}` : ''}; map loaded ${r.mmapper.mapState}; xml ${r.mmapper.xml}; lines ${r.mmapper.lines}, other ${JSON.stringify(r.mmapper.other)}`);
}
if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify(round({ directory: path.resolve(dir), delta: D, made: new Date().toISOString(), runs: out })));
  console.log(`${out.length} runs -> ${jsonOut}`);
}
