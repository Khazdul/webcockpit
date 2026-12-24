import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, DOOR_FLAG } from '../../src/map/model';
import { buildConnections, buildConnectionsOf } from '../../src/map/render/connections';
import { LAB, LabStore } from '../core/lab';
import { EACH, HOW, type Threads, threadsOf } from '../core/map3d/connections';
import { NEAR_STEPS, TiesNow, roomsNear } from '../core/map3d/ties';
import { type World, worldOf } from '../core/map3d/world';

let o: World;
let t: Threads;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  t = threadsOf(o);
});
const each = (fn: (d: Float32Array, p: number, q: number) => void): void => {
  for (const { data, rooms } of t.laid) for (let i = 0; i * EACH < data.length; i++) fn(data.subarray(i * EACH, (i + 1) * EACH), rooms[i * 2]!, rooms[i * 2 + 1]!);
};
const leads = (r: number, q: number): number[] => [0, 1, 2, 3, 4, 5].filter((d) => {
  for (let k = o.map.outStart[r * DIR_COUNT + d]!; k < o.map.outStart[r * DIR_COUNT + d + 1]!; k++) if (o.map.outTo[k] === q) return true;
  return false;
});

describe('the threads', () => {
  it('are one for every way that is not to the room beside, and begin and end in their rooms', () => {
    const pairs = new Set<string>();
    const { map } = o;
    each((d, p, q) => {
      pairs.add(`${Math.min(p, q)} ${Math.max(p, q)}`);
      expect(Math.abs(d[0]! - map.x[p]! - 0.5)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(d[1]! - map.y[p]! - 0.5)).toBeLessThanOrEqual(0.5);
      expect(d[13]).toBe(map.z[p]);
      const how = d[12]!;
      expect((how & HOW.STUB) !== 0).toBe(map.z[p] !== map.z[q]);
      if (!(how & HOW.STUB)) {
        expect(Math.abs(d[4]! - map.x[q]! - 0.5)).toBeLessThanOrEqual(0.5);
        expect((how & HOW.ONE_WAY) !== 0).toBe(leads(q, p).length === 0);
      }
      if (leads(p, q).some((k) => map.doorFlags[p * DIR_COUNT + k]! & DOOR_FLAG.HIDDEN) && leads(p, q).length === 1) expect(how & HOW.HIDDEN).toBeTruthy();
    });
    const { links } = o;
    for (let i = 0; i < links.count; i++) {
      const [p, q] = [links.from[i]!, links.to[i]!];
      if (map.x[p] !== map.x[q] || map.y[p] !== map.y[q]) expect(pairs.has(`${Math.min(p, q)} ${Math.max(p, q)}`)).toBe(true);
    }
  });
  it('are fainter where there are many', () => {
    let [least, whole] = [1, 0];
    each((d) => ((least = Math.min(least, d[14]!)), (whole += d[14] === 1 ? 1 : 0)));
    expect(least).toBeLessThan(0.5);
    expect(least).toBeGreaterThan(0.15);
    expect(whole).toBeGreaterThan(2000);
  });
});

describe('which are shown', () => {
  const at = 28985; // Old Forest
  it('near: five steps by walking, less with each', () => {
    expect(NEAR_STEPS).toBeGreaterThanOrEqual(5);
    const n = roomsNear(o.map, at);
    expect(n.get(at)).toBe(1);
    const all = [...n.values()];
    for (let i = 1; i < all.length; i++) expect(all[i]!).toBeLessThanOrEqual(all[i - 1]!);
    expect(all.at(-1)).toBeGreaterThan(0.1);
    expect([...roomsNear(o.map, 26939).values()].at(-1)).toBeGreaterThan(0.4); // Bree: they are few
    expect(roomsNear(o.map, null).size).toBe(0);
  });
  it('they come and go softly, and rest when all are there', () => {
    const n = new TiesNow();
    n.mode = 'near';
    expect(n.step(o.map, at, -1, 0.05)).toBe(true);
    expect(n.share(at, 0)).toBeLessThan(0.3);
    let k = 0;
    while (n.step(o.map, at, -1, 0.05)) k++;
    expect(k).toBeLessThan(12);
    expect(n.share(at, 0)).toBe(1);
    const { turn } = n;
    expect(n.step(o.map, at, -1, 0.05)).toBe(false);
    expect(n.turn).toBe(turn);
    // The room under the mouse: whole, however far away.
    n.step(o.map, at, 5, 1, true);
    expect(n.whole(5, 9)).toBe(1);
    n.mode = 'off';
    n.step(o.map, at, 5, 1, true);
    expect(n.share(at, 5) + n.near.size + n.own.size).toBe(0);
  });
  it('each kind of map has its own, the Flat one and the board as before', () => {
    expect(LAB.map.connections).toEqual({ flat: 'all', board: 'all', parchment: 'near', land: 'near' });
    const s = new LabStore(null, () => {});
    s.update({ map: { connections: { land: 'all' } } });
    expect(s.get().map.connections).toEqual({ flat: 'all', board: 'all', parchment: 'near', land: 'all' });
  });
});

describe('on the flat map', () => {
  it('those of every room are those there always were', () => {
    const { map } = o;
    const rooms = Array.from({ length: map.roomCount }, (_, r) => r);
    const was = buildConnections(map, new Map([[0, rooms.filter((r) => map.z[r] === 0)]]))[0]!.tris;
    const is = buildConnectionsOf(map, 0, rooms, () => ({ alpha: 1, middle: 0 }));
    expect(is.length).toBe(was.length);
    expect(Math.max(...[0, 1, 2, 3, 4, 5, 6].map((k) => Math.abs(is.reduce((a, v, i) => a + (i % 7 === k ? v : 0), 0) - was.reduce((a, v, i) => a + (i % 7 === k ? v : 0), 0))))).toBeLessThan(0.01);
    const half = buildConnectionsOf(map, 0, [28985], () => ({ alpha: 0.5, middle: 0 }));
    expect(half.length).toBeGreaterThan(0);
    for (let i = 6; i < half.length; i += 7) expect(half[i]).toBeLessThanOrEqual(0.5);
    expect(buildConnectionsOf(map, 0, [28985], () => ({ alpha: 0, middle: 0 })).length).toBe(0);
  });
});
