import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, EXIT_FLAG, type MapData } from '../../src/map/model';
import { HOW, threadsOf } from '../core/map3d/connections';
import { HALF, RANK, Roads, atRandom, meets, rankOf, roadTo, told } from '../core/map3d/land/roads';
import { SIDE, T, type World, isWet, worldOf } from '../core/map3d/world';

let map: MapData;
let o: World;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  o = worldOf(map);
});

it('a great road, a lane, a trail and a faint one are told apart', () => {
  const of = (name: string, terrain: number): number => rankOf({ names: [name], terrain: Uint8Array.of(terrain) } as unknown as MapData, 0);
  expect([of('Old East Road', T.ROAD), of('Farm Lane', T.FIELD), of('A Winding Path', T.HILLS), of('A Faint Trail', T.FOREST), of('A Narrow Trail', T.ROAD)]).toEqual([RANK.GREAT, RANK.LANE, RANK.TRAIL, RANK.FAINT, RANK.TRAIL]);
});
it('a road that one of two rooms tells of is a road for both', () => {
  let n = 0;
  for (let r = 0; r < map.roomCount; r++) for (let d = 0; d < 4; d++) {
    if (map.z[r] !== 0 || o.inside[r] || !roadTo(o, r, d)) continue;
    const to = o.room[(map.y[r]! - o.y0 + [1, -1, 0, 0][d]!) * o.w + map.x[r]! - o.x0 + [0, 0, 1, -1][d]!]!;
    if (o.inside[to] || (o.side[to * 4 + (d ^ 1)]! & 15) < 9) continue; // (no way back)
    n++;
    expect(roadTo(o, to, d ^ 1)).toBe(true);
  }
  expect(n).toBeGreaterThan(5000);
});
it('a side one gets out by and not back is no road when no road is told of', () => {
  let n = 0;
  for (let r = 0; r < map.roomCount; r++) for (let d = 0; d < 4; d++) {
    if (map.z[r] !== 0 || o.inside[r] || !told(o, r, d)) continue;
    const to = o.room[(map.y[r]! - o.y0 + [1, -1, 0, 0][d]!) * o.w + map.x[r]! - o.x0 + [0, 0, 1, -1][d]!]!;
    if (map.terrain[r] === T.ROAD && map.terrain[to] === T.ROAD) continue;
    n++;
    expect((map.exitFlags[r * DIR_COUNT + d]! | map.exitFlags[to * DIR_COUNT + (d ^ 1)]!) & EXIT_FLAG.ROAD).not.toBe(0);
  }
  expect(n).toBeGreaterThan(3000);
});
it('a road runs on through a ford, a town or a gate, and over nothing else', () => {
  let n = 0;
  for (let r = 0; r < map.roomCount; r++) for (let d = 0; d < 4; d++) {
    if (map.z[r] !== 0 || o.inside[r] || !roadTo(o, r, d) || told(o, r, d)) continue;
    const to = o.room[(map.y[r]! - o.y0 + [1, -1, 0, 0][d]!) * o.w + map.x[r]! - o.x0 + [0, 0, 1, -1][d]!] ?? -1;
    expect(o.side[r * 4 + d]! & 7).not.toBe(SIDE.WALL);
    if (to < 0) { expect(map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.ROAD).not.toBe(0); continue; }
    n++;
    expect([r, to].some((q) => isWet(map.terrain[q]!) || map.terrain[q] === T.CITY || [0, 1, 2, 3].some((e) => (o.side[q * 4 + e]! & 7) === SIDE.DOOR))).toBe(true);
    expect(roadTo(o, to, d ^ 1)).toBe(true);
  }
  expect(n).toBeGreaterThan(20);
});
it('has one curve for what is painted, what is planted and what opens: whole from room to room', () => {
  const roads = new Roads(o), ends = (c: number): [number, number][] => { const p = roads.pieces(c)!; return Array.from({ length: p.length / 6 }, (_, k) => [[p[k * 6]!, p[k * 6 + 1]!], [p[k * 6 + 2]!, p[k * 6 + 3]!]] as [number, number][]).flat(); };
  let n = 0;
  for (let r = 0; r < map.roomCount; r++) for (const d of [0, 2]) {
    if (map.z[r] !== 0 || o.inside[r] || !roadTo(o, r, d)) continue;
    const [i, j] = [map.x[r]! - o.x0, map.y[r]! - o.y0], b = (j + (d ? 0 : 1)) * o.w + i + (d ? 1 : 0);
    if (!roadTo(o, o.room[b]!, d ^ 1)) continue;
    const [x, y] = meets(i, j, d);
    for (const c of [j * o.w + i, b]) expect(Math.min(...ends(c).map(([p, q]) => Math.hypot(p - i - x, q - j - y)))).toBeLessThan(1e-4);
    expect(roads.off(o.x0 + i + x, o.y0 + j + y)).toBeLessThan(-0.05);
    n++;
  }
  expect(n).toBeGreaterThan(3000);
});
it('a thread by an exit that leads at random says so', () => {
  let [odd, all] = [0, 0];
  for (const l of threadsOf(o).laid) for (let i = 0; i < l.rooms.length / 2; i++) {
    all++;
    if (!(l.data[i * 16 + 12]! & HOW.ODD)) continue;
    odd++;
    expect([l.rooms[i * 2]!, l.rooms[i * 2 + 1]!].some((r) => [0, 1, 2, 3, 4, 5].some((d) => atRandom(map, r, d)))).toBe(true);
  }
  expect(odd).toBeGreaterThan(50);
  expect(odd).toBeLessThan(all / 4);
});
it('a great road, a cart road and a trail are told apart by their width alone', () => {
  // (At 88 px a room a trail is 14 px wide; each next one half as wide again, or nearly.)
  expect(HALF[RANK.GREAT]).toBeGreaterThan(1.35 * HALF[RANK.LANE]);
  expect(HALF[RANK.LANE]).toBeGreaterThan(1.35 * HALF[RANK.TRAIL]);
  expect(HALF[RANK.TRAIL]).toBeGreaterThan(HALF[RANK.FAINT]);
});
