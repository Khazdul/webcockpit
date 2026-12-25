// The small life of towns and the birds of the landscape, as shapes and
// numbers; live.ts draws them in the air, over the land that is kept. Nothing
// here can be taken for somebody in a room: washing on its line, a weathercock,
// leaves over a square, sparks from a smithy, pigeons that lift from a roof.
// None of it asks for a picture: it goes along with those the smoke has.

import { chance } from './grow';

/** Birds over the land: half a wing's reach, rooms, beside each other as they are; how many; how they fly. (A mallorn's crown is some 0.45.) */
export const FLOCKS = {
  goose: { kind: 0, size: 0.21, n: [6, 11], form: 'wedge' },
  crow: { kind: 2, size: 0.145, n: [4, 9], form: 'loose' },
  gull: { kind: 3, size: 0.17, n: [2, 5], form: 'loose' },
  prey: { kind: 4, size: 0.235, n: [1, 1], form: 'loose' },
} as const;
export type Flock = keyof typeof FLOCKS;
/** Kinds in the shader: these, a bat (1), a pigeon. A bird's seed is twice its kind and a share of 1. */
export const PIGEON = 5;
/** Who flies there: `water` and `rock`, shares of what is seen; v: chance. */
export const flockAt = (water: number, rock: number, v: number): Flock => (water > 0.1 && v < 0.75 ? 'gull' : rock > 0.25 && v < 0.7 ? 'prey' : v * 7 % 1 < 0.55 ? 'crow' : 'goose');

/** Pigeons: a flock from one roof in so many seconds, how long it is up, how large a pigeon is. */
export const PIGEONS = { every: 24, last: 5.5, size: 0.095 } as const;
/** When they are up in a turn (s from its start). */
export const pigeonsFrom = (turn: number): number => 2 + (PIGEONS.every - PIGEONS.last - 4) * chance(turn, 21, 95);
/** One of them so long after they rose (s): from the roof, in a loop over the street and back to it. [x, y, up from the roof, turned, how large 0..1] */
export function pigeonAt(turn: number, i: number, t: number): readonly [number, number, number, number, number] | null {
  const at = (t - 0.09 * i - 0.25 * chance(turn, i, 96)) / (PIGEONS.last - 1.2);
  if (at <= 0 || at >= 1) return null;
  const wide = 0.95 + 0.5 * chance(turn, 3, 97) + 0.22 * (chance(turn, i, 98) - 0.5);
  const way = chance(turn, 4, 99) < 0.5 ? -1 : 1;
  const from = chance(turn, 5, 100) * 6.283;
  // (Quick off the roof, slower when they come in.)
  const a = from + way * 6.283 * (1 - (1 - at) ** 1.35);
  const own = 0.16 * Math.sin(Math.PI * at);
  return [
    wide * (Math.cos(a) - Math.cos(from)) + own * Math.sin(i * 2.4), 0.8 * wide * (Math.sin(a) - Math.sin(from)) + own * Math.cos(i * 3.1),
    0.62 * Math.sin(Math.PI * at) ** 0.7 + 0.09 * Math.sin(i * 1.9) * Math.sin(Math.PI * at), a + (way > 0 ? 0 : Math.PI), Math.min(1, 9 * at, 9 * (1 - at)),
  ];
}

/** Leaves and dust over a paved room: once in so many seconds and up to so many more, how long. Sparks from a smithy's chimney likewise. */
export const LEAVES = { every: 34, more: 46, last: '5.5' } as const;
export const SPARKS = { every: 8, more: 13, last: '1.7' } as const;

/** Clothes on a line: where each hangs, how wide and how long. */
export const CLOTHES = [[-0.12, 0.055, 0.10], [-0.05, 0.05, 0.075], [0.03, 0.075, 0.12], [0.115, 0.045, 0.07]] as const;
export const hangs = (x: number): number => 0.25 - 0.022 * (1 - (x / 0.17) ** 2);
/** What a corner is of stands in its y: 0: a pole, 1: the line, from 2 on: a cloth. */
export function washing(): number[] {
  const out: number[] = [];
  const quad = (part: number, x0: number, x1: number, a0: number, a1: number, b0: number, b1: number): void => void out.push(x0, part, a0, x1, part, a1, x1, part, b1, x0, part, a0, x1, part, b1, x0, part, b0);
  for (const x of [-0.17, 0.17]) quad(0, x - 0.011, x + 0.011, -0.06, -0.06, 0.27, 0.27);
  for (let i = 0; i < 4; i++) { const [a, b] = [-0.17 + i * 0.085, -0.085 + i * 0.085]; quad(1, a, b, hangs(a) - 0.004, hangs(b) - 0.004, hangs(a) + 0.004, hangs(b) + 0.004); }
  CLOTHES.forEach(([x, w, l], n) => {
    const [a, b] = [x - w / 2, x + w / 2];
    for (let i = 0; i < 3; i++) quad(2 + n, a, b, hangs(a) - (l * (3 - i)) / 3, hangs(b) - (l * (3 - i)) / 3, hangs(a) - (l * (2 - i)) / 3, hangs(b) - (l * (2 - i)) / 3);
  });
  return out;
}
/** A cock on an arrow on a rod, a room's fifth high; it looks along x. */
export function weathercock(): number[] {
  const out: number[] = [];
  const tri = (part: number, ...p: number[]): void => { for (let i = 0; i < 6; i += 2) out.push(p[i]!, part, p[i + 1]!); };
  const quad = (part: number, x0: number, z0: number, x1: number, z1: number): void => { tri(part, x0, z0, x1, z0, x1, z1); tri(part, x0, z0, x1, z1, x0, z1); };
  quad(0, -0.035, -0.5, 0.035, 0.45);
  quad(1, -0.62, 0.30, 0.55, 0.38);
  tri(1, 0.52, 0.20, 0.88, 0.34, 0.52, 0.48);
  tri(1, -0.80, 0.18, -0.50, 0.34, -0.80, 0.50);
  // Its body, its neck and head, its tail.
  tri(2, -0.30, 0.62, 0.05, 0.42, 0.30, 0.66);
  tri(2, 0.05, 0.56, 0.30, 0.60, 0.30, 1.02);
  tri(2, 0.27, 0.86, 0.46, 0.90, 0.27, 1.02);
  tri(2, -0.12, 0.54, -0.22, 0.70, -0.58, 1.05);
  tri(2, -0.22, 0.58, -0.58, 1.05, -0.62, 0.66);
  return out;
}
