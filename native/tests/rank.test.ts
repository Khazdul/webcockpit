import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { ZOOM_STEP, defaultView, pxPerRoom } from '../../src/map/view';
import { Camera } from '../core/map3d/camera';
import { CHUNK, Grown, KINDS, TREES } from '../core/map3d/land/grow';
import { woodShapes } from '../core/map3d/land/woods';
import { Blocks, FAR, FULL, PLAIN, STEPS, Seen, joined, rankAt, shareAt } from '../core/map3d/land/rank';
import { Has } from '../core/map3d/land/dusk/ground';
import { wildPatches } from '../core/map3d/land/bake';
import { shapes } from '../core/map3d/land/shapes';
import { stairLists, stairShapes } from '../core/map3d/land/stairs';
import { whole } from '../core/map3d/slow';
import { type World, heightAt, worldOf } from '../core/map3d/world';

let map: MapData;
let o: World;
let blocks: Blocks;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  o = worldOf(map);
  whole((blocks = new Blocks(o)).measure());
});
/** The usual full screen, so many notches out from the Prancing Pony. */
const look = (notches: number, yaw = 0): Camera => {
  const r = map.names.findIndex((n) => n.includes('Sign of the Prancing Pony'));
  const cam = new Camera();
  cam.setGround((x, y) => heightAt(o, x, y), o.top, 44);
  cam.resize(1728, 1080, 2);
  cam.turn(yaw, 0);
  const v = { ...defaultView(), x: map.x[r]! + 0.5, y: map.y[r]! + 0.5, zoom: ZOOM_STEP ** notches };
  cam.lift = 1 + 1.7 * (1 - Math.min(1, Math.max(0, (pxPerRoom(v.zoom, 0) - 2.6) / 8)) ** 0.7);
  cam.step(v, 0, true);
  return cam;
};

const all = { ...shapes(), ...woodShapes() };
describe('what a thing is drawn with', () => {
  it('goes by how large a room is', () => {
    expect([40, 17, 16, 6.5, 6, 1].map((px) => rankAt(STEPS.tree, px))).toEqual([FULL, FULL, PLAIN, PLAIN, FAR, FAR]);
    expect(rankAt(STEPS.small, 5)).toBe(null);
  });
  it('gives each block once, those beside each other as one', () => {
    const seen = new Seen([0, 1, 2, 4], [20, 20, 9, 9]);
    const start = new Int32Array([0, 10, 20, 20, 30, 40]);
    const got: number[][] = [];
    seen.each(start, STEPS.wall, 1, (...a) => got.push(a));
    expect(got).toEqual([[FULL, 0, 20], [PLAIN, 30, 10]]);
    got.length = 0;
    seen.each(start, STEPS.wall, 0.5, (...a) => got.push(a), PLAIN);
    expect(got).toEqual([[PLAIN, 0, 5], [PLAIN, 10, 5], [PLAIN, 30, 5]]);
  });
  it('misses no block that is in the picture', () => {
    for (const [n, yaw] of [[0, 0], [-7, 120], [-13, 300], [-16, 0]] as const) {
      const cam = look(n, yaw);
      const has = new Set(blocks.seen(cam).blocks);
      expect(has.size).toBeLessThanOrEqual(blocks.within(cam.bounds(), 1).blocks.length);
      for (let i = 0; i < 400; i++) {
        const g = cam.groundAt(((i % 20) + 0.5) * (cam.w / 20), (Math.floor(i / 20) + 0.5) * (cam.h / 20));
        const [x, y] = [Math.floor(((g?.x ?? -1e9) - o.x0) / CHUNK), Math.floor(((g?.y ?? -1e9) - o.y0) / CHUNK)];
        if (x < 0 || y < 0 || x >= blocks.cols || y >= blocks.rows) continue;
        expect(has.has(y * blocks.cols + x)).toBe(true);
      }
    }
  });
  it('joins corners and loses none', () => {
    for (const k of KINDS) for (const d of all[k]) {
      const { data, index } = joined(d, 7);
      expect(data.length).toBeLessThanOrEqual(d.length);
      for (let i = 0; i < index.length; i++) for (let q = 0; q < 7; q++) if (data[index[i]! * 7 + q] !== d[i * 7 + q]) throw new Error(`${k} ${i}`);
    }
  });
  it('has under a million triangles on the land, however far out', () => {
    const g = new Grown(o);
    whole(g.grow());
    const [of, start] = [all, KINDS.map((k) => g.of(k).start)];
    const step = { ...Object.fromEntries(TREES.map((k) => [k, 'tree'])), web: 'web', bower: 'web', log: 'log', fern: 'fern', bush: 'small', rock: 'small', boat: 'small', ferry: 'small', door: 'small' } as Record<string, keyof typeof STEPS>;
    const [ways, way] = [stairLists(o, () => 0, () => false), stairShapes()];
    const most = [0, -4, -7, -10, -13, -16, -20].map((n) => {
      const cam = look(n);
      const seen = blocks.seen(cam);
      let t = 0;
      KINDS.forEach((k, i) => seen.each(start[i]!, STEPS[step[k] ?? 'wall'], k in step && !/^(boat|ferry|door)$/.test(k) ? shareAt(cam.scale * cam.dpr) : 1, (rank, _, m) => (t += (m * of[k][rank].length) / 21)));
      for (const [k, l] of ways) seen.each(l.start, STEPS.inside, 1, (rank, _, m) => (t += (m * way[k][rank].length) / 21));
      return Math.round(t / 1000);
    });

    expect(Math.max(...most), most.join(' ')).toBeLessThan(1000);
  });
  it('knows which patches of the ground have no water and no rock', () => {
    const is = (c: number): Has => (c === 5 ? Has.WATER : c === 20 * 40 + 13 ? Has.ALL : Has.NOTHING);
    const wild = wildPatches(40, 30, is);
    // (Twelve patches to a row: a block has a whole number of them. What is past the map's end is as its edge.)
    expect(wild.length).toBe(12 * 8);
    expect([0, 1, 2, 9, 10, 5 * 12 + 3, 5 * 12 + 2, 7 * 12].map((p) => wild[p])).toEqual([Has.NOTHING, Has.WATER, Has.NOTHING, Has.NOTHING, Has.ALL, Has.ALL, Has.NOTHING, Has.ALL]);
    // (A shore reaches into the room beside.)
    expect(wildPatches(40, 30, (c) => (c === 4 ? Has.WATER : Has.NOTHING))[0]).toBe(Has.WATER);
  });
});
