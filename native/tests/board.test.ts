import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { whole } from '../core/map3d/slow';
import { type Level, CORD, END, MADE, PARTS, PART_NAMES, buildLevel, cordsOf, linesOf, topsOf } from '../core/map3d/board-parts';
import { namesOf } from '../core/map3d/labels';
import { type World, SIDE, T, worldOf } from '../core/map3d/world';

let map: MapData;
let o: World;
let tops: Float32Array;
let ground: Level;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  o = worldOf(map);
  tops = topsOf(o);
  ground = level(0);
});
const level = (z: number): Level => {
  const g = buildLevel(o, z, tops);
  for (;;) {
    const n = g.next();
    if (n.done) return n.value;
  }
};

describe('the board', () => {
  it('has a piece for every room, once, in the chunk it lies in', () => {
    for (const z of [0, -1, 1]) {
      const l = z ? level(z) : ground;
      const { data, starts } = l.parts.piece;
      const seen = new Set<string>();
      l.chunks.forEach(({ box }, i) => {
        for (let k = starts[i]!; k < starts[i + 1]!; k++) {
          const [x, y] = [data[k * PARTS.piece]!, data[k * PARTS.piece + 1]!];
          expect(x >= box[0] && x < box[2] && y >= box[1] && y < box[3]).toBe(true);
          seen.add(`${x},${y}`);
        }
      });
      const rooms = new Set([...map.z.keys()].filter((r) => map.z[r] === z).map((r) => `${map.x[r]},${map.y[r]}`));
      expect(seen).toEqual(rooms);
    }
  });
  it('cuts every part into whole ones, all of them numbers', () => {
    for (const p of PART_NAMES) {
      const { data, starts } = ground.parts[p];
      expect(starts.length).toBe(ground.chunks.length + 1);
      expect(data.length).toBe(starts.at(-1)! * PARTS[p]);
      expect(data.every(Number.isFinite)).toBe(true);
    }
  });
  it('has a door in the wall for every door of the map, and tells a hidden one apart', () => {
    const made = (m: number): number => ground.parts.beam.data.filter((v, i) => i % PARTS.beam === 3 && v === m).length;
    const sides = (s: number): number => o.side.filter((v, i) => (v & 7) === s && map.z[i >> 2] === 0).length;
    expect(made(MADE.DOOR)).toBe(sides(SIDE.DOOR));
    expect(made(MADE.HIDDEN)).toBe(sides(SIDE.HIDDEN));
    expect(made(MADE.HIDDEN)).toBeGreaterThan(50);
    expect(made(MADE.POST)).toBe(2 * made(MADE.DOOR));
  });
  it('is low enough to look over: mountains above the plain, water sunk', () => {
    const mean = (t: number): number => {
      const all = [...map.z.keys()].filter((r) => map.z[r] === 0 && map.terrain[r] === t);
      return all.reduce((n, r) => n + tops[r]!, 0) / all.length;
    };
    expect(mean(T.MOUNTAINS)).toBeGreaterThan(mean(T.FIELD) + 0.05);
    expect(mean(T.WATER)).toBeLessThan(mean(T.FIELD));
    expect(Math.max(...tops)).toBeLessThan(2);
  });
  it('ties the rooms that lie apart, and no two that touch', () => {
    const c = cordsOf(o, 0, (r) => tops[r]!);
    expect(c.cords.length).toBe((c.rooms.length / 2) * CORD);
    expect(c.ends.length % END).toBe(0);
    expect(c.rooms.length).toBeGreaterThan(1000);
    for (let i = 0; i < c.rooms.length; i += 2) expect(map.z[c.rooms[i]!] === 0 || map.z[c.rooms[i + 1]!] === 0).toBe(true);
    expect(linesOf(map, 0, () => 0).cords.length % CORD).toBe(0);
  });
});

describe('the names', () => {
  it('are of the layer they are on, and say how a door is locked', () => {
    const names = whole(namesOf(o));
    expect(names.some((n) => n.floor === 0 && n.hand === 'town')).toBe(true);
    expect(names.filter((n) => n.hand === 'door' || n.hand === 'hidden').length).toBe([...map.doorNames.keys()].filter((s) => s % 7 < 6).length);
    expect(names.some((n) => n.floor !== 0)).toBe(true);
    expect(names.some((n) => / \[L.*\]$/.test(n.text))).toBe(true);
  });
});
