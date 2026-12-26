import fs from 'node:fs';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG } from '../../src/map/model';
import { Screen } from '../../src/map/render/characters';
import { pxPerRoom } from '../../src/map/view';
import { dressed, secrets } from '../core/map-render/crowd';
import { EACH, KIND, VIOLET, isNamed, marksOf, waysOf } from '../core/map-render/marks';

const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), async (b: Uint8Array) => new Uint8Array(zlib.inflateSync(b)));
const hiddenAt = [...map.doorFlags.keys()].filter((s) => s % DIR_COUNT < 6 && map.doorFlags[s]! & DOOR_FLAG.HIDDEN && map.exitFlags[s]! & EXIT_FLAG.DOOR && map.exitFlags[s]! & EXIT_FLAG.EXIT);

describe('the flat map\'s own marks', () => {
  it('has a violet one for every hidden door, on any ground, and the others only on dark', () => {
    let violet = 0;
    for (const z of new Set(map.z)) {
      const d = marksOf(map, z);
      for (let i = 0; i < d.length; i += EACH) {
        const is = Math.abs(d[i + 8]! - VIOLET[1]) < 1e-6;
        if (is) violet++;
        expect(d[i + 12]! > 0).toBe(!is);
        expect(d[i + 5] === KIND.BAR || d[i + 5] === KIND.ARROW).toBe(true);
      }
    }
    expect(violet).toBeGreaterThanOrEqual(hiddenAt.length);
  });
  it('draws the line of a hidden way violet from either end, and a common one as it was', () => {
    const slot = hiddenAt.find((s) => map.doorNames.has(s) && map.outStart[s + 1]! > map.outStart[s]!)!;
    const [a, b] = [Math.floor(slot / DIR_COUNT), map.outTo[map.outStart[slot]!]!];
    const secret = secrets(map);
    expect([secret(a, b), secret(b, a)]).toEqual([2, 2]);
    // (Many have no name from either side: the shops' of Tharbad.)
    expect(hiddenAt.filter((q) => !isNamed(map, q)).length).toBeGreaterThan(500);
    const { all } = dressed(map);
    expect(all(a, b).color?.slice(0, 3)).toEqual([...VIOLET]);
    const pony = map.names.findIndex((n) => n.includes('Prancing Pony'));
    expect(all(pony, map.outTo[map.outStart[pony * DIR_COUNT]!]!).color).toBeUndefined();
  });
  it('has an arrow in the room for every way to another layer, at both its ends, whatever is not drawn of its line', () => {
    const marks = new Map<string, number>();
    for (const z of new Set(map.z)) {
      const d = waysOf(map, z);
      for (let i = 0; i < d.length; i += EACH) {
        const key = [d[i], d[i + 1], z].join();
        marks.set(key, (marks.get(key) ?? 0) + 1);
      }
    }
    const at = (r: number): string => [map.x[r], map.y[r], map.z[r]].join();
    const lost: number[] = [];
    let ways = 0;
    for (let r = 0; r < map.roomCount; r++) {
      for (let s = r * DIR_COUNT; s < (r + 1) * DIR_COUNT; s++) {
        const d = s % DIR_COUNT;
        for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) {
          const q = map.outTo[k]!;
          if (map.z[q] === map.z[r]) continue;
          ways++;
          // (By up and down the tile has its stairs: `upDown` in src/map/render/rooms.ts.)
          if (d < 4 ? !marks.has(at(r)) : !(map.exitFlags[s]! & EXIT_FLAG.EXIT)) lost.push(r);
          if (d < 4 && !marks.has(at(q)) && ![4, 5].some((e) => map.exitFlags[q * DIR_COUNT + e]! & EXIT_FLAG.EXIT)) lost.push(q);
        }
      }
    }
    expect(ways).toBeGreaterThan(500);
    expect(lost).toEqual([]);
  });
  it('draws no stub of a line that goes to another layer, but the whole of one that is pointed at', () => {
    const { all, of } = dressed(map);
    let [a, b] = [-1, -1];
    for (let r = 0; r < map.roomCount && a < 0; r++) for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[(r + 1) * DIR_COUNT]!; k++) if (map.z[map.outTo[k]!] !== map.z[r]) [a, b] = [r, map.outTo[k]!];
    expect(all(a, b).alpha).toBe(0);
    expect(of(() => ({ alpha: 1, middle: 0 }))(a, b).alpha).toBe(0);
    expect(of(() => ({ alpha: 1, middle: 0.4 }))(a, b)).toMatchObject({ alpha: 1, middle: 0.4 });
  });
});

describe('the arrow at the edge', () => {
  const view = { x: 0, y: 0, zoom: 1, layer: 0 };
  const [w, h] = [400, 300];
  const at = (deg: number, corner: number): [number, number] => {
    const s = new Screen(view, w, h, corner);
    const far = [90 * Math.cos((deg * Math.PI) / 180), 90 * Math.sin((deg * Math.PI) / 180), 0] as const;
    return s.project(s.proxy(far, 24))!;
  };
  it('keeps out of the corners, on the edge it was on, and only when asked', () => {
    for (let deg = 0; deg < 360; deg += 3) {
      const [x, y] = at(deg, 58);
      const [inX, inY] = [Math.min(x, w - x), Math.min(y, h - y)];
      expect(Math.max(inX, inY)).toBeGreaterThan(57.9);
      expect(Math.min(inX, inY)).toBeLessThan(26);
    }
    const [x, y] = at((Math.atan2(h, w) * 180) / Math.PI, 0);
    expect(Math.min(w - x, y)).toBeLessThan(30);
    expect(pxPerRoom(1, 0)).toBe(44);
  });
});
