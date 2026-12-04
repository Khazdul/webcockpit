#!/usr/bin/env node
// Builds public/latency.html (the latency report, round 2).
// Every measured number of the page is in the block N below, and nowhere else:
// change it here and run `node notes/research/latency/page/build-latency-page.mjs`.
// The page is static: no script, inline SVG.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------- numbers
// Series of 2026-12-04, round 2 (notes/research/latency/series-2026-12-04-r2.txt).
// A pair is [lowest run, highest run]; one run gives the same number twice.
const N = {
  date: '4 December 2026',
  version: '0.31.6',
  // A. After a command: reply arrived -> picture with the text ready, ms (review/r2-method.md, "Round 3", table 1).
  // typ = typical reply, p90 = 1 reply in 10 was slower than: the dots of the chart. For the browsers they are the
  // exact rows, measured on a still page (weather effects and cursor blink off).
  // wx = where the typical reply lay on the default page (weather on), a range; wxFrom = only a lower bound.
  A: {
    kitty: { typ: [7.4, 7.4], p90: [11.5, 11.5], label: '7.4 · 11.5' },
    mudlet: { typ: [8.5, 8.6], p90: [10.6, 10.6], label: '8.5 · 10.6' },
    ffSet: { typ: [14.1, 14.1], p90: [16.7, 16.7], label: '14.1 · 16.7', wx: [10.4, 19.3], wxLabel: '10–19' },
    chromium: { typ: [22.0, 22.0], p90: [35.1, 35.1], label: '22.0 · 35.1', wxFrom: 17.3, wxLabel: 'at least 17' },
    firefox: { typ: [23.0, 23.0], p90: [34.5, 34.5], label: '23.0 · 34.5', wx: [24.4, 27.2], wxLabel: '24–27' },
  },
  // B. Text nobody asked for, same measure.
  B: {
    kitty: { typ: [7.0, 7.7], p90: [11.2, 11.7], label: '7.0–7.7 · 11–12' },
    mudlet: { typ: [8.3, 8.3], p90: [10.3, 10.3], label: '8.3 · 10.3' },
    ffSet: { typ: [11.7, 11.7], p90: [13.9, 13.9], label: '11.7 · 13.9', wx: [8.2, 14.3], wxLabel: '8–14' },
    chromium: { typ: [14.4, 14.4], p90: [19.7, 19.7], label: '14.4 · 19.7', wxFrom: 15.2, wxLabel: 'at least 15' },
    firefox: { typ: [31.3, 31.3], p90: [35.4, 35.4], label: '31.3 · 35.4', wx: [13.2, 21.5], wxLabel: '13–22' },
  },
  // The table "All results" in the details: typical / 1 in 10, ms. Columns: after a command, text nobody asked for.
  table: [
    ['tt++ in kitty', '7.4 / 11.5', '7.0–7.7 / 11.2–11.7'],
    ['Mudlet', '8.5 / 10.6', '8.3 / 10.3'],
    ['Firefox + setting, still page', '14.1 / 16.7', '11.7 / 13.9'],
    ['Firefox + setting, weather on', '10–19 / 13–25', '8–14 / 11–22'],
    ['Chromium, still page', '22.0 / 35.1', '14.4 / 19.7'],
    ['Chromium, weather on', 'at least 17 / 28.5', 'at least 15 / 20'],
    ['Firefox, still page', '23.0 / 34.5', '31.3 / 35.4'],
    ['Firefox, weather on', '24–27 / 34–36', '13–22 / 27–31'],
  ],
  mapDiff: '0.4 to 1.5', // ms later when the reply also moves the map
  // Every sentence that draws a conclusion about a browser. Each is printed once, inside a
  // <span data-num="words.KEY">, so `grep data-num public/latency.html` lists them all.
  words: {
    slower: 'Yes. Mudlet and tt++ in kitty are level; a browser is behind them:',
    slowerList: [
      '<strong>Firefox as installed:</strong> about 6 to 20 ms later with default settings (weather effects on), and 15 to 25 ms later on a still page (weather effects and cursor blink off).',
      '<strong>Chromium as installed:</strong> at least 8 to 10 ms later with default settings, and 7 to 15 ms later on a still page.',
    ],
    matter: 'In Firefox as installed it can be one to one and a half screen refreshes (17 ms each); in Chromium on a still page it is less than one. Both are small beside the server’s pulse, which can add a quarter of a second. But it is real.',
    why: 'A browser draws in step with the screen’s refreshes, and WebCockpit’s own panes seem to add to the wait: <a href="#found">see what we found</a>.',
    doShort: 'In Firefox, one setting brings the gap down to about 4 to 7 ms on a still page, and to somewhere between 1 and 12 ms with the weather on.',
    scaleLabel: '4–25 ms', scaleLo: 4, scaleHi: 25, // the gold bar of "How big is 10 ms?"
    scaleDesc: '4 to 25, depending on the browser and its settings',
    pvp: 'a picture that comes 20 ms later means that about one of your reactions in twelve lands one pulse later than it would have. At 5 ms it is about one in fifty.',
    clientRange: 'about 7 to 31', // wait 4 of the five waits, ms, all clients
    aSays: 'after a command, tt++ in kitty and Mudlet are level. On a still page Firefox with the setting is about 7 ms behind them, and Chromium and Firefox as installed about 15 ms, close to one screen refresh. With the weather on, Firefox as installed lay 17 to 20 ms behind.',
    bSays: 'on a still page Firefox with the setting is about 4 ms behind tt++ in kitty, Chromium about 7 ms and Firefox as installed about 24 ms, one and a half screen refreshes. With the weather on, Firefox as installed was quicker: 6 to 14 ms behind.',
    bNote: 'In Firefox as installed, text you did not ask for came 5 to 18 ms later with weather effects and cursor blink off than with them on (three still-page runs: 31.3, 31.8 and 32.0 ms; the weather-on runs: at most 21.5 to 26.4 ms). A page that is already drawing seems to get the text out sooner. We have not examined why.',
    chooseFirefox: 'The closest to a terminal: about 4 to 7 ms behind tt++ in kitty on a still page, 1 to 12 ms with the weather on. Without the setting: 6 to 20 ms with the weather on, 15 to 25 ms on a still page',
    chooseChromium: 'At least 8 to 10 ms behind tt++ in kitty as installed, 7 to 15 ms on a still page. Measured in Chromium only. About level with Firefox as installed after a command; ahead of it on text you did not ask for, on a still page',
    chooseBattery: 'The text comes no sooner, and in Firefox without the setting, text you did not ask for came 5 to 18 ms later',
    setting: 'On a still page it cut Firefox’s time after a command from 23 ms to 14 ms.',
    chromium: 'As installed it was at least 8 to 10 ms behind tt++ in kitty, and 7 to 15 ms behind on a still page. After a command it was about level with Firefox as installed; on text you did not ask for, on a still page, it was ahead.',
    inApp: 'This saves power. The text comes no sooner, and in Firefox without the setting, text you did not ask for came 5 to 18 ms later with both off. A page that is already drawing seems to get the text out sooner; we have not examined why.',
    dSays: 'Over the whole trip, on a still page, tt++ in kitty leads by about 2 to 3 ms against Firefox with the setting (single runs: another run could close it), by about 10 ms against Chromium and by about 12 ms against Firefox as installed.',
    // The box "What we found in WebCockpit itself": page has the text -> picture with the text ready, ms.
    found: 'On text you did not ask for, in Firefox as installed on a still page, the picture with the text leaves about 29 ms after WebCockpit has put the text on the page. With the setting it is about 10 ms, in Chromium about 11 ms. One earlier run with the side panes off was much faster (about 5 ms), which suggests that our panes play a part. That run was on an older build and has not been repeated.',
    fix: 'A first trial, putting the text on the page at once instead of at the browser’s next step, changed nothing (31.8 ms against 31.3 ms typically), but we have not confirmed that the change was active.',
  },
  noise: '1 to 2', // our measuring error, ms
  // C. Key press -> command sent, typical, ms.
  C: { kitty: '5 to 6', kittySpread: '0 to 10', firefox: '1.1 to 1.5', chromium: '1.0', sooner: 'about 4' },
  // D. Key press -> picture with the text ready, minus the server's wait, ms (text only, still page). p90 = 1 in 10.
  D: {
    ready: true,
    kitty: { r: [12.6, 12.6], label: '12.6', p90: 'not worked out' },
    ffSet: { r: [15.1, 15.1], label: '15.1', p90: '18.1' },
    chromium: { r: [23.2, 23.2], label: '23.2', p90: '36.3' },
    firefox: { r: [25.1, 25.1], label: '25.1', p90: '35.5' },
    mudlet: '15 to 17',
  },
  // E. First line after 20 s of silence, 10 tries, ms. The browsers' figures were first-picture figures: not printed.
  E: { kitty: '7 to 114', kittyTyp: 'about 80', kittyOver50: '8 of 10', mudlet: '7 to 14' },
  // F. Power of the processor package, W.
  F: {
    rest: 2.4,
    flow: {
      kitty: [2.9, 2.9], mudlet: [3.0, 3.0], chromium: [5.1, 5.1], firefox: [6.2, 6.3], ffSet: [6.9, 7.0],
      ffQuiet: [3.8, 3.8], ffSetQuiet: [3.7, 3.7],
    },
    idle: { kitty: '2.4', chromium: '4.4', firefox: '4.2–5.4', ffSet: '5.2', quiet: '2.6–2.7' },
    settingCost: 'usually about half a watt more (0 to 0.7 W in most runs, 3.2 W in one run with heavy weather)',
    weatherCost: '2 to 3',
    aboveRestBrowser: '3 to 4.5', aboveRestKitty: 'half a watt',
  },
  // H. Round 1, unchanged: the connection test and the pulse at the login prompt.
  H: {
    pairs: 30, telnet: '182.0', ws: '181.9', wsTyp: '0.2', wsFaster: '0.5', wsSlower: '2.0', wsMax: '2',
    ping: 31, lucky: 45, typical: 182, unlucky: 323, pulseAdds: 'about 280', pulse: 'a quarter of a second',
  },
  refresh: 16.7,
  clientInTimeline: 23, // Firefox as installed, A.firefox.typ
  tick: 10, // tt++ looks at the connection about every 10 ms
  tickSpread: '1 to 12',
};

// ---------------------------------------------------------------- drawing
const C = {
  text: '#eadcc3', dim: '#a99a83', gold: '#e9c47c', kitty: '#eadcc3', mudlet: '#8fbf7f', firefox: '#e8834a',
  chromium: '#5fa8e0', grey: '#8d7f6b', dark: '#4a4138', panel: '#1a1613', grid: 'rgba(255,200,130,0.13)',
};
const r1 = (v) => Math.round(v * 10) / 10;
const mid = ([a, b]) => (a + b) / 2;
const t = (x, y, s, o = {}) =>
  `<text x="${r1(x)}" y="${r1(y)}" fill="${o.fill ?? C.text}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''} font-size="${o.size ?? 13.5}"${o.bold ? ' font-weight="700"' : ''}${o.nh ? ' class="nh"' : ''}>${s}</text>`;

/** Dot chart on a shared axis: filled dot = typical reply, hollow dot = 1 reply in 10 was slower than. */
function dotChart({ id, num = id, title, desc, rows, max = 45, ticks = [0, 10, 20, 30, 40], unit = 'ms', legend = true, band = true, rangeOnly = false }) {
  const x0 = 12, x1 = 388, X = (v) => x0 + (v / max) * (x1 - x0);
  const top = legend ? 88 : 8, pitch = legend ? 50 : 44;
  const bottom = top + rows.length * pitch + 4;
  const h = bottom + (band ? 58 : 26);
  let s = '';
  if (legend) {
    s += `<circle cx="19" cy="12" r="5.5" fill="${C.dim}"/>${t(32, 16.5, 'typical reply', { fill: C.dim, size: 13 })}`;
    s += `<circle cx="19" cy="32" r="4.8" fill="${C.panel}" stroke="${C.dim}" stroke-width="2"/>${t(32, 36.5, '1 reply in 10 was slower than this', { fill: C.dim, size: 13 })}`;
  }
  if (legend) s += `<rect x="12" y="50.5" width="14" height="3" fill="${C.dim}"/>${t(32, 56.5, 'weather on: typical is in this range', { fill: C.dim, size: 13 })}<path d="M12 67.5v9M12 72h8" stroke="${C.dim}" stroke-width="3" fill="none"/><path d="M19 67l8 5l-8 5z" fill="${C.dim}"/>${t(32, 76.5, 'weather on: typical is at least this', { fill: C.dim, size: 13 })}`;
  if (band) s += `<rect x="${x0}" y="${top}" width="${r1(X(N.refresh) - x0)}" height="${bottom - top}" fill="${C.gold}" opacity="0.09"/>`;
  for (const v of ticks) {
    s += `<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`;
    s += t(X(v), bottom + 17, v === ticks[ticks.length - 1] ? `${v} ${unit}` : `${v}`, { fill: C.dim, size: 13, anchor: v === 0 ? 'start' : 'middle' });
  }
  if (band) {
    const y = bottom + 30;
    s += `<path d="M${x0} ${y - 4}V${y + 4}M${x0} ${y}H${r1(X(N.refresh))}M${r1(X(N.refresh))} ${y - 4}V${y + 4}" stroke="${C.gold}" stroke-width="1.5" fill="none"/>`;
    s += t(x0, y + 19, `one screen refresh, ${N.refresh} ms`, { fill: C.gold, size: 13 });
  }
  rows.forEach((r, i) => {
    const y = top + 18 + i * pitch, cy = y + 15, op = r.dimmed ? ' opacity="0.55"' : '';
    s += `<g${op}>${t(x0, y, r.name)}${t(x1, y, (r.atLeast ? 'at least ' : '') + r.label, { anchor: 'end' })}`;
    if (rangeOnly) {
      s += `<circle cx="${r1(X(mid(r.typ)))}" cy="${cy}" r="5.5" fill="${r.color}"/>`;
    } else {
      const a = X(mid(r.typ)), b = X(mid(r.p90));
      for (const k of ['typ', 'p90']) {
        if (r[k][1] - r[k][0] >= 0.5) s += `<rect x="${r1(X(r[k][0]))}" y="${cy - 5}" width="${r1(X(r[k][1]) - X(r[k][0]))}" height="10" rx="3" fill="${r.color}" opacity="0.35"/>`;
      }
      s += `<path d="M${r1(a)} ${cy}H${r1(b - 5)}" stroke="${r.color}" stroke-width="2"/>`;
      s += `<circle cx="${r1(a)}" cy="${cy}" r="5.5" fill="${r.color}"/>`;
      s += `<circle cx="${r1(b)}" cy="${cy}" r="4.8" fill="${C.panel}" stroke="${r.color}" stroke-width="2"/>`;
      if (r.wx) s += `<rect x="${r1(X(r.wx[0]))}" y="${cy + 10}" width="${r1(X(r.wx[1]) - X(r.wx[0]))}" height="3" fill="${r.color}"/>`;
      if (r.wxFrom) { const f = r1(X(r.wxFrom)); s += `<path d="M${f} ${cy + 7}v9M${f} ${cy + 11.5}h30" stroke="${r.color}" stroke-width="3" fill="none"/><path d="M${f + 30} ${cy + 6.5}l8 5l-8 5z" fill="${r.color}"/>`; }
    }
    s += '</g>';
  });
  return `<svg data-num="${num}" viewBox="0 0 400 ${h}" role="img" aria-labelledby="${id}-t ${id}-d"><title id="${id}-t">${title}</title><desc id="${id}-d">${desc}</desc>${s}</svg>`;
}

/** "How big is 10 ms?": bars on one axis from 0 to 350 ms. */
function scaleFigure() {
  const x0 = 10, x1 = 390, X = (v) => x0 + (v / 350) * (x1 - x0);
  const lo = N.words.scaleLo, hi = N.words.scaleHi;
  const rows = [
    ['Browser behind tt++ in kitty', N.words.scaleLabel, lo, hi, 'gold'],
    ['One screen refresh at 60 Hz', '17 ms', 0, N.refresh, 'grey'],
    ['Our connection, there and back', `${N.H.ping} ms`, 0, N.H.ping, 'grey'],
    ['A quick human reaction', 'about 200 ms', 0, 200, 'hatch'],
    ['The server’s pulse can add', `0 to ${N.H.pulseAdds} ms`, 0, N.H.unlucky - N.H.lucky, 'range'],
  ];
  const top = 6, pitch = 44, bottom = top + rows.length * pitch + 2;
  let s = `<defs><pattern id="hb-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${C.dark}"/><path d="M0 0V6" stroke="${C.grey}" stroke-width="2.5"/></pattern></defs>`;
  for (let v = 0; v <= 350; v += 50) {
    s += `<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`;
    if (v % 100 === 0) s += t(X(v), bottom + 17, v === 300 ? '300 ms' : `${v}`, { fill: C.dim, size: 13, anchor: v === 0 ? 'start' : 'middle' });
  }
  rows.forEach(([name, val, a, b, kind], i) => {
    const y = top + 18 + i * pitch;
    s += t(x0, y, name) + t(x1, y, val, { anchor: 'end', fill: kind === 'gold' ? C.gold : C.text });
    const w = r1(X(b) - X(kind === 'gold' ? 0 : a));
    if (kind === 'gold') s += `<rect x="${x0}" y="${y + 8}" width="${r1(X(lo) - x0)}" height="13" rx="2" fill="${C.gold}"/><rect x="${r1(X(lo))}" y="${y + 8}" width="${r1(X(hi) - X(lo))}" height="13" fill="${C.gold}" opacity="0.5"/>`;
    else if (kind === 'grey') s += `<rect x="${x0}" y="${y + 8}" width="${w}" height="13" rx="2" fill="${C.grey}"/>`;
    else if (kind === 'hatch') s += `<rect x="${x0}" y="${y + 8}" width="${w}" height="13" rx="2" fill="url(#hb-h)"/>`;
    else s += `<rect x="${x0}" y="${y + 8}" width="${w}" height="13" rx="6.5" fill="${C.dark}" stroke="${C.grey}" stroke-width="1.5" stroke-dasharray="5 3"/>`;
  });
  return `<svg data-num="words.scale" viewBox="0 0 400 ${bottom + 26}" role="img" aria-labelledby="hb-t hb-d"><title id="hb-t">How big the difference is, beside other waits</title><desc id="hb-d">Bars on one axis from 0 to 350 ms. Browser behind tt++ in kitty, typical reply: ${N.words.scaleDesc} ms. One screen refresh at 60 Hz: 17 ms. Our connection there and back: ${N.H.ping} ms. A quick human reaction: about 200 ms. The server’s pulse can add anything from 0 to ${N.H.pulseAdds} ms.</desc>${s}</svg>`;
}

/** "One command, three kinds of luck": three rows on one axis from 0 to 400 ms. */
function luckFigure() {
  const x0 = 10, k = 0.95, X = (v) => x0 + v * k;
  const half = N.H.ping / 2;
  const rows = [['Lucky', N.H.lucky], ['Typical', N.H.typical], ['Unlucky', N.H.unlucky]];
  let s = '';
  const top = 4, pitch = 54, gap = 24, bottom = top + rows.length * pitch + gap;
  for (let v = 0; v <= 400; v += 100) {
    s += `<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`;
    s += t(X(v), bottom + 17, v === 400 ? '400 ms' : `${v}`, { fill: C.dim, size: 13, anchor: v === 0 ? 'start' : v === 400 ? 'end' : 'middle' });
  }
  rows.forEach(([name, reply], i) => {
    const y = top + 18 + i * pitch + (i === 2 ? gap : 0), by = y + 8, hgt = 20;
    const seg = (a, b, fill, extra = '') => `<rect x="${r1(X(a) + 0.5)}" y="${by}" width="${r1(Math.max((b - a) * k - 1, 1))}" height="${hgt}" rx="1.5" fill="${fill}"${extra}/>`;
    s += t(x0, y, `${name}: the reply comes after ${reply} ms`);
    s += seg(0, 1, C.text); // the client sends
    s += seg(1, 1 + half, C.grey); // connection, out
    s += seg(1 + half, 1 + reply - half, C.dark); // the server waits for its pulse
    s += seg(1 + reply - half, 1 + reply, C.grey); // connection, back
    s += seg(1 + reply, 1 + reply + N.clientInTimeline, C.gold); // your client
    s += seg(1 + reply + N.clientInTimeline, 1 + reply + N.clientInTimeline + N.refresh, 'none', ` stroke="${C.grey}" stroke-width="1.5" stroke-dasharray="3 3"`); // the screen
    if (i === 1) {
      const gx = X(1 + reply + N.clientInTimeline / 2);
      s += `<path d="M${r1(gx)} ${by + hgt + 2}V${by + hgt + 12}" stroke="${C.gold}" stroke-width="1.5"/>`;
      s += t(gx, by + hgt + 27, 'the only part your client decides', { anchor: 'middle', fill: C.gold, size: 13 });
    }
  });
  // legend, two lines
  const ly = bottom + 40;
  const sw = (x, y, fill, extra = '') => `<rect x="${x}" y="${y - 10}" width="16" height="11" rx="1.5" fill="${fill}"${extra}/>`;
  s += sw(10, ly, C.grey) + t(32, ly, 'connection', { fill: C.dim, size: 13 });
  s += sw(150, ly, C.dark, ` stroke="${C.grey}" stroke-width="0.8"`) + t(172, ly, 'the server’s pulse', { fill: C.dim, size: 13 });
  s += sw(10, ly + 21, C.gold) + t(32, ly + 21, `your client, ${N.clientInTimeline} ms`, { fill: C.dim, size: 13 });
  s += sw(190, ly + 21, 'none', ` stroke="${C.grey}" stroke-width="1.5" stroke-dasharray="3 3"`) + t(212, ly + 21, 'screen, not measured', { fill: C.dim, size: 13 });
  return `<svg data-num="clientInTimeline" viewBox="0 0 400 ${ly + 30}" role="img" aria-labelledby="lk-t lk-d"><title id="lk-t">One command at the login prompt, three kinds of luck, drawn to scale</title><desc id="lk-d">Three rows on one axis from 0 to 400 ms. Lucky: the reply comes ${N.H.lucky} ms after the command was sent. Typical: ${N.H.typical} ms. Unlucky: ${N.H.unlucky} ms. In each row the connection takes ${N.H.ping} ms there and back, the rest is the server waiting for its pulse. After the reply comes your client, ${N.clientInTimeline} ms here, and then the screen, up to ${N.refresh} ms, which we did not measure. The client’s part is the same small piece in every row.</desc>${s}</svg>`;
}

/** The sketch: one panel, text arriving at x = arrive. */
function sketch(id, arrive, title) {
  const ticks = [70, 200, 330];
  let s = '';
  for (const x of ticks) s += `<path d="M${x} 24V214" stroke="${C.grid}" stroke-width="1.5"/>` + t(x, 15, 'screen refresh', { fill: C.dim, size: 13, anchor: 'middle' });
  s += `<path d="M204 36H326M204 36l7 -4.5v9zM326 36l-7 -4.5v9z" stroke="${C.dim}" stroke-width="1.2" fill="${C.dim}"/>` + t(265, 54, '17 ms', { fill: C.dim, size: 13, anchor: 'middle' });
  s += `<path d="M${arrive} 28V214" stroke="${C.text}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  s += t(arrive - 6, 54, 'text arrives', { size: 13, anchor: arrive > 120 ? 'end' : 'start' }).replace(`x="${arrive - 6}"`, `x="${arrive > 120 ? arrive - 6 : arrive + 6}"`);
  const next = ticks.find((x) => x > arrive);
  const row = (y, name, color, start) => {
    let o = t(12, y, name);
    if (start > arrive) o += `<path d="M${arrive} ${y + 17}H${start}" stroke="${color}" stroke-width="2" stroke-dasharray="2 5"/>`;
    o += `<rect x="${start}" y="${y + 8}" width="30" height="18" rx="3" fill="${color}"/>`;
    o += `<circle cx="${start + 37}" cy="${y + 17}" r="6" fill="${C.gold}" stroke="${C.panel}" stroke-width="2"/>`;
    o += t(start + 48, y + 21.5, 'picture ready', { size: 13 });
    return o;
  };
  s += row(84, 'tt++ in kitty', C.kitty, arrive);
  s += row(134, 'A browser, as installed', C.firefox, next);
  s += row(184, 'Firefox with the setting: no wait', C.firefox, arrive);
  return `<svg viewBox="0 0 400 218" role="img" aria-labelledby="${id}-t ${id}-d"><title id="${id}-t">${title}</title><desc id="${id}-d">Three rows. tt++ in kitty draws as soon as the text has arrived. A browser as installed waits for the next screen refresh, then draws. Firefox with the setting draws as soon as the text has arrived, like kitty.</desc>${s}</svg>`;
}

/** Power while text flows; the first 2.4 W of every bar is the laptop doing nothing. */
function powerFigure() {
  const x0 = 12, x1 = 388, X = (v) => x0 + (v / 8) * (x1 - x0), f = N.F.flow;
  const w = ([a, b]) => (a === b ? `${a.toFixed(1)} W` : `${a.toFixed(1)}–${b.toFixed(1)} W`);
  const rows = [
    ['tt++ in kitty', f.kitty, C.kitty],
    ['Mudlet', f.mudlet, C.mudlet],
    ['Chromium, as installed', f.chromium, C.chromium],
    ['Firefox, as installed', f.firefox, C.firefox],
    ['Firefox with the setting', f.ffSet, C.firefox],
    ['Firefox, still page', f.ffQuiet, C.firefox],
    ['Firefox with the setting, still page', f.ffSetQuiet, C.firefox],
  ];
  const top = 6, pitch = 42, bottom = top + rows.length * pitch + 2;
  let s = '';
  for (let v = 0; v <= 8; v += 2) {
    s += `<path d="M${r1(X(v))} ${top}V${bottom}" stroke="${C.grid}" stroke-width="1"/>`;
    s += t(X(v), bottom + 17, v === 8 ? '8 W' : `${v}`, { fill: C.dim, size: 13, anchor: v === 0 ? 'start' : v === 8 ? 'end' : 'middle' });
  }
  rows.forEach(([name, v, color], i) => {
    const y = top + 18 + i * pitch;
    s += t(x0, y, name) + t(x1, y, w(v), { anchor: 'end' });
    s += `<rect x="${x0}" y="${y + 8}" width="${r1(X(N.F.rest) - x0)}" height="12" fill="${C.dark}"/>`;
    s += `<rect x="${r1(X(N.F.rest))}" y="${y + 8}" width="${r1(X(v[0]) - X(N.F.rest))}" height="12" fill="${color}"/>`;
    if (v[1] > v[0]) s += `<rect x="${r1(X(v[0]))}" y="${y + 8}" width="${r1(X(v[1]) - X(v[0]))}" height="12" fill="${color}" opacity="0.45"/>`;
  });
  const ly = bottom + 42;
  s += `<rect x="12" y="${ly - 10}" width="16" height="11" fill="${C.dark}" stroke="${C.grey}" stroke-width="0.8"/>` + t(34, ly, `the laptop doing nothing, about ${N.F.rest} W`, { fill: C.dim, size: 13 });
  return `<svg viewBox="0 0 400 ${ly + 10}" role="img" aria-labelledby="pw-t pw-d"><title id="pw-t">Power drawn by the processor while text flows, in watts</title><desc id="pw-d">${rows.map(([n, v]) => `${n}: ${w(v)}.`).join(' ')} The laptop doing nothing draws about ${N.F.rest} W, and that part of every bar is drawn dim.</desc>${s}</svg>`;
}

const names = {
  kitty: ['tt++ in kitty', C.kitty], mudlet: ['Mudlet', C.mudlet], ffSet: ['Firefox with the setting', C.firefox],
  chromium: ['Chromium, as installed', C.chromium], firefox: ['Firefox, as installed', C.firefox],
  ffQuiet: ['Firefox, weather + blink off', C.firefox],
};
const rowsOf = (set, keys) => keys.filter((k) => set[k]).map((k) => ({ name: names[k][0], color: names[k][1], ...set[k] }));
const descOf = (set, keys) => keys.filter((k) => set[k]).map((k) => `${names[k][0]}: ${set[k].atLeast ? 'at least ' : ''}${set[k].label.replace(' · ', ' typical, 1 in 10 slower than ')}${set[k].wxLabel ? `; with the weather on, typical ${set[k].wxLabel}` : ''}.`).join(' ');
const order = ['kitty', 'mudlet', 'ffSet', 'chromium', 'firefox'];
const orderB = order;
const chartOf = (id, set, keys, title) => dotChart({ id, num: id.toUpperCase(), title, desc: descOf(set, keys), rows: rowsOf(set, keys) });
const chartA = chartOf('a', N.A, order, 'After you type a command: reply arrived to picture ready, in milliseconds');
const chartB = chartOf('b', N.B, orderB, 'Text you did not ask for: arrival to picture ready, in milliseconds');
const chartA2 = N.A2 && chartOf('a2', N.A2, order, 'After you type a command, text that leaves the map alone: reply arrived to picture ready, in milliseconds');
const chartB2 = N.B2 && chartOf('b2', N.B2, orderB, 'Text you did not ask for that leaves the map alone: arrival to picture ready, in milliseconds');
const extraChart = (chart, head) => (chart ? `
<figure>
<h3>${head}</h3>
<p class="what">${N.sceneNote2} Same measure, same axis.</p>
${chart}
</figure>
` : '');
const dKeys = ['kitty', 'ffSet', 'chromium', 'firefox'];
const chartD = N.D.ready && dotChart({
  id: 'd', num: 'D', title: 'The whole trip: key press to picture ready with the server’s wait taken out, in milliseconds',
  desc: dKeys.map((k) => `${names[k][0]}: ${N.D[k].label}.`).join(' '),
  rows: dKeys.map((k) => ({ name: names[k][0], color: names[k][1], typ: N.D[k].r, label: `${N.D[k].label} ms` })),
  legend: false, rangeOnly: true,
});
/** A conclusion about a browser: printed once, findable by its data-num. */
const W = (k) => `<span data-num="words.${k}">${N.words[k]}</span>`;

// ---------------------------------------------------------------- tables
const resultRows = N.table.map(([n, a, b]) => `<tr><th scope="row">${n}</th><td>${a}</td><td>${b}</td></tr>`).join('\n');
const wr = ([a, b]) => (a === b ? a.toFixed(1) : `${a.toFixed(1)}–${b.toFixed(1)}`);

// ---------------------------------------------------------------- page
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>From key press to screen: how fast is WebCockpit? – WebCockpit</title>
<meta name="description" content="A plain-words report for MUME players: where the milliseconds go between your key press and the text on your screen, how WebCockpit in a browser compares with tt++ in the kitty terminal and with Mudlet, and what you can do about the difference.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<!-- Built by notes/research/latency/page/build-latency-page.mjs: change the numbers there, not here. -->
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
  --panel: #1a1613;
  --text: #eadcc3;
  --dim: #a99a83;
  --head: #d6bf96;
  --gold: #e9c47c;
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

main, .top, .foot {
  max-width: 41rem;
  margin: 0 auto;
  padding: 0 1.25rem;
}

.top {
  padding-top: 1.5rem;
  font: 400 0.8125rem/1.4 var(--mono);
}

a { color: var(--gold); text-decoration-thickness: 1px; text-underline-offset: 0.18em; }
a:hover { color: #fff1d8; }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; border-radius: 2px; }

h1 {
  margin: 2.2rem 0 0.8rem;
  font: 700 clamp(1.7rem, 5.6vw, 2.6rem)/1.15 var(--display);
  letter-spacing: 0.03em;
  color: #fff1d8;
  text-wrap: balance;
}

.sub {
  margin: 0 0 1.4rem;
  font-size: 1.1rem;
  line-height: 1.45;
  font-style: italic;
  color: var(--dim);
}

h2 {
  margin: 4rem 0 1.1rem;
  padding-top: 1.4rem;
  border-top: 1px solid var(--rule);
  font: 700 1.3rem/1.3 var(--display);
  letter-spacing: 0.06em;
  color: var(--head);
  text-wrap: balance;
}

h3 {
  margin: 2.2rem 0 0.5rem;
  font: 600 1.4rem/1.3 var(--serif);
  font-variant-numeric: lining-nums tabular-nums;
  color: #fff1d8;
}

p { margin: 0 0 1em; text-wrap: pretty; }

strong { font-weight: 600; color: #fff1d8; }

ul, ol { margin: 0 0 1em; padding-left: 1.3em; }
li { margin-bottom: 0.5em; }

code {
  padding: 0.08em 0.3em;
  border: 1px solid rgba(255, 214, 160, 0.14);
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.3);
  font: 400 0.72em/1 var(--mono);
  color: #f0e0c0;
  overflow-wrap: anywhere;
}

/* The short answer: the one framed block of the page. */
.answer {
  margin: 0 0 1rem;
  padding: 1.1rem 1.4rem 0.3rem;
  border: 1px solid rgba(233, 196, 124, 0.45);
  border-radius: 4px;
  background: var(--panel);
}
.answer p { margin-bottom: 0.75em; line-height: 1.45; }
.answer ul { margin: -0.3em 0 0.75em; line-height: 1.4; }
.answer li { margin-bottom: 0.3em; }
.found { margin: 2.2rem 0 1rem; }
.found h3 { margin: 0 0 0.6rem; font: 700 1.05rem/1.3 var(--display); letter-spacing: 0.06em; color: var(--gold); }
.answer .where { font-size: 1.05rem; font-style: italic; color: var(--dim); }
.jump { font-size: 1.1rem; color: var(--dim); }

/* The five waits. */
.waits { list-style: none; padding: 0; counter-reset: wait; }
.waits > li { position: relative; margin: 0 0 1em; padding-left: 2.6rem; counter-increment: wait; }
.waits > li::before {
  content: counter(wait);
  position: absolute;
  left: 0;
  top: 0.2rem;
  width: 1.7rem;
  height: 1.7rem;
  border: 1.5px solid var(--dim);
  border-radius: 50%;
  font: 700 0.8rem/1.55rem var(--mono);
  text-align: center;
  color: var(--text);
}
.waits > li.yours::before { border-color: var(--gold); background: var(--gold); color: #1a1613; }
.waits b { font-weight: 600; color: #fff1d8; }

figure {
  margin: 1.8rem -0.5rem 2rem;
  padding: 1rem 0.9rem 0.9rem;
  border: 1px solid var(--rule);
  border-radius: 4px;
  background: var(--panel);
}
figure h3 { margin: 0 0 0.2rem; font-size: 1.25rem; }
figure .what { margin: 0 0 0.8rem; font-size: 1.05rem; line-height: 1.4; color: var(--dim); }
figure .panel { margin: 1rem 0 0.4rem; font-size: 1.1rem; line-height: 1.35; font-weight: 600; color: #fff1d8; }
figure svg text { paint-order: stroke; stroke: #1a1613; stroke-width: 6px; stroke-linejoin: round; }
figure svg text.nh { stroke: none; }
figure svg { display: block; width: 100%; height: auto; font-family: var(--mono); }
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
th:first-child, td:first-child { text-align: left; position: sticky; left: 0; background: var(--panel); }
thead th { font-weight: 400; color: var(--dim); white-space: normal; vertical-align: bottom; }
tbody th { font-weight: 400; color: var(--text); }

/* The chooser: a table of sentences, so it wraps. */
table.choose { font: 500 1.1rem/1.4 var(--serif); font-variant-numeric: lining-nums tabular-nums; }
table.choose th, table.choose td { text-align: left; white-space: normal; vertical-align: top; padding: 0.6rem 0.7rem; }
table.choose thead th { font: 400 0.8125rem/1.4 var(--mono); }
table.choose tbody th { font-weight: 600; color: #fff1d8; }

/* The second layer: every deep part is closed until asked for. */
details { margin: 0 -0.5rem; border-top: 1px solid var(--rule); }
details:last-of-type { border-bottom: 1px solid var(--rule); }
summary { padding: 0.75rem 0.5rem; cursor: pointer; font-weight: 600; color: var(--head); line-height: 1.35; }
summary:hover { color: #fff1d8; }
details[open] > summary { color: #fff1d8; }
details > .in { padding: 0.2rem 0.5rem 1rem; }
details .scroll, details figure { margin-left: 0; margin-right: 0; }
details.inline { margin-bottom: 1.2rem; border-bottom: 1px solid var(--rule); }

.foot {
  margin-top: 4rem;
  padding-top: 1.4rem;
  padding-bottom: 4rem;
  border-top: 1px solid var(--rule);
  color: var(--dim);
  font-size: 1.1rem;
  line-height: 1.5;
}

@media (max-width: 30rem) {
  body { font-size: 1.1875rem; }
  h1 { margin-top: 1.4rem; }
  h2 { margin-top: 3rem; font-size: 1.15rem; }
  figure { margin-left: -0.7rem; margin-right: -0.7rem; padding: 0.8rem 0.5rem; }
  .answer { padding: 0.9rem 1rem 0.2rem; }
  .waits > li { padding-left: 2.3rem; }
  details { margin: 0 -0.3rem; }
  details > .in { padding: 0.2rem 0.3rem 1rem; }
}

@media print {
  body { background: #fff; color: #000; }
  figure, .answer, .scroll, th:first-child, td:first-child { background: #fff; border-color: #999; }
  h1, h2, h3, strong, summary, caption, tbody th, figcaption b, .sub, .note, figure .what, .foot { color: #000; }
}
</style>
</head>
<body>
<nav class="top" aria-label="Site"><a href="./">&#8592; Back to WebCockpit</a></nav>
<main>
<h1>From key press to screen: how fast is WebCockpit?</h1>
<p class="sub">WebCockpit in Firefox and Chromium against tt++ in the kitty terminal, with Mudlet beside them. ${N.date}, WebCockpit ${N.version}.</p>

<section class="answer" aria-label="The short answer">
<p><strong>Is WebCockpit slower than tt++?</strong> ${W('slower')}</p>
<ul data-num="words.slowerList">
${N.words.slowerList.map((l) => `<li>${l}</li>`).join('\n')}
</ul>
<p><strong>Does it matter?</strong> ${W('matter')}</p>
<p><strong>Why?</strong> Not the connection: that is as fast as telnet (${N.H.wsTyp} ms apart). ${W('why')}</p>
<p><strong>What can I do?</strong> ${W('doShort')} <a href="#do">Show me the steps.</a> For Chrome and Edge we found no setting we can recommend.</p>
<p class="where">One Linux laptop, a 60 Hz screen, ${N.date}. Windows and macOS were not measured. Measured by WebCockpit&#8217;s maker on his own laptop. We have an interest in the result, so every number, the raw output and the tools are public (<a href="#check">see the end</a>).</p>
</section>
<p class="jump"><a href="#waits">The story in five minutes</a> &#183; <a href="#details">All results and the method</a></p>

<figure>
<h3>How big is the difference?</h3>
<p class="what">The difference between the clients, beside the other waits in a command&#8217;s trip.</p>
${scaleFigure()}
<p class="what" style="margin:0.6rem 0 0">Reaction time is a commonly quoted figure, not our measurement. The pulse was measured at the login prompt.</p>
<figcaption><b>What this says:</b> the difference between clients is at the small end here. It still adds to everything else, every time.</figcaption>
</figure>

<p>For the player who does count milliseconds: if commands in the game wait for a pulse of about 250 ms the way the login prompt does (we have not measured that), ${W('pvp')}</p>

<h2 id="waits">Where the time goes</h2>
<p>You press a key, and some time later the text on your screen changes. That time is not one delay. It is five waits in a row, and your client decides only one of them.</p>

<figure>
<h3>One command at the login prompt, drawn to scale</h3>
<p class="what">The same line sent ${N.H.pairs} times to MUME&#8217;s login prompt. Three of the trips: the quickest, the typical and the slowest. The gold piece is Firefox as installed after a command.</p>
${luckFigure()}
<figcaption><b>What this says:</b> the same command, sent ${N.H.pairs} times at MUME&#8217;s login prompt, was answered after ${N.H.lucky} to ${N.H.unlucky} ms. Where you land in the server&#8217;s pulse moves the answer by far more than the client does.</figcaption>
</figure>

<ol class="waits">
<li><b>Your client sends the command.</b> In our test this took about 1 ms in a browser and ${N.C.kitty} ms in tt++.</li>
<li><b>The connection, there and back.</b> Half your ping each way: ${N.H.ping} ms in all for us. Think of it as the post: the same for every letter, whatever pen you wrote it with. WebCockpit does not add a stop on the way. Your browser talks to mume.org directly.</li>
<li><b>The server waits for its pulse.</b> A bus that leaves at fixed times: arrive just before it leaves and you hardly wait, arrive just after and you wait for the next one. At the login prompt the answer came ${N.H.lucky} to ${N.H.unlucky} ms after sending, ${N.H.typical} ms typically. That suggests a pulse of roughly ${N.H.pulse}. We have not measured it inside the game, and not every command waits for it.</li>
<li class="yours"><b>Your client draws the text.</b> The reply has arrived and the client makes a picture of it. This took <span data-num="words.clientRange">${N.words.clientRange}</span> ms in our tests. <strong>It is the only wait that the choice of client changes</strong>, and the rest of this report is about it.</li>
<li><b>The screen shows it.</b> A 60 Hz screen shows a new picture every ${N.refresh} ms. We did not measure this wait. The road from the finished picture to the screen is the same for every client, but the wait on it need not be: a browser finishes its pictures at a fixed point between two refreshes, a terminal at any point.</li>
</ol>

<p><strong>Is the WebSocket slower than telnet?</strong> No. We sent the same line over both ${N.H.pairs} times at the same instant: ${N.H.wsTyp} ms apart typically, never more than ${N.H.wsMax} ms. <a href="#d-conn">The connection test</a> has the details.</p>

<h2 id="draw">Why a browser is later</h2>
<p><strong>A terminal draws when text arrives.</strong> kitty paints new text and has the picture ready at once. (tt++ itself looks at the connection about every ${N.tick} ms, as far as the timing shows, so a little luck is involved there too.)</p>
<p><strong>A browser draws in step with the screen.</strong> The server&#8217;s bus leaves about four times a second. The browser&#8217;s bus leaves sixty times a second, once for every screen refresh. That keeps video and scrolling smooth. For a MUD it has a cost: text that arrives just after a refresh waits for the next one.</p>

<figure>
<h3>The same text, three ways to draw it</h3>
<p class="panel">Unlucky: the text arrives just after a screen refresh</p>
${sketch('s1', 85, 'Unlucky: the text arrives just after a screen refresh')}
<p class="panel">Lucky: the text arrives just before a screen refresh</p>
${sketch('s2', 180, 'Lucky: the text arrives just before a screen refresh')}
<p class="what" style="margin:0.7rem 0 0">A sketch of the idea, not a measurement. One screen refresh every ${N.refresh} ms at 60 Hz.</p>
<figcaption><b>What this says:</b> this is the usual explanation: a browser waits for its turn, and how long depends on when the text happens to arrive. Firefox as installed took longer than this predicts: on a still page close to two screen refreshes nearly every time, with no luck in it.</figcaption>
</figure>

<p><strong>The setting takes away the waiting, not the work.</strong> The sketch shows only the wait for a refresh. Why Firefox with the setting is still not level with the terminal, we do not know yet.</p>

<h2 id="measured">What we measured</h2>
<p>Real programs in real windows on one laptop, with a test server on the same machine playing MUME, so the connection adds nothing here. We timed from the moment the reply arrived at the computer to <strong>picture ready</strong>: the moment the client hands the finished picture to the system. The last step from there to the glass is not measured. A <strong>still page</strong> means weather effects and cursor blink off, so nothing moves until text arrives. <a href="#d-how">How we tested</a> has the rest.</p>

<figure>
<h3>After you type a command: the client&#8217;s share</h3>
<p class="what">From the reply arriving to the picture with the text being ready. Shorter is better. The dots are pinned: we know that picture is the text&#8217;s. For the browsers that is possible only on a still page.</p>
${chartA}
<figcaption><b>What this says:</b> ${W('aSays')}</figcaption>
</figure>
<p class="note">With the weather on we cannot tell a picture of the weather from a picture of the text, so there we can only give a range for the typical reply. In most rows that range lies on both sides of the dot, so we cannot say that the weather makes the text faster or slower. The exception is Firefox as installed on text you did not ask for (next chart). tt++ looks at the connection about every ${N.tick} ms, as far as the timing shows, so its own times spread over about ${N.tickSpread} ms by luck.</p>

<figure>
<h3>Text you did not ask for: the client&#8217;s share</h3>
<p class="what">Someone walks in, a hit lands. The text comes on its own, with no key press before it. Same measure, same axis, same marks.</p>
${chartB}
<figcaption><b>What this says:</b> ${W('bSays')}</figcaption>
</figure>
<p class="note">${W('bNote')}</p>
<h3>Counted from the key press</h3>
<p>The charts above start when the reply arrives. Before that, the client has to send your command, and here the browser is ahead: tt++ sent it ${N.C.kitty} ms after the key press (it looks at the keyboard on the same ${N.tick} ms rhythm), Firefox and Chromium after about 1 ms. So the browser sends your command ${N.C.sooner} ms sooner. That is why the gap over the whole trip is smaller than in the charts above.</p>

<p>${W('dSays')}</p>

<section class="answer found" id="found" aria-labelledby="found-h">
<h3 id="found-h">What we found in WebCockpit itself</h3>
<p>${W('found')}</p>
<p>We do not know the cause yet. ${W('fix')} Finding the cause is the next piece of work on WebCockpit. If it is found, text you did not ask for could come close to the terminal&#8217;s time in Firefox as installed, without any setting. That is a hope, not a promise.</p>
</section>

<h2 id="do">What you can do</h2>

<div class="scroll" tabindex="0" role="region" aria-label="Table: what you can do">
<table class="choose">
<thead><tr><th scope="col">You play in</th><th scope="col">Do this</th><th scope="col">You get</th></tr></thead>
<tbody>
<tr><th scope="row">Firefox</th><td>Change one setting (steps below), best in a Firefox profile of its own</td><td>${W('chooseFirefox')}</td></tr>
<tr><th scope="row">Chrome, Edge, Chromium</th><td>Nothing needed. If every millisecond counts, play in Firefox with the setting</td><td>${W('chooseChromium')}</td></tr>
<tr><th scope="row">Any browser, on battery</th><td>Turn off Weather effects and Cursor blink</td><td>In Firefox, ${N.F.weatherCost} W less power. ${W('chooseBattery')}</td></tr>
</tbody>
</table>
</div>

<h3>See your own numbers first</h3>
<p>Type <code>#perf report</code> in WebCockpit. The row <code>cmd -&gt; first reply</code> is the time from a command leaving to the next thing the game sends: your connection and the server&#8217;s wait together, not the client. If your ping is high or uneven, a wired or better connection gives you more than anything else on this page.</p>

<h3>Firefox: one setting</h3>
<p>The setting <code>layout.frame_rate</code> tells Firefox how often to draw. At 0 it stops waiting for the screen refresh and draws as soon as something has changed. ${W('setting')}</p>
<p>This is easy to try and takes a minute to undo. Three things to know first:</p>
<ul>
<li><strong>It applies to every site in this Firefox</strong>, not only to WebCockpit. We have not measured what it does to other pages. That is why we suggest a separate Firefox profile for playing (steps further down).</li>
<li><strong>It makes Firefox draw more often.</strong> While text was flowing with the weather on, that cost ${N.F.settingCost}, and nothing we could measure on a still page (one pair of runs).</li>
<li><strong>Mozilla made it for their own speed tests</strong> and does not support it for daily use. We tested it on Linux only.</li>
</ul>
<ol class="steps">
<li>Type <code>about:config</code> in Firefox&#8217;s address bar and press Enter.</li>
<li>Firefox shows a warning that is the same for all advanced settings. Click &#8220;Accept the Risk and Continue&#8221;.</li>
<li>Type <code>layout.frame_rate</code> in the search box. One row appears, with the value -1.</li>
<li>Double-click the row, type <code>0</code> and press Enter. The row turns bold: that means it is changed.</li>
<li>Close Firefox completely and open it again.</li>
</ol>
<p><strong>To undo:</strong> open the same row and click the arrow at its right end (Reset), or type -1. Restart Firefox. <strong>Undo it if</strong> videos or other sites stutter, the fan runs more, or the battery drains faster than you like.</p>

<details class="inline">
<summary>Keep the setting away from your other sites: a Firefox profile only for playing</summary>
<div class="in">
<p>A profile is a separate Firefox with its own settings, bookmarks and logins. The setting then touches nothing but your game.</p>
<ol class="steps">
<li>Type <code>about:profiles</code> in the address bar and press Enter.</li>
<li>Click &#8220;Create a New Profile&#8221; and name it, for example MUME.</li>
<li>Find the new profile in the list and click &#8220;Launch profile in new browser&#8221;.</li>
<li>In that new window, do the five steps above and open WebCockpit there.</li>
</ol>
<p><strong>To undo:</strong> open <code>about:profiles</code> in your usual Firefox and click &#8220;Remove&#8221; under the MUME profile. Your usual profile was never changed.</p>
</div>
</details>

<h3>Chrome, Edge and Chromium</h3>
<p>Chrome and Edge are built on Chromium. We measured Chromium only. ${W('chromium')} Chromium has a start option that draws without waiting (<code>--disable-frame-rate-limit</code>). When we measured it strictly we could not confirm that it helps. <strong>We do not recommend it</strong>, and no Chromium setting we tested does what the Firefox setting does.</p>

<h3>In WebCockpit</h3>
<p>You can switch off the two things that keep the page moving: Settings, then Weather effects, and Settings, then Text input, then Cursor blink.</p>
<p>Together they are the big cost in power: ${N.F.weatherCost} W in Firefox. ${W('inApp')}</p>

<figure>
<h3>The price: power while text flows</h3>
<p class="what">Watts drawn by the processor while about two lines a second come in. The screen is not included. Lower is better. The dim part of each bar is the laptop doing nothing; on top of that a browser draws about ${N.F.aboveRestBrowser} W and a desktop client about ${N.F.aboveRestKitty}. For comparison, a phone charger delivers 5 to 20 W.</p>
${powerFigure()}
<figcaption><b>What this says:</b> a browser draws about twice as much as a desktop client (5 to 7 W against 3 W). The weather effects and the blinking cursor are most of that. The Firefox setting usually cost about half a watt more.</figcaption>
</figure>

<h2 id="limits">What we did not measure</h2>
<ul>
<li><strong>The glass itself.</strong> We stop at picture ready. The last step to the screen may differ between clients.</li>
<li><strong>Other systems.</strong> Windows, macOS, Chrome, Edge and faster screens.</li>
<li><strong>The game itself.</strong> Real fights with heavy text, a long session, and the server&#8217;s pulse anywhere but at the login prompt.</li>
<li><strong>The Firefox setting on other pages.</strong> It applies to every tab in that Firefox.</li>
<li><strong>A Mudlet or a tt++ with a real setup.</strong> Both ran empty, with no triggers or scripts.</li>
<li><strong>One odd result</strong> for tt++ in kitty after a long silence, which we cannot explain (<a href="#d-quiet">see the details</a>).</li>
</ul>

<h2 id="details">All results and the method</h2>
<p>Everything below is closed until you open it.</p>

<details id="d-conn">
<summary>The connection test: WebSocket against telnet, ${N.H.pairs} pairs</summary>
<div class="in">
<p>tt++ and MMapper reach MUME over telnet. A browser cannot use telnet, so WebCockpit uses a WebSocket, which is the browser&#8217;s way to keep a connection open. MUME offers both itself, so there is no server of ours in between.</p>
<p>We opened both to mume.org and sent the same line on both at the same instant, ${N.H.pairs} times, at the login prompt. The typical telnet answer came after ${N.H.telnet} ms and the typical WebSocket answer after ${N.H.ws} ms. Pair by pair, the WebSocket was between ${N.H.wsFaster} ms faster and ${N.H.wsSlower} ms slower, and ${N.H.wsTyp} ms slower typically. Nobody can feel that.</p>
<p>The same ${N.H.pairs} lines give the pulse numbers: the answer came ${N.H.lucky} to ${N.H.unlucky} ms after sending. Our ping was ${N.H.ping} ms.</p>
</div>
</details>

<details id="d-runs">
<summary>All results as a table</summary>
<div class="in">
<p>Reply arrived to the picture with the text being ready, in ms: typical reply / 1 reply in 10 was slower than this. The still-page rows are pinned: the browser then draws one picture for each reply, so we know it is the text&#8217;s. Each is one run of about 120 replies. With the weather on, the pictures of the weather and of the text cannot be told apart, so those rows are ranges.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Table: all results">
<table>
<caption>The client&#8217;s share</caption>
<thead><tr><th scope="col">Client</th><th scope="col">after a command</th><th scope="col">text you did not ask for</th></tr></thead>
<tbody>
${resultRows}
</tbody>
</table>
</div>
<p>In some runs the test reply also moved the map, as a step in the game does. That made no difference we could measure.</p>
</div>
</details>

<details id="d-key">
<summary>From the key press: when the command is sent, and the whole trip</summary>
<div class="in">
<p>One tool pressed the keys for kitty, Firefox and Chromium, and the key&#8217;s time is the moment the client itself received it. Mudlet needed a different tool, so it has no fair number here.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Table: from the key press">
<table>
<caption>From the key press, in ms</caption>
<thead><tr><th scope="col">Client</th><th scope="col">key press to command sent, typical</th><th scope="col">whole trip, typical</th><th scope="col">whole trip, 1 in 10</th></tr></thead>
<tbody>
<tr><th scope="row">tt++ in kitty</th><td>${N.C.kitty} (anything ${N.C.kittySpread})</td><td>${N.D.kitty.label}</td><td>${N.D.kitty.p90}</td></tr>
<tr><th scope="row">Firefox + setting</th><td>${N.C.firefox}</td><td>${N.D.ffSet.label}</td><td>${N.D.ffSet.p90}</td></tr>
<tr><th scope="row">Chromium</th><td>${N.C.chromium}</td><td>${N.D.chromium.label}</td><td>${N.D.chromium.p90}</td></tr>
<tr><th scope="row">Firefox</th><td>${N.C.firefox}</td><td>${N.D.firefox.label}</td><td>${N.D.firefox.p90}</td></tr>
<tr><th scope="row">Mudlet (other key tool)</th><td>no fair number</td><td>${N.D.mudlet.replace(' to ', '–')}, not comparable</td><td></td></tr>
</tbody>
</table>
</div>
<p>The whole trip is key press to the picture with the text being ready, minus the time the test server waited (a random 30 to 60 ms). Browsers on a still page. For the browsers the wait of each reply was taken out; for tt++ in kitty it is the typical trip minus the average wait of 45 ms. These are single runs, and 1 to 2 ms mean nothing here.</p>
<figure>
<h3>The whole trip, without the server&#8217;s wait</h3>
<p class="what">Typical trip, in ms. Shorter is better.</p>
${chartD}
</figure>
<p class="note">Mudlet is not in this chart: its keys were pressed by a different tool, so its number (${N.D.mudlet} ms) cannot be compared fairly.</p>
</div>
</details>

<details id="d-tick">
<summary>What earlier versions of this page got wrong</summary>
<div class="in">
<p><strong>A fixed wait that fell in step with tt++.</strong> As far as the timing shows, tt++ looks at the connection and the keyboard about every ${N.tick} ms (we have not checked its code). A reply that arrives just after a look waits for the next one, so tt++ in kitty takes anything from about ${N.tickSpread} ms, by luck. Our first test server always answered exactly 40 ms after the command. That fell in step with tt++&#8217;s rhythm and gave kitty the same unlucky wait every time. The page then said that kitty is slower right after a key press and that Mudlet is ahead of it there. Both were effects of the test. The test server now waits a random 30 to 60 ms.</p>
<p><strong>Counting the first picture.</strong> We timed the first picture a browser drew after the text arrived. That picture was often the weather&#8217;s or the map&#8217;s, not the text&#8217;s. So the browsers looked faster than they are, and the page said that the Firefox setting made Firefox level with tt++ in kitty. It does not. The numbers now are for the picture that holds the text.</p>
</div>
</details>

<details id="d-quiet">
<summary>The first line after 20 seconds of silence</summary>
<div class="in">
<p>We let each client sit with nothing arriving for 20 seconds, then sent one line, ten times. Reply arrived to picture ready, in ms.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Table: the first line after silence">
<table>
<caption>The first line after 20 s of silence, 10 tries each</caption>
<thead><tr><th scope="col">Client</th><th scope="col">fastest to slowest, ms</th></tr></thead>
<tbody>
<tr><th scope="row">tt++ in kitty</th><td>${N.E.kitty.replace(' to ', '–')} (typically ${N.E.kittyTyp}; ${N.E.kittyOver50} above 50)</td></tr>
<tr><th scope="row">Mudlet</th><td>${N.E.mudlet.replace(' to ', '–')}</td></tr>
<tr><th scope="row">Firefox, Firefox + setting, Chromium</th><td>no long waits to the first picture; no figures</td></tr>
</tbody>
</table>
</div>
<p>For the browsers we only have times for the first picture after the line arrived, which need not be the text&#8217;s, so we print no figures for them. We do not know yet why tt++ in kitty is slow here. It may be kitty, tt++, or something in our setup. It is an observation, not an explained result.</p>
</div>
</details>

<details id="d-power">
<summary>Power in full</summary>
<div class="in">
<p>Watts drawn by the whole processor package, read from its own energy counter. The screen is not part of it. The laptop doing nothing draws about ${N.F.rest} W. </p>
<div class="scroll" tabindex="0" role="region" aria-label="Table: power">
<table>
<caption>Power, in watts</caption>
<thead><tr><th scope="col">Client</th><th scope="col">text flowing, about 2 lines a second</th><th scope="col">nothing happening</th></tr></thead>
<tbody>
<tr><th scope="row">tt++ in kitty</th><td>${wr(N.F.flow.kitty)}</td><td>${N.F.idle.kitty}</td></tr>
<tr><th scope="row">Mudlet</th><td>${wr(N.F.flow.mudlet)}</td><td>not measured</td></tr>
<tr><th scope="row">Chromium</th><td>${wr(N.F.flow.chromium)}</td><td>${N.F.idle.chromium}</td></tr>
<tr><th scope="row">Firefox</th><td>${wr(N.F.flow.firefox)}</td><td>${N.F.idle.firefox}</td></tr>
<tr><th scope="row">Firefox + setting</th><td>${wr(N.F.flow.ffSet)}</td><td>${N.F.idle.ffSet}</td></tr>
<tr><th scope="row">Firefox, still page</th><td>${wr(N.F.flow.ffQuiet)}</td><td>${N.F.idle.quiet}</td></tr>
<tr><th scope="row">Firefox + setting, still page</th><td>${wr(N.F.flow.ffSetQuiet)}</td><td>${N.F.idle.quiet}</td></tr>
</tbody>
</table>
</div>
<p>Firefox with nothing happening moves between 4.2 and 5.4 W because the weather comes and goes. We claim no more than this: while text flowed with the weather on, the Firefox setting cost ${N.F.settingCost}, and nothing we could measure on a still page (one pair of runs).</p>
</div>
</details>

<details id="d-how">
<summary>How we tested</summary>
<div class="in">
<ul>
<li><strong>One laptop.</strong> Linux, the Hyprland desktop (Wayland), a 60 Hz screen, on mains power.</li>
<li><strong>Real clients.</strong> Firefox 161, Chromium 158, kitty 0.51 with tt++ 2.02, and Mudlet 5.1.2. The browsers and kitty each ran in a normal window, the browsers with fresh profiles. Mudlet ran in an X server of its own without a window manager, with half-size text. WebCockpit was in its playing state with its panes on and received map and character data with the replies; tt++ and Mudlet were sent none.</li>
<li><strong>A test server in place of MUME.</strong> A small program on the same laptop sends a room description, as <code>look</code> gives, and notes the exact time. It speaks telnet to tt++ and Mudlet and WebSocket to WebCockpit, with the same text. After a command it waits a random 30 to 60 ms before it replies. In some runs the reply also moved the map; that made no difference we could measure.</li>
<li><strong>The moment we time: picture ready.</strong> On this desktop every program hands its finished pictures to the system&#8217;s compositor, the part that puts all windows together for the screen. The system can log each hand-over with its time. For a browser, which draws many pictures, we look for the picture that holds the text, not just the first one after it arrived. On a still page there is one picture for each reply, so that is where the browser numbers are pinned. What happens after that, in the compositor and the panel, is not measured and may differ per client.</li>
<li><strong>The key press.</strong> One tool types <code>l</code> and Enter into kitty, Firefox and Chromium. Mudlet was driven by another tool.</li>
<li><strong>How many.</strong> About 120 to 200 replies in every run. tt++ in kitty and Mudlet were run two or three times. The pinned browser rows are one run each.</li>
<li><strong>Measuring error.</strong> Runs of the same client differed by ${N.noise} ms for tt++ in kitty and Mudlet, and the pinned browser rows are single runs. Differences of 1 to 2 ms mean nothing, and between two browser rows read a few ms with care.</li>
</ul>
</div>
</details>

<details id="d-limits">
<summary>What we have not measured, in full</summary>
<div class="in">
<ul>
<li><strong>The glass.</strong> Picture ready is not light from the screen. A browser hands its pictures over at a fixed point between two refreshes and a terminal at any point, so a browser may lose more, or less, in that last step. We do not know.</li>
<li><strong>Pinned times with the weather on.</strong> There the weather&#8217;s pictures and the text&#8217;s cannot be told apart, so we give ranges, and for Chromium only &#8220;at least&#8221;.</li>\n<li><strong>Whether the side panes cost time.</strong> The figure with the panes off is one run of an older build. It has not been repeated on today&#8217;s build, and we have not confirmed that the trial fix was active.</li>
<li><strong>Other systems.</strong> Windows, macOS, Edge, Chrome, other desktops, 120 and 144 Hz screens.</li>
<li><strong>Real play.</strong> A fight with heavy text, a long session, a profile with many triggers in Mudlet or tt++.</li>
<li><strong>The server&#8217;s pulse in the game.</strong> It was measured at the login prompt only.</li>
<li><strong>Other pages under the Firefox setting.</strong> It applies to every tab in that Firefox. Sites with heavy animation may use more of your processor. Hence the separate profile.</li>
<li><strong>The Chromium start option</strong> was not measured again in this round. Earlier it showed no gain we could confirm.</li>
<li><strong>The silence after 20 seconds</strong> in tt++ in kitty is not explained.</li>
</ul>
</div>
</details>

<details id="check">
<summary>Check it yourself: the raw output and the tools</summary>
<div class="in">
<p>Everything is in WebCockpit&#8217;s source under <code>notes/research/latency/</code>: <a href="https://github.com/Khazdul/webcockpit/tree/main/notes/research/latency">github.com/Khazdul/webcockpit</a>.</p>
<ul>
<li><code>series-2026-12-04-r2.txt</code> and <code>series-2026-12-04-r3.txt</code>: the raw output of the runs on this page.</li>
<li><code>series-2026-12-04-r2.sh</code>: the script that made the runs, in order.</li>
<li><code>commit-bench.mjs</code>: the measuring tool.</li>
<li><code>transport-probe.mjs</code>: the connection test. Run <code>node transport-probe.mjs ${N.H.pairs}</code> to repeat it against mume.org. No login is needed.</li>
<li><code>review/</code>: the reviews of this report, with the corrections and the final table of numbers (<code>r2-method.md</code>).</li>
</ul>
</div>
</details>
</main>

<footer class="foot">
<p>WebCockpit is an independent client and is not made or endorsed by MUME. <a href="./">Back to WebCockpit</a></p>
</footer>
</body>
</html>
`;

const out = fileURLToPath(new URL('../../../../public/latency.html', import.meta.url));
writeFileSync(out, html);
console.log(`wrote ${out} (${html.length} bytes)`);
