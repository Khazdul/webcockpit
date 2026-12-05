#!/usr/bin/env node
// Builds public/latency.html (the latency report of stage 93) and the charts as standalone SVG files.
//
//   node notes/research/latency/page/build-latency-page.mjs
//
// Every number of the page, in prose, charts and tables, is read from data-93.json beside this file and
// nowhere else. The prose below holds no figure: it asks for one by its key (typ, p90, about, fact, versus),
// and each printed figure sits in a <span data-ref="..."> so `grep -o 'data-ref="[^"]*"' public/latency.html`
// lists them. The build fails on a key that is not in the data and reports any digit left in the prose.
// The page is static: no script, inline style, inline SVG, fonts from public/fonts.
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

function M(key) {
  const m = D.m[key];
  if (!m) throw new Error(`data-93.json has no measurement "${key}"`);
  used.add(key);
  return m.pending ? null : m;
}
function F(key) {
  const f = D.facts[key];
  if (!f) throw new Error(`data-93.json has no fact "${key}"`);
  used.add(`fact:${key}`);
  return f.v;
}
/** The first of several keys that has been measured (a chart row with a stand-in scene). */
const firstOf = (keys) => [keys].flat().find((k) => M(k)) ?? [keys].flat()[0];

const span = (ref, s) => `<span data-ref="${ref}">${s}</span>`;
const pending = (ref) => `<span class="pending" data-ref="${ref}">[not measured yet]</span>`;

/** Prose: the typical reply of a measurement, "12.2" or "10.4 to 11.0". */
const typ = (k) => (M(k) ? span(`m:${k}:typ`, rng(M(k).typ, ' to ')) : pending(`m:${k}:typ`));
/** Prose: the slowest tenth. */
const p90 = (k) => (M(k) ? span(`m:${k}:p90`, rng(M(k).p90, ' to ')) : pending(`m:${k}:p90`));
/** Prose: the typical reply in whole milliseconds, "about 12" or "about 10 to 11". */
const about = (k, which = 'typ') => (M(k) ? span(`m:${k}:${which}`, `about ${whole(M(k)[which])}`) : pending(`m:${k}:${which}`));
/** Prose: a fact. A pair prints as "2 to 3". */
function fact(k) {
  const v = F(k);
  if (v === null || v === undefined) return pending(`fact:${k}`);
  return span(`fact:${k}`, Array.isArray(v) ? `${v[0]} to ${v[1]}` : typeof v === 'number' && v >= 10000 ? v.toLocaleString('en-US').replace(/,/g, '&#8239;') : `${v}`);
}
const factHi = (k) => { const v = F(k); return Array.isArray(v) ? v[1] : v; };

/** How far the typical reply of a lies from that of b: the middle of each, one decimal. */
function delta(a, b, which = 'typ') {
  const ref = `delta:${a}|${b}:${which}`;
  if (!M(a) || !M(b)) return pending(ref);
  return span(ref, f1(mid(M(a)[which]) - mid(M(b)[which])));
}

/**
 * The rule of claims: "ahead" and "behind" only where the difference clears the run-to-run spread s (ms);
 * otherwise "no difference we could measure". The gap is taken between the runs' extremes: [a.low - b.high,
 * a.high - b.low]. Returns one clause, with names, to be set in a sentence.
 */
function versus(aName, a, bName, b, s) {
  const ref = `cmp:${a}|${b}`;
  if (!M(a) || !M(b)) return pending(ref);
  const lo = M(a).typ[0] - M(b).typ[1], hi = M(a).typ[1] - M(b).typ[0];
  let kind, words;
  if (lo > s) { kind = 'behind'; words = `${aName} is about ${whole([lo, hi])} ms behind ${bName}`; }
  else if (hi < -s) { kind = 'ahead'; words = `${aName} is about ${whole([-hi, -lo])} ms ahead of ${bName}`; }
  else if (hi > s) { kind = 'maybe-behind'; words = `${aName} is at most about ${Math.round(hi)} ms behind ${bName}, and in some runs there was no difference we could measure`; }
  else if (lo < -s) { kind = 'maybe-ahead'; words = `${aName} is at most about ${Math.round(-lo)} ms ahead of ${bName}, and in some runs there was no difference we could measure`; }
  else { kind = 'level'; words = `between ${aName} and ${bName} there is no difference we could measure`; }
  return `<span data-ref="${ref}" data-verdict="${kind}">${words}</span>`;
}
/** The gap's kind alone, or null while either side is not measured. */
function verdict(a, b, s) {
  if (!M(a) || !M(b)) return null;
  const lo = M(a).typ[0] - M(b).typ[1], hi = M(a).typ[1] - M(b).typ[0];
  return lo > s ? 'behind' : hi < -s ? 'ahead' : hi > s ? 'maybe-behind' : lo < -s ? 'maybe-ahead' : 'level';
}
/**
 * A sentence of the prose that states a direction in its own words rests on the data too: name what it assumes
 * here, and the build fails when new numbers no longer carry it (and lists it while a side is not measured).
 */
const unchecked = [];
function assume(what, a, b, s, kinds) {
  const v = verdict(a, b, s);
  if (v === null) unchecked.push(what);
  else if (!kinds.includes(v)) problems.push(`the prose says "${what}", but ${a} against ${b} is now "${v}": rewrite the sentence`);
}
const Cap = (s) => s.replace(/^((?:<[^>]+>)*)([a-z])/, (_, tags, c) => tags + c.toUpperCase());

// The spreads the verdicts are held against (ms).
const S_OWN = F('spread.firefox') + F('spread.terminal'); // a browser against a terminal, text on its own
const S_SAME = 2 * F('spread.firefox'); // one browser state against another
const S_TERM = 2 * F('spread.terminal'); // one terminal row against another
const S_CMD = factHi('spread.cmd'); // anything after a command

// ---------------------------------------------------------------- names
const PRODUCT = D.meta.product;
const NAME = {
  tt: 'tt++', mudlet: 'Mudlet', ff: `${PRODUCT} in Firefox`, ffs: `${PRODUCT} in Firefox with the setting`, cr: `${PRODUCT} in Chromium`,
};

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
    this.boxes.push({ str, x0: left, x1: left + w, y0: y - size * 0.8, y1: y + size * 0.25 });
    this.s += `<text x="${r1(x)}" y="${r1(y)}" fill="${fill}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`} font-size="${size}"${bold ? ' font-weight="700"' : ''}>${escX(str)}</text>`;
    return w;
  }
  check(name, W, H) {
    for (const b of this.boxes) if (b.x0 < 0 || b.x1 > W || b.y1 > H) problems.push(`${name}: text outside the picture: "${b.str}" (${Math.round(b.x0)}..${Math.round(b.x1)} of ${W})`);
    for (let i = 0; i < this.boxes.length; i++) for (let j = i + 1; j < this.boxes.length; j++) {
      const a = this.boxes[i], b = this.boxes[j];
      if (a.x0 < b.x1 + 4 && b.x0 < a.x1 + 4 && a.y0 < b.y1 && b.y0 < a.y1) problems.push(`${name}: texts collide: "${a.str}" and "${b.str}"`);
    }
  }
}

const niceMax = (v) => (v <= 18 ? 20 : v <= 27 ? 30 : v <= 37 ? 40 : v <= 46 ? 50 : Math.ceil(v / 20) * 20);
const ticksFor = (max) => { const step = max <= 20 ? 5 : max <= 50 ? 10 : 20; const t = []; for (let v = 0; v <= max; v += step) t.push(v); return t; };

/** A row's printed value: the range of the runs where the chart draws it (half a millisecond or more), else its middle. */
const shown = (pair) => (pair[1] - pair[0] >= 0.5 ? rng(pair) : f1(mid(pair)));

/** A panel of range rows on one axis: filled dot = typical reply, ring = slowest tenth, pale bar = where repeated runs fell. */
function rangePanel(g, { x, y, w, title, sub, rows, max, refLine }) {
  const x0 = x + 6, x1 = x + w - 8, X = (v) => x0 + (Math.min(v, max) / max) * (x1 - x0);
  g.text(x, y + 13, title, { size: 13.5, bold: true });
  if (sub) g.text(x, y + 30, sub, { size: 12, fill: C.dim });
  const top = y + (sub ? 40 : 24), pitch = 42, bottom = top + rows.length * pitch + 4;
  const ticks = ticksFor(max);
  for (const v of ticks) {
    g.add(`<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`);
    g.text(X(v), bottom + 16, v === max ? `${v} ms` : `${v}`, { size: 12, fill: C.dim, anchor: v === 0 ? 'start' : v === max ? 'end' : 'middle' });
  }
  const refresh = F('refresh');
  if (refresh < max) g.add(`<path d="M${r1(X(refresh))} ${top}V${bottom}" stroke="${C.gold}" stroke-width="1" opacity="0.55"/>`);
  if (refLine && M(refLine.k)) g.add(`<path d="M${r1(X(mid(M(refLine.k).typ)))} ${top}V${bottom}" stroke="${refLine.color}" stroke-width="1.5" opacity="0.6"/>`);
  rows.forEach((row, i) => {
    const ry = top + i * pitch, cy = ry + 30;
    const k = firstOf(row.k), m = M(k);
    g.text(x0, ry + 17, row.name);
    if (!m) { g.text(x1, ry + 17, 'not measured yet', { anchor: 'end', fill: C.dim }); return; }
    g.text(x1, ry + 17, `${shown(m.typ)} · ${shown(m.p90)}`, { anchor: 'end', size: 12 });
    const a = X(mid(m.typ)), b = X(mid(m.p90));
    let s = '';
    for (const which of ['typ', 'p90']) if (m[which][1] - m[which][0] >= 0.5) s += `<rect x="${r1(X(m[which][0]))}" y="${cy - 5}" width="${r1(X(m[which][1]) - X(m[which][0]))}" height="10" rx="3" fill="${row.color}" opacity="0.35"/>`;
    if (b - a > 11) s += `<path d="M${r1(a)} ${cy}H${r1(b - 5)}" stroke="${row.color}" stroke-width="2"/>`;
    s += `<circle cx="${r1(b)}" cy="${cy}" r="4.8" fill="${C.panel}" stroke="${row.color}" stroke-width="2"/>`;
    s += `<circle cx="${r1(a)}" cy="${cy}" r="5.5" fill="${row.color}" stroke="${C.panel}" stroke-width="1.5"/>`;
    g.add(s);
  });
  return bottom + 26;
}

/** A panel of bars from zero for a fact per row (watts). A pair draws its upper part pale. */
function barPanel(g, { x, y, w, title, sub, rows, max, unit }) {
  const x0 = x + 6, x1 = x + w - 8, X = (v) => x0 + (Math.min(v, max) / max) * (x1 - x0);
  g.text(x, y + 13, title, { size: 13.5, bold: true });
  if (sub) g.text(x, y + 30, sub, { size: 12, fill: C.dim });
  const top = y + (sub ? 40 : 24), pitch = 42, bottom = top + rows.length * pitch + 4;
  for (let v = 0; v <= max; v += 1) {
    g.add(`<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`);
    g.text(X(v), bottom + 16, v === max ? `${v} ${unit}` : `${v}`, { size: 12, fill: C.dim, anchor: v === 0 ? 'start' : v === max ? 'end' : 'middle' });
  }
  rows.forEach((row, i) => {
    const ry = top + i * pitch, v = F(row.fact);
    g.text(x0, ry + 17, row.name);
    if (v === null) { g.text(x1, ry + 17, 'not measured yet', { anchor: 'end', fill: C.dim }); return; }
    const [lo, hi] = Array.isArray(v) ? v : [v, v];
    g.text(x1, ry + 17, `${lo === hi ? lo : `${lo}–${hi}`} ${unit}`, { anchor: 'end' });
    g.add(`<path d="M${x0} ${ry + 24}H${r1(X(lo) - 4)}a4 4 0 0 1 4 4v4a4 4 0 0 1 -4 4H${x0}z" fill="${row.color}"/>`);
    if (hi > lo) g.add(`<rect x="${r1(X(lo) + 2)}" y="${ry + 24}" width="${r1(X(hi) - X(lo) - 2)}" height="12" rx="3" fill="${row.color}" opacity="0.4"/>`);
  });
  return bottom + 26;
}

/** The key to the marks, set in a flow that wraps at the given width. */
function legend(g, x, y, width, items) {
  let cx = x, cy = y;
  for (const it of items) {
    const w = 22 + [...it.label].length * CW * 12.5 + 22;
    if (cx > x && cx + w - 22 > x + width) { cx = x; cy += 20; }
    const my = cy + 9;
    if (it.mark === 'typ') g.add(`<circle cx="${cx + 8}" cy="${my}" r="5.5" fill="${C.dim}"/>`);
    else if (it.mark === 'p90') g.add(`<circle cx="${cx + 8}" cy="${my}" r="4.8" fill="${C.panel}" stroke="${C.dim}" stroke-width="2"/>`);
    else if (it.mark === 'runs') g.add(`<rect x="${cx + 1}" y="${my - 5}" width="14" height="10" rx="3" fill="${C.dim}" opacity="0.45"/>`);
    else if (it.mark === 'refresh') g.add(`<path d="M${cx + 8} ${my - 8}V${my + 8}" stroke="${C.gold}" stroke-width="1.5" opacity="0.8"/>`);
    else g.add(`<rect x="${cx + 1}" y="${my - 5}" width="14" height="10" rx="2" fill="${it.mark}"/>`);
    g.text(cx + 22, cy + 13.5, it.label, { size: 12.5, fill: C.dim });
    cx += w;
  }
  return cy + 30;
}

const KEY_MARKS = [
  { mark: 'typ', label: 'typical reply' },
  { mark: 'p90', label: 'slowest tenth: 1 reply in 10 took longer' },
  { mark: 'runs', label: 'where repeated runs fell' },
  { mark: 'refresh', label: `one screen refresh, ${F('refresh')} ms` },
];

// ---------------------------------------------------------------- the charts
const SET_NOTE = 'Firefox + setting: layout.frame_rate set to 0 in about:config.';
const row = (name, k, color) => ({ name, k, color });
const cmdStandIn = ['ff', 'ffs', 'cr'].some((b) => !M(`${b}.off.map.cmd`) && M(`${b}.off.text.cmd`));

const CHARTS = [
  {
    id: 1,
    title: `${PRODUCT}, tt++ and Mudlet: from the game's reply to the picture`,
    subtitle: `Milliseconds from the reply reaching the computer to the client's finished picture; shorter is better. tt++ (in kitty) and Mudlet through MMapper, as they are played. ${PRODUCT} with its weather effects off. Network not included.`,
    shareCols: 3,
    legend: KEY_MARKS,
    panels: [
      { title: 'Plain text arrives on its own', sub: 'a fight round, a tell', rows: [
        row('tt++ through MMapper', 'tt.mm.text.own', C.tt), row('Mudlet through MMapper', 'mudlet.mm.text.own', C.mudlet),
        row(`${PRODUCT}, Firefox`, 'ff.off.text.own', C.cockpit), row(`${PRODUCT}, Firefox + setting`, 'ffs.off.text.own', C.cockpit), row(`${PRODUCT}, Chromium`, 'cr.off.text.own', C.cockpit),
      ] },
      { title: 'A room arrives on its own', sub: 'you follow your leader; the map moves', rows: [
        row('tt++ through MMapper', 'tt.mm.room.own', C.tt), row('Mudlet through MMapper', 'mudlet.mm.room.own', C.mudlet),
        row(`${PRODUCT}, Firefox`, 'ff.off.map.own', C.cockpit), row(`${PRODUCT}, Firefox + setting`, 'ffs.off.map.own', C.cockpit), row(`${PRODUCT}, Chromium`, 'cr.off.map.own', C.cockpit),
      ] },
      { title: 'After your own command', sub: 'a step or a look: the reply is a room', rows: [
        row('tt++ through MMapper', 'tt.mm.room.cmd', C.tt), row('Mudlet through MMapper', 'mudlet.mm.room.cmd', C.mudlet),
        row(`${PRODUCT}, Firefox`, ['ff.off.map.cmd', 'ff.off.text.cmd'], C.cockpit), row(`${PRODUCT}, Firefox + setting`, ['ffs.off.map.cmd', 'ffs.off.text.cmd'], C.cockpit), row(`${PRODUCT}, Chromium`, ['cr.off.map.cmd', 'cr.off.text.cmd'], C.cockpit),
      ] },
    ],
    notes: [SET_NOTE, 'MMapper\'s own window was hidden, which is its best case.', ...(cmdStandIn ? [`After a command, ${PRODUCT} was timed on a reply of plain text.`] : [])],
  },
  {
    id: 2,
    title: 'What MMapper adds to tt++ and Mudlet',
    subtitle: `The same measure with the client connected straight to the game and through MMapper, for text that arrives on its own. ${PRODUCT} in Firefox (weather effects off) has its own map and is the orange line.`,
    shareCols: 2,
    legend: KEY_MARKS,
    panels: [
      { title: 'Plain text', sub: 'MMapper passes it on', refLine: { k: 'ff.off.text.own', color: C.cockpit }, rows: [
        row('tt++ direct', 'tt.direct.text.own', C.tt), row('tt++ through MMapper', 'tt.mm.text.own', C.tt),
        row('Mudlet direct', 'mudlet.direct.text.own', C.mudlet), row('Mudlet through MMapper', 'mudlet.mm.text.own', C.mudlet),
        row(`${PRODUCT}, Firefox`, 'ff.off.text.own', C.cockpit),
      ] },
      { title: 'A room', sub: 'MMapper reads it and moves its map', refLine: { k: 'ff.off.map.own', color: C.cockpit }, rows: [
        row('tt++ direct', 'tt.direct.room.own', C.tt), row('tt++ through MMapper', 'tt.mm.room.own', C.tt),
        row('Mudlet direct', 'mudlet.direct.room.own', C.mudlet), row('Mudlet through MMapper', 'mudlet.mm.room.own', C.mudlet),
        row(`${PRODUCT}, Firefox (map moves)`, 'ff.off.map.own', C.cockpit),
      ] },
    ],
    notes: ['MMapper\'s own window was hidden, which is its best case.'],
  },
  {
    id: 3,
    title: `What the weather effects add in ${PRODUCT}`,
    subtitle: `The same measure in ${PRODUCT} with the weather effects off, on a clear day and in rain, and what the weather costs in power. The weather effects are on when you first open ${PRODUCT}.`,
    shareCols: 3,
    legend: [...KEY_MARKS, { mark: C.wxOff, label: 'weather off' }, { mark: C.wxClear, label: 'clear day' }, { mark: C.wxRain, label: 'rain' }],
    panels: [
      { title: 'Text arrives on its own', rows: ['ff', 'ffs', 'cr'].flatMap((b) => {
        const n = { ff: 'Firefox', ffs: 'Firefox + setting', cr: 'Chromium' }[b];
        return [row(`${n}, weather off`, `${b}.off.text.own`, C.wxOff), row(`${n}, clear day`, `${b}.clear.text.own`, C.wxClear), row(`${n}, rain`, `${b}.rain.text.own`, C.wxRain)];
      }) },
      { title: 'After your own command', rows: ['ff', 'ffs', 'cr'].flatMap((b) => {
        const n = { ff: 'Firefox', ffs: 'Firefox + setting', cr: 'Chromium' }[b];
        return [row(`${n}, weather off`, `${b}.off.text.cmd`, C.wxOff), row(`${n}, clear day`, `${b}.clear.text.cmd`, C.wxClear)];
      }) },
      { kind: 'bar', title: 'Extra power with the weather on', sub: 'watts, the processor', unit: 'W', max: 4, rows: [
        { name: 'Firefox', fact: 'power.weather.ff', color: C.wxClear }, { name: 'Firefox + setting', fact: 'power.weather.ffs', color: C.wxClear }, { name: 'Chromium', fact: 'power.weather.cr', color: C.wxClear },
      ] },
    ],
    notes: [SET_NOTE],
  },
  ...(D.meta.includeChart4 ? [{
    id: 4,
    title: 'What puts Firefox on the screen\'s rhythm',
    subtitle: `${PRODUCT} in Firefox as installed, the same measure. On a page that has drawn nothing for a moment the text is shown at once; after anything that draws, it waits for the screen's next refresh.`,
    shareCols: 1,
    sharePw: 520,
    legend: KEY_MARKS,
    panels: [
      { title: 'Just before the text, the page drew ...', rows: [
        row('nothing (a still page)', 'ff.off.text.own', C.cockpit),
        row('a blinking cursor', 'ff.blink.text.own', C.cockpit),
        row('spell countdowns', 'ff.stones.text.own', C.cockpit),
        row('the weather, clear day', 'ff.clear.text.own', C.cockpit),
        row('the weather, rain', 'ff.rain.text.own', C.cockpit),
        row('your own key press', 'ff.off.text.cmd', C.cockpit),
        row('the same, Firefox + setting', 'ffs.off.text.cmd', C.cockpit),
      ] },
    ],
    notes: [SET_NOTE, 'Weather effects off except in the two weather rows.'],
  }] : []),
];

/** One chart as SVG. standalone: with its title, subtitle, source line and background, panels side by side, to share as a picture. */
function drawChart(def, standalone) {
  const g = new Svg();
  const cols = standalone ? def.shareCols : 1;
  const pw = standalone ? def.sharePw ?? 420 : 420, gap = 36, pad = standalone ? 24 : 4;
  const W = pad * 2 + cols * pw + (cols - 1) * gap;
  let y = pad;
  if (standalone) {
    for (const line of wrap(def.title, Math.floor((W - pad * 2 - (DRAFT ? 150 : 0)) / (CW * 20)))) { g.text(pad, y + 20, line, { size: 20, bold: true, fill: '#fff1d8' }); y += 28; }
    if (DRAFT) g.text(W - pad, pad + 16, 'DRAFT NUMBERS', { size: 13, bold: true, fill: C.gold, anchor: 'end' });
    y += 2;
    for (const line of wrap(def.subtitle, Math.floor((W - pad * 2) / (CW * 13)))) { g.text(pad, y + 13, line, { size: 13, fill: C.dim }); y += 19; }
    y += 12;
  }
  y = legend(g, pad, y, W - pad * 2, def.legend);
  // one axis for every range panel of the chart
  let top = 0;
  for (const p of def.panels) if (p.kind !== 'bar') for (const r of p.rows) { const m = M(firstOf(r.k)); if (m) top = Math.max(top, m.p90[1]); }
  const max = niceMax(top);
  for (let i = 0; i < def.panels.length; i += cols) {
    let bottom = y;
    def.panels.slice(i, i + cols).forEach((p, c) => {
      const at = { x: pad + c * (pw + gap), y, w: pw, ...p };
      bottom = Math.max(bottom, p.kind === 'bar' ? barPanel(g, at) : rangePanel(g, { ...at, max }));
    });
    y = bottom + 8;
  }
  const noteChars = Math.floor((W - pad * 2) / (CW * 12));
  for (const line of wrap(def.notes.join(' '), noteChars)) { g.text(pad, y + 10, line, { size: 12, fill: C.dim }); y += 17; }
  if (standalone) { y += 10; g.text(pad, y + 10, D.meta.source, { size: 12, fill: C.dim }); y += 16; }
  const H = Math.ceil(y + pad);
  g.check(`chart ${def.id}${standalone ? ' (standalone)' : ''}`, W, H);
  return { body: g.s, W, H };
}

/** What a chart shows, in words, for readers who cannot see it. */
function describe(def) {
  const out = [];
  for (const p of def.panels) {
    const rows = p.rows.map((r) => {
      if (r.fact) { const v = F(r.fact); return `${r.name}: ${v === null ? 'not measured yet' : `${Array.isArray(v) ? v.join(' to ') : v} ${p.unit}`}`; }
      const m = M(firstOf(r.k));
      return `${r.name}: ${m ? `typical ${rng(m.typ, ' to ')} ms, slowest tenth ${rng(m.p90, ' to ')} ms` : 'not measured yet'}`;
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
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'DejaVu Sans Mono', ui-monospace, Menlo, Consolas, monospace">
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
<p class="what">${escX(def.subtitle)}</p>
${pageSvg(def)}
<figcaption><b>What this says:</b> ${says}</figcaption>
</figure>`;
};

// ---------------------------------------------------------------- tables
const cell = (k, which) => (M(k) ? span(`m:${k}:${which}`, rng(M(k)[which])) : pending(`m:${k}:${which}`));
const meta = (k) => (M(k) ? `${span(`m:${k}:runs`, `${M(k).runs}`)}` : '');
const tr = (name, k) => `<tr><th scope="row">${name}</th><td>${cell(k, 'typ')}</td><td>${cell(k, 'p90')}</td><td>${meta(k)}</td></tr>`;
const table = (caption, rows) => `<div class="scroll" tabindex="0" role="region" aria-label="Table: ${caption}">
<table>
<caption>${caption}</caption>
<thead><tr><th scope="col">Milliseconds</th><th scope="col">Typical</th><th scope="col">Slowest tenth</th><th scope="col">Runs</th></tr></thead>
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
const cockpitTables = [
  table(`${PRODUCT}, weather effects off, a still page`, BR.flatMap(([b, n]) => [
    [`${n}: text on its own`, `${b}.off.text.own`], [`${n}: text on its own, the map moves`, `${b}.off.map.own`],
    [`${n}: after a command`, `${b}.off.text.cmd`], [`${n}: after a command, the map moves`, `${b}.off.map.cmd`],
  ])),
  table(`${PRODUCT}, weather effects on`, BR.flatMap(([b, n]) => [
    [`${n}, clear day: text on its own`, `${b}.clear.text.own`], [`${n}, clear day: text on its own, the map moves`, `${b}.clear.map.own`],
    [`${n}, clear day: after a command`, `${b}.clear.text.cmd`], [`${n}, rain: text on its own`, `${b}.rain.text.own`],
  ])),
  table(`${PRODUCT}, weather effects off, other page states, text on its own`, BR.flatMap(([b, n]) => [
    [`${n}: the cursor blinks`, `${b}.blink.text.own`], [`${n}: spell countdowns running`, `${b}.stones.text.own`], [`${n}: the map pane closed`, `${b}.nomap.text.own`],
  ]).concat([['Firefox, before the two fixes', 'ff.before.text.own']])),
  table('The laptop\'s power profile, weather effects off, text on its own', [...BR, ['tt', 'tt++ in kitty']].flatMap(([b, n]) => [[`${n}: balanced`, `${b}.bal.text.own`], [`${n}: performance`, `${b}.perf.text.own`]])),
].join('\n');

// ---------------------------------------------------------------- prose
const says1 = [
  `Plain text on its own: ${versus(NAME.ff, 'ff.off.text.own', 'tt++', 'tt.mm.text.own', S_OWN)}, and ${versus('it', 'ff.off.text.own', 'Mudlet', 'mudlet.mm.text.own', S_OWN)}.`,
  `A room on its own: ${versus(NAME.ff, 'ff.off.map.own', 'tt++', 'tt.mm.room.own', S_OWN)}; ${versus('it', 'ff.off.map.own', 'Mudlet', 'mudlet.mm.room.own', S_OWN)}.`,
  `After your own command: ${versus('Firefox as installed', firstOf(['ff.off.map.cmd', 'ff.off.text.cmd']), 'tt++', 'tt.mm.room.cmd', S_CMD)}; ${versus('Firefox with the setting', firstOf(['ffs.off.map.cmd', 'ffs.off.text.cmd']), 'tt++', 'tt.mm.room.cmd', S_CMD)}; ${versus('Chromium', firstOf(['cr.off.map.cmd', 'cr.off.text.cmd']), 'tt++', 'tt.mm.room.cmd', S_CMD)}.`,
  `All of this is with the weather effects off; the third chart shows what they add.`,
].join(' ');

const says2 = [
  `Plain text passes through MMapper almost untouched: the typical reply is about ${delta('tt.mm.text.own', 'tt.direct.text.own')} ms later for tt++ and about ${delta('mudlet.mm.text.own', 'mudlet.direct.text.own')} ms later for Mudlet.`,
  `A room is different: MMapper reads it and moves its map before it passes the text on, and the typical reply is about ${delta('tt.mm.room.own', 'tt.direct.room.own')} ms later for tt++ and about ${delta('mudlet.mm.room.own', 'mudlet.direct.room.own')} ms later for Mudlet (the slowest tenth: about ${delta('tt.mm.room.own', 'tt.direct.room.own', 'p90')} and ${delta('mudlet.mm.room.own', 'mudlet.direct.room.own', 'p90')} ms later).`,
  `Without MMapper, for a room, ${versus('tt++', 'tt.direct.room.own', NAME.ff, 'ff.off.map.own', S_OWN)}, and ${versus('Mudlet', 'mudlet.direct.room.own', NAME.ff, 'ff.off.map.own', S_OWN)}.`,
].join(' ');

const wxLine = (b, n) => `${n}: weather off ${typ(`${b}.off.text.own`)} ms, clear day ${typ(`${b}.clear.text.own`)} ms, rain ${typ(`${b}.rain.text.own`)} ms`;
const says3 = [
  `Typical reply, text on its own. ${wxLine('ff', 'Firefox')}. ${wxLine('ffs', 'Firefox with the setting')}. ${wxLine('cr', 'Chromium')}.`,
  `In Firefox, ${versus('the page with a clear day', 'ff.clear.text.own', 'the page with the weather off', 'ff.off.text.own', S_SAME)}; ${versus('the page with rain', 'ff.rain.text.own', 'the page with the weather off', 'ff.off.text.own', S_SAME)}.`,
  `The weather cost ${fact('power.weather.ff')} W of power in Firefox.`,
].join(' ');

const says4 = [
  `On a still page, the typical reply and the slowest tenth are close together (${typ('ff.off.text.own')} and ${p90('ff.off.text.own')} ms).`,
  `A blinking cursor leaves the typical reply where it was (${typ('ff.blink.text.own')} ms) and moves the slowest tenth to ${p90('ff.blink.text.own')} ms: those are the replies that came just after a blink.`,
  `After your own key press nearly every reply waits (${typ('ff.off.text.cmd')} ms typical), unless Firefox has the setting (${typ('ffs.off.text.cmd')} ms).`,
].join(' ');

const draftBanner = DRAFT ? `<p class="draft" role="note"><strong>Draft.</strong> The numbers on this page are provisional and some are not measured yet; they are marked <span class="pending">[not measured yet]</span>. Not for sharing.</p>` : '';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How fast is ${PRODUCT}? Response time beside tt++ and Mudlet – ${PRODUCT}</title>
<meta name="description" content="Measured for MUME players: how long ${PRODUCT} in Firefox and Chromium takes to show the game's text, beside tt++ and Mudlet with and without MMapper, what the weather effects add, and what you can do.">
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
.pending { padding: 0 0.2em; border-bottom: 1px dashed var(--gold); font-style: italic; color: var(--gold); }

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
table .pending { border-bottom: 0; }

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
<p class="sub">The time from the game&#8217;s text reaching your computer to the text in your client&#8217;s picture: ${PRODUCT} in Firefox and Chromium, beside tt++ and Mudlet with and without MMapper. ${span('meta:date', D.meta.date)}.</p>
${draftBanner}
<section class="answer" aria-label="The short answer">
<p><strong>The short answer.</strong> It depends on what arrives and on your browser. Here tt++ (in the kitty terminal) and Mudlet play through MMapper, as nearly everybody plays them, and ${PRODUCT} has its weather effects switched off. The figure is the typical reply; a screen at ${fact('hz')} Hz shows a new picture every ${fact('refresh')} ms.</p>
<ul>
<li><strong>A room that arrives on its own</strong> (you follow your leader): tt++ ${about('tt.mm.room.own')} ms, Mudlet ${about('mudlet.mm.room.own')} ms, ${PRODUCT} in Firefox ${about('ff.off.map.own')} ms, in Chromium ${about('cr.off.map.own')} ms. ${Cap(versus(NAME.ff, 'ff.off.map.own', 'tt++', 'tt.mm.room.own', S_OWN))}; ${versus('it', 'ff.off.map.own', 'Mudlet', 'mudlet.mm.room.own', S_OWN)}.</li>
<li><strong>Plain text that arrives on its own</strong> (a fight round, a tell): tt++ ${about('tt.mm.text.own')} ms, Mudlet ${about('mudlet.mm.text.own')} ms, ${PRODUCT} in Firefox ${about('ff.off.text.own')} ms, in Chromium ${about('cr.off.text.own')} ms. ${Cap(versus(NAME.ff, 'ff.off.text.own', 'tt++', 'tt.mm.text.own', S_OWN))}.</li>
<li><strong>The reply to your own command</strong> (a step, a look): tt++ ${about('tt.mm.room.cmd')} ms, Mudlet ${about('mudlet.mm.room.cmd')} ms, ${PRODUCT} in Firefox ${about(firstOf(['ff.off.map.cmd', 'ff.off.text.cmd']))} ms, in Chromium ${about(firstOf(['cr.off.map.cmd', 'cr.off.text.cmd']))} ms. With one Firefox setting it is ${about(firstOf(['ffs.off.map.cmd', 'ffs.off.text.cmd']))} ms: ${versus('Firefox with the setting', firstOf(['ffs.off.map.cmd', 'ffs.off.text.cmd']), 'tt++', 'tt.mm.room.cmd', S_CMD)}.</li>
<li><strong>The weather effects</strong> are on when you first open ${PRODUCT}. With them on, text on its own typically took ${typ('ff.clear.text.own')} ms on a clear day and ${typ('ff.rain.text.own')} ms in rain in Firefox (${typ('cr.clear.text.own')} and ${typ('cr.rain.text.own')} ms in Chromium), and they cost ${fact('power.weather.ff')} W of power.</li>
</ul>
<p><strong>What can I do?</strong> Firefox with one setting changed came closest to the terminals in every situation we measured. Without it, Firefox is sooner for text that arrives on its own and Chromium for the reply to your own command. Turn the weather effects off when every millisecond counts. <a href="#do">The steps.</a></p>
<p class="where">One Linux laptop with a ${fact('hz')} Hz screen and nothing else running; Windows and macOS were not measured. The network is not in these numbers. Measured by ${PRODUCT}&#8217;s maker, who has an interest in the result: the raw output and the tools are public (<a href="#check">see the end</a>).</p>
</section>
<p class="jump"><a href="#charts">The charts</a> &#183; <a href="#do">What you can do</a> &#183; <a href="#limits">What this does not show</a> &#183; <a href="#tables">All numbers</a></p>

<h2 id="how">How we measured</h2>
<p>One Linux laptop (Wayland, a ${fact('hz')} Hz screen) with nothing else running. A stand-in for MUME on the same laptop sent every client the same text, ${fact('sends')} replies a run, so the network is not in the numbers. The clock starts when the reply reaches the machine, and stops when the client&#8217;s window hands its finished picture, with the new text in it, to the part of the system that puts windows on the screen. <strong>Typical</strong> is the middle reply: half were sooner, half later. <strong>Slowest tenth</strong> is the time that one reply in ten took longer than.</p>
<p>Four more words are used all the way down:</p>
<ul>
<li><strong>Through MMapper:</strong> MMapper sits between the client and the game and draws the map, as most tt++ and Mudlet players have it. <strong>Direct:</strong> the client is connected straight to the game. ${PRODUCT} has its own map and is always direct.</li>
<li><strong>A room:</strong> a reply that is a room description, as after a step or a look. MMapper reads it and moves its map; ${PRODUCT} moves its own map. <strong>Plain text</strong> is anything else: a fight round, a tell.</li>
<li><strong>A still page:</strong> ${PRODUCT} with the weather effects off, so that nothing on the page moves until text arrives. Every ${PRODUCT} figure says whether the weather was on or off.</li>
<li><strong>The setting:</strong> <code>layout.frame_rate</code> set to <code>0</code> in Firefox (<a href="#setting">what it is and how to undo it</a>).</li>
</ul>

<h2 id="charts">What we found</h2>
${figure(1, says1)}

<h3 id="mmapper">What MMapper does to tt++ and Mudlet, and what it does not</h3>
<p>MMapper is a program of its own between your client and the game. Every line passes through it, and when a room arrives it reads the room and moves its map before it hands the text on.</p>
${figure(2, says2)}
<p>What these runs do not show: MMapper&#8217;s own window was on a hidden desktop, so it did not have to draw its map on the screen. That is its best case. With the map visible beside your client, as you play, it may cost more; we did not measure that, nor when MMapper&#8217;s map shows the new room.</p>

<h3 id="weather">What the weather effects add</h3>
<p>${PRODUCT} draws the sky and the weather of Middle-earth over the client. On a clear day that is about ${fact('fps.clear')} pictures a second, in rain or snow ${fact('fps.rain')}. They are on when you first open ${PRODUCT}, and Settings &#8594; Weather effects turns them off.</p>
${figure(3, says3)}

<h3 id="why">Why a browser is sometimes later</h3>
<p>The measurements suggest this about Firefox: when the page has drawn nothing for about ${fact('stillWindow')} ms, a new picture goes out at once. Anything the page draws (the echo of your own key press, a frame of the weather, a blinking cursor, a spell&#8217;s countdown) puts Firefox on the screen&#8217;s rhythm of ${fact('hz')} pictures a second for a moment, and text that arrives then waits for the next refresh, up to ${fact('refresh')} ms, sometimes two. That is why the reply to your own command is later than text that arrives on its own. The setting takes that wait away in Firefox. We did not look inside Chromium in the same way.</p>
${D.meta.includeChart4 ? figure(4, says4) : ''}
<p>A terminal does not work like this: tt++ in kitty and Mudlet draw when the text has arrived, whatever happened just before.</p>

<h2 id="do">What you can do</h2>

<h3>See your own numbers first</h3>
<p>Type <code>#perf report</code> in ${PRODUCT}. The row <code>cmd -&gt; first reply</code> is the time from a command leaving to the next thing the game sends: your connection and the game&#8217;s own wait together. It is usually many times larger than anything on this page, and a better connection gives you more than any setting here.</p>

<h3>Choose the browser</h3>
<p>On a still page, for text that arrives on its own, ${versus('Chromium', 'cr.off.text.own', 'Firefox', 'ff.off.text.own', S_SAME)}. After your own command, ${versus('Chromium', 'cr.off.text.cmd', 'Firefox as installed', 'ff.off.text.cmd', S_CMD)}, and ${versus('Firefox with the setting', 'ffs.off.text.cmd', 'Chromium', 'cr.off.text.cmd', S_CMD)}. Chrome and Edge are built on Chromium but were not measured.</p>

<h3 id="setting">Firefox: one setting</h3>
<p>The setting <code>layout.frame_rate</code> tells Firefox how often to draw. At <code>0</code> it stops waiting for the screen&#8217;s refresh and draws as soon as something has changed. With the weather off, the reply to your own command typically took ${typ('ffs.off.text.cmd')} ms with it and ${typ('ff.off.text.cmd')} ms without. For text that arrives on its own on a still page, ${versus('Firefox with the setting', 'ffs.off.text.own', 'Firefox as installed', 'ff.off.text.own', S_SAME)}.</p>
<p>It is easy to try and takes a minute to undo. Three things to know first:</p>
<ul>
<li><strong>It applies to every site in that Firefox</strong>, not only to ${PRODUCT}. We have not measured what it does to other pages or to video. A Firefox profile only for playing keeps it away from them (steps below).</li>
<li><strong>It makes Firefox draw more often</strong>, which can cost power while something on the page moves.</li>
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

<h3>Turn the weather effects off</h3>
<p>Settings &#8594; Weather effects &#8594; Weather effects. In Firefox, ${versus('a page with a clear day', 'ff.clear.text.own', 'a page with the weather off', 'ff.off.text.own', S_SAME)}, and ${versus('a page with rain', 'ff.rain.text.own', 'a page with the weather off', 'ff.off.text.own', S_SAME)}. In Chromium, ${versus('a page with a clear day', 'cr.clear.text.own', 'a page with the weather off', 'cr.off.text.own', S_SAME)}. With the Firefox setting, ${versus('a page with a clear day', 'ffs.clear.text.own', 'a page with the weather off', 'ffs.off.text.own', S_SAME)}. Off also saves ${fact('power.weather.ff')} W of power in Firefox, which matters on battery.</p>

<h3>Leave the cursor steady</h3>
<p>The cursor in the input line no longer blinks unless you turn it on (Settings &#8594; Text input &#8594; Cursor blink). In Firefox a blinking cursor leaves the typical reply where it was (${typ('ff.blink.text.own')} ms against ${typ('ff.off.text.own')} ms) and makes the slowest tenth slower (${p90('ff.blink.text.own')} ms against ${p90('ff.off.text.own')} ms): the replies that come just after a blink wait for the screen.</p>

<h3>The laptop&#8217;s power profile</h3>
<p>A reply passes through several parts of a browser, and each has to wake up. With the laptop&#8217;s power profile on &#8220;performance&#8221; instead of &#8220;balanced&#8221;, a browser&#8217;s reply came ${fact('profile.gain.browser')} ms sooner and tt++&#8217;s ${fact('profile.gain.terminal')} ms sooner.</p>

<h3>What the map gives up</h3>
<p>${PRODUCT} shows the text first and the map just after. In Firefox as installed the map&#8217;s own picture comes about ${fact('mapPicture.ff')} ms after the reply (about ${fact('mapPicture.ffs')} ms with the setting, about ${fact('mapPicture.cr')} ms in Chromium). Before this version the map came first, about ${fact('mapPicture.ff.before')} ms after the reply, and the text in Firefox took ${typ('ff.before.text.own')} ms. These map figures are from a busier machine than the rest of the page.</p>

<h2 id="limits">What this does not show</h2>
<ul>
<li><strong>One machine.</strong> One Linux laptop, one ${fact('hz')} Hz screen. Windows, macOS, other graphics cards and faster screens were not measured, and may differ.</li>
<li><strong>The picture handed over, not the light.</strong> The clock stops when the window&#8217;s picture is handed to the system. The screen then shows it at its next refresh, up to ${fact('refresh')} ms later, the same for every client. We did not measure the light from the screen.</li>
<li><strong>No network and no game.</strong> A stand-in on the same laptop answered. Your connection and the game&#8217;s own timing come on top, the same for every client.</li>
<li><strong>MMapper hidden.</strong> Its window was not drawn (see above). And MMapper always encrypts its connection to the game, so the runs through MMapper carried encryption on one leg and the direct runs of tt++ and Mudlet did not. In real play every client encrypts.</li>
<li><strong>A machine at rest.</strong> Nothing else was running. When another program kept the processor busy, a browser&#8217;s reply came about ${fact('busy.browser')} ms sooner and tt++&#8217;s about ${fact('busy.terminal')} ms sooner: a busy processor is awake and answers faster. So your own numbers, with a voice chat and other programs open, may be closer to the terminals than these.</li>
<li><strong>How sure the numbers are.</strong> The same run made twice differs by about ${fact('spread.firefox')} ms in Firefox, about ${fact('spread.terminal')} ms in tt++ and Mudlet, and ${fact('spread.cmd')} ms after a command. Where two clients are closer than that, we say that there is no difference we could measure.</li>
<li><strong>What happens inside Firefox</strong> is our reading of the measurements, not something Mozilla has confirmed.</li>
</ul>

<h2 id="tables">All numbers</h2>
<p class="note">Milliseconds from the reply reaching the machine to the picture handed over. A range is the lowest and the highest of the repeated runs; each run is ${fact('sends')} replies, the first ${fact('warm')} not counted. tt++ ${fact('ver.tt')} in kitty${F('ver.kitty') ? ` ${fact('ver.kitty')}` : ''}, Mudlet ${fact('ver.mudlet')}, MMapper ${fact('ver.mmapper')} with a map of ${fact('mm.rooms')} rooms, Firefox ${fact('ver.firefox')}, Chromium ${fact('ver.chromium')}.</p>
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
</div>
</details>
<details id="check">
<summary>Check it yourself: the raw output and the tools</summary>
<div class="in">
<p>Everything is in the source under <code>notes/research/latency/</code>: <a href="${D.meta.repo}">github.com/Khazdul/webcockpit</a>.</p>
<ul>
<li><code>page/data-93.json</code>: every number on this page, with the series it came from.</li>
<li><code>commit-bench.mjs</code>: the measuring tool. The scripts <code>series-93-*.sh</code> made the runs, in order.</li>
<li><code>review/</code>: the reviews of the method and of this report.</li>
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
// The sentences that state a direction in their own words, and what each assumes.
assume('with the setting Firefox is not behind Firefox as installed for text on its own', 'ffs.off.text.own', 'ff.off.text.own', S_SAME, ['level', 'ahead', 'maybe-ahead']);
assume('with the setting Firefox is not behind Firefox as installed for a room on its own', 'ffs.off.map.own', 'ff.off.map.own', S_SAME, ['level', 'ahead', 'maybe-ahead', 'maybe-behind']);
assume('with the setting Firefox is ahead of Firefox as installed after a command', 'ffs.off.text.cmd', 'ff.off.text.cmd', S_CMD, ['ahead']);
assume('with the setting Firefox is ahead of Chromium after a command', 'ffs.off.text.cmd', 'cr.off.text.cmd', S_CMD, ['ahead']);
assume('without the setting Firefox is sooner than Chromium for text on its own', 'ff.off.text.own', 'cr.off.text.own', S_SAME, ['ahead']);
assume('without the setting Chromium is sooner than Firefox after a command', 'cr.off.text.cmd', 'ff.off.text.cmd', S_CMD, ['ahead']);
assume('in Firefox the reply to a command is later than text on its own', 'ff.off.text.cmd', 'ff.off.text.own', S_CMD, ['behind']);
assume('a blinking cursor leaves the typical reply where it was (Firefox)', 'ff.blink.text.own', 'ff.off.text.own', S_SAME, ['level']);
assume('the weather on a clear day makes text later in Firefox ("turn the weather off when every millisecond counts")', 'ff.clear.text.own', 'ff.off.text.own', S_SAME, ['behind', 'maybe-behind']);
assume('rain makes text later in Firefox', 'ff.rain.text.own', 'ff.off.text.own', S_SAME, ['behind', 'maybe-behind']);
assume('a room through MMapper is later than a room direct (tt++)', 'tt.mm.room.own', 'tt.direct.room.own', S_TERM, ['behind', 'maybe-behind']);
assume('a room through MMapper is later than a room direct (Mudlet)', 'mudlet.mm.room.own', 'mudlet.direct.room.own', S_TERM, ['behind', 'maybe-behind']);
assume('plain text passes through MMapper almost untouched (tt++)', 'tt.mm.text.own', 'tt.direct.text.own', S_TERM, ['level', 'maybe-behind']);
assume('plain text passes through MMapper almost untouched (Mudlet)', 'mudlet.mm.text.own', 'mudlet.direct.text.own', S_TERM, ['level', 'maybe-behind']);

// No figure may be typed into the prose: every digit outside a data-ref span, a <code>, the SVGs and the head is reported.
const proseOnly = html
  .replace(/<head>[\s\S]*?<\/head>/, '')
  .replace(/<svg[\s\S]*?<\/svg>/g, '')
  .replace(/<code>[\s\S]*?<\/code>/g, '')
  .replace(/<span[^>]*data-ref="[^"]*"[^>]*>[\s\S]*?<\/span>/g, '')
  .replace(/&#\d+;/g, '')
  .replace(/<[^>]+>/g, ' ');
for (const m of proseOnly.matchAll(/[^.!?\n]*\d[^.!?\n]*/g)) problems.push(`a digit in the prose that is not a data reference: "${m[0].trim().slice(0, 90)}"`);
if (/<script/i.test(html)) problems.push('the page has a <script>');

const root = join(here, '..', '..', '..', '..');
writeFileSync(join(root, 'public', 'latency.html'), html);
mkdirSync(join(here, 'out'), { recursive: true });
for (const def of CHARTS) writeFileSync(join(here, 'out', `chart-${def.id}.svg`), standaloneSvg(def));

const unused = Object.keys(D.m).filter((k) => !used.has(k));
const pend = [...used].filter((k) => (k.startsWith('fact:') ? D.facts[k.slice(5)].v === null : D.m[k].pending));
const prov = [...used].filter((k) => (k.startsWith('fact:') ? D.facts[k.slice(5)].provisional : D.m[k].provisional));
console.log(`public/latency.html: ${html.length} bytes; ${CHARTS.length} charts in ${join('notes/research/latency/page/out')}/chart-N.svg`);
console.log(`data: ${used.size} keys used, ${prov.length} provisional, ${pend.length} not measured yet${unused.length ? `; in the data but not on the page: ${unused.join(', ')}` : ''}`);
if (unchecked.length) console.log(`sentences whose direction could not be checked yet (a side is not measured):\n- ${unchecked.join('\n- ')}`);
if (!DRAFT && (prov.length || pend.length)) problems.push('meta.provisional is false, but the page still uses provisional or pending values');
if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exitCode = 1; }
