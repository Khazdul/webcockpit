// A thin line on the land that is seen equally well at every hour and in every
// weather: the room grid (grid.ts), and what else is drawn as subtly. It goes on
// the colour as the screen has it, light, mist and clouds in it: so much darker
// than what it lies on, or so much lighter where that is dark. A colour of its
// own, lit like the ground, is lost at night and in fog (notes/lab/land.md).

import type { Program } from '../gl';
import type { Light } from '../light';

/** How far a line is from what it lies on, of black to white: some 8.5 of CIE lightness, as by day in the picture the owner misses. */
export const FAINT = 0.078;

/**
 * lined(c, k, grain): c, a colour of the screen (after `shown`, and `veiled`),
 * with a line on it; k: how much of it is here (0..1); grain: 0..1, of a place on the ground, and near alike all along a line.
 */
export const LINE_GLSL = /* glsl */ `
uniform float uPale; // how many of the lines are lighter than the ground
uniform float uFaint; // how far a line is from it
vec3 lined(vec3 c, float k, float grain) {
  k *= uFaint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) + 1e-3;
  // At dusk some stretches are light already and others dark still: all are seen, at every hour.
  return grain * 0.98 + 0.01 < uPale ? c + k * 0.8 * mix(vec3(1.0), c / l, 0.5) : c * max(0.0, 1.0 - k / l);
}
`;

const tone = (v: number): number => {
  const c = v * 0.62;
  return Math.min(1, Math.max(0, (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14))) ** (1 / 2.2);
};
const luma = (c: readonly number[]): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;

/** 1 where the ground is so dark that a line has to be lighter than it: at night, and in the rock. */
export function pale(l: Readonly<Light>): number {
  const ground = tone(0.13 * (luma(l.sky) * 0.9 + luma(l.sun) * Math.max(0, l.dir[2])));
  const t = Math.min(1, Math.max(0, (0.25 - ground) / 0.035));
  return Math.max(t * t * (3 - 2 * t), l.cave);
}
/** How far a line is from the ground: less where the land is dimmed, for one is in a house, or it would be black on it. */
export const faint = (l: Readonly<Light>): number => FAINT * (1 - 0.58 * (1 - l.outside) * (1 - l.cave));
/** What `lined` goes by; the light a program is given (`setLight`). */
export const setLines = (p: Program, l: Readonly<Light>): Program => p.set('uPale', pale(l)).set('uFaint', faint(l));
