// node work-21/gen.mjs   (run in round3-src/)
// Writes variants/21.css, 22.css, 23.css, 33.css and their json: Ljuskant II (round 2's 11) on the round 3
// base, three times, identical but for how a pane heading is lit (the HEAD blocks below).
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'variants');

const COMMON = `
/* ---------------------------------------------------------------- common to 21, 22 and 23 */
.vNN .dkf {
  --gap: 0.5;
  --k-line: color-mix(in srgb, var(--lamp) 64%, transparent);
  --k-chroma: 1.4;
  --k-glow: oklch(from var(--lamp) 0.66 calc(c * var(--k-chroma)) h);   /* the light as it lands: deeper than the lamp itself, a dye and not a haze */
  /* the light's fall, from the line (0) to where it has died (100 % of --k-r) */
  --k-fall:
    color-mix(in srgb, var(--k-glow) calc(11% * var(--k-s)), transparent) 0,
    color-mix(in srgb, var(--k-glow) calc(7.4% * var(--k-s)), transparent) 7%,
    color-mix(in srgb, var(--k-glow) calc(4.6% * var(--k-s)), transparent) 19%,
    color-mix(in srgb, var(--k-glow) calc(2.4% * var(--k-s)), transparent) 38%,
    color-mix(in srgb, var(--k-glow) calc(0.9% * var(--k-s)), transparent) 64%,
    transparent 100%;
  --k-s: 1;                                        /* the light's strength */
  --k-r: calc(30 * var(--cell-w));                 /* its reach */
  /* the shade that gathers along a screen edge */
  --k-v: calc(4 * var(--cell-h));
  --k-shade: rgb(0 0 0 / 0.46) 0, rgb(0 0 0 / 0.27) 22%, rgb(0 0 0 / 0.11) 55%, transparent 100%;
  /* how far a separator runs out of its pane to stand on the lit line */
  --k-reach: calc(var(--edge) - var(--gv) - 1px);
}
/* Grey is a neutral tint: its dye keeps only a breath of the candle. Orange: a little less colour. */
.vNN[data-tint="grey"] .dkf { --k-chroma: 0.4; }
.vNN[data-tint="orange"] .dkf { --k-chroma: 0.95; }
.vNN[data-tint="orange"][data-border="off"] .dkf { --k-s: 0.6; }

/* --- the themed surface, 1: the dye (a veil of the lamp's hue over the tint's fill), a breath
 * of grain so the gradations do not band, and the shade along each screen edge the dock touches --- */
.vNN .dk-tex {
  --dye: linear-gradient(color-mix(in srgb, var(--k-glow) 8%, transparent) 0 0);
  --grain: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n' x='0' y='0' width='100%25' height='100%25'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' seed='7' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .05 0 0 0 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  --sT: none; --sR: none; --sB: none; --sL: none;
  background: var(--sT), var(--sR), var(--sB), var(--sL), var(--grain), var(--dye);
}
.vNN .dk[data-screen~="t"] .dk-tex { --sT: linear-gradient(180deg, var(--k-shade)) 0 0 / 100% var(--k-v) no-repeat; }
.vNN .dk[data-screen~="b"] .dk-tex { --sB: linear-gradient(0deg, var(--k-shade)) 0 100% / 100% var(--k-v) no-repeat; }
.vNN .dk[data-screen~="l"] .dk-tex { --sL: linear-gradient(90deg, var(--k-shade)) 0 0 / var(--k-v) 100% no-repeat; }
.vNN .dk[data-screen~="r"] .dk-tex { --sR: linear-gradient(270deg, var(--k-shade)) 100% 0 / var(--k-v) 100% no-repeat; }

/* --- the themed surface, 2: the line's light. Each dock paints the light of its own stretch of
 * the line; where the line turns the game's corner (--cut-y, --cut-x) the light turns with it
 * (a quarter circle), so the docks stay one surface with no seam between them. --- */
.vNN .dk-light { --y: max(0px, calc(var(--cut-y, 0px) - var(--gh))); --x: max(0px, calc(var(--cut-x, 0px) - var(--gv))); --foot: none; }
.vNN .dk[data-dock="right"]:not([data-screen~="b"]) .dk-light {    /* its foot stands on the input row: a line there too */
  --foot: linear-gradient(0deg, var(--k-fall)) var(--gv) calc(100% - var(--gh)) / 100% var(--k-r) no-repeat;
}
.vNN .dk[data-dock="right"] .dk-light {
  background:
    var(--foot),
    linear-gradient(90deg, var(--k-fall)) var(--gv) 100% / var(--k-r) calc(100% - var(--y)) no-repeat,
    radial-gradient(circle var(--k-r) at 0 100%, var(--k-fall)) var(--gv) calc(var(--y) - var(--k-r)) / var(--k-r) var(--k-r) no-repeat,
    linear-gradient(0deg, var(--k-fall)) 0 calc(var(--y) - var(--k-r)) / var(--gv) var(--k-r) no-repeat;
}
.vNN .dk[data-dock="left"] .dk-light {
  background:
    linear-gradient(270deg, var(--k-fall)) calc(100% - var(--gv)) 100% / var(--k-r) calc(100% - var(--y)) no-repeat,
    radial-gradient(circle var(--k-r) at 100% 100%, var(--k-fall)) calc(100% - var(--gv)) calc(var(--y) - var(--k-r)) / var(--k-r) var(--k-r) no-repeat,
    linear-gradient(0deg, var(--k-fall)) 100% calc(var(--y) - var(--k-r)) / var(--gv) var(--k-r) no-repeat;
}
.vNN .dk[data-dock="top"] .dk-light {
  background: linear-gradient(0deg, var(--k-fall)) 0 calc(100% - var(--gh)) / 100% var(--k-r) no-repeat;
}
.vNN .dk[data-dock="bottom"] .dk-light {
  background:
    linear-gradient(180deg, var(--k-fall)) var(--x) var(--gh) / 100% var(--k-r) no-repeat,
    radial-gradient(circle var(--k-r) at 100% 0, var(--k-fall)) calc(var(--x) - var(--k-r)) var(--gh) / var(--k-r) var(--k-r) no-repeat,
    linear-gradient(270deg, var(--k-fall)) calc(var(--x) - var(--k-r)) 0 / var(--k-r) var(--gh) no-repeat;
}

/* --- the edge, lying down (the game at the bottom): the hairline on the surface's rim and a
 * tight bloom on the dock's side of it. The same rules draw the arms, so the line turns the
 * corners by itself. Nothing toward another dock. --- */
.vNN .dk-edge-bg {
  inset: 0 0 var(--g) 0;
  background: linear-gradient(0deg, color-mix(in srgb, var(--lamp) 17%, transparent), color-mix(in srgb, var(--lamp) 5%, transparent) 55%, transparent);
}
.vNN .dk-edge:not([data-hot]) > .dk-edge-line { background: var(--k-line); }
.vNN .dk-edge-orn { display: none; }
.vNN .dk-edge[data-toward="dock"] .dk-edge-bg { display: none; }

/* --- states --- */
/* Glass: the same light, thinner; the shade stays out of the sky's way. */
.vNN[data-bg="glass"] .dk-tex { opacity: 0.6; }
.vNN[data-bg="glass"][data-behind="weather"] .dkf { --k-s: 0.8; }
/* Clear: no surface at all; the line and a little of its bloom are what is left. */
.vNN[data-bg="clear"] .dk-tex, .vNN[data-bg="clear"] .dk-light { display: none; }
.vNN[data-bg="clear"] .dk-edge-bg { opacity: 0.6; }
.vNN[data-bg="clear"][data-behind="weather"] .dkf { --k-line: color-mix(in srgb, var(--lamp) 78%, transparent); }
/* Border off: the line is gone and the surface runs to the game; its light stays, lower,
 * so the dock still ends in its brightest part. */
.vNN[data-border="off"] .dkf { --k-s: 0.75; }

/* --- the heading's separator, the part all three share: it never begins in mid-air. Beside the
 * game it runs out of its pane and stands on the lit line (--k-reach). What it is painted with
 * (--h-line) is each variant's own. --- */
.vNN .dkf .dk-pane .dk-head:not([data-hot]) > .dk-head-line { background: var(--h-line); }
.vNN .dk-head[data-game-end="l"] > .dk-head-line { left: calc(-1 * var(--k-reach)); }
.vNN .dk-head[data-game-end="r"] > .dk-head-line { right: calc(-1 * var(--k-reach)); }
`;

const V = {
  21: {
    name: 'Mjuk pöl',
    lede: 'Den varsammaste ändringen: ljuspölen runt rubriken är mjuk åt alla håll, och avdelarlinjen tonar in där den inte börjar vid den tända kanten.',
    ideas: [
      'Rubriken: en mjuk ljuspöl runt titeln, utan kant åt något håll.',
      'Avdelaren: börjar på den tända kanten där den finns; annars tonar den in, lyser starkast vid titeln och tonar ut.',
      'I övrigt Ljuskant II: en tänd linje mot spelet och en yta som är linjens sken.',
    ],
    top: `/* 21: Ljuskant II, the gentlest fix of the heading. The soft pool of light round the title (the
 * base's), and a separator that begins on the lit line where there is one and fades in where there
 * is none (the second lane, a pane at the screen's side), is lit at the title and fades out.`,
    head: `
/* ---------------------------------------------------------------- 21's heading */
/* A separator that starts in the dock (no lit line to stand on) rises from the quiet tone the
 * line before it ended in, so the split's cap and the next heading are one unbroken line. */
.vNN .dk-head { --h-line: linear-gradient(90deg, var(--dk-sep), var(--dk-sep-lit) calc(4 * var(--cell-w)), var(--dk-sep) calc(24 * var(--cell-w))); }
/* Beside the game it starts lit, on the lit line. */
.vNN .dk-head[data-game-end="l"] { --h-line: linear-gradient(90deg, var(--dk-sep-lit), var(--dk-sep) calc(22 * var(--cell-w))); }
.vNN[data-bg="clear"][data-behind="weather"] .dkf { --dk-sep-lit: color-mix(in srgb, var(--lamp) 70%, transparent); --dk-sep: color-mix(in srgb, var(--lamp) 32%, transparent); }
`,
  },
  22: {
    name: 'Jämn linje',
    lede: 'Ingen ljuspöl alls: titeln lyser själv, och avdelaren är en enda jämn, stilla linje tvärs över hela dockan.',
    ideas: [
      'Rubriken: bara titeln med sitt eget sken, ingenting bakom.',
      'Avdelaren: en jämn, svag linje från den tända kanten till skärmkanten, rakt igenom delningen mellan två filer. Den börjar och slutar ingenstans.',
      'I övrigt Ljuskant II: en tänd linje mot spelet och en yta som är linjens sken.',
    ],
    top: `/* 22: Ljuskant II with no pool of light at all. The title carries itself on its own glow, and the
 * separator is one even, quiet line across the whole dock, through the lane split, from the lit
 * line to the screen edge: no heading has a beginning or an end to see.`,
    head: `
/* ---------------------------------------------------------------- 22's heading */
.vNN .dkf {
  --dk-pool: transparent;
  --dk-sep: color-mix(in srgb, var(--lamp) 24%, transparent);
  --dk-title-glow: color-mix(in srgb, var(--lamp) 50%, transparent);
}
.vNN .dk-head { --h-line: var(--dk-sep); }
.vNN[data-bg="clear"][data-behind="weather"] .dkf { --dk-sep: color-mix(in srgb, var(--lamp) 40%, transparent); }
`,
  },
  23: {
    name: 'Ljusstreck',
    lede: 'Varje titel hänger under ett kort tänt streck på avdelarlinjen, och ljuset faller därifrån ner över titeln, som från kanten in i dockan.',
    ideas: [
      'Rubriken: avdelaren är tänd bara över titelns egen bredd och tonar ut åt båda håll; skenet faller nedåt över titeln.',
      'Resten av avdelaren är en jämn, mycket svag linje tvärs över dockan.',
      'Samma språk som kanten mot spelet: en linje och dess sken. I övrigt Ljuskant II.',
    ],
    top: `/* 23: Ljuskant II with the heading lit the way the dock is lit: from a line. The separator is
 * even and very quiet across the dock, and lit only over the title's own width (a short stroke
 * that fades at both ends); its light falls down over the title and has died at the row's foot.`,
    head: `
/* ---------------------------------------------------------------- 23's heading */
.vNN .dkf {
  --dk-sep: color-mix(in srgb, var(--lamp) 10%, transparent);
  --dk-pool: color-mix(in srgb, var(--k-glow) 26%, transparent);
  --h-stroke: color-mix(in srgb, var(--lamp) 70%, transparent);
}
.vNN .dk-head { --h-line: var(--dk-sep); }
/* The pool hangs from the heading's top line: a stroke of light as wide as the title, and under it
 * the light it sheds (half an ellipse, faded out at the pool's sides and at the row's foot). */
.vNN .dk-title > .dk-pool {
  --stroke: linear-gradient(90deg, transparent, var(--h-stroke) var(--dk-pool-reach), var(--h-stroke) calc(100% - var(--dk-pool-reach)), transparent) 0 0 / 100% 1px no-repeat;
  --shed: radial-gradient(ellipse 50% 100% at 50% 0, var(--dk-pool), color-mix(in srgb, var(--dk-pool) 36%, transparent) 50%, transparent);
  background: var(--stroke), var(--shed);
}
/* Where the heading has no line of its own, there is no stroke either: only the light is left
 * (no pane above; right under the lit edge of the bottom dock; border off). */
.vNN .dk-head:is([data-first], [data-under-edge]) .dk-pool, .vNN[data-border="off"] .dk-pool {
  --stroke: none;
  /* …and with no line to fall from, it is the soft pool round the title (the base's shape) */
  --shed: radial-gradient(ellipse closest-side, color-mix(in srgb, var(--dk-pool) 60%, transparent), color-mix(in srgb, var(--dk-pool) 23%, transparent) 55%, transparent);
}
/* A gripped line is the base's amber one: the stroke steps aside. */
.vNN .dk-head[data-hot] .dk-pool { --stroke: none; }
/* Clear: nothing behind a heading, so no shed light; the stroke is part of the line and stays. */
.vNN[data-bg="clear"] .dk-title > .dk-pool { display: block; --shed: none; }
.vNN[data-bg="clear"][data-behind="weather"] .dkf { --dk-sep: color-mix(in srgb, var(--lamp) 24%, transparent); --h-stroke: color-mix(in srgb, var(--lamp) 85%, transparent); }
`,
  },
};

// 33: the final Ljuskant. 22 "Jämn linje" with Plain recoloured after the Plain floating lantern
// pane: grey iron lines, and only a little candle in the light.
V[33] = {
  name: 'Ljuskant',
  lede: 'Den slutliga Ljuskant: Jämn linje, med Plain i samma färger som en vanlig flytande ruta, ljusgrå linjer och bara lite varmt sken.',
  ideas: [
    'En tänd hårlinje mot spelet, runt hörnen och ut i skärmkanten; ytan är linjens sken.',
    'Rubriker utan ljuspöl, och en jämn, stilla avdelare tvärs över hela dockan.',
    'Plain: linjerna är ljusgrå som lyktramens järn, och skenet har bara en svag ton av stearinljus. Övriga färgtoner är som i Jämn linje.',
  ],
  top: `/* 33: Ljuskant, final. It is 22 "Jämn linje" (no pool of light, one even quiet separator across
 * the whole dock) with one correction: on Plain the lines are the light grey of the lantern
 * frame's iron and the light keeps only a little of the candle (the last block of this file).`,
  head: V[22].head.replace("22's heading", "33's heading (22's)") + `
/* ---------------------------------------------------------------- 33: quieter lines
 * The owner (2026-11-29): the line toward the game and the lines inside the dock were too bright.
 * About a third of 22's strength (he asked twice: as low as it goes without looking odd), in every tint and state. */
.vNN .dkf {
  --k-line: color-mix(in srgb, var(--lamp) 24%, transparent);
  --dk-sep: color-mix(in srgb, var(--lamp) 8%, transparent);
}
.vNN[data-bg="clear"][data-behind="weather"] .dkf {
  --k-line: color-mix(in srgb, var(--lamp) 36%, transparent);
  --dk-sep: color-mix(in srgb, var(--lamp) 16%, transparent);
}
/* ---------------------------------------------------------------- 33: Plain
 * A Plain floating pane (layout.css, ADR 0123) is grey iron round a black window with a faint
 * candle glow. The dock on Plain agrees with it: every line is iron grey, lighter than the
 * frame's lit hairline since it stands alone, and the light (surface, bloom, title halo) is the
 * candle at well under half its colour. The other tints are untouched. */
.vNN[data-tint="black"] .dkf {
  --p-iron: oklch(from var(--iron-hi) 0.7 0.008 80);                   /* the frame's lit iron, as a line of light */
  --k-chroma: 0.5;                                                     /* the light as it lands: a little candle */
  --k-line: color-mix(in srgb, var(--p-iron) 28%, transparent);
  --dk-sep: color-mix(in srgb, var(--p-iron) 9%, transparent);
  --dk-title-glow: color-mix(in srgb, oklch(from var(--lamp) l calc(c * 0.5) h) 34%, transparent);
}
.vNN[data-tint="black"] .dk-edge-bg {
  background: linear-gradient(0deg, color-mix(in srgb, var(--k-glow) 20%, transparent), color-mix(in srgb, var(--k-glow) 6%, transparent) 55%, transparent);
}
.vNN[data-tint="black"][data-bg="clear"][data-behind="weather"] .dkf {
  --k-line: color-mix(in srgb, var(--p-iron) 40%, transparent);
  --dk-sep: color-mix(in srgb, var(--p-iron) 17%, transparent);
}
`,
};

for (const [id, v] of Object.entries(V)) {
  const css = `${v.top}
 * ${id === '33' ? 'The rest is as in round 3\'s 21–23' : 'Everything else is the same in 21, 22 and 23'}: one surface ending in a single lit hairline half a
 * cell from the game, and a themed surface that is that line's light.
 * Geometry (${id}.json): edge 1 cell, horizontal edge half a row (10 / 10 px).
 * GENERATED by work-21/gen.mjs (run \`node work-21/gen.mjs\` in round3-src/): edit there. */
${COMMON}${v.head}`.replaceAll('.vNN', `.v${id}`);
  fs.writeFileSync(path.join(dir, `${id}.css`), css);
  fs.writeFileSync(path.join(dir, `${id}.json`), `${JSON.stringify({ id, name: v.name, lede: v.lede, ideas: v.ideas, edge: 1, edgeRow: 0.5 }, null, 2)}\n`);
  console.log('wrote', id);
}
