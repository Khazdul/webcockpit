// M56 (stage 100, goal 2): the movers of movers-100.md that may hold the text in default play, reduced. One build
// (dist-t100b, trial/100); the label is state.arm (series-100-m56.sh): states stand (the control: indoors, day,
// standing), rest, sleep (the body vignette), fog (indoors, day, light fog), fight (a new HP each reply, the map
// shown); arms none (as main), rest3 (rest-fps:3), fog4 (fog-fps:4), mhp (map-hp:off). The text by time, rule W
// (Firefox) and S3 (Chromium), as reduce-m55.mjs (r8 F6): per run the median, p90 and the slow tenth's mean, package W
// and client CPU at rest. The proof per run, from the verify after the warm-up and at the end (window.__wcTrial100):
// the body and fog modules' frames per second between the two (and the share drawn on the page path), the module's
// own rate, the weather's path at both; the map client's frames and the token feed's sends and skips per send. Per
// client and state: each arm's run medians (min–max, spread) and their mean; trial − none, and rest, sleep, fog
// against stand, by r9 (different only if |Δ| ≥ 1 ms and more than either side's spread).
//   node notes/research/latency/reduce-m56.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s100, or $M56_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M56_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s100') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m56.mjs m56-none-r1 ...');
  process.exit(2);
}

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      const [state, arm = 'none'] = h[4].split('.');
      cur = { block: h[1], round: h[2], client: h[3], label: h[4], state, arm, idle: null, invalid: [], verify: null, verify0: null, header: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c && +c[1] > 0) cur.idle = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.sendsCost = { W: +cs[2], cpu: +cs[3], pics: +cs[4] };
    const k = line.match(/ kills (\d+) \(warm-up (\d+), lead (\d+) ms/);
    if (k) cur.header = { kills: +k[1], warm: +k[2], lead: +k[3] };
    const v0 = !line.includes('verify(end)') && line.match(/ verify=(\{.*?\})  /);
    if (v0) try { cur.verify0 = JSON.parse(v0[1]); } catch { /* leave */ }
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.verify = JSON.parse(v[1]); } catch { /* leave */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

/** The slowest tenth's mean. */
const slow = (a) => {
  const s = a.filter(Number.isFinite).sort((x, y) => x - y);
  if (!s.length) return NaN;
  const t = s.slice(Math.floor(s.length * 0.9));
  return t.reduce((x, y) => x + y, 0) / t.length;
};

/** r8 F6: the text by time, rule W and S3 (reduce-m51.mjs), and each send's output mark. */
function textByTime(d) {
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], S = [], wr = [], marks = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); S.push(NaN); marks.push(NaN); continue; }
    wr.push(o - t);
    marks.push(o);
    while (ci < commits.length && commits[ci][0] < o) ci++;
    let w = NaN, s = NaN;
    for (let j = ci; j < commits.length && commits[j][0] < o + 200; j++) {
      const c = commits[j]; if (c[0] < o + 3.6) continue;
      const rs = c[2].map(rect);
      if (Number.isNaN(w) && rs.some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000)) w = c[0] - t;
      if (Number.isNaN(s) && P && rs.some(([x, y, ww, h]) => Math.min(x + ww, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30)) s = c[0] - t;
      if (!Number.isNaN(w) && !Number.isNaN(s)) break;
    }
    W.push(w); S.push(s);
  }
  return { write: med(wr), W: med(W), W90: p90(W), Wslow: slow(W), nW: W.filter(Number.isFinite).length, S: med(S), S90: p90(S), Sslow: slow(S), nS: S.filter(Number.isFinite).length, marks };
}



const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.label}.json`;
    let text = null;
    if (fs.existsSync(file)) {
      try { text = textByTime(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
    }
    rows.push({ ...r, text, proof: proof(r) });
  }
}
const pick = (r) => (r.client === 'chromium' ? [r.text?.S, r.text?.S90, r.text?.Sslow] : [r.text?.W, r.text?.W90, r.text?.Wslow]);

/** What the run's movers did between the two verifies: per module frames/s and page share, its rate, the path; the map. */
function proof(r) {
  const a = r.verify0?.m56, b = r.verify?.m56;
  if (!a || !b) return null;
  const dt = (b.at - a.at) / 1000;
  const mod = (id) => {
    const x = a.wx?.mods?.[id], y = b.wx?.mods?.[id];
    if (!y) return { hz: 0, page: NaN, fps: null };
    const f = y.frames - (x?.frames ?? 0), p = y.page - (x?.page ?? 0);
    return { hz: dt > 0 ? f / dt : NaN, page: f > 0 ? p / f : NaN, fps: y.fps };
  };
  const m0 = a.map ?? {}, m1 = b.map ?? {};
  return {
    dt,
    body: mod('body'),
    fog: mod('fog'),
    sky: mod('sky'),
    path0: a.wx?.path?.now ?? null,
    path1: b.wx?.path?.now ?? null,
    shown: (b.wx?.path?.shown ?? 0) - (a.wx?.path?.shown ?? 0),
    rate: b.wx?.rate ?? null,
    content: b.wx?.content ?? null,
    mapFrames: (m1.frames ?? 0) - (m0.frames ?? 0),
    tokenSends: (m1.tokenSends ?? 0) - (m0.tokenSends ?? 0),
    hpSkipped: (m1.hpSkipped ?? 0) - (m0.hpSkipped ?? 0),
    tokens: b.tokens,
    trialLS: b.trialLS,
    restFps: b.restFps,
    fogFps: b.fogFps,
    mapHpOff: b.mapHpOff,
    wxRest: b.wx?.rest ?? null,
    wxFog: b.wx?.fog ?? null,
  };
}

console.log('# M56 per run: idle W / CPU % / pictures/s (sends W, CPU) | text (Chromium S3, Firefox rule W): median / p90 / slow tenth (n) | weather path after warm-up→end, loop rate / content rate; body Hz (page share, own fps); fog Hz (page share, fps) | map frames / token sends / hp skipped over the run, tokens drawn');
const p = (x) => (x ? `${fx(x.hz, 1, 4)} Hz (${Number.isFinite(x.page) ? fx(x.page * 100, 0, 3) + ' %' : '  -'}, ${x.fps ?? '-'})` : '-');
for (const r of rows) {
  const [m, q, s] = pick(r), P = r.proof;
  console.log(
    `${r.block.padEnd(12)} r${r.round} ${r.client.padEnd(8)} ${r.label.padEnd(11)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 5)} % ${fx(r.idle?.pics, 1, 5)}/s (${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 3)} %)`,
    `| ${fx(m)} / ${fx(q)} / ${fx(s)} (${r.client === 'chromium' ? r.text?.nS : r.text?.nW})`,
    P ? `| ${P.path0 ?? '-'}→${P.path1 ?? '-'} ${P.rate ?? '-'}/${P.content ?? '-'}; body ${p(P.body)}; fog ${p(P.fog)} | map ${P.mapFrames} / ${P.tokenSends} / ${P.hpSkipped}, tokens ${P.tokens ?? '-'}` : '| no proof',
    r.invalid.length ? `| ${r.invalid.length} INVALID` : '',
  );
}

console.log('\n# checks (nothing below this line but the summary: every run as expected)');
const WANT_LS = { none: null, rest3: 'rest-fps:3', fog4: 'fog-fps:4', mhp: 'map-hp:off' };
const near = (hz, want) => Number.isFinite(hz) && hz >= want * 0.8 && hz <= want * 1.15;
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.label}`, P = r.proof;
  if (r.invalid.length) console.log(`${at}: ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 70)).join('; ')})`);
  const [m] = pick(r);
  if (!r.text || r.text.error || !Number.isFinite(m) || !((r.client === 'chromium' ? r.text.nS : r.text.nW) > 60)) console.log(`${at}: text ${r.text?.error ?? `n ${r.client === 'chromium' ? r.text?.nS : r.text?.nW}`}`);
  if (!P) { console.log(`${at}: no verify pair`); continue; }
  if ((P.trialLS ?? null) !== WANT_LS[r.arm]) console.log(`${at}: wc-trial '${P.trialLS}', want '${WANT_LS[r.arm]}'`);
  const sends = r.text?.marks?.length ?? 0;
  const ff = r.client !== 'chromium';
  if (r.state === 'fight') {
    if (P.body.hz > 0 || P.fog.hz > 0) console.log(`${at}: weather modules ran in fight`);
    if (!/^[1-9]/.test(P.tokens ?? '')) console.log(`${at}: no token drawn (data-map-tokens ${P.tokens})`);
    if (r.arm === 'mhp') {
      if (!P.mapHpOff) console.log(`${at}: map-hp:off not read`);
      if (!(P.mapFrames <= sends * 0.1)) console.log(`${at}: mhp: ${P.mapFrames} map frames over ${sends} sends`);
      if (!(P.hpSkipped >= sends * 0.9)) console.log(`${at}: mhp: only ${P.hpSkipped} HP-only changes skipped over ${sends} sends`);
    } else {
      if (!(P.mapFrames >= sends * 0.9 && P.tokenSends >= sends * 0.9)) console.log(`${at}: only ${P.mapFrames} map frames / ${P.tokenSends} token sends over ${sends} sends`);
      if (P.hpSkipped > 0) console.log(`${at}: none: ${P.hpSkipped} skipped`);
    }
    continue;
  }
  // the weather states
  if (P.mapFrames > 5) console.log(`${at}: ${P.mapFrames} map frames (no HP change wanted)`);
  // Firefox (CPU canvases): the page path at content ≤ 15 Hz; Chromium (GPU) only at ≤ FPS_STILL (3): stand, rest3.
  const pageWant = ff || r.state === 'stand' || (r.arm === 'rest3' && (r.state === 'rest' || r.state === 'sleep')) ? 'page' : 'placeholder';
  if (P.path0 !== pageWant || P.path1 !== pageWant) console.log(`${at}: weather path ${P.path0}→${P.path1}, want ${pageWant}`);
  const restWant = r.arm === 'rest3' ? 3 : 12, fogWant = r.arm === 'fog4' ? 4 : 12;
  if (P.wxRest !== (r.arm === 'rest3' ? 3 : 0) || P.wxFog !== (r.arm === 'fog4' ? 4 : 0)) console.log(`${at}: the worker's trial rates rest ${P.wxRest} fog ${P.wxFog}`);
  if (r.state === 'rest' || r.state === 'sleep') {
    if (P.body.fps !== restWant || !near(P.body.hz, restWant)) console.log(`${at}: body ${fx(P.body.hz, 1, 0)} Hz (fps ${P.body.fps}), want ${restWant}`);
    if (pageWant === 'page' && !(P.body.page >= 0.95)) console.log(`${at}: body on the page path only ${fx(P.body.page * 100, 0, 0)} %`);
  } else if (P.body.hz > 0.2) console.log(`${at}: body ran ${fx(P.body.hz, 1, 0)} Hz in ${r.state}`);
  if (r.state === 'fog') {
    if (P.fog.fps !== fogWant || !near(P.fog.hz, fogWant)) console.log(`${at}: fog ${fx(P.fog.hz, 1, 0)} Hz (fps ${P.fog.fps}), want ${fogWant}`);
    if (pageWant === 'page' && !(P.fog.page >= 0.95)) console.log(`${at}: fog on the page path only ${fx(P.fog.page * 100, 0, 0)} %`);
  } else if (P.fog.hz > 0.2) console.log(`${at}: fog ran ${fx(P.fog.hz, 1, 0)} Hz in ${r.state}`);
}

console.log('\n# summary per client and state: arm | idle W min–max (mean) | CPU % | text median: runs min–max (spread) mean | p90 mean | slow tenth mean; then the differences (r9)');
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
const side = (rs) => {
  const m = rs.map((r) => pick(r)[0]).filter(Number.isFinite), q = rs.map((r) => pick(r)[1]).filter(Number.isFinite), s = rs.map((r) => pick(r)[2]).filter(Number.isFinite);
  const W = rs.map((r) => r.idle?.W).filter((x) => Number.isFinite(x) && x > 0), C = rs.map((r) => r.idle?.cpu).filter(Number.isFinite);
  return { n: rs.length, m, W, C, mm: mean(m), pm: mean(q), sm: mean(s), sp: m.length ? Math.max(...m) - Math.min(...m) : NaN };
};
const verdict = (a, b) => {
  const d = b.mm - a.mm;
  return Number.isFinite(d) ? `${fx(d, 1, 0)} (${Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level'}), p90 ${fx(b.pm - a.pm, 1, 0)}, slow tenth ${fx(b.sm - a.sm, 1, 0)}, W ${fx(mean(b.W) - mean(a.W), 2, 0)}, CPU ${fx(mean(b.C) - mean(a.C), 1, 0)}` : '-';
};
const CL = ['chromium', 'firefox', 'firefox0'];
const TRIAL = { rest: 'rest3', sleep: 'rest3', fog: 'fog4', fight: 'mhp' };
for (const c of [...new Set(rows.map((r) => r.client))].sort((a, b) => CL.indexOf(a) - CL.indexOf(b))) {
  const of = (s, a) => rows.filter((r) => r.client === c && r.state === s && r.arm === a);
  for (const s of ['stand', 'rest', 'sleep', 'fog', 'fight']) {
    const arms = {};
    for (const a of ['none', TRIAL[s]].filter(Boolean)) { const rs = of(s, a); if (rs.length) arms[a] = side(rs); }
    if (!Object.keys(arms).length) continue;
    console.log(`${c} ${s}${c === 'chromium' ? ' (S3)' : ' (W)'}`);
    for (const [a, x] of Object.entries(arms)) console.log(`  ${a.padEnd(5)} n${x.n} ${rng(x.W, 2)} (${fx(mean(x.W), 2, 0)}) W | ${rng(x.C, 0)} % | ${rng(x.m)} (${fx(x.sp, 1, 0)}) ${fx(x.mm, 1, 0)} | ${fx(x.pm, 1, 0)} | ${fx(x.sm, 1, 0)}`);
    const t = TRIAL[s];
    if (t && arms.none && arms[t]) console.log(`  ${t} − none: ${verdict(arms.none, arms[t])}`);
  }
  const st = of('stand', 'none');
  for (const s of ['rest', 'sleep', 'fog']) {
    const x = of(s, 'none');
    if (st.length && x.length) console.log(`${c}: ${s}.none − stand.none: ${verdict(side(st), side(x))}`);
    const t = TRIAL[s], y = of(s, t);
    if (st.length && y.length) console.log(`${c}: ${s}.${t} − stand.none: ${verdict(side(st), side(y))}`);
  }
}
