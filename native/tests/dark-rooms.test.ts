// The dark rooms under the sky (core/map3d/land/dim.ts): which sides of one are dark too, and where the veil gives way to a dark land's own colours.
import { describe, expect, it } from 'vitest';
import { LIGHT } from '../../src/map/model';
import { anyDark, darkOf } from '../core/map3d/land/dim';

/** '#': dark, '.': light, ' ': no room; 'h': dark, but in a house. The first row is the northernmost. */
const world = (rows: string[]) => {
  const [w, h] = [rows[0]!.length, rows.length];
  const all = rows.toReversed().join('');
  return { x0: 0, y0: 0, w, h, room: Int32Array.from(all, (c, i) => (c === ' ' ? -1 : i)), inside: Uint8Array.from(all, (c) => (c === 'h' ? 1 : 0)), map: { light: Uint8Array.from(all, (c) => (c === '.' ? LIGHT.LIT : LIGHT.DARK)) } } as unknown as Parameters<typeof darkOf>[0] & { x0: number; y0: number };
};
const plain = (n: number, at: (x: number, y: number) => string): string[] => Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, x) => at(x, n - 1 - j)).join(''));

describe('dark rooms', () => {
  it('knows which of their sides meet another', () => {
    const { sides } = darkOf(world(['...', '##.', '#h.']));
    expect([...sides]).toEqual([1 + 1, 0, 0, 1 + 2 + 4, 1 + 8, 0, 0, 0, 0]);
  });
  it('lie under the whole veil where most rooms are light, and under none in a dark land', () => {
    const few = darkOf(world(plain(30, (x, y) => (x > 13 && x < 16 && y > 13 && y < 16 ? '#' : '.'))));
    expect(few.veil[14 * 30 + 14]).toBe(1);
    const wood = darkOf(world(plain(30, (x, y) => ((x * 7 + y * 3) % 10 ? '#' : '.'))));
    expect(wood.veil[15 * 30 + 15]).toBe(0);
  });
  it('keep the veil where only a handful of rooms are, all dark', () => {
    const { veil } = darkOf(world(plain(30, (x, y) => (x > 13 && x < 17 && y > 13 && y < 17 ? '#' : ' '))));
    expect(veil[15 * 30 + 15]).toBe(1);
  });
  it('goes over from the one to the other little by little', () => {
    const { veil } = darkOf(world(plain(40, (x) => (x < 20 ? '#' : '.'))));
    const row = Array.from({ length: 20 }, (_, x) => veil[20 * 40 + x]!);
    expect(row[5]).toBe(0);
    expect(row[19]).toBeGreaterThan(0.5);
    for (let x = 1; x < 20; x++) expect(row[x]! - row[x - 1]!).toBeLessThan(0.35), expect(row[x]!).toBeGreaterThanOrEqual(row[x - 1]!);
  });
  it('are found in the picture or not', () => {
    const o = world(plain(30, (x, y) => (x === 4 && y === 25 ? '#' : '.'))), d = darkOf(o);
    expect(anyDark(o, d, { minX: 0.5, maxX: 4.2, minY: 25.1, maxY: 40 })).toBe(true);
    expect(anyDark(o, d, { minX: 5, maxX: 29, minY: 0, maxY: 29 })).toBe(false);
    expect(anyDark(o, d, { minX: -50, maxX: -10, minY: 0, maxY: 29 })).toBe(false);
  });
});
