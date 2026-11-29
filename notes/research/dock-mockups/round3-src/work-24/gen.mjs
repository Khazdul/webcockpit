// Generates variants/24.css, 25.css, 26.css and 27.css (Flätband, round 3) and their json.
// Run in round3-src/: node work-24/gen.mjs
// The four differ only in PAPER (24, 25, 26: three steps of the dark paper) and BRAID (27: the
// paper of 25 under a bolder braid); everything else is the one template below.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
let seed = 16;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const f = (v) => String(+v.toFixed(2)).replace(/^(-?)0\./, '$1.');
const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

/** The hand: a slight wobble, and (unless `grain` is false) a little grain bitten out of the line. */
const pen = (w, h, o = {}) => {
  const { scale = 0.9, ga = 1.3, gb = -0.84, tile = false, pad = 3, freq = 0.07, grain = true } = o;
  const sub = tile ? ` x='0' y='0' width='${w}' height='${h}'` : '';
  const st = tile ? " stitchTiles='stitch'" : '';
  return `<filter id='f' filterUnits='userSpaceOnUse' x='${-pad}' y='${-pad}' width='${w + 2 * pad}' height='${h + 2 * pad}' color-interpolation-filters='sRGB'>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='${freq}' numOctaves='2' seed='4'${st} result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G'${grain ? " result='d'" : ''}/>` +
    (grain ? `<feTurbulence${sub} type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='11'${st}/>` +
      `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${ga} 0 0 ${gb}' result='g'/>` +
      `<feComposite in='d' in2='g' operator='out'/>` : '') + `</filter>`;
};

// ---------------------------------------------------------------- the guilloche
// Two strands wind round each other in a band H px thick: an eye is E px long, a period two
// eyes. A strand swells and is at full strength where it passes over the other; it thins, dims
// and is cut short where it passes under. A strip begins and ends in the middle of an eye (the
// strands farthest apart and running straight), where the corner takes them over.
// Returns the braid's mask, the backing's mask (everything on the dock's side of the braid's
// outer contour toward the game: the paper under the braid ends where the braid does), and
// the two corner pairs.
const H = 10, MID = 5;
function braid(B) {
  seed = 16;
  const { E, AMP, WMAX, WMIN, NP, under = 0.5, cut = 0.8, lz = [1.8, 1.2] } = B;
  const P = 2 * E, W = P * NP, NE = NP * 2, INSET = 0.55;
  const amp = Array.from({ length: NE }, () => R(-0.14, 0.14));
  const am = (i) => amp[((i % NE) + NE) % NE];
  const ya = (x, sgn) => {
    const e = x / E, i = Math.floor(e), u = e - i;
    return MID + sgn * (AMP + am(i) * (1 - u) + am(i + 1) * u) * Math.cos(Math.PI * x / E);
  };
  // A (sgn +1) is over at x = 1.5 E + P j, B (sgn -1) at x = 0.5 E + P j.
  const over = (x, sgn) => (sgn > 0 ? Math.sin(Math.PI * (x - E / 2) / P) ** 2 : Math.cos(Math.PI * (x - E / 2) / P) ** 2);
  const edges = (sgn, x, extra = 0, wfix) => {
    const y = ya(x, sgn), dy = (ya(x + 0.05, sgn) - ya(x - 0.05, sgn)) / 0.1, n = Math.hypot(1, dy);
    const w = (wfix ?? WMIN + (WMAX - WMIN) * over(x, sgn)) / 2 + extra;
    return [[x + (dy / n) * w, y - w / n], [x - (dy / n) * w, y + w / n]];
  };
  const ribbon = (sgn, x0, x1, extra = 0, wfix) => {
    const top = [], bot = [];
    for (let x = x0; x <= x1 + 1e-6; x += 0.5) { const [t, b] = edges(sgn, x, extra, wfix); top.push(`${f(t[0])},${f(t[1])}`); bot.push(`${f(b[0])},${f(b[1])}`); }
    return `M${top.join('L')}L${bot.reverse().join('L')}Z`;
  };
  const cl = E * 0.33;
  let cutA = '', cutB = '', dots = '';
  for (let j = 0; j < NP; j++) {
    cutA += ribbon(-1, E / 2 + P * j - cl, E / 2 + P * j + cl, cut, WMAX); // A passes under B here
    cutB += ribbon(1, 1.5 * E + P * j - cl, 1.5 * E + P * j + cl, cut, WMAX);
  }
  for (let e = 0; e < NE; e++) dots += loz(E * e + R(-0.2, 0.2), MID, lz[0] * R(0.95, 1.08), lz[1] * R(0.95, 1.08)); // a lozenge in each eye
  const full = `<rect x='-4' y='-4' width='${W + 8}' height='${H + 8}' fill='#fff'/>`;
  const grad = (id, o) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${o}' x2='${o + P}' y1='0' y2='0' spreadMethod='repeat'>` +
    `<stop offset='0' stop-opacity='${under}'/><stop offset='.3' stop-opacity='${f((1 + under) / 2 + 0.03)}'/><stop offset='.5' stop-opacity='1'/><stop offset='.7' stop-opacity='${f((1 + under) / 2 + 0.03)}'/><stop offset='1' stop-opacity='${under}'/></linearGradient>`;
  const wrap = (body, o) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' width='${W}' height='${H}' preserveAspectRatio='none'><defs>${pen(W, H, { tile: true, ...o })}</defs>${body}</svg>`;
  const band = wrap(
    `<mask id='a' maskUnits='userSpaceOnUse' x='-4' y='-4' width='${W + 8}' height='${H + 8}'>${full}<path d='${cutA}' fill='#000'/></mask>` +
    `<mask id='b' maskUnits='userSpaceOnUse' x='-4' y='-4' width='${W + 8}' height='${H + 8}'>${full}<path d='${cutB}' fill='#000'/></mask>` +
    grad('ga', E / 2) + grad('gb', -E / 2) +
    `<g filter='url(#f)'><g id='t'><path d='${ribbon(1, 0, W)}' fill='url(#ga)' mask='url(#a)'/><path d='${ribbon(-1, 0, W)}' fill='url(#gb)' mask='url(#b)'/><path d='${dots}' fill='#000'/></g><use href='#t' x='${-W}'/><use href='#t' x='${W}'/></g>`);
  // The backing: from above the strip down to the braid's outer contour toward the game
  // (the lower edge of whichever strand lies lower), a hair inside it. The same wobble, no grain.
  const env = [];
  for (let x = -2; x <= W + 2 + 1e-6; x += 0.5) {
    let y = -9;
    for (const sgn of [1, -1]) {
      const dy = (ya(x + 0.05, sgn) - ya(x - 0.05, sgn)) / 0.1, w = (WMIN + (WMAX - WMIN) * over(x, sgn)) / 2;
      y = Math.max(y, ya(x, sgn) + w * Math.hypot(1, dy));
    }
    env.push(`${f(x)},${f(y - INSET)}`);
  }
  const back = wrap(`<g filter='url(#f)'><path d='M-2,-3L${env.join('L')}L${W + 2},-3Z' fill='#000'/></g>`, { grain: false });

  // The corners (10 x 10, drawn for the arcs' centre at the bottom left): the two strands run
  // round side by side, one long eye. `in`: the centre is the game's corner (the backing is the
  // box less a small disc); `out`: it is the dock's (the backing is a large disc).
  const m = 2, wm = (WMIN + WMAX) / 2, ri = MID - AMP, ro = MID + AMP;
  const arc = (r) => `M0,${f(10 - r)}A${f(r)},${f(r)} 0 0 1 ${f(r)},10`;
  const cwrap = (body, o) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-m} ${-m} ${10 + 2 * m} ${10 + 2 * m}' preserveAspectRatio='none'><defs>${pen(10, 10, { pad: m, ...o })}</defs><g filter='url(#f)'>${body}</g></svg>`;
  const corner = cwrap(`<g fill='none' stroke='#000' stroke-opacity='${f((1 + under) / 2 + 0.03)}' stroke-width='${f(wm)}'><path d='${arc(ri)}'/><path d='${arc(ro)}'/></g><path d='${loz(0, MID, lz[0], lz[1])}${loz(MID, 10, lz[0], lz[1], true)}' fill='#000'/>`);
  const rIn = Math.max(0, ri - wm / 2 + INSET), rOut = ro + wm / 2 - INSET;
  const backIn = cwrap(`<path d='M0,0H10V10H${f(rIn)}A${f(rIn)},${f(rIn)} 0 0 0 0,${f(10 - rIn)}Z' fill='#000'/>`, { grain: false });
  const backOut = cwrap(`<path d='M0,10V${f(10 - rOut)}A${f(rOut)},${f(rOut)} 0 0 1 ${f(rOut)},10Z' fill='#000'/>`, { grain: false });
  return { band: uri(band), back: uri(back), corner: uri(corner), backIn: uri(backIn), backOut: uri(backOut), P, NP };
}
/** A lozenge, `a` long (along x unless `turn`) and `b` across. */
function loz(x, y, a, b, turn) {
  const [dx, dy] = turn ? [b, a] : [a, b];
  return `M${f(x - dx)},${f(y)}L${f(x)},${f(y - dy)}L${f(x + dx)},${f(y)}L${f(x)},${f(y + dy)}Z`;
}

// ---------------------------------------------------------------- the paper
// Alpha tiles used as masks over the tint's lamp (grain, fibre) and over black (the wash).
// `blur` takes the single pixels out of the noise: nothing here is sharper than about 2 px.
const noise = (size, freq, oct, sd, k, b, blur) =>
  uri(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><filter id='g' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${oct}' seed='${sd}' stitchTiles='stitch'/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${k} ${b}'/>` +
    (blur ? `<feGaussianBlur stdDeviation='${blur}'/>` : '') + `</filter><rect width='${size}' height='${size}' filter='url(#g)'/></svg>`);
const PAPER = {
  // 24: Bokranka's sheet (grain, fibres, an uneven wash), with the grain drawn soft.
  rich: { grain: noise(256, '.3', 2, 5, 2.4, -0.85, 0.55), gsize: 256, go: 0.085, fibre: noise(320, '.03 .2', 2, 9, 2.2, -1, 0.5), fo: 0.075, wash: noise(640, '.0042 .006', 3, 21, 3.4, -1.3), wo: 0.3, lift: 3 },
  // 25: the same sheet at about half strength: a coarser, softer grain, fainter fibres, a lighter wash.
  mid: { grain: noise(256, '.2', 2, 5, 2.2, -0.8, 0.9), gsize: 256, go: 0.05, fibre: noise(320, '.024 .16', 2, 9, 2.1, -0.98, 0.8), fo: 0.05, wash: noise(640, '.0042 .006', 3, 21, 3.4, -1.3), wo: 0.25, lift: 3.5 },
  // 26: an almost even dark sheet: only a slow wash and a hint of fibre.
  bare: { grain: null, gsize: 384, go: 0, fibre: noise(320, '.016 .1', 2, 9, 1.8, -0.85, 1.2), fo: 0.028, wash: noise(900, '.0022 .003', 2, 21, 3, -1.2), wsize: 900, wo: 0.2, lift: 4 },
};
const BRAID = {
  fine: { E: 14, AMP: 2.35, WMAX: 2, WMIN: 1.05, NP: 10 },
  bold: { E: 20, AMP: 2.75, WMAX: 2.9, WMIN: 1.5, NP: 8, under: 0.42, cut: 1.05, lz: [2.2, 1.35] },
};

// ---------------------------------------------------------------- the template
const braidEdge = (id, b) => `/* --- the edge, lying down (the game at the bottom). A strip holds a whole number of periods
 * (the tile is stretched a hair to fit), so it begins and ends in the middle of an eye and the
 * corner takes it over. The hairline at the panes' side is the base's edge line (the grip). --- */
.v${id} .dk-edge { --per: calc(var(--len) / max(1, round(var(--len-n) / ${b.P}))); --ms: calc(var(--per) * ${b.NP}) 100%; }
.v${id} .dk-edge[data-toward="dock"] { display: none; }
.v${id} .dk-edge > .dk-edge-line { background: var(--e-hair); }
.v${id} .dk-edge[data-hot] > .dk-edge-line { background: var(--dk-hot); }
/* the backing: the surface's fill and the paper's tone, cut to the braid's contour toward the game */
.v${id} .dk-edge > .dk-edge-bg { inset: 0; background: linear-gradient(var(--p-lift) 0 0), var(--dk-fill); mask: ${b.back} 0 0 / var(--ms) repeat-x; }
.v${id} .dk-edge > .dk-edge-orn { background: var(--e-pen); mask: ${b.band} 0 0 / var(--ms) repeat-x; }
.v${id} .dk-edge[data-arm] > .dk-edge-bg, .v${id} .dk-edge[data-arm] > .dk-edge-orn { display: none; }

/* --- the corners: the two strands run round side by side, one long eye; the backing follows
 * the strand nearest the game (br turns round the dock's corner, the others round the game's) --- */
.v${id} .dk-joint::before { content: ""; position: absolute; inset: -2px; background: linear-gradient(var(--p-lift) 0 0), var(--dk-fill); mask: ${b.backIn} 0 0 / 100% 100% no-repeat; }
.v${id} .dk-joint[data-corner="br"]::before { mask-image: ${b.backOut}; }
.v${id} .dk-joint > i { inset: -2px; background: var(--e-pen); mask: ${b.corner} 0 0 / 100% 100% no-repeat; }
.v${id} .dk-joint[data-corner="tl"] > i, .v${id} .dk-joint[data-corner="tl"]::before { transform: scaleX(-1); }
.v${id} .dk-joint:is([data-corner="bl"], [data-corner="br"]) > i, .v${id} .dk-joint:is([data-corner="bl"], [data-corner="br"])::before { transform: rotate(180deg); }
.v${id} .dk-joint[data-corner="in"] > i, .v${id} .dk-joint[data-corner="in"]::before { display: none; }

`;
const braidClear = (id) => `/* --- glass over the sky: the backing is the glass's fill without its blur (a few px under the
 * braid). Clear: no backing; the braid floats on a soft dark halo. --- */
.v${id}[data-bg="clear"] .dk-edge > .dk-edge-bg, .v${id}[data-bg="clear"] .dk-joint::before { display: none; }
.v${id}[data-bg="clear"] .dk-edge, .v${id}[data-bg="clear"] .dk-joint { filter: drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9)) drop-shadow(0 0 1px rgb(0 0 0 / 0.7)); }

`;
const ironEdge = (id) => `/* --- the edge, lying down (pane side up, the game at the bottom): the paper to y 2, the band
 * y 2..8 (a dark contour, a hairline, 4 px of iron, a hairline, a dark contour), 2 px free toward
 * the game. Colours and profile are 05's: a lit hairline toward the screen's upper left, a dark
 * one on the other side, and a body whose pane half is a shade lighter than its game half, which
 * gives the band its ribbed look. The same rules draw the arms, so the band
 * turns the corners as clean mitres. --- */
.v${id} .dkf {
  /* round 1's 05 exactly: the owner found a lighter, graded body too smooth */
  --i-body: var(--iron);
  --i-lit: color-mix(in srgb, var(--iron-hi) 80%, transparent);
  --i-lo: var(--iron-lo);
  --i-hair: rgb(0 0 0 / 0.9);
}
.v${id} .dk-edge { --hA: var(--i-lit); --hB: var(--i-lo); }
.v${id} .dk-edge:is([data-side="l"], [data-side="t"]) { --hA: var(--i-lo); --hB: var(--i-lit); }
.v${id} .dk-edge[data-toward="dock"] { display: none; }
.v${id} .dk-edge > .dk-edge-bg {
  inset: 0;
  background:
    linear-gradient(to bottom, rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.34) 2px, var(--i-hair) 2px 3px, var(--hA) 3px 4px, transparent 4px 6px, var(--hB) 6px 7px, var(--i-hair) 7px 8px, transparent 8px),
    linear-gradient(to bottom, transparent 3px, rgb(255 255 255 / 0.07) 3px 5px, rgb(0 0 0 / 0.12) 5px 7px, transparent 7px),
    linear-gradient(to bottom, transparent 3px, var(--i-body) 3px 7px, transparent 7px);
}
.v${id} .dk-edge > .dk-edge-orn { display: none; }
/* the grip: an amber line down the middle of the iron */
.v${id} .dk-edge > .dk-edge-line { display: none; }
.v${id} .dk-edge[data-hot] > .dk-edge-line {
  display: block; top: 4px; bottom: auto; height: 2px; background: var(--dk-hot);
  box-shadow: 0 0 6px color-mix(in srgb, var(--dk-hot) 75%, transparent);
}
/* Clear: the band alone, without the shadow it casts on the paper. */
.v${id}[data-bg="clear"] .dk-edge > .dk-edge-bg {
  background:
    linear-gradient(to bottom, transparent 2px, var(--i-hair) 2px 3px, var(--hA) 3px 4px, transparent 4px 6px, var(--hB) 6px 7px, var(--i-hair) 7px 8px, transparent 8px),
    linear-gradient(to bottom, transparent 3px, rgb(255 255 255 / 0.07) 3px 5px, rgb(0 0 0 / 0.12) 5px 7px, transparent 7px),
    linear-gradient(to bottom, transparent 3px, var(--i-body) 3px 7px, transparent 7px);
}

`;
const BRAID_HEAD = `Flätband, round 3. A one-cell guilloche in one light pen that floats over
 * the game: no rule on the game's side, and the paper under the braid is cut to the braid's own
 * outer contour, so the game (or the sky) shows between its scallops.`;
const IRON_HEAD = `Lyktans kant. The edge toward the game is round 1's 05 iron band alone: 6 px of
 * dark iron with a lit and a shadowed hairline in a one-cell strip, the lantern frame's kin. No
 * rivets, no bosses (the base's arms mitre it), no rails; it runs into the screen edge.`;
const css = (id, meta, p, b) => `/* ${id} ${meta.name}: ${b ? BRAID_HEAD : IRON_HEAD} The page is Bokranka's
 * dark paper (${meta.paper}), anchored to the screen so it runs on from dock to dock. Panes are
 * divided by scored lines: a dark line with a lit lower lip.
 * GENERATED by work-24/gen.mjs (one template for 24-27, 31, 32): edit it and run
 * \`node work-24/gen.mjs\` in round3-src/. The drawings are inline SVG masks, so the pen and the
 * paper are the tint's. */

.v${id} .dkf {
  ${b ? '--gap: 1;                                     /* the surface leaves the edge strip: the backing there is the braid\'s own */' : '--gap: 0.8;                                   /* the paper runs up to the band (2 px into the strip) */'}
  --e-pen: oklch(from var(--lamp) 0.8 calc(c * 0.75) h);
  --e-hair: color-mix(in srgb, var(--e-pen) 30%, transparent);
  --p-lift: color-mix(in srgb, var(--lamp) ${p.lift}%, transparent);   /* the sheet's own tone over the tint's fill */
  /* the inside: scored separators, the same from end to end (nothing starts with a step) */
  --e-score: rgb(0 0 0 / 0.6);
  --e-lip: color-mix(in srgb, var(--e-pen) 15%, transparent);
  --dk-sep-lit: var(--e-score);
  --dk-sep: var(--e-score);
  --dk-pool: color-mix(in srgb, var(--lamp) 11%, transparent);
}
.v${id}[data-tint="black"] .dkf { --e-pen: oklch(from var(--lamp) 0.75 calc(c * 0.72) h); --p-lift: color-mix(in srgb, var(--lamp) ${p.lift + 1.5}%, transparent); }

/* --- the page: dark paper. A flat lift of the tint's fill, then (masks over the lamp's colour)
 * ${p.grain ? 'a soft grain and ' : ''}fibres, under an uneven wash of black. --- */
.v${id} .dk-tex { background: var(--p-lift); }
.v${id} .dk-tex::before, .v${id} .dk-tex::after { content: ""; position: absolute; inset: 0; background: var(--lamp); mask-position: calc(-1 * var(--dock-x)) calc(-1 * var(--dock-y)); }
${p.grain ? `.v${id} .dk-tex::before { opacity: ${p.go}; mask-image: ${p.grain}; mask-size: ${p.gsize}px ${p.gsize}px; }` : `.v${id} .dk-tex::before { display: none; }`}
.v${id} .dk-tex::after { opacity: ${p.fo}; mask-image: ${p.fibre}; mask-size: 320px 320px; }
.v${id} .dk-light { background: #000; opacity: ${p.wo}; mask: ${p.wash} calc(-1 * var(--dock-x)) calc(-1 * var(--dock-y)) / ${p.wsize ?? 640}px ${p.wsize ?? 640}px; }
.v${id}[data-bg="glass"] .dk-tex { opacity: 0.65; }
.v${id}[data-bg="glass"] .dk-light { opacity: ${f(p.wo * 0.65)}; }
.v${id}[data-bg="clear"] .dk-tex, .v${id}[data-bg="clear"] .dk-light { display: none; }

${b ? braidEdge(id, b) : ironEdge(id)}/* --- the inside: scored separators (a dark line with a lit lower lip), also across the lane split --- */
.v${id} .dk-head:not([data-hot]) > .dk-head-line { box-shadow: 0 1px 0 var(--e-lip); }
.v${id} .dk-split > .dk-split-cap { box-shadow: 1px 0 0 var(--e-lip); }

${b ? braidClear(id) : ''}/* --- clear: no paper; the scored lines turn into pen lines with a dark lip, since there is no
 * sheet to score. --- */
.v${id}[data-bg="clear"] .dkf { --e-score: color-mix(in srgb, var(--e-pen) 30%, transparent); --e-lip: rgb(0 0 0 / 0.55); }
.v${id}[data-bg="clear"] .dkf .dk-head:not([data-hot]) > .dk-head-line { background: var(--e-score); }

.v${id} .dk-split[data-hot] > .dk-split-line { background: color-mix(in srgb, var(--dk-hot) 40%, transparent); }
`;

// ---------------------------------------------------------------- write
const SHARED = [
  'Flätan svävar över spelet: ingen list på spelsidan, och papperet under den är skuret efter flätans egen kontur, även runt hörnen.',
  'Skilje mellan staplade rutor är ristade linjer: en mörk linje med en ljus underkant.',
];
const VARS = {
  24: { name: 'Flätband, kornigt papper', paper: 'its grain, fibres and wash, drawn soft', p: 'rich', b: 'fine',
    lede: 'Papperet närmast Bokrankans: mjukt korn, fibrer och en ojämn lavering.', ideas: ['Papperet: korn, fibrer och lavering som i Bokranka, men utan synligt pixelbrus.'] },
  25: { name: 'Flätband, mjukt papper', paper: 'the same at about half strength: a softer grain, fainter fibres, a lighter wash', p: 'mid', b: 'fine',
    lede: 'Mellansteget: samma papper på ungefär halv styrka, med mjukare korn och svagare fibrer.', ideas: ['Papperet: som 24 på halv styrka, med grövre och mjukare korn, svagare fibrer och lättare lavering.'] },
  26: { name: 'Flätband, slätt papper', paper: 'an almost even sheet: a slow wash and a hint of fibre', p: 'bare', b: 'fine',
    lede: 'Det sparsammaste papperet: ett nästan jämnt mörkt ark med bara en långsam lavering och en aning fiber.', ideas: ['Papperet: nästan jämnt, med en långsam mjuk lavering och en aning fiber.'] },
  27: { name: 'Flätband, kraftig fläta', paper: 'the sheet of 25', p: 'mid', b: 'bold',
    lede: 'Papperet från 25 under en kraftigare fläta: tjockare parter och färre, större ögon, så att över och under syns på håll.', ideas: ['Flätan: tjockare parter, längre ögon och tydligare avbrott där en part går under, fortfarande på en cell.', 'Papperet: som 25.'] },
  31: { name: 'Lyktans kant', paper: 'an almost even sheet: a slow wash and a hint of fibre', p: 'bare', b: null,
    lede: 'Ett smalt band av mörkt järn runt spelet, släkt med lyktrutans ram, kring ett nästan slätt mörkt papper.',
    ideas: ['Kanten mot spelet: sex pixlar järn med en belyst och en skuggad hårlinje, utan nitar, i rena geringar runt hörnen och ända ut i skärmkanten.', 'Papperet går ända fram till järnet, som kastar en tunn skugga på det.', 'Glas: bandet över glaset. Genomskinlig: bara bandet. Kant av: papperet blir kvar. Grepp: en gul linje mitt i järnet.'], shared: [SHARED[1]] },
  32: { name: 'Flätband', paper: 'an almost even sheet: a slow wash and a hint of fibre', p: 'bare', b: 'bold',
    lede: 'En kraftig graverad fläta som svävar över spelet, kring ett nästan slätt mörkt papper.',
    ideas: ['Flätan: tjocka parter och stora ögon på en cell, så att över och under syns på håll.', 'Papperet: nästan jämnt, med en långsam mjuk lavering och en aning fiber.'] },
};
// node work-24/gen.mjs [id ...]: only the given variants (all of them without arguments)
const only = process.argv.slice(2);
for (const [id, v] of Object.entries(VARS)) {
  if (only.length && !only.includes(id)) continue;
  const b = v.b ? braid(BRAID[v.b]) : null;
  const out = css(id, v, PAPER[v.p], b);
  fs.writeFileSync(path.join(dir, '..', 'variants', `${id}.css`), out);
  fs.writeFileSync(path.join(dir, '..', 'variants', `${id}.json`), JSON.stringify({ id, name: v.name, lede: v.lede, ideas: [...v.ideas, ...(v.shared ?? SHARED)], edge: 1, edgeRow: 0.5 }, null, 2) + '\n');
  console.log(`variants/${id}.css`, `${(out.length / 1024).toFixed(1)} kB`);
}
