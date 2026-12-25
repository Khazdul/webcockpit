// Single leaves and how many of them the levels have (core/map3d/land/sprays.ts, dusk/trees.ts, levels.ts).
import { expect, test } from 'vitest';
import { bodyOf, nearTrees, onHeart } from '../core/map3d/land/dusk/trees';
import { shapes } from '../core/map3d/land/shapes';
import { LEAVES_OF, SPRAY, sprayOf } from '../core/map3d/land/sprays';
import { LEVEL, LEVEL_NAMES } from '../core/map3d/levels';

const all = <T>(g: Generator<unknown, T>): T => {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
};

test('a spray is leaves with gaps between them, inside its card', () => {
  for (const kind of new Set(Object.values(LEAVES_OF))) {
    const d = all(sprayOf(kind) as Generator<unknown, Uint8Array>);
    let inside = 0;
    let rim = 0;
    for (let y = 0; y < SPRAY; y++) for (let x = 0; x < SPRAY; x++) {
      const on = d[(y * SPRAY + x) * 4 + 3]! > 127;
      if (on) inside++;
      if (on && (x === 0 || y === 0 || x === SPRAY - 1 || y === SPRAY - 1)) rim++;
    }
    expect(inside / SPRAY ** 2, kind).toBeGreaterThan(0.15);
    expect(inside / SPRAY ** 2, kind).toBeLessThan(0.7);
    expect(rim, kind).toBe(0);
  }
});

test('finer crowns have more leaves, on the same heart', () => {
  const of = shapes();
  const cards = ([0, 1, 2] as const).map((fine) => {
    const d = onHeart(nearTrees(fine).oak, of.oak[0]);
    expect(bodyOf(d)).toBeGreaterThan(0);
    return d.length / 7 - bodyOf(d);
  });
  expect(cards[1]! / cards[0]!).toBeGreaterThan(3);
  expect(cards[2]! / cards[1]!).toBeGreaterThan(2);
});

test('no level has less of the woods than the one under it', () => {
  const rows = LEVEL_NAMES.map((n) => LEVEL[n]);
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1]!, rows[i]!];
    expect(b.leafy).toBeLessThan(a.leafy);
    for (const k of ['cards', 'crowns', 'grass', 'falling'] as const) expect(b[k], k).toBeGreaterThanOrEqual(a[k]);
  }
  for (const r of rows) expect(r.leaves).toBeGreaterThan(r.leafy);
});
