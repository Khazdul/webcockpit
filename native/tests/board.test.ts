import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { whole } from '../core/map3d/slow';
import { type Level, CORD, END, MADE, FLOOR, PARTS, PART_NAMES, buildLevel, cellsOf, cordsOf, floorOf, linesOf, signsAt, topsOf } from '../core/map3d/board-parts';
import { UNNAMED, known, namesOf } from '../core/map3d/labels';
import { type World, SIDE, T, roomOn, worldOf } from '../core/map3d/world';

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
    // (Also one that only the room beyond it knows of.)
    const beyond = (i: number): number => {
      const q = roomOn(o, map.x[i >> 2]! + [0, 0, 1, -1][i & 3]!, map.y[i >> 2]! + [1, -1, 0, 0][i & 3]!, 0);
      return q < 0 ? -1 : o.side[q * 4 + ((i & 3) ^ 1)]! & 7;
    };
    const sides = (s: number): number => o.side.filter((v, i) => map.z[i >> 2] === 0 && ((v & 7) === s || ((v & 7) === SIDE.WALL && beyond(i) === s))).length;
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
  it('has the other layers in it: pits below the land, blocks that stand over it, and tells them from the land', () => {
    for (const [r, z] of [...map.z.entries()].filter(([, z]) => z !== 0)) {
      const under = map.z.findIndex((q, k) => q === 0 && map.x[k] === map.x[r] && map.y[k] === map.y[r]);
      if (z < 0) expect(tops[r]!).toBeLessThan(0.05);
      else if (under >= 0) expect(tops[r]!).toBeGreaterThan(tops[under]! + 0.25);
    }
    const [land, below] = [cellsOf(o, 0, tops), cellsOf(o, -1, tops)];
    const own = (c: Uint8Array): number => c.reduce((n, v, i) => n + (i % 4 === 2 && v ? 1 : 0), 0);
    expect(own(land)).toBe(0);
    expect(own(below)).toBe(map.z.reduce((n, z) => n + (z === -1 ? 1 : 0), 0));
  });
  it('keeps its signs inside their rooms, off the stairs and shafts and off each other', () => {
    const off = ([x, y]: number[], [x0, y0, x1, y1]: number[]): number => Math.hypot(Math.max(x0! - x!, 0, x! - x1!), Math.max(y0! - y!, 0, y! - y1!));
    for (const up of [false, true]) for (const down of [false, true]) for (const n of [1, 2, 3]) {
      const all = signsAt(up, down, n);
      expect(all.length).toBe(n);
      for (const [k, [u, v, half, x, y]] of all.entries()) {
        expect(Math.min(x - half, y - half, 1 - x - half, 1 - y - half) - Math.hypot(u, v)).toBeGreaterThan(0.02);
        if (up) expect(off([x, y], [0.55, 0.58, 0.89, 0.92])).toBeGreaterThan(half - 0.005);
        if (down) expect(off([x, y], [0.1, 0.09, 0.44, 0.43])).toBeGreaterThan(half - 0.005);
        for (const [a, b, , cx, cy] of all.slice(0, k)) expect(Math.hypot(x + u - cx - a, y + v - cy - b)).toBeGreaterThan(half * 2 - 1e-6);
      }
    }
  });
  it('shows a hidden door on both sides of its wall, whoever knows of it', () => {
    const { data } = ground.parts.beam;
    const has = new Set<string>();
    for (let i = 0; i < data.length; i += PARTS.beam) if (data[i + 3] === MADE.HIDDEN) has.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    const at = new Map([...map.z.keys()].filter((r) => map.z[r] === 0).map((r) => [`${map.x[r]},${map.y[r]}`, r]));
    let [one, plain] = [0, 0];
    for (const [key, r] of at) for (let d = 0; d < 4; d++) {
      if ((o.side[r * 4 + d]! & 7) !== SIDE.HIDDEN) continue;
      const [x, y] = key.split(',').map(Number) as [number, number];
      const [bx, by] = [x + [0, 0, 1, -1][d]!, y + [1, -1, 0, 0][d]!];
      const q = at.get(`${bx},${by}`);
      if (q === undefined || (o.side[q * 4 + (d ^ 1)]! & 7) !== SIDE.WALL) continue;
      one++;
      if (!has.has(`${bx},${by},${d ^ 1}`)) plain++;
    }
    expect(one).toBeGreaterThan(100);
    expect(plain).toBe(0);
  });
  it('has an inlay for all that a room is marked with, up to three, each inside the room', () => {
    const { data } = ground.parts.inlay;
    const [n, rooms] = [PARTS.inlay, new Map<string, number>()];
    for (let i = 0; i < data.length; i += n) {
      const [x, y, , , kind, u, v, half, cx, cy] = data.subarray(i, i + n);
      expect(Math.hypot(u!, v!) + half!).toBeLessThan(0.5);
      for (const [c, d] of [[cx!, u!], [cy!, v!]] as const) {
        expect(c + d - half!).toBeGreaterThan(-0.02);
        expect(c + d + half!).toBeLessThan(1.02);
      }
      if (kind! >= 0) rooms.set(`${x},${y}`, (rooms.get(`${x},${y}`) ?? 0) + 1);
    }
    const marked = [...map.z.keys()].filter((r) => map.z[r] === 0 && (map.mobFlags[r] || map.loadFlags[r]));
    expect(rooms.size).toBe(marked.length);
    expect(Math.max(...rooms.values())).toBe(3);
    const floors = marked.map((r) => floorOf(map, r));
    expect(floors.filter((f) => f === FLOOR.WARM).length).toBeGreaterThan(20);
    expect(floors.filter((f) => f === FLOOR.DEATH).length).toBeGreaterThan(20);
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
    // Every door has its name, and none has it twice side by side.
    const doors = names.filter((n) => !n.both && !(n.joint && n.joint.both![1] === n && n.text.replace(/ \[.*/, '') === n.joint.both![0].text.replace(/ \[.*/, '')) && (n.hand === 'door' || n.hand === 'hidden') && n.text !== UNNAMED);
    const named = [...map.doorNames].filter(([s]) => s % 7 < 6);
    expect(new Set(doors.map((n) => n.text.replace(/ \[.*\]$/, ''))).size).toBe(new Set(named.map(([, t]) => t)).size);
    expect(doors.length).toBeGreaterThan(named.length * 0.8);
    for (const a of doors.slice(0, 400)) expect(doors.filter((b) => b !== a && b.floor === a.floor && b.text === a.text && Math.hypot(a.x - b.x, a.y - b.y) < 1.1)).toEqual([]);
    expect(names.some((n) => n.floor !== 0)).toBe(true);
    expect(names.some((n) => / \[L.*\]$/.test(n.text))).toBe(true);
  });
  it('of a door tell what the side says that somebody has been on, and both only to who knows both', () => {
    const joints = whole(namesOf(o)).filter((n) => n.both);
    expect(joints.length).toBeGreaterThan(50);
    let apart = 0;
    for (const j of joints) {
      const [a, b] = j.both!, fog = { at: (x: number, y: number): number => (a.rooms!.some((v, i) => i % 2 === 0 && v === x && a.rooms![i + 1] === y) ? 1 : 0) };
      // (Two doors of one room are known at once.)
      const shared = known(b, fog);
      apart += shared ? 0 : 1;
      expect([known(a, fog), known(j, fog), known(j, null)]).toEqual([true, shared, true]);
    }
    expect(apart).toBeGreaterThan(50);
  });
});
