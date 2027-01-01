// The noise textures of a dock's surface (Iron's and Braid's fibres and
// wash), as tiling background images in a given colour (stage 83 part H).
//
// They were `mask`s over a flat colour until stage 83: an SVG image whose
// filter is `feTurbulence`, masking the surface's two layers. Firefox
// rasters a masked element again whenever its box changes, and with it runs
// the turbulence over the whole tile: 230–500 ms a frame while a dock is
// resized (bench/dock-drag-bench.ts, notes/research/dock-drag-stage83.md).
// As a `background-image` the same tile is rastered once and then only
// laid out again.
//
// So: NO `mask` WITH AN SVG FILTER ON ANYTHING THAT RESIZES WITH A DOCK.
// The colour cannot come from CSS then (an image knows no custom
// properties), so it is written into the image: the dock layer
// (dock-layer.ts `syncInk`) reads the colour a theme declares
// (`--dock-fibres-ink`, `--dock-wash-ink`), and sets `--dock-fibres` and
// `--dock-wash` to these images on the dock's surface. Braid's strands
// (masks over the pen's colour until then, with the same cost on every
// strip whose length changed) go the same way: `inkedImage`.

/** A surface texture: the fine, stretched fibres (a 320 px tile) or the slow wash (900 px). */
export type NoiseKind = 'fibres' | 'wash';

/** The tile's side in CSS px (the `background-size` in the themes' CSS). */
export const NOISE_TILE: Readonly<Record<NoiseKind, number>> = { fibres: 320, wash: 900 };

/** The filter up to the noise's alpha (`result='n'`): the mockups' own (stage 82), unchanged. */
const NOISE: Readonly<Record<NoiseKind, string>> = {
  fibres:
    "<feTurbulence type='fractalNoise' baseFrequency='.016 .1' numOctaves='2' seed='9' stitchTiles='stitch'/>" +
    "<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.8 -0.85'/>" +
    "<feGaussianBlur stdDeviation='1.2' result='n'/>",
  wash:
    "<feTurbulence type='fractalNoise' baseFrequency='.0022 .003' numOctaves='2' seed='21' stitchTiles='stitch'/>" +
    "<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 -1.2' result='n'/>",
};

/**
 * The SVG of `kind` in `color` (any CSS colour the browser serialises, e.g.
 * a computed `oklab(…)`): `color` wherever the noise is, at the noise's
 * alpha. What a flat `color` under the old mask painted.
 */
export function noiseSvg(kind: NoiseKind, color: string): string {
  const n = NOISE_TILE[kind];
  // No quote, angle bracket or ampersand may reach the attribute (a computed colour has none).
  const c = color.replace(/['"<>&]/g, '');
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${n}' height='${n}'>` +
    `<filter id='g' x='0' y='0' width='100%' height='100%'>${NOISE[kind]}` +
    `<feFlood flood-color='${c}'/><feComposite operator='in' in2='n'/></filter>` +
    `<rect width='${n}' height='${n}' filter='url(#g)'/></svg>`
  );
}

/** `noiseSvg` as a CSS `url("data:…")` value. */
export function noiseImage(kind: NoiseKind, color: string): string {
  return sealUrl(`url("data:image/svg+xml,${encodeURIComponent(noiseSvg(kind, color))}")`);
}

/**
 * `image` (a CSS `url("data:…")`) with the brackets inside the data
 * percent-encoded, so the SVG's own `filter='url(#g)'` is not a second
 * `url(` in a style attribute: the replay's sandbox test
 * (tests/e2e/watch-sandbox.spec.ts) and anything else that scans inline
 * styles for URLs see one data URL and nothing more.
 */
export function sealUrl(image: string): string {
  const m = /^(\s*url\(\s*["']?)([\s\S]*?)(["']?\s*\)\s*)$/.exec(image);
  if (!m) return image;
  return m[1]! + m[2]!.replace(/\(/g, '%28').replace(/\)/g, '%29') + m[3]!;
}

/** True for a computed colour that paints nothing (no ink declared: the theme has no such texture). */
export function noInk(color: string): boolean {
  const c = color.trim().toLowerCase();
  return c === '' || c === 'transparent' || /^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$/.test(c) || /\/\s*0\s*\)$/.test(c);
}

/**
 * The end of the filter in Braid's generated drawings (braid.gen.css,
 * scripts/build-dock-braid.ts: `--braid-band`, `--braid-corner`,
 * `--braid-elbow`), as the generator encodes it in a data URL.
 */
const FILTER_END = "operator='out'/%3E%3C/filter%3E";
/** The end of a filter element in a data URL, as the themes' CSS writes it. */
const FILTER_CLOSE = '%3C/filter%3E';

/**
 * A mask drawing as an image in `color`: `image` is a CSS `url("data:…")`
 * of an SVG whose drawing goes through one filter ending as `FILTER_END`
 * (Braid's band, corner and elbow) or, failing that, through exactly one
 * filter of any kind (the grip's noise); the result is the same SVG with
 * `color` flooded in at the drawing's alpha, which is what the flat
 * `color` under that mask painted. Null when `image` is not such a
 * drawing (the caller then leaves the ornament out, and
 * tests/unit/dock-texture.test.ts fails on the generated file).
 */
export function inkedImage(image: string, color: string): string | null {
  if (!image.trim().startsWith('url(') || noInk(color)) return null;
  const c = encodeURIComponent(color.replace(/['"<>&]/g, ''));
  const at = image.lastIndexOf(FILTER_END);
  if (at >= 0) {
    const end = `operator='out' result='o'/%3E%3CfeFlood flood-color='${c}'/%3E%3CfeComposite operator='in' in2='o'/%3E%3C/filter%3E`;
    return sealUrl(image.slice(0, at) + end + image.slice(at + FILTER_END.length));
  }
  // Any other drawing with one filter (the headings' grip, `--grip-tex` in iron.css and
  // light.css): its last result is named by a merge of itself, then flooded the same way.
  const close = image.lastIndexOf(FILTER_CLOSE);
  if (close < 0 || image.indexOf(FILTER_CLOSE) !== close) return null;
  // The flood and its cut in sRGB: in the filter's default linear space a faint ink loses grey levels to rounding.
  const end = `%3CfeMerge result='o'%3E%3CfeMergeNode/%3E%3C/feMerge%3E%3CfeFlood color-interpolation-filters='sRGB' flood-color='${c}'/%3E%3CfeComposite color-interpolation-filters='sRGB' operator='in' in2='o'/%3E`;
  return sealUrl(image.slice(0, close) + end + image.slice(close));
}
