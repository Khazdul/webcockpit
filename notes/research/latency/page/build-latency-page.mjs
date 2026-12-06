#!/usr/bin/env node
// Builds public/latency.html (the latency report of stage 93, ADR 0192; the weather from stage 95's final series,
// ADR 0194) and the charts as standalone SVG files.
//
//   node notes/research/latency/page/build-latency-page.mjs
//
// Every number of the page, in prose, charts and tables, is read from data-93.json beside this file (made from
// the method reviews' numbers by transfer-r6.mjs) and nowhere else. The prose below holds no figure: it asks for
// one by its key (typ, p90, about, fact), and each printed figure sits in a <span data-ref="...">, so
// `grep -o 'data-ref="[^"]*"' public/latency.html` lists them. "Ahead", "behind" and "no difference" are never
// typed either: versus() prints the review's own verdict for the pair. The build fails on a key or a pair that
// the data does not hold, on a sentence whose direction the data no longer carries (assume), on a digit left in
// the prose, and on chart text that collides or leaves the picture.
// The page is static: no script, inline style, inline SVG, fonts from public/fonts.
// The PNG files of the charts are made from out/chart-N.svg by render-charts.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(readFileSync(join(here, 'data-93.json'), 'utf8'));
const DRAFT = D.meta.provisional === true;
const problems = [];
const used = new Set();

// ---------------------------------------------------------------- data access
const mid = ([a, b]) => (a + b) / 2;
const f1 = (v) => v.toFixed(1);
/** A [low, high] pair at one decimal: one number when both print the same. */
const rng = ([a, b], sep = '–') => (f1(a) === f1(b) ? f1(a) : `${f1(a)}${sep}${f1(b)}`);
/** A pair rounded to whole numbers, for "about N". */
const whole = ([a, b], sep = ' to ') => (Math.round(a) === Math.round(b) ? `${Math.round(a)}` : `${Math.round(a)}${sep}${Math.round(b)}`);
/** A gap in words: to the half millisecond under ten, whole above. */
const half = (v) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 2) / 2);
const gapHalf = ([a, b]) => (half(a) === half(b) ? `${half(a)}` : `${half(a)} to ${half(b)}`);
/** The same to whole milliseconds, for the pairs where the review words the gap so. */
const gapWhole = ([a, b]) => whole([a, b]);

/**
 * A measurement. "key@quiet|mid|moving" is a weather row by the state of the sky: the sends of both runs pooled.
 * Firefox rows are by rule W (the first picture of the whole window: review r5, F1), Chromium rows by rule S3.
 */
function M(key) {
  used.add(key);
  if (key.includes('@')) {
    const w = D.weather[key];
    if (!w) throw new Error(`data-93.json has no weather state "${key}"`);
    if (/^ffs?\./.test(key) && w.rule !== 'W') throw new Error(`weather state "${key}" is a Firefox row that is not by rule W`);
    const v = w.rule === 'W' ? w.W : w.S3;
    return { typ: [v[0], v[0]], p90: [v[1], v[1]], sends: w.sends, runs: w.runs };
  }
  const m = D.m[key];
  if (!m) throw new Error(`data-93.json has no measurement "${key}"`);
  if (/^ffs?\.(clear|rain|still|mixed|busy)b?\./.test(key) && m.rule !== 'W') throw new Error(`"${key}" is a Firefox row with the weather on that is not by rule W`);
  return m;
}
function F(key) {
  const f = D.facts[key];
  if (!f) throw new Error(`data-93.json has no fact "${key}"`);
  used.add(`fact:${key}`);
  return f.v;
}

const span = (ref, s) => `<span data-ref="${ref}">${s}</span>`;
/** Prose: the typical reply of a measurement, "12.2" or "10.4 to 11.0". */
const typ = (k) => span(`m:${k}:typ`, rng(M(k).typ, ' to '));
/** Prose: the slowest tenth. */
const p90 = (k) => span(`m:${k}:p90`, rng(M(k).p90, ' to '));
/** Prose: the typical reply in whole milliseconds, "about 12" or "about 10 to 11". */
const about = (k, which = 'typ') => span(`m:${k}:${which}`, `about ${whole(M(k)[which])}`);
/** Prose: a fact. A pair prints as "2 to 3". */
function fact(k) {
  const v = F(k);
  return span(`fact:${k}`, Array.isArray(v) ? (v[0] === v[1] ? `${v[0]}` : v.some((x) => !Number.isInteger(x)) ? `${f1(v[0])} to ${f1(v[1])}` : `${v[0]} to ${v[1]}`) : typeof v === 'number' && v >= 10000 ? v.toLocaleString('en-US').replace(/,/g, '&#8239;') : `${v}`);
}
/** How far the typical reply of a lies from that of b: the middle of each, one decimal. */
const delta = (a, b, which = 'typ') => span(`delta:${a}|${b}:${which}`, f1(mid(M(a)[which]) - mid(M(b)[which])));

/** The review's comparison of two measurements (data.compare), from either side. */
function cmp(a, b) {
  M(a); M(b);
  const c = D.compare.find((x) => x.a === a && x.b === b);
  if (c) return { gap: c.gap, verdict: c.verdict };
  const r = D.compare.find((x) => x.a === b && x.b === a);
  if (!r) throw new Error(`the review compares no "${a}" with "${b}": the page may not either`);
  const flip = { behind: 'ahead', ahead: 'behind', 'maybe-behind': 'maybe-ahead', 'maybe-ahead': 'maybe-behind', level: 'level' };
  return { gap: [-r.gap[1], -r.gap[0]], verdict: flip[r.verdict] };
}
/**
 * The rule of claims: "ahead" and "behind" only where the gap between the runs' extremes clears the run-to-run
 * spread; otherwise "no difference we could measure". The verdict is the review's. Returns one clause with the
 * names set in. words: 'client' (behind, ahead of) or 'state' (later than, sooner than).
 */
function versus(aName, a, bName, b, words = 'client', { whole: toWhole = false } = {}) {
  const { gap: [lo, hi], verdict } = cmp(a, b);
  const gapWords = toWhole ? gapWhole : gapHalf;
  const [behind, ahead] = words === 'client' ? ['behind', 'ahead of'] : ['later than', 'sooner than'];
  let s;
  if (verdict === 'behind') s = `${aName} is about ${gapWords([lo, hi])} ms ${behind} ${bName}`;
  else if (verdict === 'ahead') s = `${aName} is about ${gapWords([-hi, -lo])} ms ${ahead} ${bName}`;
  else if (verdict === 'maybe-behind') s = half(lo) >= 1 ? `${aName} is about ${gapWords([lo, hi])} ms ${behind} ${bName}` : `${aName} is at most about ${half(hi)} ms ${behind} ${bName}`;
  else if (verdict === 'maybe-ahead') s = half(-hi) >= 1 ? `${aName} is about ${gapWords([-hi, -lo])} ms ${ahead} ${bName}` : `${aName} is at most about ${half(-lo)} ms ${ahead} ${bName}`;
  else s = `between ${aName} and ${bName} there is no difference we could measure`;
  return `<span data-ref="cmp:${a}|${b}" data-verdict="${verdict}">${s}</span>`;
}
/**
 * A sentence that states a direction in its own words rests on the data too: name what it assumes here, and the
 * build fails when the review's verdict for the pair is not one of the kinds named.
 */
function assume(what, a, b, kinds) {
  const v = cmp(a, b).verdict;
  if (!kinds.includes(v)) problems.push(`the prose says "${what}", but ${a} against ${b} is "${v}": rewrite the sentence`);
}
/**
 * Prose: only the size of a gap, "3 to 4.5", where the review calls a behind b. which: 'gap' (the typical reply) or
 * 'p90Gap' (the slowest tenth). The build fails when the review does not call it behind by a millisecond or more.
 */
function behindBy(a, b, which = 'gap') {
  M(a); M(b);
  const c = D.compare.find((x) => x.a === a && x.b === b);
  if (!c) throw new Error(`the review compares no "${a}" with "${b}": the page may not either`);
  if (!['behind', 'maybe-behind'].includes(c.verdict) || half(c.gap[0]) < 1) problems.push(`the prose says ${a} is behind ${b}, but the review says "${c.verdict}" (${c.gap.join(' to ')})`);
  return `<span data-ref="cmp:${a}|${b}:${which}" data-verdict="${c.verdict}">${gapHalf(c[which])}</span>`;
}
/** Prose: a fact in whole numbers, "about 6" or "about 4 to 5". */
const aboutFact = (k) => span(`fact:${k}`, `about ${whole(F(k))}`);
/** Prose: the processor's power during the runs of a measurement, W. */
const pkg = (k) => { if (!M(k).packageW) throw new Error(`no packageW for "${k}"`); return span(`m:${k}:packageW`, rng(M(k).packageW, ' to ')); };
/** Chart notes: a fact pair as "47.8 to 48.4". */
const rngF = (k) => rng(F(k), ' to ');
const Cap = (s) => s.replace(/^((?:<[^>]+>)*)([a-z])/, (_, tags, c) => tags + c.toUpperCase());

// ---------------------------------------------------------------- names
const PRODUCT = D.meta.product;
const NAME = { ff: `${PRODUCT} in Firefox`, ffs: `${PRODUCT} in Firefox with the setting`, cr: `${PRODUCT} in Chromium` };

// ---------------------------------------------------------------- drawing
// The page's own dark look. The three hues are slots 3, 1 and 2 of the dataviz reference palette's dark column,
// validated on this surface with all pairs (worst pair: CVD dE 12.8, normal vision 19.4); the weather ramp is one
// hue in three steps, validated as an ordinal ramp. Every row also carries its name, so no reading rests on colour.
const C = {
  panel: '#1a1613', text: '#eadcc3', dim: '#a99a83', gold: '#e9c47c', grid: 'rgba(255,200,130,0.13)',
  tt: '#00a888', mudlet: '#338ced', cockpit: '#e76624',
  wxOff: '#ad4e1d', wxClear: '#e76624', wxRain: '#f6b993',
};
const CW = 0.602; // advance of DejaVu Sans Mono, in em
const r1 = (v) => Math.round(v * 10) / 10;
const escX = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wrap = (s, n) => {
  const out = [''];
  for (const w of s.split(' ')) {
    const last = out[out.length - 1];
    if (last && [...last].length + 1 + [...w].length > n) out.push(w);
    else out[out.length - 1] = last ? `${last} ${w}` : w;
  }
  return out;
};

/** An SVG under construction. It keeps the box of every text, so the build can report overflow and collisions without a browser. */
class Svg {
  constructor() { this.s = ''; this.boxes = []; }
  add(raw) { this.s += raw; }
  text(x, y, str, { size = 13, anchor = 'start', fill = C.text, bold = false } = {}) {
    const w = [...str].length * CW * size;
    const left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    this.boxes.push({ str, anchor, x0: left, x1: left + w, y0: y - size * 0.8, y1: y + size * 0.25 });
    this.s += `<text x="${r1(x)}" y="${r1(y)}" fill="${fill}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`} font-size="${size}"${bold ? ' font-weight="700"' : ''}>${escX(str)}</text>`;
    return w;
  }
  /** slack: how much wider the text may come out than its ideal advance (on a phone the page's charts are drawn small, and glyphs snap to whole pixels). */
  check(name, W, H, slack = 1) {
    for (const b of this.boxes) { const d = (b.x1 - b.x0) * (slack - 1); if (b.anchor !== 'start') b.x0 -= b.anchor === 'end' ? d : d / 2; if (b.anchor !== 'end') b.x1 += b.anchor === 'start' ? d : d / 2; }
    for (const b of this.boxes) if (b.x0 < 0 || b.x1 > W || b.y1 > H) problems.push(`${name}: text outside the picture: "${b.str}" (${Math.round(b.x0)}..${Math.round(b.x1)} of ${W})`);
    for (let i = 0; i < this.boxes.length; i++) for (let j = i + 1; j < this.boxes.length; j++) {
      const a = this.boxes[i], b = this.boxes[j];
      if (a.x0 < b.x1 + 10 && b.x0 < a.x1 + 10 && a.y0 < b.y1 && b.y0 < a.y1) problems.push(`${name}: texts collide: "${a.str}" and "${b.str}"`);
    }
  }
}

const niceMax = (v) => (v <= 18 ? 20 : v <= 27 ? 30 : v <= 37 ? 40 : v <= 46 ? 50 : Math.ceil(v / 20) * 20);
const ticksFor = (max) => { const step = max <= 20 ? 5 : max <= 50 ? 10 : 20; const t = []; for (let v = 0; v <= max; v += step) t.push(v); return t; };
/** A row's printed value: the range of the runs where it is a millisecond or more, else its middle (the tables have every range). */
const shown = (pair, always = false) => (always || pair[1] - pair[0] >= 1 ? rng(pair) : f1(mid(pair)));
const PITCH = 42;
const panelHead = (g, { x, y, title, sub }) => {
  g.text(x, y + 13, title, { size: 13.5, bold: true });
  if (sub) g.text(x, y + 30, sub, { size: 12, fill: C.dim });
  return y + (sub ? 40 : 24);
};

/** A panel of range rows on one axis: filled dot = typical reply, ring = slowest tenth, pale bar = the range of the runs. */
function rangePanel(g, { x, y, w, title, sub, rows, max, refLine }) {
  const x0 = x + 6, x1 = x + w - 8, X = (v) => x0 + (Math.min(v, max) / max) * (x1 - x0);
  const top = panelHead(g, { x, y, title, sub }), bottom = top + rows.length * PITCH + 4;
  for (const v of ticksFor(max)) {
    g.add(`<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`);
    g.text(X(v), bottom + 16, v === max ? `${v} ms` : `${v}`, { size: 12, fill: C.dim, anchor: v === 0 ? 'start' : v === max ? 'end' : 'middle' });
  }
  const refresh = F('refresh');
  if (refresh < max) g.add(`<path d="M${r1(X(refresh))} ${top}V${bottom}" stroke="${C.gold}" stroke-width="1" opacity="0.55"/>`);
  if (refLine) g.add(`<path d="M${r1(X(mid(M(refLine.k).typ)))} ${top}V${bottom}" stroke="${refLine.color}" stroke-width="1.5" opacity="0.6"/>`);
  rows.forEach((row, i) => {
    const ry = top + i * PITCH, cy = ry + 30;
    g.text(x0, ry + 17, row.name);
    if (!row.k) { g.text(x1, ry + 17, 'not measured', { anchor: 'end', fill: C.dim, size: 12 }); return; }
    const m = M(row.k);
    const two = row.k.includes('@') && row.k.startsWith('ff.') && !row.k.endsWith('@quiet'); // the earlier and the later picture: always both
    g.text(x1, ry + 17, `${shown(m.typ, two)} · ${shown(m.p90, two)}`, { anchor: 'end', size: 12 });
    const a = X(mid(m.typ)), b = X(mid(m.p90));
    let s = '';
    for (const which of ['typ', 'p90']) if (m[which][1] - m[which][0] >= 0.5) s += `<rect x="${r1(X(m[which][0]))}" y="${cy - 5}" width="${r1(X(m[which][1]) - X(m[which][0]))}" height="10" rx="3" fill="${row.color}" opacity="0.35"/>`;
    if (b - a > 11) s += `<path d="M${r1(a)} ${cy}H${r1(b - 5)}" stroke="${row.color}" stroke-width="2"/>`;
    s += `<circle cx="${r1(b)}" cy="${cy}" r="4.8" fill="${C.panel}" stroke="${row.color}" stroke-width="2"/>`;
    s += `<circle cx="${r1(a)}" cy="${cy}" r="5.5" fill="${row.color}" stroke="${C.panel}" stroke-width="1.5"/>`;
    g.add(row.dim ? `<g opacity="0.5">${s}</g>` : s);
  });
  return bottom + 26;
}

/** A panel of bars from zero for a fact per row (watts). A pair draws its upper part pale. */
function barPanel(g, { x, y, w, title, sub, rows, max, unit }) {
  const x0 = x + 6, x1 = x + w - 8, X = (v) => x0 + (Math.min(v, max) / max) * (x1 - x0);
  const top = panelHead(g, { x, y, title, sub }), bottom = top + rows.length * PITCH + 4;
  for (let v = 0; v <= max; v += 1) {
    g.add(`<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`);
    g.text(X(v), bottom + 16, v === max ? `${v} ${unit}` : `${v}`, { size: 12, fill: C.dim, anchor: v === 0 ? 'start' : v === max ? 'end' : 'middle' });
  }
  rows.forEach((row, i) => {
    const ry = top + i * PITCH, v = F(row.fact);
    const [lo, hi] = Array.isArray(v) ? v : [v, v];
    g.text(x0, ry + 17, row.name);
    g.text(x1, ry + 17, `${lo === hi ? lo : `${lo}–${hi}`} ${unit}`, { anchor: 'end', size: 12 });
    g.add(`<path d="M${x0} ${ry + 24}H${r1(X(lo) - 4)}a4 4 0 0 1 4 4v4a4 4 0 0 1 -4 4H${x0}z" fill="${row.color}"/>`);
    if (hi > lo) g.add(`<rect x="${r1(X(lo) + 2)}" y="${ry + 24}" width="${r1(X(hi) - X(lo) - 2)}" height="12" rx="3" fill="${row.color}" opacity="0.4"/>`);
  });
  return bottom + 26;
}

/** The key to the marks, set in a flow that wraps at the given width. */
function legend(g, x, y, width, items) {
  let cx = x, cy = y;
  for (const it of items) {
    const off = it.mark === 'none' ? 0 : 22;
    const w = off + [...it.label].length * CW * 12.5 * 1.09 + 18;
    if (cx > x && cx + w - 18 > x + width) { cx = x; cy += 20; }
    const my = cy + 9;
    if (it.mark === 'typ') g.add(`<circle cx="${cx + 8}" cy="${my}" r="5.5" fill="${C.dim}"/>`);
    else if (it.mark === 'p90') g.add(`<circle cx="${cx + 8}" cy="${my}" r="4.8" fill="${C.panel}" stroke="${C.dim}" stroke-width="2"/>`);
    else if (it.mark === 'runs') g.add(`<rect x="${cx + 1}" y="${my - 5}" width="14" height="10" rx="3" fill="${C.dim}" opacity="0.45"/>`);
    else if (it.mark === 'none') { /* words only */ }
    else if (it.mark === 'line') g.add(`<path d="M${cx + 8} ${my - 8}V${my + 8}" stroke="${it.color}" stroke-width="2" opacity="0.8"/>`);
    else if (it.mark === 'refresh') g.add(`<path d="M${cx + 8} ${my - 8}V${my + 8}" stroke="${C.gold}" stroke-width="1.5" opacity="0.8"/>`);
    else g.add(`<rect x="${cx + 1}" y="${my - 5}" width="14" height="10" rx="2" fill="${it.mark}"/>`);
    g.text(cx + off, cy + 13.5, it.label, { size: 12.5, fill: C.dim });
    cx += w;
  }
  return cy + 30;
}

const KEY_MARKS = [
  { mark: 'typ', label: 'typical reply' },
  { mark: 'p90', label: 'slowest tenth: 1 reply in 10 took longer' },
  { mark: 'runs', label: 'lowest to highest run' },
  { mark: 'refresh', label: `one screen refresh, ${F('refresh')} ms` },
];
// What the two numbers at the right of a row are (review r4-reader, A5 and B9).
const KEY_NUMBERS = [
  { mark: 'none', label: 'numbers: typical · slowest tenth, in ms' },
  { mark: 'none', label: 'a range: lowest to highest run' },
  { mark: 'none', label: 'one number: runs within 1 ms, the middle' },
];
/** What every chart says about its measure, since a chart travels without the page (review r4-reader, A4). */
const MEASURE = "Milliseconds from the game's reply reaching the computer to the client handing over its picture with the text; shorter is better. Network not included; one Linux laptop.";
const EARLY_PICTURE = 'While the weather shows through its own worker canvases (a moving sky, and every sky before this version), Firefox hands over a picture of the weather alone just before the one with the new text; every time is to the one with the text';

// ---------------------------------------------------------------- the charts
const SET_NOTE = 'Firefox + setting: layout.frame_rate set to 0 in about:config.';
const HIDDEN_NOTE = 'MMapper\'s own window was hidden, which is its best case; its map was not timed.';
const row = (name, k, color, dim = false) => ({ name, k, color, dim });
const B3 = [['ff', 'Firefox'], ['ffs', 'Firefox + setting'], ['cr', 'Chromium']];
const clients = (tt, mudlet, ff, ffs, cr) => [
  row('tt++ through MMapper', tt, C.tt), row('Mudlet through MMapper', mudlet, C.mudlet),
  row(`${PRODUCT}, Firefox`, ff, C.cockpit), row(`${PRODUCT}, Firefox + setting`, ffs, C.cockpit), row(`${PRODUCT}, Chromium`, cr, C.cockpit),
];

const CHARTS = [
  {
    id: 1, file: 'chart-1-clients',
    title: `${PRODUCT}, tt++ and Mudlet: from the game's reply to the picture`,
    subtitle: `${MEASURE} tt++ (in kitty) and Mudlet through MMapper (its window hidden). ${PRODUCT} with its weather effects off. Power profile balanced.`,
    share: [[0, 2], [1, 3]],
    legend: [...KEY_MARKS, ...KEY_NUMBERS],
    panels: [
      { title: 'Plain text arrives on its own', sub: 'a fight round, a tell', rows: clients('tt.mm.text.own', 'mudlet.mm.text.own', 'ff.off.text.own', 'ffs.off.text.own', 'cr.off.text.own') },
      { title: 'A room arrives on its own', sub: 'you follow your leader; time to the text', rows: clients('tt.mm.room.own', 'mudlet.mm.room.own', 'ff.off.map.own', 'ffs.off.map.own', 'cr.off.map.own') },
      { title: 'Plain text after your own command', sub: 'you typed, the game answers', rows: clients('tt.mm.text.cmd', 'mudlet.mm.text.cmd', 'ff.off.text.cmd', 'ffs.off.text.cmd', 'cr.off.text.cmd') },
      { title: 'A room after your own command', sub: 'a step or a look; time to the text', rows: clients('tt.mm.room.cmd', 'mudlet.mm.room.cmd', 'ff.off.map.cmd', null, null) },
    ],
    notes: [SET_NOTE, HIDDEN_NOTE, `Every time is to the text: ${PRODUCT}'s own map picture follows ${rngF('mapPicture.ff')} ms after the reply in Firefox (${rngF('mapPicture.ffs')} ms with the setting, ${rngF('mapPicture.cr')} ms in Chromium).`, `A room is not the same work in both: MMapper reads it for the terminals, ${PRODUCT} moves its own map.`, `The connection between MMapper and the game was encrypted; ${PRODUCT}'s connection was not.`, 'Mudlet: two runs per figure.'],
  },
  {
    id: 2, file: 'chart-2-mmapper',
    axisMax: 30, // keeps the two vertical lines clear of the values printed at the right
    title: 'tt++ and Mudlet with and without MMapper',
    subtitle: `${MEASURE} The client connected straight to the game and through MMapper (its window hidden), for text that arrives on its own. ${PRODUCT} in Firefox (weather effects off) has its own map. Power profile balanced.`,
    share: [[0], [1]],
    legend: [...KEY_MARKS, { mark: 'line', color: C.cockpit, label: `${PRODUCT} in Firefox, typical` }, ...KEY_NUMBERS],
    panels: [
      { title: 'Plain text', sub: 'MMapper passes it on', refLine: { k: 'ff.off.text.own', color: C.cockpit }, rows: [
        row('tt++ direct', 'tt.direct.text.own', C.tt, true), row('tt++ through MMapper', 'tt.mm.text.own', C.tt),
        row('Mudlet direct', 'mudlet.direct.text.own', C.mudlet, true), row('Mudlet through MMapper', 'mudlet.mm.text.own', C.mudlet),
        row(`${PRODUCT}, Firefox`, 'ff.off.text.own', C.cockpit),
      ] },
      { title: 'A room', sub: 'MMapper reads it; its window was hidden', refLine: { k: 'ff.off.map.own', color: C.cockpit }, rows: [
        row('tt++ direct', 'tt.direct.room.own', C.tt, true), row('tt++ through MMapper', 'tt.mm.room.own', C.tt),
        row('Mudlet direct', 'mudlet.direct.room.own', C.mudlet, true), row('Mudlet through MMapper', 'mudlet.mm.room.own', C.mudlet),
        row(`${PRODUCT}, Firefox`, 'ff.off.map.own', C.cockpit),
      ] },
    ],
    notes: [HIDDEN_NOTE, `The connection between MMapper and the game was encrypted; the direct runs and ${PRODUCT}'s connection were not. Through MMapper a room has one more line. Mudlet: two runs per figure. In the room panel ${PRODUCT} moves its own map, and the time is to the text.`],
  },
  {
    id: 3, file: 'chart-3-weather',
    title: `What the weather effects change in ${PRODUCT}`,
    subtitle: `${MEASURE} ${PRODUCT} with its weather effects off and on, on a sky we set for the test: still (a settled clear day, ${F('sky.fps.still')} pictures a second), moving (birds always in it, ${F('sky.fps.busy')} a second), and mixed (${F('sky.mixed.on')} seconds of birds, ${F('sky.mixed.off')} without). Plain text; power profile balanced.`,
    share: [[0], [1, 2]],
    legend: [...KEY_MARKS, { mark: C.wxOff, label: 'weather off' }, { mark: C.wxClear, label: 'still sky' }, { mark: C.wxRain, label: 'a sky that moves, all or part of the time' }, ...KEY_NUMBERS],
    panels: [
      { title: 'Text arrives on its own', rows: B3.flatMap(([b, n]) => [
        row(`${n}, weather off`, `${b}.off95.text.own`, C.wxOff), row(`${n}, still`, `${b}.still.text.own`, C.wxClear),
        row(`${n}, mixed`, `${b}.mixed.text.own`, C.wxRain), row(`${n}, moving`, `${b}.busy.text.own`, C.wxRain),
      ]) },
      { title: 'After your own command', rows: B3.flatMap(([b, n]) => [
        row(`${n}, weather off`, `${b}.off95.text.cmd`, C.wxOff), row(`${n}, still`, `${b}.still.text.cmd`, C.wxClear),
        row(`${n}, mixed`, `${b}.mixed.text.cmd`, C.wxRain), row(`${n}, moving`, `${b}.busy.text.cmd`, C.wxRain),
      ]) },
      { kind: 'bar', title: 'Extra power with the weather on', sub: 'watts, the processor, text on its own', unit: 'W', max: 5, rows: B3.flatMap(([b, n]) => [{ name: `${n}, still`, fact: `power95.${b}.still`, color: C.wxClear }, { name: `${n}, mixed`, fact: `power95.${b}.mixed`, color: C.wxRain }]) },
    ],
    notes: [SET_NOTE, `This version shows a still sky through the page's own canvases and a moving one, as before, through the weather's worker canvases; the mixed sky switches between the two. Two runs a row, in the same series as tt++ through MMapper. ${EARLY_PICTURE}. With the setting the time to that picture may read up to about ${F('ruleW.ffs.over')} ms late where the worker canvases show. Rain was not run in this series: it moves, and shows through the worker canvases, as before.`],
  },
  {
    id: 4, file: 'chart-4-power-profile',
    title: 'The laptop\'s power profile: balanced against performance',
    subtitle: `${MEASURE} The laptop's power profile on balanced and on performance. Plain text, ${PRODUCT} with its weather effects off, tt++ (in kitty) connected straight to the game. Mudlet, MMapper, rooms, the map and the weather were not run on performance.`,
    share: [[0], [1]],
    legend: [...KEY_MARKS, { mark: C.dim, label: 'pale marks: balanced' }, ...KEY_NUMBERS],
    panels: [
      { title: 'Plain text arrives on its own', rows: [
        row('tt++ direct, balanced', 'tt.bal.text.own', C.tt, true), row('tt++ direct, performance', 'tt.perf.text.own', C.tt),
        row('Firefox, balanced', 'ff.bal.text.own', C.cockpit, true), row('Firefox, performance', 'ff.perf.text.own', C.cockpit),
        row('Chromium, balanced', 'cr.bal.text.own', C.cockpit, true), row('Chromium, performance', 'cr.perf.text.own', C.cockpit),
      ] },
      { title: 'Plain text after your own command', rows: [
        row('tt++ direct, balanced', 'tt.bal.text.cmd', C.tt, true), row('tt++ direct, performance', 'tt.perf.text.cmd', C.tt),
        row('Firefox, balanced', 'ff.bal.text.cmd', C.cockpit, true), row('Firefox, performance', 'ff.perf.text.cmd', C.cockpit),
        row('Firefox + setting, balanced', 'ffs.bal.text.cmd', C.cockpit, true), row('Firefox + setting, performance', 'ffs.perf.text.cmd', C.cockpit),
        row('Chromium, balanced', 'cr.bal.text.cmd', C.cockpit, true), row('Chromium, performance', 'cr.perf.text.cmd', C.cockpit),
      ] },
    ],
    notes: [SET_NOTE, 'One Linux laptop, two runs per row. Firefox + setting was not run for text on its own.'],
  },
  {
    id: 5, file: 'chart-5-rhythm',
    title: 'Firefox: what the page is drawing when the text comes',
    subtitle: `${MEASURE} ${PRODUCT} in Firefox as installed, plain text, by what the page was drawing when the text came. The measurements suggest that Firefox sends a picture at once when the page has drawn nothing for a moment, and otherwise waits for the screen's next refresh. Power profile balanced.`,
    share: [[0]],
    sharePw: 600,
    legend: [...KEY_MARKS, ...KEY_NUMBERS],
    panels: [
      { title: 'While the text came, the page was showing ...', rows: [
        row('nothing that moves', 'ff.off.text.own', C.cockpit),
        row('spell countdowns (no effect)', 'ff.stones.text.own', C.cockpit),
        row('a blinking cursor', 'ff.blink.text.own', C.cockpit),
        row('the weather, a still sky', 'ff.still.text.own', C.cockpit),
        row('the weather, a mixed sky', 'ff.mixed.text.own', C.cockpit),
        row('the weather, a moving sky', 'ff.busy.text.own', C.cockpit),
        row('your own key press', 'ff.off.text.cmd', C.cockpit),
        row('the same, Firefox + setting', 'ffs.off.text.cmd', C.cockpit),
      ] },
    ],
    notes: [SET_NOTE, `Weather effects off except in the three weather rows, which come from a series of their own on a sky set for the test (the chart of the weather). ${EARLY_PICTURE}.`],
  },
];

/**
 * One chart as SVG. On the page: one column, 428 units wide. Standalone (to share as a picture): with its title,
 * subtitle, source line and background, the panels in columns, drawn 1028 units wide and shown at 1200 px, so
 * that the smallest text is 14 px there.
 */
const SHARE_SCALE = 1200 / 1028;
function drawChart(def, standalone) {
  const g = new Svg();
  const columns = standalone ? def.share : [def.panels.map((_, i) => i)];
  const gap = 36, pad = standalone ? 24 : 4;
  const pw = standalone ? def.sharePw ?? (1028 - pad * 2 - gap * (columns.length - 1)) / columns.length : 420;
  const W = pad * 2 + columns.length * pw + (columns.length - 1) * gap;
  let y = pad;
  if (standalone) {
    for (const line of wrap(def.title, Math.floor((W - pad * 2) / (CW * 20)))) { g.text(pad, y + 20, line, { size: 20, bold: true, fill: '#fff1d8' }); y += 28; }
    y += 2;
    for (const line of wrap(def.subtitle, Math.floor((W - pad * 2) / (CW * 13)))) { g.text(pad, y + 13, line, { size: 13, fill: C.dim }); y += 19; }
    if (DRAFT) { g.text(pad, y + 14, 'DRAFT NUMBERS', { size: 13, bold: true, fill: C.gold }); y += 20; }
    y += 12;
  }
  y = legend(g, pad, y, W - pad * 2, def.legend);
  // one axis for every range panel of the chart
  let top = 0;
  for (const p of def.panels) if (p.kind !== 'bar') for (const r of p.rows) if (r.k) top = Math.max(top, M(r.k).p90[1]);
  const max = Math.max(niceMax(top), def.axisMax ?? 0);
  let bottom = y;
  columns.forEach((col, c) => {
    let cy = y;
    for (const i of col) {
      const p = def.panels[i], at = { x: pad + c * (pw + gap), y: cy, w: pw, ...p };
      cy = (p.kind === 'bar' ? barPanel(g, at) : rangePanel(g, { ...at, max })) + 8;
    }
    bottom = Math.max(bottom, cy);
  });
  y = bottom;
  const noteChars = Math.floor((W - pad * 2) / (CW * 12 * (standalone ? 1 : 1.09)));
  for (const line of wrap(def.notes.join(' '), noteChars)) { g.text(pad, y + 10, line, { size: 12, fill: C.dim }); y += 17; }
  if (standalone) { y += 10; for (const line of wrap(D.meta.source, noteChars)) { g.text(pad, y + 10, line, { size: 12, fill: C.dim }); y += 17; } }
  const H = Math.ceil(y + pad);
  g.check(`chart ${def.id}${standalone ? ' (standalone)' : ''}`, W, H, standalone ? 1 : 1.09);
  return { body: g.s, W, H };
}

/** What a chart shows, in words, for readers who cannot see it. */
function describe(def) {
  const out = [];
  for (const p of def.panels) {
    const rows = p.rows.map((r) => {
      if (r.fact) { const v = F(r.fact); return `${r.name}: ${Array.isArray(v) ? v.join(' to ') : v} ${p.unit}`; }
      if (!r.k) return `${r.name}: not measured`;
      const m = M(r.k);
      return `${r.name}: typical ${rng(m.typ, ' to ')} ms, slowest tenth ${rng(m.p90, ' to ')} ms`;
    });
    out.push(`${p.title}. ${rows.join('. ')}.`);
  }
  return out.join(' ');
}

const HALO = `text{paint-order:stroke;stroke:${C.panel};stroke-width:5px;stroke-linejoin:round}`;
function pageSvg(def) {
  const { body, W, H } = drawChart(def, false);
  return `<svg data-ref="chart:${def.id}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="c${def.id}-t c${def.id}-d"><title id="c${def.id}-t">${escX(def.title)}</title><desc id="c${def.id}-d">${escX(describe(def))}</desc>${body}</svg>`;
}
function standaloneSvg(def) {
  const { body, W, H } = drawChart(def, true);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Built by notes/research/latency/page/build-latency-page.mjs from data-93.json: do not edit.${DRAFT ? ' DRAFT: provisional numbers.' : ''} -->
<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * SHARE_SCALE)}" height="${Math.round(H * SHARE_SCALE)}" viewBox="0 0 ${W} ${H}" font-family="'DejaVu Sans Mono', ui-monospace, Menlo, Consolas, monospace">
<title>${escX(def.title)}</title><desc>${escX(describe(def))}</desc>
<style>${HALO}</style>
<rect width="${W}" height="${H}" fill="${C.panel}"/>
${body}
</svg>
`;
}
const figure = (id, says) => {
  const def = CHARTS.find((c) => c.id === id);
  return `<figure id="chart-${id}">
<h3>${escX(def.title)}</h3>
<p class="what" data-ref="chart:${def.id}:subtitle">${escX(def.subtitle)}</p>
${pageSvg(def)}
<figcaption><b>What this says:</b> ${says}</figcaption>
<p class="dl">This chart as a picture to share: <a href="latency/${def.file}.png">PNG</a></p>
</figure>`;
};

// ---------------------------------------------------------------- tables
const cell = (k, which) => span(`m:${k}:${which}`, rng(M(k)[which]));
const tr = (name, k) => (k
  ? `<tr><th scope="row">${name}</th><td>${cell(k, 'typ')}</td><td>${cell(k, 'p90')}</td><td>${span(`m:${k}:runs`, `${M(k).runs}`)}</td></tr>`
  : `<tr><th scope="row">${name}</th><td colspan="3">not measured</td></tr>`);
const table = (caption, rows, last = 'Runs') => `<div class="scroll" tabindex="0" role="region" aria-label="Table: ${caption}">
<table>
<caption>${caption}</caption>
<thead><tr><th scope="col">Milliseconds</th><th scope="col">Typical</th><th scope="col">Slowest tenth</th><th scope="col">${last}</th></tr></thead>
<tbody>
${rows.map(([n, k]) => tr(n, k)).join('\n')}
</tbody>
</table>
</div>`;
const BR = [['ff', 'Firefox'], ['ffs', 'Firefox with the setting'], ['cr', 'Chromium']];
const TERM = [['tt', 'tt++ in kitty'], ['mudlet', 'Mudlet']];
const termRows = (content, trigger) => TERM.flatMap(([c, n]) => [[`${n}, direct`, `${c}.direct.${content}.${trigger}`], [`${n}, through MMapper`, `${c}.mm.${content}.${trigger}`]]);
const termTables = [
  table('tt++ and Mudlet: plain text arriving on its own', termRows('text', 'own')),
  table('tt++ and Mudlet: a room arriving on its own', termRows('room', 'own')),
  table('tt++ and Mudlet: plain text after a command', termRows('text', 'cmd')),
  table('tt++ and Mudlet: a room after a command', termRows('room', 'cmd')),
].join('\n');
const skyRow = (b, n, scene, sceneName, state, stateName) => (D.weather[`${b}.${scene}@${state}`] ? [[`${n}, ${sceneName}: ${stateName}`, `${b}.${scene}@${state}`]] : []);
const skyTable = table(`${PRODUCT}, weather effects on a sky set for the test: this version and the one before it`, [
  ['tt++ through MMapper: text on its own', 'tt.mm95.text.own'], ['tt++ through MMapper: after a command', 'tt.mm95.text.cmd'],
  ...BR.flatMap(([b, n]) => ['own', 'cmd'].flatMap((sc) => {
    const scene = sc === 'own' ? 'text on its own' : 'after a command';
    return [[`${n}, weather off: ${scene}`, `${b}.off95.text.${sc}`],
      ...[['still', 'still sky'], ['mixed', 'mixed sky'], ['busy', 'moving sky']].flatMap(([k, name]) => [[`${n}, ${name}: ${scene}`, `${b}.${k}.text.${sc}`], [`${n}, ${name}: ${scene}, the version before`, `${b}.${k}b.text.${sc}`]])];
  })),
]);
const cockpitTables = [
  skyTable,
  table(`${PRODUCT}, weather effects off, a still page`, BR.flatMap(([b, n]) => [
    [`${n}: text on its own`, `${b}.off.text.own`], [`${n}: text on its own, the map moves`, `${b}.off.map.own`],
    [`${n}: after a command`, `${b}.off.text.cmd`], [`${n}: after a command, the map moves`, b === 'ff' ? 'ff.off.map.cmd' : null],
  ])),
  table(`Before this version, weather effects on: each run as it fell (a quiet and a moving sky mixed)`, BR.flatMap(([b, n]) => [
    [`${n}, clear day: text on its own`, `${b}.clear.text.own`], [`${n}, clear day: text on its own, the map moves`, `${b}.clear.map.own`],
    [`${n}, clear day: after a command`, `${b}.clear.text.cmd`], [`${n}, rain: text on its own`, `${b}.rain.text.own`],
  ])),
  table(`Before this version, weather effects on: the same replies by the state of the sky`, BR.flatMap(([b, n]) => [
    ...skyRow(b, n, 'clear.text.own', 'text on its own', 'quiet', 'quiet sky'), ...skyRow(b, n, 'clear.text.own', 'text on its own', 'moving', 'moving sky'),
    ...skyRow(b, n, 'clear.map.own', 'the map moves', 'quiet', 'quiet sky'), ...skyRow(b, n, 'clear.map.own', 'the map moves', 'moving', 'moving sky'),
    ...skyRow(b, n, 'clear.text.cmd', 'after a command', 'quiet', 'quiet sky'), ...skyRow(b, n, 'clear.text.cmd', 'after a command', 'mid', 'quiet sky'), ...skyRow(b, n, 'clear.text.cmd', 'after a command', 'moving', 'moving sky'),
    ...['mid', 'moving'].flatMap((st) => skyRow(b, n, 'rain.text.own', 'rain', st, `about ${span(`weather:${b}.rain.text.own@${st}:pictures`, `${D.weather[`${b}.rain.text.own@${st}`].picturesPerSBefore}`)} pictures a second`)),
  ])),
  table(`${PRODUCT}, weather effects off, other page states, text on its own`, BR.flatMap(([b, n]) => [
    [`${n}: the cursor blinks`, `${b}.blink.text.own`], [`${n}: spell countdowns running`, `${b}.stones.text.own`], [`${n}: the map pane closed`, `${b}.nomap.text.own`],
  ])),
  table('The laptop\'s power profile: plain text, weather effects off, tt++ direct', [
    ...[['tt', 'tt++ in kitty, direct'], ['ff', 'Firefox'], ['cr', 'Chromium']].flatMap(([b, n]) => [[`${n}: text on its own, balanced`, `${b}.bal.text.own`], [`${n}: text on its own, performance`, `${b}.perf.text.own`]]),
    ...[['tt', 'tt++ in kitty, direct'], ['ff', 'Firefox'], ['ffs', 'Firefox with the setting'], ['cr', 'Chromium']].flatMap(([b, n]) => [[`${n}: after a command, balanced`, `${b}.bal.text.cmd`], [`${n}: after a command, performance`, `${b}.perf.text.cmd`]]),
  ]),
  table(`${PRODUCT} before the changes to the map and the cursor, weather effects off`, [
    ['Firefox: text on its own', 'ff.before.text.own'], ['Firefox: text on its own, the map moves', 'ff.before.map.own'], ['Firefox: after a command', 'ff.before.text.cmd'],
    ['Firefox with the setting: text on its own', 'ffs.before.text.own'], ['Firefox with the setting: the map moves', 'ffs.before.map.own'], ['Firefox with the setting: after a command', 'ffs.before.text.cmd'],
    ['Chromium: text on its own, the map moves', 'cr.before.map.own'],
  ]),
].join('\n');
const totalRuns = span('sum:runs', `${F('runs.M7') + F('runs.M8') + F('runs.M9') + F('runs.M10')}`);

// ---------------------------------------------------------------- prose
const says1 = [
  `Plain text on its own: ${versus(NAME.ff, 'ff.off.text.own', 'tt++', 'tt.mm.text.own')} and ${versus('it', 'ff.off.text.own', 'Mudlet', 'mudlet.mm.text.own').replace('it is ', '')}; ${versus('Chromium', 'cr.off.text.own', 'tt++', 'tt.mm.text.own')}.`,
  `A room on its own: ${versus(NAME.ff, 'ff.off.map.own', 'tt++', 'tt.mm.room.own')}, and ${versus('it', 'ff.off.map.own', 'Mudlet', 'mudlet.mm.room.own')}; in the slowest tenth the three do not differ (${p90('ff.off.map.own')}, ${p90('tt.mm.room.own')} and ${p90('mudlet.mm.room.own')} ms).`,
  `Plain text after your own command is where a browser is furthest behind: ${versus('Firefox as installed', 'ff.off.text.cmd', 'tt++', 'tt.mm.text.cmd')}, ${versus('Chromium', 'cr.off.text.cmd', 'tt++', 'tt.mm.text.cmd')}, and ${versus('Firefox with the setting', 'ffs.off.text.cmd', 'tt++', 'tt.mm.text.cmd')}.`,
  `A room after your own command was measured in Firefox as installed only: ${versus('it', 'ff.off.map.cmd', 'tt++', 'tt.mm.room.cmd')}.`,
  `Every time is to the text, not to the map. All of this is with the weather effects off and the power profile on balanced; the next charts show what those two change.`,
].join(' ');

const says2 = [
  `Without MMapper, ${versus('Firefox', 'ff.off.text.own', 'tt++', 'tt.direct.text.own')} for plain text, and ${versus('it', 'ff.off.text.own', 'Mudlet', 'mudlet.direct.text.own', 'client', { whole: true }).replace('it is ', '')}.`,
  `Plain text through MMapper comes a little later: the typical reply about ${delta('tt.mm.text.own', 'tt.direct.text.own')} ms later for tt++ (${fact('mm.cost.tt.text.own')} ms between the runs&#8217; extremes) and ${fact('mm.cost.mudlet.text.own')} ms later for Mudlet.`,
  `A room costs more: ${fact('mm.cost.tt.room.own')} ms for tt++ and ${fact('mm.cost.mudlet.room.own')} ms for Mudlet when the room arrives on its own, ${fact('mm.cost.tt.room.cmd')} and ${fact('mm.cost.mudlet.room.cmd')} ms after a command. MMapper reads the room and moves its map before it passes the text on, and through MMapper a room has one more line; the runs do not separate the two.`,
  `The slowest tenth of the rooms is ${fact('mm.cost.tt.room.own.p90')} ms later for tt++ on its own and ${fact('mm.cost.tt.room.cmd.p90')} ms after a command, and about ${fact('mm.cost.mudlet.room.own.p90')} ms later for Mudlet.`,

].join(' ');

const says3 = [
  `<strong>Firefox as installed</strong>: under a still sky, ${versus('text that arrives on its own', 'ff.still.text.own', 'with the weather off', 'ff.off95.text.own', 'state')} (${typ('ff.still.text.own')} against ${typ('ff.off95.text.own')} ms), and the slowest tenth is ${p90('ff.still.text.own')} ms against ${p90('ff.off95.text.own')} ms. ${Cap(versus('this version', 'ff.still.text.own', 'the one before it', 'ff.stillb.text.own', 'state'))} under the same sky (${typ('ff.stillb.text.own')} ms then). Under a mixed sky ${versus('the text', 'ff.mixed.text.own', 'with the weather off', 'ff.off95.text.own', 'state')}, and ${versus('this version', 'ff.mixed.text.own', 'the one before', 'ff.mixedb.text.own', 'state')}. Under a sky that moves all the time both versions show the worker canvases: ${versus('the text', 'ff.busy.text.own', 'with the weather off', 'ff.off95.text.own', 'state')}.`,
  `<strong>With the Firefox setting</strong>, under a still sky and for text that arrives on its own, ${versus('the weather on', 'ffs.still.text.own', 'the weather off', 'ffs.off95.text.own', 'state')} (${typ('ffs.still.text.own')} against ${typ('ffs.off95.text.own')} ms; the version before took ${typ('ffs.stillb.text.own')} ms), and under a mixed sky ${versus('the text', 'ffs.mixed.text.own', 'with the weather off', 'ffs.off95.text.own', 'state')}.`,
  `<strong>After your own command</strong>, in Firefox as installed ${versus('the reply under a still sky', 'ff.still.text.cmd', 'with the weather off', 'ff.off95.text.cmd', 'state')}, and ${versus('this version', 'ff.still.text.cmd', 'the one before', 'ff.stillb.text.cmd', 'state')}; with the setting, for the reply under a still sky, ${versus('the weather on', 'ffs.still.text.cmd', 'the weather off', 'ffs.off95.text.cmd', 'state')}.`,
  `<strong>Chromium:</strong> ${versus('this version', 'cr.still.text.own', 'the one before it', 'cr.stillb.text.own', 'state')} under a still sky (${typ('cr.still.text.own')} against ${typ('cr.stillb.text.own')} ms; ${typ('cr.off95.text.own')} ms with the weather off). A sky that moves all the time costs it more, in both versions: ${versus('text that arrives on its own', 'cr.busy.text.own', 'with the weather off', 'cr.off95.text.own', 'state')}.`,
  `<strong>Power:</strong> a still sky cost ${fact('power95.ff.still')} W more in Firefox and ${fact('power95.cr.still')} W more in Chromium than the weather off; a sky that moved all the time ${fact('power95.ff.busy')} W in Firefox, ${fact('power95.ffs.busy')} W with the setting and ${fact('power95.cr.busy')} W in Chromium.`,
].join(' ');

const says4 = [
  `On performance, ${versus('Firefox', 'ff.perf.text.own', 'tt++ connected directly', 'tt.perf.text.own')} for plain text that arrives on its own (${typ('ff.perf.text.own')} against ${typ('tt.perf.text.own')} ms), and its slowest tenth is sooner (${p90('ff.perf.text.own')} against ${p90('tt.perf.text.own')} ms).`,
  `After a command, ${versus('Firefox with the setting', 'ffs.perf.text.cmd', 'tt++ connected directly', 'tt.perf.text.cmd')} (${typ('ffs.perf.text.cmd')} against ${typ('tt.perf.text.cmd')} ms); ${versus('Firefox as installed', 'ff.perf.text.cmd', 'tt++', 'tt.perf.text.cmd')} and ${versus('Chromium', 'cr.perf.text.cmd', 'tt++', 'tt.perf.text.cmd')}.`,
  `tt++ itself gains ${fact('profile.gain.tt.text.own')} ms for text on its own and ${fact('profile.gain.tt.text.cmd')} ms after a command. This holds for plain text with the weather off on one laptop, two runs per row; nothing else was run on performance.`,
].join(' ');

const says5 = [
  `On a still page the typical reply and the slowest tenth are close together (${typ('ff.off.text.own')} and ${p90('ff.off.text.own')} ms), and running spell countdowns change nothing we could measure.`,
  `With a blinking cursor, ${versus('the typical reply', 'ff.blink.text.own', 'on a still page', 'ff.off.text.own', 'state')}, but the slowest tenth is ${p90('ff.blink.text.own')} ms: by our reading, those are the replies that came just after a blink.`,
  `Under a still sky the typical reply took ${typ('ff.still.text.own')} ms, with the slowest tenth at ${p90('ff.still.text.own')} ms: by our reading the replies that come just after one of its few pictures wait for the next refresh, and the others do not. A sky that moves all the time took ${typ('ff.busy.text.own')} ms; it shows through the weather&#8217;s worker canvases, which cost Firefox more (<a href="#why">below</a>).`,
  `After your own key press the typical reply took ${typ('ff.off.text.cmd')} ms, and ${typ('ffs.off.text.cmd')} ms when Firefox had the setting.`,
].join(' ');

const draftBanner = DRAFT ? `<p class="draft" role="note"><strong>Draft.</strong> The numbers on this page are provisional. Not for sharing.</p>` : '';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How fast is ${PRODUCT}? Response time beside tt++ and Mudlet</title>
<meta name="description" content="Measured for MUME players: how long ${PRODUCT} in Firefox and Chromium takes from the game's text arriving to the text being in its picture, beside tt++ and Mudlet with and without MMapper, what the weather effects and a laptop's power profile change, and what you can do.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<!-- Built by notes/research/latency/page/build-latency-page.mjs from data-93.json: change the numbers there, not here. -->
<style>
@font-face { font-family: "Cinzel"; font-weight: 700; font-style: normal; font-display: swap; src: url("fonts/Cinzel-Bold-latin.woff2") format("woff2"); }
@font-face { font-family: "Cormorant Garamond"; font-weight: 500; font-style: normal; font-display: swap; src: url("fonts/CormorantGaramond-Medium-latin.woff2") format("woff2"); }
@font-face { font-family: "Cormorant Garamond"; font-weight: 500; font-style: italic; font-display: swap; src: url("fonts/CormorantGaramond-MediumItalic-latin.woff2") format("woff2"); }
@font-face { font-family: "Cormorant Garamond"; font-weight: 600; font-style: normal; font-display: swap; src: url("fonts/CormorantGaramond-SemiBold-latin.woff2") format("woff2"); }
@font-face { font-family: "DejaVu Sans Mono"; font-weight: 400; font-style: normal; font-display: swap; src: local("DejaVu Sans Mono"), url("fonts/DejaVuSansMono.woff2") format("woff2"); }
@font-face { font-family: "DejaVu Sans Mono"; font-weight: 700; font-style: normal; font-display: swap; src: local("DejaVu Sans Mono Bold"), url("fonts/DejaVuSansMono-Bold.woff2") format("woff2"); }

:root {
  color-scheme: dark;
  --bg: #12100e;
  --panel: ${C.panel};
  --text: ${C.text};
  --dim: ${C.dim};
  --head: #d6bf96;
  --gold: ${C.gold};
  --rule: rgba(255, 200, 130, 0.18);
  --serif: "Cormorant Garamond", Georgia, "Times New Roman", serif;
  --display: "Cinzel", Georgia, "Times New Roman", serif;
  --mono: "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg) radial-gradient(120% 60rem at 50% -10rem, #241d17 0%, rgba(18, 16, 14, 0) 70%) no-repeat;
  color: var(--text);
  font: 500 1.3125rem/1.6 var(--serif);
  font-variant-numeric: lining-nums tabular-nums;
}
main, .top, .foot { max-width: 41rem; margin: 0 auto; padding: 0 1.25rem; }
.top { padding-top: 1.5rem; font: 400 0.8125rem/1.4 var(--mono); }
a { color: var(--gold); text-decoration-thickness: 1px; text-underline-offset: 0.18em; }
a:hover { color: #fff1d8; }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; border-radius: 2px; }
h1 { margin: 2.2rem 0 0.8rem; font: 700 clamp(1.7rem, 5.6vw, 2.6rem)/1.15 var(--display); letter-spacing: 0.03em; color: #fff1d8; text-wrap: balance; }
.sub { margin: 0 0 1.4rem; font-size: 1.1rem; line-height: 1.45; font-style: italic; color: var(--dim); }
h2 { margin: 4rem 0 1.1rem; padding-top: 1.4rem; border-top: 1px solid var(--rule); font: 700 1.3rem/1.3 var(--display); letter-spacing: 0.06em; color: var(--head); text-wrap: balance; }
h3 { margin: 2.2rem 0 0.5rem; font: 600 1.4rem/1.3 var(--serif); font-variant-numeric: lining-nums tabular-nums; color: #fff1d8; }
p { margin: 0 0 1em; text-wrap: pretty; }
strong { font-weight: 600; color: #fff1d8; }
ul, ol { margin: 0 0 1em; padding-left: 1.3em; }
li { margin-bottom: 0.5em; }
code { padding: 0.08em 0.3em; border: 1px solid rgba(255, 214, 160, 0.14); border-radius: 3px; background: rgba(0, 0, 0, 0.3); font: 400 0.72em/1 var(--mono); color: #f0e0c0; overflow-wrap: anywhere; }

.draft { margin: 0 0 1.2rem; padding: 0.6rem 1rem; border: 1px dashed var(--gold); border-radius: 4px; font-size: 1.1rem; line-height: 1.4; color: var(--gold); }

/* The short answer: the one framed block of the page. */
.answer { margin: 0 0 1rem; padding: 1.1rem 1.4rem 0.3rem; border: 1px solid rgba(233, 196, 124, 0.45); border-radius: 4px; background: var(--panel); }
.answer p { margin-bottom: 0.75em; line-height: 1.45; }
.answer ul { margin: 0 0 0.75em; line-height: 1.4; }
.answer li { margin-bottom: 0.55em; }
.answer .where { font-size: 1.05rem; font-style: italic; color: var(--dim); }
.jump { font-size: 1.1rem; color: var(--dim); }

figure { margin: 1.8rem -0.5rem 2rem; padding: 1rem 0.9rem 0.9rem; border: 1px solid var(--rule); border-radius: 4px; background: var(--panel); }
figure h3 { margin: 0 0 0.2rem; font-size: 1.25rem; }
figure .what { margin: 0 0 0.8rem; font-size: 1.05rem; line-height: 1.4; color: var(--dim); }
figure svg { display: block; width: 100%; height: auto; font-family: var(--mono); }
figure svg ${HALO.replace('{', ' { ').replace('}', ' }')}
figcaption { margin-top: 0.8rem; padding-top: 0.7rem; border-top: 1px solid var(--rule); font-size: 1.15rem; line-height: 1.45; }
figcaption b { font-weight: 600; color: var(--gold); }
figure .dl { margin: 0.7rem 0 0; font-size: 1.05rem; color: var(--dim); }

.steps { counter-reset: step; list-style: none; padding: 0; }
.steps li { position: relative; padding-left: 2rem; counter-increment: step; }
.steps li::before { content: counter(step) "."; position: absolute; left: 0; color: var(--gold); font-weight: 600; }
.note { color: var(--dim); font-size: 1.1rem; line-height: 1.5; }

.scroll { margin: 1rem -0.5rem 1.5rem; overflow-x: auto; border: 1px solid var(--rule); border-radius: 4px; background: var(--panel); }
.scroll:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
table { width: 100%; border-collapse: collapse; font: 400 0.8125rem/1.45 var(--mono); }
caption { padding: 0.6rem 0.8rem 0.5rem; text-align: left; font: 600 1.1rem/1.35 var(--serif); font-variant-numeric: lining-nums tabular-nums; color: #fff1d8; caption-side: top; }
th, td { padding: 0.45rem 0.8rem; text-align: right; white-space: nowrap; border-top: 1px solid rgba(255, 200, 130, 0.1); }
th:first-child, td:first-child { text-align: left; white-space: normal; }
thead th { font-weight: 400; color: var(--dim); vertical-align: bottom; }
tbody th { font-weight: 400; color: var(--text); }

details { margin: 0 -0.5rem; border-top: 1px solid var(--rule); }
details:last-of-type { border-bottom: 1px solid var(--rule); }
summary { padding: 0.75rem 0.5rem; cursor: pointer; font-weight: 600; color: var(--head); line-height: 1.35; }
summary:hover { color: #fff1d8; }
details[open] > summary { color: #fff1d8; }
details > .in { padding: 0.2rem 0.5rem 1rem; }
details .scroll { margin-left: 0; margin-right: 0; }
details.inline { margin-bottom: 1.2rem; border-bottom: 1px solid var(--rule); }

.foot { margin-top: 4rem; padding-top: 1.4rem; padding-bottom: 4rem; border-top: 1px solid var(--rule); color: var(--dim); font-size: 1.1rem; line-height: 1.5; }

@media (max-width: 30rem) {
  body { font-size: 1.1875rem; }
  h1 { margin-top: 1.4rem; }
  h2 { margin-top: 3rem; font-size: 1.15rem; }
  figure { margin-left: -0.7rem; margin-right: -0.7rem; padding: 0.8rem 0.5rem; }
  .answer { padding: 0.9rem 1rem 0.2rem; }
  details { margin: 0 -0.3rem; }
  details > .in { padding: 0.2rem 0.3rem 1rem; }
}
@media print {
  body { background: #fff; color: #000; }
  .answer, .scroll { background: #fff; border-color: #999; }
  h1, h2, h3, strong, summary, caption, tbody th, figcaption b, .sub, .note, figure .what, .foot { color: #000; }
}
</style>
</head>
<body>
<nav class="top" aria-label="Site"><a href="./">&#8592; Back to ${PRODUCT}</a></nav>
<main>
<h1>How fast is ${PRODUCT}?</h1>
<p class="sub">The time from the game&#8217;s text reaching your computer to the text being in the picture your client hands over: ${PRODUCT} in Firefox and Chromium, beside tt++ and Mudlet with and without MMapper. ${PRODUCT} as of ${span('meta:date', D.meta.date)} (${span('meta:asOf', D.meta.asOf)}).</p>
${draftBanner}
<section class="answer" aria-label="The short answer">
<p><strong>The short answer.</strong> On this laptop, on its balanced power profile, tt++ through MMapper was ahead of ${PRODUCT} in every scene we measured, both as ${PRODUCT} first opens and with its weather effects off. We timed each client from the moment the game&#8217;s text reaches the computer until the client hands its finished picture, with the text in it, to the system, which shows it at the screen&#8217;s next refresh. tt++ (in the kitty terminal) and Mudlet ran through MMapper, as most players have them, but with MMapper&#8217;s own window hidden, which is its best case. The figures are the typical reply, with the network left out.</p>
<ul>
<li><strong>As you first open it</strong> (Firefox as installed, the weather effects on): under a still sky, text that arrives on its own is about ${behindBy('ff.still.text.own', 'tt.mm95.text.own')} ms behind tt++, and its slowest tenth of the replies about ${behindBy('ff.still.text.own', 'tt.mm95.text.own', 'p90Gap')} ms behind tt++&#8217;s; under a sky that moves part of the time about ${behindBy('ff.mixed.text.own', 'tt.mm95.text.own')} ms, and all the time about ${behindBy('ff.busy.text.own', 'tt.mm95.text.own')} ms. The reply to your own command under a still sky is about ${behindBy('ff.still.text.cmd', 'tt.mm95.text.cmd')} ms behind tt++. These come from a sky we set for the test, in a series of their own with tt++ through MMapper. The lines below are with the weather effects off, and show what each choice changes.</li>
<li><strong>Plain text that arrives on its own</strong> (a fight round, a tell): tt++ ${about('tt.mm.text.own')} ms, Mudlet ${about('mudlet.mm.text.own')} ms, ${PRODUCT} in Firefox ${about('ff.off.text.own')} ms, in Firefox with one setting changed ${about('ffs.off.text.own')} ms, in Chromium ${about('cr.off.text.own')} ms. Behind tt++: about ${behindBy('ff.off.text.own', 'tt.mm.text.own')} ms in Firefox, ${behindBy('ffs.off.text.own', 'tt.mm.text.own')} ms with the setting, ${behindBy('cr.off.text.own', 'tt.mm.text.own')} ms in Chromium.</li>
<li><strong>A room that arrives on its own</strong> (you follow your leader): tt++ ${about('tt.mm.room.own')} ms, Mudlet ${about('mudlet.mm.room.own')} ms, ${PRODUCT} in Firefox ${about('ff.off.map.own')} ms, with the setting ${about('ffs.off.map.own')} ms, in Chromium ${about('cr.off.map.own')} ms. Behind tt++: about ${behindBy('ff.off.map.own', 'tt.mm.room.own')} ms in Firefox, ${behindBy('ffs.off.map.own', 'tt.mm.room.own')} ms with the setting, ${behindBy('cr.off.map.own', 'tt.mm.room.own')} ms in Chromium; ${versus(NAME.ff, 'ff.off.map.own', 'Mudlet', 'mudlet.mm.room.own')}. The work differs: MMapper reads the room for the terminals, ${PRODUCT} moves its own map. These are times to the text: ${PRODUCT}&#8217;s map follows ${fact('mapPicture.ff')} ms after the reply in Firefox as installed, and MMapper&#8217;s map was not timed.</li>
<li><strong>The reply to your own command</strong> (plain text): tt++ ${about('tt.mm.text.cmd')} ms, Mudlet ${about('mudlet.mm.text.cmd')} ms, ${PRODUCT} in Firefox ${about('ff.off.text.cmd')} ms, in Chromium ${about('cr.off.text.cmd')} ms, in Firefox with the setting ${about('ffs.off.text.cmd')} ms. This is where a browser is furthest behind tt++: about ${behindBy('ff.off.text.cmd', 'tt.mm.text.cmd')} ms in Firefox as installed, ${behindBy('cr.off.text.cmd', 'tt.mm.text.cmd')} ms in Chromium, ${behindBy('ffs.off.text.cmd', 'tt.mm.text.cmd')} ms in Firefox with the setting.</li>
</ul>
<p><strong>What changes it.</strong></p>
<ul>
<li><strong>The laptop&#8217;s power profile.</strong> For text that arrives on its own, it changed as much as the choice of client did or more: on &#8220;performance&#8221; instead of &#8220;balanced&#8221; the text came ${aboutFact('profile.gain.ff.text.own')} ms sooner in Firefox and ${aboutFact('profile.gain.cr.text.own')} ms sooner in Chromium. In that profile, for plain text that arrives on its own with the weather off, ${versus(NAME.ff, 'ff.perf.text.own', 'tt++ connected straight to the game', 'tt.perf.text.own')}. After your own command the profile gave Firefox as installed ${aboutFact('profile.gain.ff.text.cmd')} ms, less than the Firefox setting does. That is one laptop and two runs each; Mudlet, MMapper, rooms and the weather were not run in that profile.</li>
<li><strong>One setting in Firefox.</strong> With it the reply to your own command took ${about('ffs.off.text.cmd')} ms instead of ${about('ff.off.text.cmd')} ms. It did not change text that arrives on its own.</li>
<li><strong>The weather effects.</strong> This version shows a still sky through the page&#8217;s own canvases, which Firefox hands over much sooner: under a still sky text that arrives on its own typically took ${typ('ff.still.text.own')} ms in Firefox as installed, where the version before took ${typ('ff.stillb.text.own')} ms, against ${typ('ff.off95.text.own')} ms with the weather off; with the setting, ${versus('a still sky', 'ffs.still.text.own', 'the weather off', 'ffs.off95.text.own', 'state')}. A sky that moves still costs Firefox as installed: ${typ('ff.busy.text.own')} ms when it moves all the time. In Chromium, ${versus('this version', 'cr.still.text.own', 'the one before', 'cr.stillb.text.own', 'state')} under a still sky.</li>
</ul>
<p>For scale: a screen at ${fact('hz')} Hz shows a new picture every ${fact('refresh')} ms, and your connection to the game is usually many times larger than any difference on this page.</p>
<p><strong>What can I do?</strong> In this order: on a laptop, set the power profile to performance while you play; in Firefox, change one setting; then decide about the weather effects. On a desktop computer, start with the Firefox setting. <a href="#do">The steps.</a></p>
<p class="where">One Linux laptop with a ${fact('hz')} Hz screen and nothing else running; Windows and macOS were not measured. The network is not in these numbers. Measured by ${PRODUCT}&#8217;s maker, who has an interest in the result: the raw output and the tools are public (<a href="#check">see the end</a>).</p>
</section>
<p class="jump"><a href="#charts">The charts</a> &#183; <a href="#do">What you can do</a> &#183; <a href="#limits">What this does not show</a> &#183; <a href="#tables">All numbers</a></p>

<h2 id="how">How we measured</h2>
<p>One Linux laptop (the Wayland desktop, a ${fact('hz')} Hz screen) with nothing else running. A stand-in for MUME on the same laptop sent every client the same text, ${fact('sends')} replies a run, so the network is not in the numbers. The clock starts when the reply reaches the machine, and stops when the client&#8217;s window hands its picture, with the new text in it, to the part of the system that puts windows together for the screen. <strong>Typical</strong> is the middle reply: half were sooner, half later. <strong>Slowest tenth</strong> is the time that one reply in ten took longer than. With the weather effects on and the sky moving, Firefox hands over two pictures after a reply: first one of the weather alone, then the one that holds the new text. The clock stops at the one with the text.</p>
<p>Five more words are used all the way down:</p>
<ul>
<li><strong>Through MMapper:</strong> MMapper sits between the client and the game and draws the map, as most tt++ and Mudlet players have it, though in our runs its window was hidden. <strong>Direct:</strong> the client is connected straight to the game. ${PRODUCT} has its own map and is always direct.</li>
<li><strong>A room:</strong> a reply that is a room description, as after a step or a look. MMapper reads it and moves its map; ${PRODUCT} moves its own map. That is not the same work, so read the room figures side by side with that in mind. Every room figure is the time to the text, not to the map. <strong>Plain text</strong> is anything else: a fight round, a tell.</li>
<li><strong>A still page:</strong> ${PRODUCT} with the weather effects off, so that nothing on the page moves until text arrives. Every ${PRODUCT} figure says whether the weather was on or off.</li>
<li><strong>The setting:</strong> <code>layout.frame_rate</code> set to <code>0</code> in Firefox (<a href="#setting">what it is and how to undo it</a>).</li>
<li><strong>Balanced and performance:</strong> the laptop&#8217;s power profile. Everything was measured on balanced, except where the page says performance.</li>
</ul>

<h2 id="charts">What we found</h2>
${figure(1, says1)}

<h3 id="mmapper">With and without MMapper</h3>
<p>MMapper is a program of its own between your client and the game. Every line passes through it, and when a room arrives it reads the room and moves its map before it hands the text on. Through MMapper a room also has one more line than without it.</p>
${figure(2, says2)}
<p>What these runs do not show: MMapper&#8217;s window was hidden, so it did not have to draw its map. That is its best case; with the map visible beside your client it may cost more, and we did not measure that, nor when MMapper&#8217;s map shows the new room. The connection between MMapper and the game was encrypted; the direct runs and ${PRODUCT}&#8217;s own connection were not. Mudlet has two runs per figure, from one night&#8217;s batch of runs.</p>

<h3 id="weather">What the weather effects change</h3>
<p>${PRODUCT} draws the sky and the weather of Middle-earth over the client, and how much its sky moves decides what it costs the text. A settled clear day draws ${fact('sky.fps.still')} pictures a second. Birds, the night sky, clouds and rain move: a clear night and the sky after a sunset draw ${fact('sky.real.night.fps')} pictures a second, a cloudy day ${fact('sky.real.cloudy.fps')}, rain ${fact('sky.real.rain.fps')}, and birds up to ${fact('sky.fps.busy')}. In a real clear day that we logged for ten minutes the sky was settled ${fact('sky.real.clearStillPct')} % of the time. This version shows a still sky through the page&#8217;s own canvases, which costs Firefox far less than the weather&#8217;s worker canvases, and a moving sky through the worker canvases, as before. For the chart we set the sky ourselves, so that every run had the same one: still, moving, and mixed. Night, clouds, snow and rain were not in these runs.</p>
${figure(3, says3)}

<h3 id="profile">The laptop&#8217;s power profile</h3>
<p>The results fit a processor that dozes when the laptop is doing little and has to wake for each reply; the runs show the profile&#8217;s effect, not its cause. For text that arrives on its own, the profile changed as much as the choice of client did or more: ${fact('profile.gain.ff.text.own')} ms in Firefox and ${fact('profile.gain.cr.text.own')} ms in Chromium. After your own command it gave Firefox as installed ${fact('profile.gain.ff.text.cmd')} ms, less than the Firefox setting: ${versus('Firefox with the setting', 'ffs.off.text.cmd', 'Firefox as installed', 'ff.off.text.cmd')}.</p>
${figure(4, says4)}

<h3 id="why">Why a browser is sometimes later</h3>
<p>The measurements suggest this about Firefox: when the page has drawn nothing for about ${fact('stillWindow')} ms, a new picture goes out at once. Anything the page draws (the echo of your own key press, a frame of the weather, a blinking cursor) puts Firefox on the screen&#8217;s rhythm of ${fact('hz')} pictures a second for a moment, and text that arrives then waits for the next refresh, up to ${fact('refresh')} ms. That would explain why the reply to your own command is later than text that arrives on its own. A page of ${PRODUCT} at rest with the weather off draws ${fact('fps.off.ff')} pictures a second in Firefox, and spends ${fact('rest.ff.w-off.within200msPct')} % of its time in that moment after a picture; with a blinking cursor ${fact('rest.ff.blink.within200msPct')} %, under a quiet sky ${fact('rest.ff.w-on.within200msPct')} %, in rain ${fact('rest.ff.w-rain.within200msPct')} %. With the setting the wait after your own key press was gone. The weather&#8217;s worker canvases cost Firefox more than that: with them every picture of the page made Firefox hand over a picture of the weather alone first, and the text waited for a later one, with the setting too (under a still sky the version before took ${typ('ffs.stillb.text.own')} ms with the setting). This version shows a still sky through the page&#8217;s own canvases, and there, with the setting and for text that arrives on its own, ${versus('the weather on', 'ffs.still.text.own', 'the weather off', 'ffs.off95.text.own', 'state')}. We did not look inside Chromium in the same way.</p>
${figure(5, says5)}
<p>Three things mattered little or not at all where we looked. Spell countdowns: in Firefox, ${versus('a page with countdowns running', 'ff.stones.text.own', 'a still page', 'ff.off.text.own', 'state')}. The map pane: ${versus('a page with the map pane closed', 'ff.nomap.text.own', 'one with it open', 'ff.off.text.own', 'state')}. The map moving with the reply: in Firefox as installed, ${versus('a reply that moves the map', 'ff.off.map.own', 'one that does not', 'ff.off.text.own', 'state')}; with the setting it was about ${delta('ffs.off.map.own', 'ffs.off.text.own')} ms later.</p>

<h3 id="map">Text first, the map just after</h3>
<p>${PRODUCT} hands over the text first and the map just after. In Firefox as installed the map&#8217;s own picture comes ${fact('mapPicture.ff')} ms after the reply (${fact('mapPicture.ffs')} ms with the setting, ${fact('mapPicture.cr')} ms in Chromium). Until this version it was the other way round in Firefox: the map came after ${fact('mapPicture.ff.before')} ms and the text after ${typ('ff.before.text.own')} ms, where it now takes ${typ('ff.off.text.own')} ms. Nothing changed after a command.</p>

<h2 id="do">What you can do</h2>
<p>On a desktop computer, start with the Firefox setting; the power profile is a laptop matter. On Windows and macOS none of the steps were measured: try them and look at <code>#perf report</code>.</p>

<h3 id="do-profile">On a laptop: the power profile first</h3>
<p>Set the laptop&#8217;s power profile to performance while you play. On our laptop, with the weather off:</p>
<ul>
<li>Plain text that arrives on its own, in Firefox: ${typ('ff.perf.text.own')} ms typical and ${p90('ff.perf.text.own')} ms for the slowest tenth, instead of ${typ('ff.bal.text.own')} and ${p90('ff.bal.text.own')} ms. In Chromium ${typ('cr.perf.text.own')} ms instead of ${typ('cr.bal.text.own')} ms.</li>
<li>The reply to your own command: Firefox with the setting ${typ('ffs.perf.text.cmd')} ms instead of ${typ('ffs.bal.text.cmd')} ms, Chromium ${typ('cr.perf.text.cmd')} ms instead of ${typ('cr.bal.text.cmd')} ms, Firefox as installed ${typ('ff.perf.text.cmd')} ms instead of ${typ('ff.bal.text.cmd')} ms.</li>
<li>tt++ in kitty gains ${fact('profile.gain.tt.text.own')} ms for text on its own and ${fact('profile.gain.tt.text.cmd')} ms after a command. In the same profile, for plain text, ${versus('Firefox', 'ff.perf.text.own', 'tt++ connected directly', 'tt.perf.text.own')} when text arrives on its own, and ${versus('Firefox with the setting', 'ffs.perf.text.cmd', 'tt++ connected directly', 'tt.perf.text.cmd')} after a command; ${versus('Firefox as installed', 'ff.perf.text.cmd', 'tt++', 'tt.perf.text.cmd')} after a command.</li>
<li>It cost ${fact('power.profile')} W more power while text was coming.</li>
</ul>
<p><strong>How.</strong> On Linux: <code>powerprofilesctl set performance</code>, or the power menu of your desktop; <code>powerprofilesctl set balanced</code> puts it back. On Windows and macOS the highest-performance power mode is the likely equivalent; we did not measure it.</p>
<p><strong>What we know and do not know.</strong> One laptop, two runs for each figure. For the technically minded: on it the profile changed the processor&#8217;s energy preference from <code>balance_performance</code> to <code>performance</code>; the governor was <code>powersave</code> in both. Only plain text with the weather off was run on performance, with tt++ connected directly: not Mudlet, not MMapper, no rooms, no map, no weather. Another laptop may gain less or nothing. A desktop computer is probably awake already; we did not measure one.</p>
<p>A related thing we saw: on an evening when another program kept one processor core busy (the processor drew ${fact('power.busy')} W instead of ${fact('power.rest')} W), a browser&#8217;s reply came about ${fact('busy.browser')} ms sooner. That is consistent with a machine kept awake; those runs do not show that it is the cause. So your own numbers, with other programs open, may differ from the figures on this page; on that one evening they were lower.</p>

<h3 id="setting">In Firefox: one setting</h3>
<p>The setting <code>layout.frame_rate</code> tells Firefox how often to draw. At <code>0</code> it stops waiting for the screen&#8217;s refresh and draws as soon as something has changed. With the weather off, the reply to your own command typically took ${typ('ffs.off.text.cmd')} ms with it and ${typ('ff.off.text.cmd')} ms without. For text that arrives on its own on a still page, ${versus('Firefox with the setting', 'ffs.off.text.own', 'Firefox as installed', 'ff.off.text.own')}. Under a still sky, for text that arrives on its own with the setting, ${versus('the weather on', 'ffs.still.text.own', 'the weather off', 'ffs.off95.text.own', 'state')} (<a href="#do-weather">the weather effects, below</a>). On the performance profile the setting is still worth having: ${versus('the reply to your own command with it', 'ffs.perf.text.cmd', 'without it', 'ff.perf.text.cmd', 'state')} (${typ('ffs.perf.text.cmd')} against ${typ('ff.perf.text.cmd')} ms, weather off).</p>
<p>It is easy to try and takes a minute to undo. Three things to know first:</p>
<ul>
<li><strong>It applies to every site in that Firefox</strong>, not only to ${PRODUCT}. We have not measured what it does to other pages or to video. A Firefox profile only for playing keeps it away from them (steps below).</li>
<li><strong>It makes Firefox draw more often</strong>, which costs power while something on the page moves: a sky that moved all the time cost ${fact('power95.ffs.busy')} W more with the setting, ${fact('power95.ff.busy')} W without.</li>
<li><strong>Mozilla made it for their own speed tests</strong> and does not support it for daily use. We tested it on Linux only.</li>
</ul>
<ol class="steps">
<li>Type <code>about:config</code> in Firefox&#8217;s address bar and press Enter.</li>
<li>Firefox shows a warning that is the same for all advanced settings. Click &#8220;Accept the Risk and Continue&#8221;.</li>
<li>Type <code>layout.frame_rate</code> in the search box. One row appears, with the value <code>-1</code>.</li>
<li>Double-click the row, type <code>0</code> and press Enter. The row turns bold: that means it is changed.</li>
<li>Close Firefox completely and open it again.</li>
</ol>
<p><strong>To undo:</strong> open the same row and click the arrow at its right end (Reset), or type <code>-1</code>. Restart Firefox. <strong>Undo it if</strong> videos or other sites stutter, the fan runs more, or the battery drains faster than you like.</p>
<details class="inline">
<summary>Keep the setting away from your other sites: a Firefox profile only for playing</summary>
<div class="in">
<p>A profile is a separate Firefox with its own settings, bookmarks and logins. The setting then touches nothing but your game.</p>
<ol class="steps">
<li>Type <code>about:profiles</code> in the address bar and press Enter.</li>
<li>Click &#8220;Create a New Profile&#8221; and name it, for example MUME.</li>
<li>Find the new profile in the list and click &#8220;Launch profile in new browser&#8221;.</li>
<li>In that new window, do the steps above and open ${PRODUCT} there.</li>
</ol>
<p><strong>To undo:</strong> open <code>about:profiles</code> in your usual Firefox and click &#8220;Remove&#8221; under the MUME profile. Your usual profile was never changed.</p>
</div>
</details>

<h3 id="do-weather">The weather effects: off in Firefox when every millisecond counts</h3>
<p>Settings &#8594; Weather effects &#8594; Weather effects turns them off.</p>
<ul>
<li><strong>Firefox as installed:</strong> turn them off when every millisecond counts. Under a still sky ${versus('text on its own', 'ff.still.text.own', 'with the weather off', 'ff.off95.text.own', 'state')}, and the slowest tenth is ${p90('ff.still.text.own')} ms instead of ${p90('ff.off95.text.own')} ms; under a mixed sky ${versus('it', 'ff.mixed.text.own', 'with the weather off', 'ff.off95.text.own', 'state').replace('it is ', '')}, under a sky that moves all the time ${versus('it', 'ff.busy.text.own', 'with the weather off', 'ff.off95.text.own', 'state').replace('it is ', '')}. Rain, clouds and the night sky move too, and show through the worker canvases, as in the version before.</li>
<li><strong>Firefox with the setting:</strong> the weather costs less here. Under a still sky, for text on its own, ${versus('the weather on', 'ffs.still.text.own', 'the weather off', 'ffs.off95.text.own', 'state')}; under a mixed sky ${versus('it', 'ffs.mixed.text.own', 'with the weather off', 'ffs.off95.text.own', 'state').replace('it is ', '')}, and under a sky that moves all the time ${versus('it', 'ffs.busy.text.own', 'with the weather off', 'ffs.off95.text.own', 'state').replace('it is ', '')}; there the time may read up to about ${fact('ruleW.ffs.over')} ms late, and the two runs differed widely (${typ('ffs.busy.text.own')} ms).</li>
<li><strong>The reply to your own command in Firefox:</strong> as installed, ${versus('the reply under a still sky', 'ff.still.text.cmd', 'with the weather off', 'ff.off95.text.cmd', 'state')}, and ${versus('under a sky that moves all the time', 'ff.busy.text.cmd', 'with it off', 'ff.off95.text.cmd', 'state').replace(/is about/, 'about')}: by our reading the sky&#8217;s pictures keep Firefox on the screen&#8217;s rhythm (<a href="#why">why</a>). With the setting, for the reply under a still sky, ${versus('the weather on', 'ffs.still.text.cmd', 'the weather off', 'ffs.off95.text.cmd', 'state')}.</li>
<li><strong>Chromium:</strong> ${versus('this version', 'cr.still.text.own', 'the one before it', 'cr.stillb.text.own', 'state')} under a still sky, and ${versus('text on its own', 'cr.still.text.own', 'with the weather off', 'cr.off95.text.own', 'state')}. A sky that moves all the time costs Chromium more, in both versions: ${versus('text on its own', 'cr.busy.text.own', 'with the weather off', 'cr.off95.text.own', 'state', { whole: true })}. After a command, ${versus('the reply under a still sky', 'cr.still.text.cmd', 'with the weather off', 'cr.off95.text.cmd', 'state')}.</li>
<li><strong>On battery:</strong> off saves power in every browser (the chart above).</li>
</ul>

<h3>Which browser</h3>
<p>With the weather off, for text that arrives on its own, ${versus('Chromium', 'cr.off.text.own', 'Firefox', 'ff.off.text.own')}. After your own command, ${versus('Chromium', 'cr.off.text.cmd', 'Firefox as installed', 'ff.off.text.cmd')}, and ${versus('Firefox with the setting', 'ffs.off.text.cmd', 'Chromium', 'cr.off.text.cmd')}. Chrome and Edge are built on Chromium but were not measured, and we know no setting for them that we can recommend.</p>

<h3>Leave the cursor steady</h3>
<p>The cursor in the input line no longer blinks unless you turn it on (Settings &#8594; Text input &#8594; Cursor blink). In Firefox as installed, with a blinking cursor ${versus('the typical reply', 'ff.blink.text.own', 'with a steady one', 'ff.off.text.own', 'state')}, and the slowest tenth is ${p90('ff.blink.text.own')} ms instead of ${p90('ff.off.text.own')} ms: by our reading, the replies that come just after a blink wait for the screen&#8217;s next refresh. With the Firefox setting, ${versus('a blinking cursor', 'ffs.blink.text.own', 'a steady one', 'ffs.off.text.own', 'state')}.</p>

<h3>See your own numbers</h3>
<p>Type <code>#perf report</code> in ${PRODUCT}. The row <code>cmd -&gt; first reply</code> is the time from a command leaving to the next thing the game sends: your connection and the game&#8217;s own wait together. It is usually many times larger than anything on this page, and a better connection gives you more than any setting here.</p>

<h2 id="limits">What this does not show</h2>
<ul>
<li><strong>One machine.</strong> One Linux laptop, one ${fact('hz')} Hz screen. Windows, macOS, other graphics cards, faster screens and desktop computers were not measured, and may differ.</li>
<li><strong>The picture handed over, not the light.</strong> The clock stops when the window&#8217;s picture is handed to the system. The screen then shows it at its next refresh, up to ${fact('refresh')} ms later, the same for every client. We did not measure the light from the screen.</li>
<li><strong>No network and no game.</strong> A stand-in on the same laptop answered. Your connection and the game&#8217;s own timing come on top, the same for every client.</li>
<li><strong>MMapper hidden.</strong> MMapper&#8217;s window was not drawn, which is its best case; nobody plays that way. With its map visible it may cost more, and we did not measure that.</li>
<li><strong>Encryption on one side only.</strong> MMapper always encrypts its connection to the game, so the runs through MMapper were encrypted on that connection. ${PRODUCT}&#8217;s connection and the direct runs of tt++ and Mudlet were not. In real play every client encrypts; we did not measure what that costs.</li>
<li><strong>Only the way in.</strong> We timed the game&#8217;s text from arriving to being in the picture. The time from your key press, alias or trigger to the command leaving the client was not measured for any client.</li>
<li><strong>One reply at a time, on bare clients.</strong> tt++ started with nothing but the line that connects it, Mudlet with a new profile and nothing added to it, and ${PRODUCT} in a new browser profile. No client had a player&#8217;s triggers and highlights loaded, and the replies came one at a time, not in the bursts of a large fight. We did not measure that.</li>
<li><strong>The weather.</strong> The skies of the chart were set for the test. A real clear day was settled ${fact('sky.real.clearStillPct')} % of the ten minutes we logged; how much of real play has a still sky we did not measure. Night, clouds, snow and rain were not timed in this version, nor a window without focus.</li>
<li><strong>The performance profile</strong> was run for plain text with the weather off only (see above).</li>
<li><strong>Also not measured:</strong> a room after a command in Chromium and in Firefox with the setting; MMapper with its window visible; when MMapper&#8217;s map shows the new room.</li>
<li><strong>How sure the numbers are.</strong> The same run made again differs by about ${fact('spread.firefox')} ms in Firefox and Chromium, about ${fact('spread.terminal')} ms in tt++, and ${fact('spread.cmd')} ms after a command. Where two figures are closer than that, we say that there is no difference we could measure.</li>
<li><strong>What happens inside Firefox</strong> is our reading of the measurements, not something Mozilla has confirmed.</li>
</ul>

<h2 id="tables">All numbers</h2>
<p class="note">Milliseconds from the reply reaching the machine to the picture with the text handed over. A range is the lowest and the highest of the repeated runs. ${totalRuns} runs in four batches (series), each run of ${fact('sends')} replies of which the first is not counted (ten runs that only watched a page at rest were shorter); one run was lost. Power profile balanced unless the table says otherwise; on mains throughout (the battery indicator changed state during one series, with no shift in the numbers). tt++ ${fact('ver.tt')} in kitty ${fact('ver.kitty')}, Mudlet ${fact('ver.mudlet')}, MMapper ${fact('ver.mmapper')} with a map of ${fact('mm.rooms')} rooms, Firefox ${fact('ver.firefox')}, Chromium ${fact('ver.chromium')}.</p>
<details>
<summary>tt++ and Mudlet, direct and through MMapper</summary>
<div class="in">
${termTables}
</div>
</details>
<details>
<summary>${PRODUCT}: every browser and page state</summary>
<div class="in">
${cockpitTables}
<p class="note">The first table is a series of its own (${fact('runs.M30')} runs: a sky set for the test, the two versions in turn, tt++ through MMapper in the same series). The two tables before this version are from the earlier batches, when the weather always showed through its worker canvases. Weather by the state of the sky: the replies of both runs pooled. In Firefox with the weather on, the time is to the picture of the whole window, which holds the text, not to the earlier picture of the weather alone. The last column there counts runs too.</p>
</div>
</details>
<details id="check">
<summary>Check it yourself: the raw output and the tools</summary>
<div class="in">
<p>Everything is in the source under <code>notes/research/latency/</code>: <a href="${D.meta.repo}">github.com/Khazdul/webcockpit</a>.</p>
<ul>
<li><code>page/data-93.json</code>: every number on this page, with the series it came from.</li>
<li><code>review/r4-method.md</code>, <code>review/r5-method.md</code>, <code>review/r6-method.md</code>, <code>review/r5-numbers.json</code> and <code>review/r6-numbers.json</code>: the independent reviews of the method, and the numbers they allow this page to print.</li>
<li><code>commit-bench.mjs</code>: the measuring tool. The scripts <code>series-93-*.sh</code> and <code>series-95-m21.sh</code> made the runs, in order.</li>
</ul>
</div>
</details>
</main>
<footer class="foot">
<p>${PRODUCT} is an independent client for MUME and is not made or endorsed by MUME. tt++, Mudlet, MMapper, kitty, Firefox and Chromium belong to their makers; we measured them as installed and thank them for their work.</p>
</footer>
</body>
</html>
`;

// ---------------------------------------------------------------- checks and output
// The sentences that state a direction in their own words, and what each assumes (the review's verdict for the pair).
const B = ['behind', 'maybe-behind'], A = ['ahead', 'maybe-ahead'];
assume('the reply to your own command is where a browser is behind (Firefox with the setting, tt++)', 'ffs.off.text.cmd', 'tt.mm.text.cmd', ['behind']);
assume('the same (Firefox as installed)', 'ff.off.text.cmd', 'tt.mm.text.cmd', ['behind']);
assume('the same (Chromium)', 'cr.off.text.cmd', 'tt.mm.text.cmd', ['behind']);
// The weather (stage 95, M30).
assume('Firefox as installed: turn the weather off when every millisecond counts (a still sky)', 'ff.still.text.own', 'ff.off95.text.own', ['behind']);
assume('this version shows a still sky through the page, which Firefox hands over much sooner', 'ff.still.text.own', 'ff.stillb.text.own', ['ahead']);
if (cmp('ff.still.text.own', 'ff.stillb.text.own').gap[1] > -3) problems.push('the prose says "much sooner" under a still sky: the gap no longer clears 3 ms');
assume('a sky that moves still costs Firefox as installed', 'ff.busy.text.own', 'ff.off95.text.own', ['behind']);
assume('a sky that moves all the time costs Chromium more, in both versions', 'cr.busy.text.own', 'cr.off95.text.own', ['behind']);
assume('the same (the version before)', 'cr.busyb.text.own', 'cr.off95.text.own', ['behind']);
assume('the worker canvases cost Firefox with the setting too (why)', 'ffs.stillb.text.own', 'ffs.off95.text.own', ['behind']);
assume('by our reading the sky keeps Firefox on the rhythm: a reply after a command is sooner with a moving sky', 'ff.busy.text.cmd', 'ff.off95.text.cmd', A);
assume('the setting is still worth having on performance', 'ffs.perf.text.cmd', 'ff.perf.text.cmd', ['ahead']);
if (M('ff.busy.text.own').typ[0] <= M('ff.still.text.own').typ[1]) problems.push('chart 5 says a moving sky is later than a still one: the runs overlap now');
for (const sky of ['still', 'mixed', 'busy']) if (mid(cmp(`ffs.${sky}.text.own`, 'ffs.off95.text.own').gap) >= mid(cmp(`ff.${sky}.text.own`, 'ff.off95.text.own').gap)) problems.push(`the prose says the weather costs less with the setting: not so under the ${sky} sky`);
assume('performance is sooner (Firefox, text on its own)', 'ff.perf.text.own', 'ff.bal.text.own', ['ahead']);
// "tt++ through MMapper was ahead in every scene, as it first opens and with the weather off" (review r4-reader, A2)
for (const [a, b] of [
  ...['still', 'mixed', 'busy'].flatMap((sky) => [[`ff.${sky}.text.own`, 'tt.mm95.text.own'], [`ff.${sky}.text.cmd`, 'tt.mm95.text.cmd']]),
  ...['ff', 'ffs', 'cr'].flatMap((x) => [[`${x}.off.text.own`, 'tt.mm.text.own'], [`${x}.off.map.own`, 'tt.mm.room.own'], [`${x}.off.text.cmd`, 'tt.mm.text.cmd']]),
  ['ff.off.map.cmd', 'tt.mm.room.cmd'],
]) { assume('tt++ through MMapper was ahead in every scene', a, b, B); if (half(cmp(a, b).gap[0]) < 1) problems.push(`"tt++ was ahead in every scene": ${a} against ${b} has a gap that starts under a millisecond`); }
assume('the Firefox setting did not change text that arrives on its own', 'ffs.off.text.own', 'ff.off.text.own', ['level']);
{ // the profile changed as much as the choice of client or more, for text on its own; less than the setting after a command
  const gain = Math.min(F('profile.gain.ff.text.own')[0], F('profile.gain.cr.text.own')[0]);
  if (gain < cmp('ff.off.text.own', 'tt.mm.text.own').gap[1]) problems.push('the prose says the power profile changed as much as the choice of client or more: no longer so');
  if (F('profile.gain.ff.text.cmd')[1] >= -cmp('ffs.off.text.cmd', 'ff.off.text.cmd').gap[1]) problems.push('the prose says the profile gave Firefox less than the setting after a command: no longer so');
}
assume('performance is sooner (Firefox with the setting, after a command)', 'ffs.perf.text.cmd', 'ffs.bal.text.cmd', ['ahead']);
assume('performance is sooner (Chromium, text on its own)', 'cr.perf.text.own', 'cr.bal.text.own', ['ahead']);
assume('performance is sooner (Chromium, after a command)', 'cr.perf.text.cmd', 'cr.bal.text.cmd', ['ahead']);
assume('performance is sooner (Firefox as installed, after a command)', 'ff.perf.text.cmd', 'ff.bal.text.cmd', ['ahead']);
assume('tt++ gains on performance', 'tt.perf.text.own', 'tt.bal.text.own', A);
assume('in Firefox the reply to a command is later than text on its own: the setting takes the wait away', 'ffs.off.text.cmd', 'ff.off.text.cmd', ['ahead']);
assume('plain text through MMapper comes a little later (tt++)', 'tt.mm.text.own', 'tt.direct.text.own', B);
assume('a room through MMapper costs more (tt++)', 'tt.mm.room.own', 'tt.direct.room.own', ['behind']);
assume('a room through MMapper costs more (Mudlet)', 'mudlet.mm.room.own', 'mudlet.direct.room.own', ['behind']);
assume('the map change made text sooner in Firefox', 'ff.off.text.own', 'ff.before.text.own', ['ahead']);
assume('nothing changed after a command with the map change', 'ff.off.text.cmd', 'ff.before.text.cmd', ['level']);
assume('spell countdowns change nothing we could measure', 'ff.stones.text.own', 'ff.off.text.own', ['level']);

// No figure may be typed into the prose: every digit outside a data-ref span, a <code>, the SVGs and the head is reported.
const proseOnly = html
  .replace(/<head>[\s\S]*?<\/head>/, '')
  .replace(/<svg[\s\S]*?<\/svg>/g, '')
  .replace(/<code>[\s\S]*?<\/code>/g, '')
  .replace(/<p class="what"[\s\S]*?<\/p>/g, '') // a chart's subtitle: its figures are set in from the data where the chart is defined
  .replace(/<span[^>]*data-ref="[^"]*"[^>]*>[\s\S]*?<\/span>/g, '')
  .replace(/&#\d+;/g, '')
  .replace(/<[^>]+>/g, ' ');
for (const m of proseOnly.matchAll(/[^.!?\n]*\d[^.!?\n]*/g)) problems.push(`a digit in the prose that is not a data reference: "${m[0].trim().slice(0, 90)}"`);
if (/<script/i.test(html)) problems.push('the page has a <script>');
if (/on the screen(?![’'s])/i.test(proseOnly)) problems.push('the prose says "on the screen": the clock stops at the picture handed over');
if (DRAFT) problems.push('meta.provisional is true: the page is a draft');

const root = join(here, '..', '..', '..', '..');

// About's RESPONSE TIME section (src/chrome/frames/about.tsx) is built from the same data, as plain text in
// About's own format. The source must hold exactly this text: `--about` prints it, to be pasted in.
const w = (k, which = 'typ') => whole(M(k)[which]);
const ABOUT = `RESPONSE TIME
We measured how long ${PRODUCT} takes from the game's text reaching the computer to the text being in its picture, beside tt++ in the kitty terminal and Mudlet, both through MMapper with its window hidden. One Linux laptop with nothing else running, on its balanced power profile, the network left out, the weather effects off. tt++ was ahead in every scene. Plain text that arrives on its own, such as a fight round: about ${w('ff.off.text.own')} ms in Firefox and ${w('cr.off.text.own')} in Chromium, against ${w('tt.mm.text.own')} in tt++ and ${w('mudlet.mm.text.own')} in Mudlet. A room that arrives on its own: about ${w('ff.off.map.own')} ms in Firefox, ${w('tt.mm.room.own')} in tt++ and ${w('mudlet.mm.room.own')} in Mudlet. The work differs: MMapper reads the room for the terminals, ${PRODUCT} moves its own map. The reply to your own command is where a browser is furthest behind: about ${w('ff.off.text.cmd')} ms in Firefox and ${w('cr.off.text.cmd')} in Chromium, against ${w('tt.mm.text.cmd')} in tt++ and ${w('mudlet.mm.text.cmd')} in Mudlet. One screen refresh is ${Math.round(F('refresh'))} ms.

Three things help, in this order. The charts, the steps, the cautions and how we measured: latency.html
  Laptop          Set the power profile to performance while you play (on Linux: powerprofilesctl set performance). On our laptop Firefox then handed over plain text that arrives on its own after about ${w('ff.perf.text.own')} ms instead of ${w('ff.bal.text.own')}, with no difference we could measure from tt++ connected directly in the same profile. The reply to your own command gained less (about ${w('ff.perf.text.cmd')} ms instead of ${w('ff.bal.text.cmd')}). Only plain text with the weather off was measured that way, on one laptop, two runs each.
  Firefox         One setting brings the reply to your own command down to about ${w('ffs.off.text.cmd')} ms: in about:config, set layout.frame_rate to 0. On the performance profile it is still worth having: about ${w('ffs.perf.text.cmd')} ms with it instead of ${w('ff.perf.text.cmd')}. It applies to every site in that Firefox and is easy to undo.
  Weather         The weather effects are on when you first open ${PRODUCT}. Under a still sky (a settled clear day) text that arrives on its own took about ${w('ff.still.text.own')} ms with them in Firefox as installed instead of ${w('ff.off95.text.own')}, which is about ${gapHalf(cmp('ff.still.text.own', 'tt.mm95.text.own').gap)} ms behind tt++; under a sky that moves, as birds, night, clouds and rain do, about ${w('ff.mixed.text.own')} ms when it moves part of the time and ${w('ff.busy.text.own')} when it moves all the time. With the Firefox setting a still sky cost nothing we could measure (about ${w('ffs.still.text.own')} ms). In Chromium a still sky costs about ${Math.round(mid(cmp('cr.still.text.own', 'cr.stillb.text.own').gap))} ms more than in the version before. Settings turns them off, which also saves power.
  Chromium        Chrome and Edge are built on it but were not measured. We know no setting for it that we can recommend.
`;
assume("About: no difference from tt++ on performance", 'ff.perf.text.own', 'tt.perf.text.own', ['level']);
assume('About: with the weather on, Firefox as installed is behind tt++', 'ff.still.text.own', 'tt.mm95.text.own', ['behind']);
assume('About: the weather costs text in Firefox as installed', 'ff.still.text.own', 'ff.off95.text.own', ['behind']);
assume('About: with the Firefox setting a still sky cost nothing we could measure', 'ffs.still.text.own', 'ffs.off95.text.own', ['level']);
assume('About: in Chromium a still sky costs more than in the version before', 'cr.still.text.own', 'cr.stillb.text.own', ['behind']);
assume('About: the setting is still worth having on performance', 'ffs.perf.text.cmd', 'ff.perf.text.cmd', ['ahead']);

// The reader and claims review (r4-reader), where a must item can be checked by a rule.
const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&#8217;/g, "'").replace(/&#\d+;/g, ' ').replace(/\s+/g, ' ');
const blocks = [...html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<svg[\s\S]*?<\/svg>/g, '').matchAll(/<(p|li|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]);
const spoken = [...blocks.map(plain), ...CHARTS.flatMap((c) => [c.title, c.subtitle, ...c.notes]), ...ABOUT.split('\n')];
// B1: "as they are played" (and its kin) never without MMapper's hidden window in the same sentence.
for (const text of spoken) for (const sentence of text.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
  if (/\bas\b[^.]*\b(play(s|ed)?|have)\b (them|it)\b|as they are played|as most play/i.test(sentence) && /MMapper/.test(sentence) && !/hidden/.test(sentence)) problems.push(`"as they are played" without MMapper's hidden window: "${sentence.slice(0, 90)}"`);
}
// B4, B5: a figure from the weather runs as they fell (a quiet and a moving sky mixed) never without saying so.
const MIXED = /as they fell|quiet|mixed|still|mov|shares we did not control/;
for (const b of blocks) if (/data-ref="(m|cmp|delta):[^"]*\.(clear|rain)\.[a-z.]+[|:"]/.test(b) && !MIXED.test(plain(b))) problems.push(`a weather figure without the two states of the sky: "${plain(b).trim().slice(0, 90)}"`);
for (const l of ABOUT.split('\n')) if (/weather effects are on/.test(l) && !MIXED.test(l)) problems.push("About: the weather figure without the two states of the sky");
// A4: every chart names its measure itself. B7: chart 5 gives Firefox's mechanism as a reading.
for (const c of CHARTS) if (!c.subtitle.startsWith(MEASURE)) problems.push(`chart ${c.id}: the subtitle does not define the measure`);
if (!/measurements suggest/.test(CHARTS.find((c) => c.id === 5).subtitle)) problems.push('chart 5: the mechanism without "the measurements suggest"');
// B3: the power profile's sentence is scoped to text that arrives on its own.
if (/changed more than anything else/.test(html)) problems.push('"changed more than anything else": false after a command');
// B6: About's performance claim carries its scene and its two runs.
if (!/plain text that arrives on its own after about/.test(ABOUT) || !/two runs each/.test(ABOUT)) problems.push("About: the performance claim lacks its scene or its two runs");
// A3: "the map moves" never beside a figure that is the time to the text.
for (const c of CHARTS) for (const p of c.panels) if (/the map moves/.test(`${p.title} ${p.sub ?? ''}`)) problems.push(`chart ${c.id}: "the map moves" beside a time to the text`);
// B2: where MMapper's encryption is named, MUME Cockpit's unencrypted connection is too.
for (const text of spoken) if (/encrypted/.test(text) && /MMapper/.test(text) && !new RegExp(`${PRODUCT}'s (own )?connection`).test(text)) problems.push(`encryption named without ${PRODUCT}'s own connection: "${text.slice(0, 90)}"`);
if (process.argv.includes('--about')) process.stdout.write(ABOUT);
else if (!readFileSync(join(root, 'src', 'chrome', 'frames', 'about.tsx'), 'utf8').includes(ABOUT)) problems.push("About's RESPONSE TIME section (src/chrome/frames/about.tsx) is not the text built from the data: see --about");
writeFileSync(join(root, 'public', 'latency.html'), html);
mkdirSync(join(here, 'out'), { recursive: true });
for (const def of CHARTS) writeFileSync(join(here, 'out', `${def.file}.svg`), standaloneSvg(def));

const unused = Object.keys(D.m).filter((k) => !used.has(k));
if (!process.argv.includes('--about')) console.log(`public/latency.html: ${html.length} bytes; ${CHARTS.length} charts as SVG in notes/research/latency/page/out/`);
if (!process.argv.includes('--about')) console.log(`data: ${used.size} keys used; ${(html.match(/data-verdict=/g) ?? []).length} verdicts printed from the review's comparisons${unused.length ? `; measured but not on the page: ${unused.join(', ')}` : ''}`);
if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exitCode = 1; } else if (!process.argv.includes('--about')) console.log("claims check: clean (no stray digit, every stated direction carried by the review, the reader review's rules hold, no chart text collides, About's section is the text built from the data)");
