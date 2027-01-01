// Bree: a town of men and hobbits under its hill.

import type { Place } from './place';
import { around, grows, heights, marks, poured } from './bree-ground';
import { PAINT } from './bree-glsl';
import { MODELS, builds, instead } from './bree-things';
import { STAND } from './bree-yards';
import { KNOWN } from './known';

export const BREE: Place = {
  id: 'bree',
  name: 'Bree',
  inside: [[117064, 811039594], [117096, 787218839]],
  rooms: 218,
  known: KNOWN.bree,
  // Fields far out before the mist takes them (bree-ground.ts), as grey as other land without rooms (the owner, 2026-12-31).
  wide: 12,
  paint: PAINT,
  tidy: true,
  busy: new Set(STAND.map(([, room]) => room)),
  glitter: 0.02,
  swept: 1,
  shade: 1,
  titles: { 'Westhill': [230.5, -87.35], 'Oak Hill': [237.5, -87.6], 'Southern Bluffs': [233.5, -106.6] },
  // (By day the shade is lighter: seen from the north a town is all roofs that look away from the sun.)
  light: (l) => { const k = 1 - l.night; const up = (c: readonly number[], a: number): [number, number, number] => [c[0]! * (1 + a * k), c[1]! * (1 + a * k), c[2]! * (1 + a * k)]; return { ...l, sky: up(l.sky, 0.3), ground: up(l.ground, 0.5), sun: up(l.sun, -0.04) }; },
  around, heights, marks, poured, grows, models: MODELS, builds, instead,
};
