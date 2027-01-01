// The colour sums of the web client's style sheets: `color-mix()`, `oklab()`
// and `oklch(from ...)`, so that a rule there can be worked out here.

import { parseColor } from './color';

type Four = [number, number, number, number];

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const css = ([r, g, b, a]: Four): string => {
  const c = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return a >= 1 ? `rgb(${c(r)},${c(g)},${c(b)})` : `rgba(${c(r)},${c(g)},${c(b)},${+a.toFixed(4)})`;
};

/** Lightness, a and b in oklab, and the alpha. */
export function toLab(c: string): Four {
  const [r, g, b, al] = parseColor(c);
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, al];
}
export function lab(L: number, a: number, b: number, alpha = 1): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return css([gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), alpha]);
}
/** `oklch(from c L f(chroma) h)`. */
export function lch(from: string, L: number, chroma: (c: number) => number, alpha = 1): string {
  const [, a, b] = toLab(from);
  const c = Math.hypot(a, b);
  const k = c > 1e-6 ? chroma(c) / c : 0;
  return lab(L, a * k, b * k, alpha);
}

const mixed = (x: Four, y: Four, p: number): Four => {
  const al = x[3] * p + y[3] * (1 - p);
  const one = (i: 0 | 1 | 2): number => (al ? (x[i] * x[3] * p + y[i] * y[3] * (1 - p)) / al : 0);
  return [one(0), one(1), one(2), al];
};
/** `color-mix(in srgb, a p, b)`, `p` 0..1. */
export const mixSrgb = (a: string, p: number, b: string): string => css(mixed(parseColor(a), parseColor(b), p));
/** `color-mix(in oklab, a p, b)`. */
export function mixLab(a: string, p: number, b: string): string {
  const [L, x, y, al] = mixed(toLab(a), toLab(b), p);
  return lab(L, x, y, al);
}
/** `color-mix(in srgb, c p, transparent)`. */
export function thin(c: string, p: number): string {
  const [r, g, b, a] = parseColor(c);
  return css([r, g, b, a * p]);
}

/** The lantern's colours for a pane or dock (src/layout/layout.css `--lamp`, `--iron`...), from its tint's border colour. */
export interface Metal {
  lamp: string;
  iron: string;
  hi: string;
  lo: string;
}
const metals = new Map<string, Metal>();
export function metalOf(border: string, light: boolean): Metal {
  const key = `${border}|${light}`;
  let m = metals.get(key);
  if (!m) {
    const [, a, b] = toLab(border);
    const c = Math.hypot(a, b);
    const w = Math.min(c * 60, 1);
    const part = (v: number, plain: number): number => (v / Math.max(c, 0.0001)) * 0.06 * w + plain * (1 - 0.6 * w);
    const most = (k: number, top: number) => (v: number): number => Math.min(v * k, top);
    m = light
      ? { lamp: lab(0.78, part(a, 0.0291), part(b, 0.0799)), iron: lch(border, 0.66, most(1.15, 0.07)), hi: lch(border, 0.88, most(0.8, 0.05)), lo: lch(border, 0.36, most(0.6, 0.04)) }
      : { lamp: lab(0.78, part(a, 0.0291), part(b, 0.0799)), iron: lch(border, 0.25, most(3, 0.03)), hi: lch(border, 0.42, most(3, 0.035)), lo: lch(border, 0.14, most(3, 0.02)) };
    metals.set(key, m);
  }
  return m;
}
