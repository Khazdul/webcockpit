// The night of the landscape: deep blue, and yet light enough to play by; a full moon is seen in it. The marks one plays by have their own light.

import type { Light } from '../light';

type V3 = [number, number, number];
/** The night's light from above and below, without a moon; how much of the film's pressing together of the dark is let out again; how light a road is, of what it is by day. */
export const NIGHT: { sky: V3; ground: V3; out: number; road: number } = { sky: [0.084, 0.137, 0.235], ground: [0.038, 0.053, 0.084], out: 0.16, road: 0.62 };
/** The low sun is golden, yet no land turns red in it: dry grass and earth are to be told from each other at dawn too. */
export function mellow(l: Light): Light {
  const low = Math.min(1, Math.max(0, (0.5 - l.dir[2]) / 0.3)) * (1 - l.night);
  if (low <= 0) return l;
  const g = 0.3 * l.sun[0] + 0.59 * l.sun[1] + 0.11 * l.sun[2];
  return { ...l, sun: [1.10, 1.0, 0.82].map((h, i) => l.sun[i]! + (g * h - l.sun[i]!) * 0.5 * low) as V3 };
}
/** The hour's light, never less than the night's own. */
export function nightly(l: Light): Light {
  if (l.night <= 0) return l;
  // (A full moon is seen to be up: more than twice the light of a night without, and from where it stands.)
  const by = 0.80 + 0.30 * l.moon * l.fair;
  const least = (a: V3, b: V3): V3 => [0, 1, 2].map((i) => a[i]! + (Math.max(a[i]!, b[i]! * by) - a[i]!) * l.night) as V3;
  const held = 1 + l.night * (0.16 * l.moon * l.fair - 0.30 * (1 - l.moon));
  return { ...l, sun: l.sun.map((v) => v * held) as V3, sky: least(l.sky, NIGHT.sky), ground: least(l.ground, NIGHT.ground) };
}
