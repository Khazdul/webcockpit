// M58 (stage 100, review r20 F3): the Statistics list's overlay scrollbar, reduced. One build (dist-s100, trial/100s),
// the arm is the label's suffix (series-100-m58.sh): `none` (the thumb colour always), `quiet` (WC_TRIAL=st-bar:quiet:
// the thumb transparent while pinned) and `nobar` (Firefox's GTK overlay scrollbars off, the ceiling). Clients
// chromium (text by S3), firefox and firefox0 (rule W); the text BY TIME as reduce-m55b.mjs (r8 F6).
// Per run: median, p90, the slow tenth's mean of the text, package W and client CPU at rest and in the sends phase,
// and the overlay scrollbar's trace, after the M56 agent's method (review r20 F3): for each kill (send − WC_KILL_LEAD)
// the main surface's commits from 50 ms before to 1100 ms after it that are not the whole window and whose damage
// starts at or right of the list's scrollbar strip (`episodes()`): `pane commits` per kill, and an `episode` where a
// kill has 8 or more (a ~400 ms fade at 60 Hz has 12-45; one without it 0-3). Episodes are counted only over kills while the list
// overflows its view (WC_KILL_WARM fills it before the first send). The verify proves the arm: `wc-st-quiet` on the
// list and a transparent computed scrollbar-color while pinned (quiet), neither (none, nobar), the .prefs file's
// overlay pref line (nobar only), the kills shown against the server's, the list overflowing and pinned at the end.
// Per client: each arm's run medians (min–max, spread) and their mean, B − A by r9 (different only if |Δ| ≥ 1 ms
// and more than either side's spread) for quiet − none, nobar − none, nobar − quiet; episodes per kill.
//   node notes/research/latency/reduce-m58.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s100, or $M58_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M58_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s100') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m58.mjs m58-r1 ...');
  process.exit(2);
}
const ARMS = ['none', 'quiet', 'hide', 'nobar'];
const EP_MIN = Number(process.env.EP_MIN ?? 8);
const TRANSPARENT = /^(transparent|rgba\(0, 0, 0, 0\)) (transparent|rgba\(0, 0, 0, 0\))$/;

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      const [state, arm = '?'] = h[4].split('.');
      cur = { block: h[1], round: h[2], client: h[3], label: h[4], state, arm, idle: null, sendsCost: null, invalid: [], verify: null, verify0: null, header: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c && +c[1] > 0) cur.idle = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.sendsCost = { W: +cs[2], cpu: +cs[3], pics: +cs[4] };
    const k = line.match(/ kills (\d+) \(warm-up (\d+), lead (\d+) ms, gap (\d+) ms, xp \d+(?:, probe (\d+) ms)?\)/);
    if (k) cur.header = { kills: +k[1], warm: +k[2], lead: +k[3], gap: +k[4], probe: k[5] ? +k[5] : 0 };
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
const rectOf = (dpr) => (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };

/** r8 F6: the text by time, rule W and S3 (reduce-m55b.mjs). */
function textByTime(d) {
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane, rect = rectOf(dpr);
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const W = [], S = [], wr = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); S.push(NaN); continue; }
    wr.push(o - t);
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
  return { write: med(wr), W: med(W), W90: p90(W), Wslow: slow(W), nW: W.filter(Number.isFinite).length, S: med(S), S90: p90(S), Sslow: slow(S), nS: S.filter(Number.isFinite).length, sends: d.sends.length - 1 };
}

/**
 * The overlay scrollbar's trace (after the M56 agent's method, corrected by the M58 smoke): for each kill the main
 * surface's commits from 50 ms before to 1100 ms after it that are not the whole window and whose damage starts at
 * or right of the Statistics pane's right edge less 12 CSS px (the thin scrollbar's strip; the map canvas beside it
 * is damaged on every composite, so a burst of composites shows as its rect even where the thumb paints nothing).
 * The slide-ins and the reply damage rects that start further left.
 */
function episodes(d, lead, paneRect) {
  if (!paneRect || !(paneRect[2] > 0)) return null;
  const dpr = d.marks.pane?.[4] ?? 2, rect = rectOf(dpr), x0 = (paneRect[0] + paneRect[2] - 12) * dpr;
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const per = [];
  for (let i = 1; i < d.sends.length; i++) {
    const k = d.sends[i] - lead;
    per.push(commits.filter((c) => c[0] >= k - 50 && c[0] < k + 1100 && c[2].map(rect).some(([x, , w]) => !(x === 0 && w >= 3000) && x >= x0)).length);
  }
  const n = per.filter((x) => x >= EP_MIN).length;
  return { kills: per.length, n, rate: per.length ? n / per.length : NaN, mean: per.length ? per.reduce((a, b) => a + b, 0) / per.length : NaN, per, x0 };
}

const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const base = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.label}`;
    let text = null, ep = null;
    if (fs.existsSync(`${base}.json`)) {
      try {
        const d = JSON.parse(fs.readFileSync(`${base}.json`, 'utf8'));
        text = textByTime(d);
        ep = episodes(d, r.header?.lead ?? 530, r.verify?.st?.rect ?? r.verify0?.st?.rect);
      } catch (e) { text = { error: String(e).slice(0, 60) }; }
    }
    const prefs = fs.existsSync(`${base}.prefs`) ? fs.readFileSync(`${base}.prefs`, 'utf8') : null;
    rows.push({ ...r, text, ep, prefs });
  }
}
const pick = (r) => (r.client === 'chromium' ? [r.text?.S, r.text?.S90, r.text?.Sslow, r.text?.nS] : [r.text?.W, r.text?.W90, r.text?.Wslow, r.text?.nW]);

console.log('# M58 per run: idle W / CPU % / pictures/s (sends W, CPU) | text (Chromium S3, Firefox rule W): median / p90 / slow tenth (n) | kills sent / shown, rows | the list: quiet class, scrollbar-color, overflow, pinned | episodes / kills (pane commits a kill, mean)');
for (const r of rows) {
  const v = r.verify ?? {}, st = v.st, sc = v.sc;
  const [m, p, s, n] = pick(r);
  console.log(
    `${r.block.padEnd(9)} r${r.round} ${r.client.padEnd(8)} ${r.label.padEnd(11)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 5)} % ${fx(r.idle?.pics, 1, 5)}/s (${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 3)} %)`,
    `| ${fx(m)} / ${fx(p)} / ${fx(s)} (${n ?? '-'})`,
    `| kills ${r.header?.kills ?? '-'} / ${st?.count ?? '-'}, ${st?.rows ?? '-'} rows`,
    `| ${sc ? `${sc.cls.includes('wc-st-quiet') ? 'quiet' : '-'}${sc.cls.includes('wc-st-scrolled') ? '+scrolled' : ''} '${sc.bar}' ${sc.sh}/${sc.ch} ${sc.sh - sc.ch - sc.top <= 16 ? 'pinned' : 'UP'}${sc.width === 'none' ? ' w:none' : ''}` : '-'}`,
    `| ep ${r.ep ? `${r.ep.n}/${r.ep.kills} (${fx(r.ep.mean, 1, 0)})` : '-'}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID` : '',
  );
  if (process.env.EP_PER && r.ep) console.log(`    pane commits per kill (x0 ${r.ep.x0}): ${r.ep.per.join(' ')}`);
}

console.log('\n# checks (nothing below this line but the summary: every run as expected)');
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.label}`;
  const v = r.verify, q = v?.q, st = v?.st, sc = v?.sc;
  if (!ARMS.includes(r.arm)) console.log(`${at}: unknown arm ${r.arm}`);
  if (r.state !== 'stats') console.log(`${at}: state ${r.state}, want stats`);
  if (r.invalid.length) console.log(`${at}: ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 70)).join('; ')})`);
  const [m, , , n] = pick(r);
  if (!r.text || r.text.error || !Number.isFinite(m) || !(n > 0.75 * (r.text.sends ?? 0))) console.log(`${at}: text ${r.text?.error ?? `n ${n} of ${r.text?.sends}`}`);
  if (r.client.startsWith('firefox')) {
    const ov = /overlay-scrollbars\.enabled", false/.test(r.prefs ?? ''), fr0 = /frame_rate", 0/.test(r.prefs ?? '');
    if (r.prefs === null) console.log(`${at}: no .prefs file`);
    else if (ov !== (r.arm === 'nobar')) console.log(`${at}: the overlay pref ${ov ? 'is' : 'is not'} in user.js (arm ${r.arm})`);
    if (r.prefs !== null && fr0 !== (r.client === 'firefox0')) console.log(`${at}: layout.frame_rate 0 ${fr0 ? 'is' : 'is not'} in user.js`);
  }
  if (!v) { console.log(`${at}: no end verify`); continue; }
  if (v.t100) console.log(`${at}: window.__wcTrial100 is there (the M55 trial build?)`);
  const flagged = r.arm === 'quiet' || r.arm === 'hide', wantLS = flagged ? `st-bar:${r.arm}` : null;
  if ((q?.trialLS ?? null) !== wantLS) console.log(`${at}: wc-trial '${q?.trialLS}', want ${wantLS ?? 'none'}`);
  if (v.t100s?.bar !== (flagged ? r.arm : 'none')) console.log(`${at}: __wcTrial100s.bar ${v.t100s?.bar ?? 'missing'} (arm ${r.arm})`);
  if (q?.quietClock !== 'timer' || q?.quiet?.tests !== 0) console.log(`${at}: quiet page ${q?.quietClock} tests ${q?.quiet?.tests}`);
  if (!st || st.state !== 'run') { console.log(`${at}: the Statistics pane not in a run (${JSON.stringify(st)?.slice(0, 80)})`); continue; }
  if (st.overOut !== false) console.log(`${at}: the Statistics pane overlaps the output pane (${st.rect})`);
  const kills = r.header?.kills ?? 0;
  if (!(r.header?.probe > 0)) console.log(`${at}: no probe kill in the header`);
  if (!(r.header?.warm >= 20)) console.log(`${at}: only ${r.header?.warm} warm-up kills (WC_KILL_WARM)`);
  if (String(kills) !== st.count) console.log(`${at}: the pane shows ${st.count} kills, the server sent ${kills}`);
  if (!sc) { console.log(`${at}: no list in the verify`); continue; }
  if (!(sc.sh > sc.ch)) console.log(`${at}: the list does not overflow (${sc.sh}/${sc.ch}): nothing to scroll`);
  if (!(sc.sh - sc.ch - sc.top <= 16)) console.log(`${at}: the list is not pinned at the end (top ${sc.top}, ${sc.sh}/${sc.ch})`);
  const quiet = sc.cls.includes('wc-st-quiet'), tr = TRANSPARENT.test(sc.bar ?? '');
  if (quiet !== flagged) console.log(`${at}: wc-st-quiet ${quiet ? 'on' : 'off'} the list (arm ${r.arm})`);
  if (sc.cls.includes('wc-st-scrolled')) console.log(`${at}: wc-st-scrolled on a pinned list`);
  if (tr !== flagged) console.log(`${at}: scrollbar-color '${sc.bar}' while pinned (arm ${r.arm}, want ${flagged ? 'transparent' : 'the thumb colour'})`);
  if ((sc.width === 'none') !== (r.arm === 'hide')) console.log(`${at}: scrollbar-width ${sc.width} while pinned (arm ${r.arm})`);
  if (flagged && TRANSPARENT.test(sc.spaceBar ?? '')) console.log(`${at}: the rows' space inherits the transparent scrollbar-color ('${sc.spaceBar}')`);
  if (r.client === 'firefox' && r.arm === 'none' && r.ep && !(r.ep.rate > 0.5)) console.log(`${at}: default Firefox none: episodes in only ${r.ep.n} of ${r.ep.kills} kills (the flash this trial is about?)`);
}

console.log(`\n# summary per client: arm | idle W min–max (mean) | CPU % | sends W (mean) | sends CPU % (mean) | text median: runs min–max (spread) mean | p90 mean | slow tenth mean | episodes a kill (pane commits a kill); then the differences (r9)`);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
const fin = (a) => a.filter(Number.isFinite);
const side = (rs) => {
  const m = fin(rs.map((r) => pick(r)[0])), p = fin(rs.map((r) => pick(r)[1])), s = fin(rs.map((r) => pick(r)[2]));
  const W = rs.map((r) => r.idle?.W).filter((x) => Number.isFinite(x) && x > 0), C = fin(rs.map((r) => r.idle?.cpu));
  const SW = rs.map((r) => r.sendsCost?.W).filter((x) => Number.isFinite(x) && x > 0), SC = fin(rs.map((r) => r.sendsCost?.cpu));
  const ek = rs.reduce((a, r) => a + (r.ep?.kills ?? 0), 0), en = rs.reduce((a, r) => a + (r.ep?.n ?? 0), 0);
  const pc = mean(fin(rs.map((r) => r.ep?.mean)));
  return { n: rs.length, m, W, C, SW, SC, mm: mean(m), pm: mean(p), sm: mean(s), sp: m.length ? Math.max(...m) - Math.min(...m) : NaN, ep: ek ? en / ek : NaN, pc };
};
const verdict = (a, b) => {
  const d = b.mm - a.mm;
  return Number.isFinite(d) ? `${fx(d, 1, 0)} (${Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level'}), p90 ${fx(b.pm - a.pm, 1, 0)}, slow tenth ${fx(b.sm - a.sm, 1, 0)}, W at rest ${fx(mean(b.W) - mean(a.W), 2, 0)}, sends W ${fx(mean(b.SW) - mean(a.SW), 2, 0)}, sends CPU ${fx(mean(b.SC) - mean(a.SC), 1, 0)} %` : '-';
};
const CL = ['chromium', 'firefox', 'firefox0'];
for (const c of [...new Set(rows.map((r) => r.client))].sort((a, b) => CL.indexOf(a) - CL.indexOf(b))) {
  const arms = {};
  for (const a of ARMS) {
    const rs = rows.filter((r) => r.client === c && r.arm === a);
    if (rs.length) arms[a] = side(rs);
  }
  console.log(`${c} stats${c === 'chromium' ? ' (S3)' : ' (W)'}`);
  for (const [a, x] of Object.entries(arms)) console.log(`  ${a.padEnd(5)} n${x.n} ${rng(x.W, 2)} (${fx(mean(x.W), 2, 0)}) W | ${rng(x.C, 0)} % | ${fx(mean(x.SW), 2, 0)} W | ${fx(mean(x.SC), 0, 0)} % | ${rng(x.m)} (${fx(x.sp, 1, 0)}) ${fx(x.mm, 1, 0)} | ${fx(x.pm, 1, 0)} | ${fx(x.sm, 1, 0)} | ep ${fx(x.ep, 2, 0)} (${fx(x.pc, 1, 0)})`);
  for (const [a, b] of [['none', 'quiet'], ['none', 'hide'], ['none', 'nobar'], ['quiet', 'nobar'], ['hide', 'nobar']]) if (arms[a] && arms[b]) console.log(`  ${b} − ${a}: ${verdict(arms[a], arms[b])}`);
}
