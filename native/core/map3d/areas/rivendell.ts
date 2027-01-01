// Rivendell: a hidden valley.

import type { Place } from './place';
import { around, falls, grows, heights, poured, stream } from './rivendell-ground';
import { PAINT } from './rivendell-glsl';
import { MODELS, builds, instead, skin } from './rivendell-things';
import { KNOWN } from './known';

const BRIM = 9;

export const RIVENDELL: Place = {
  id: 'rivendell',
  name: 'Rivendell',
  inside: [[7996, 3844801966], [8001, 817267179], [8026, 2510578471]],
  rooms: 331,
  known: KNOWN.rivendell,
  // The valley's sides, up to the moor and some way over it (rivendell-ground.ts).
  wide: 10.5,
  // The moor goes out into the mist at its own height: it has no edge.
  brim: BRIM,
  // (And it is light in here: the sky comes down between the sides, so that their shade is never black.)
  light: (l) => ({ ...l, brim: BRIM, sky: [l.sky[0] * 1.32, l.sky[1] * 1.34, l.sky[2] * 1.30], ground: [l.ground[0] * 1.5, l.ground[1] * 1.5, l.ground[2] * 1.4] }),
  lifts: 0.12,
  // (Seen from the north the low sun would break its rivers into white shards.)
  glitter: 0.15,
  paint: PAINT,
  pale: true,
  hachures: true,
  around, heights, stream, poured, falls, grows, models: MODELS, builds, instead, skin,
};
