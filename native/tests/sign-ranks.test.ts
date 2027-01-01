// The Landscape's signs (map3d/symbols.ts): what kills is the largest and seen from farthest out, food and herbs the least; none reaches out of its room.
import { doorTold } from '../core/map3d/labels';
import { expect, it } from 'vitest';
import { FLAGS, type Flag } from '../../src/map/signs';
import { nearness } from '../core/map3d/no-ride';
import { RANK, RANKS, cornerOf, seenAt, sizeAt } from '../core/map3d/symbols';

const rank = (f: Flag): number => RANKS[FLAGS.indexOf(f)]!;
it('ranks danger before places, and places before what lies about', () => {
  expect(['deathtrap', 'super_mob', 'elite_mob'].map((f) => rank(f as Flag))).toEqual([RANK.DEATH, RANK.KILLS, RANK.KILLS]);
  expect(['aggressive_mob', 'attention'].map((f) => rank(f as Flag))).toEqual([RANK.DANGER, RANK.DANGER]);
  expect(['shop', 'rent', 'mage_guild', 'quest_mob', 'stable', 'key'].map((f) => rank(f as Flag))).toEqual(Array(6).fill(RANK.PLACE));
  expect(['herb', 'food', 'water', 'weapon'].map((f) => rank(f as Flag))).toEqual(Array(4).fill(RANK.SUPPLY));
});
it('the farther out, the fewer: what kills is last to go', () => {
  const seen = (px: number): number[] => [0, 1, 2, 3, 4].filter((r) => seenAt(r, px) > 0);
  // (A room that kills is told however far off one is.)
  expect(seen(1.5)).toEqual([4]);
  expect(seen(20)).toEqual([0, 4]);
  expect(seen(25)).toEqual([0, 1, 4]);
  expect(seen(40)).toEqual([0, 1, 2, 4]);
  expect(seen(88)).toEqual([0, 1, 2, 3, 4]);
  for (const px of [45, 60, 88]) expect(sizeAt(RANK.KILLS, px)).toBeGreaterThan(sizeAt(RANK.SUPPLY, px));
});
it('each stands in a corner of its own room, off the ways through its middle', () => {
  for (const px of [20, 28, 45, 60, 88, 140]) for (const r of [0, 1, 2, 3]) for (const k of [0, 1, 2]) {
    const s = sizeAt(r, px) / px;
    const [x, y] = cornerOf(k, s);
    if (s < 0.45) expect(Math.max(Math.abs(x), Math.abs(y)) + s).toBeLessThanOrEqual(0.5);
    expect(y).toBeGreaterThanOrEqual(0);
  }
  expect(cornerOf(0, 0.15)[0]).toBeLessThan(0);
  expect(cornerOf(1, 0.15)[0]).toBeGreaterThan(0);
});
it('the rider is firm about the player and pressed into the ground far off', () => {
  expect([0, 1.4, 3, 9].map(nearness)).toEqual([1, 1, 0.5, 0]);
});

it('names a door near the player, and farther off only where there is room for it', () => {
  expect(doorTold(45, 2)).toBe(true);
  expect(doorTold(45, 9)).toBe(false);
  expect(doorTold(45, Infinity)).toBe(false);
  expect(doorTold(88, 9)).toBe(true);
  // (A hidden one's name is what one types.)
  expect(doorTold(45, Infinity, true)).toBe(true);
});
