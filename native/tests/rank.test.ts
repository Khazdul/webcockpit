import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { ZOOM_STEP, defaultView, pxPerRoom } from '../../src/map/view';
import { Camera } from '../core/map3d/camera';
import { CHUNK, EACH, Grown, KINDS, TREES } from '../core/map3d/land/grow';
import { woodShapes } from '../core/map3d/land/woods';
import { Blocks, FAR, FULL, PLAIN, STEPS, Seen, joined, partsOf, rankAt, shareAt } from '../core/map3d/land/rank';
import { Caves, type Floor, Has, does } from '../core/map3d/land/dusk/ground';
import { Damp } from '../core/map3d/land/weather/glsl';
import { WILD, hasOf, piecesOf, wildOf } from '../core/map3d/land/bake';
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
  let g: Map<string, { data: Float32Array; start: Int32Array }>;
  beforeAll(() => {
    const grown = new Grown(o);
    whole(grown.grow());
    g = new Map(KINDS.map((k) => [k, grown.of(k)]));
  });
  it('goes by how large a room is', () => {
    expect([41, 40, 39, 6.5, 6, 1].map((px) => rankAt(STEPS.tree, px))).toEqual([FULL, FULL, PLAIN, PLAIN, FAR, FAR]);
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
  it('draws of the parts of a block that are seen just what is drawn of whole ones', () => {
    const { data, start } = g.get('oak')!, of = partsOf(o, data, start, EACH), key = (d: Float32Array, i: number): string => d.subarray(i * EACH, i * EACH + 4).join(' ');
    expect(of.data.length).toBe(data.length);
    for (const [n, yaw, share] of [[1, 0, 1], [1, 30, 0.73], [-2, 200, 1]] as const) {
      const cam = look(n, yaw), seen = blocks.seen(cam), [whole_, some] = [new Map<string, number>(), new Map<string, number>()];
      seen.each(start, STEPS.tree, share, (rank, first, m) => { for (let i = first; i < first + m; i++) whole_.set(key(data, i), rank); });
      let twice = 0;
      seen.part(of, start, STEPS.tree, share, (rank, first, m) => { for (let i = first; i < first + m; i++) twice += +some.has(key(of.data, i)), some.set(key(of.data, i), rank); });
      expect(twice).toBe(0);
      for (const [k, rank] of some) expect(whole_.get(k)).toBe(rank);
      // (What is left out has its foot outside the picture.)
      for (const k of whole_.keys()) {
        if (some.has(k)) continue;
        const [x, y] = k.split(' ').map(Number), at = cam.project(x!, y!, cam.lift * heightAt(o, x!, y!));
        expect(!at || at.x < 0 || at.y < 0 || at.x > cam.w || at.y > cam.h, k).toBe(true);
      }
      expect(some.size).toBeLessThan(0.75 * whole_.size);
    }
    expect(blocks.seen(look(-9)).parts).toBe(null);
  });
  it('joins corners and loses none', () => {
    for (const k of KINDS) for (const d of all[k]) {
      const { data, index } = joined(d, 7);
      expect(data.length).toBeLessThanOrEqual(d.length);
      for (let i = 0; i < index.length; i++) for (let q = 0; q < 7; q++) if (data[index[i]! * 7 + q] !== d[i * 7 + q]) throw new Error(`${k} ${i}`);
    }
  });
  it('has under a million triangles on the land, however far out', () => {
    const [of, start] = [all, KINDS.map((k) => g.get(k)!.start)];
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
  it('knows which pieces of the ground have no water and no rock', () => {
    const at = (l: readonly [number, number][], bit: number) => (c: number): number => (l.some(([x, y]) => c === y * 40 + x) ? bit : 0);
    const wild = wildOf(40, 30, at([[13, 20], [2, 9]], WILD.ROCK), at([[5, 0]], WILD.WATER));
    const has = (w: (typeof wild)[number], x: number, y: number): Has => hasOf(w.bits[y * w.cols + x]!);
    // (Twelve patches to a row: a block has a whole number of them. What is past the map's end is as its edge.)
    expect(wild.map((w) => [w.side, w.cols, w.bits.length])).toEqual([[4, 12, 96], [2, 24, 384], [1, 48, 1536]]);
    // (A shore reaches into the rooms beside.)
    expect([3, 4, 6, 7].map((x) => has(wild[2]!, x, 1))).toEqual([Has.BARE, Has.WATER, Has.WATER, Has.BARE]);
    expect([0, 1, 2, 10].map((x) => has(wild[0]!, x, 0))).toEqual([Has.BARE, Has.WATER, Has.BARE, Has.ALL]);
    expect([has(wild[0]!, 3, 5), has(wild[0]!, 0, 7)]).toEqual([Has.ROCK, Has.ALL]);
    expect([hasOf(WILD.ROCK | WILD.WATER), hasOf(WILD.WATER | WILD.MARSH), hasOf(WILD.MARSH | WILD.GROWN), hasOf(WILD.ODD | WILD.DEEP), hasOf(WILD.ODD | WILD.WATER), hasOf(WILD.ROCK | WILD.DEEP), hasOf(WILD.ROCK | WILD.LAND), hasOf(WILD.ROCK | WILD.GROWN), hasOf(WILD.GROWN), hasOf(WILD.GROWN | WILD.WATER)]).toEqual([Has.ALL, Has.MARSH, Has.BOG, Has.BROKEN, Has.ALL, Has.ALL, Has.ROCK, Has.CAVE, Has.NOTHING, Has.WATER]);
    // Drawn: what is one thing whole, what is not in its rooms, and no room twice or not at all.
    for (const near of [true, false]) {
      const rooms = new Set<string>();
      let n = 0;
      for (const [, pieces] of piecesOf(wild, [0, 1, 2, 24], near)) for (const { side, at: l } of pieces) for (let i = 0; i < l.length; i += 2) for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) n++, rooms.add(`${l[i]! + u},${l[i + 1]! + v}`);
      expect([n, rooms.size]).toEqual([64, 64]);
    }
    expect(piecesOf(wild, [24], true).get(Has.CAVE)).toEqual([{ side: 4, at: [] }, { side: 1, at: [2, 9] }]);
    // (A cave that is cut open is a program that knows nothing but caves: from afar, where its room is not drawn by itself, it is not that one.)
    expect([Has.CAVE, Has.ROCK].map((has) => piecesOf(wild, [24], false).get(has)?.map((l) => l.at))).toEqual([undefined, [[], [2, 8]]]);
    expect(piecesOf(wild, [2], true).get(Has.BARE)).toEqual([{ side: 4, at: [8, 0] }, { side: 1, at: [] }]);
    // (Where nothing strewn would be seen it is all one.)
    expect(piecesOf(wild, [2], true, 0).get(Has.NOTHING)).toEqual([{ side: 4, at: [8, 0] }, { side: 1, at: [] }]);
    // (A field has tufts and flowers from High on, on Medium nothing; brush has its bushes on both.)
    const [field, brush] = [WILD.FIELD, WILD.GROWN].map((bit) => wildOf(8, 8, () => 0, () => bit));
    expect([field!, brush!].map((l) => [2, 1].map((fine) => [...piecesOf(l, [0], true, fine as 1 | 2).keys()]))).toEqual([[[Has.NOTHING], [Has.BARE]], [[Has.NOTHING], [Has.NOTHING]]]);
  });
  it('takes a program of the ground only for what it can do', () => {
    const p: Floor = { has: Has.WATER, far: false, damp: Damp.ANY, fine: 2, night: true, within: false, caves: Caves.SHUT };
    expect(does(p, { ...p, has: Has.NOTHING, damp: Damp.SNOW, night: false })).toBe(true);
    for (const w of [{ has: Has.MARSH }, { has: Has.ROCK }, { damp: Damp.ICY }, { fine: 1 }, { within: true }]) expect(does(p, { ...p, ...w }), JSON.stringify(w)).toBe(false);
    expect(does({ ...p, has: Has.ALL, caves: Caves.ANY, fine: -1 }, { ...p, has: Has.ROCK, caves: Caves.CUT })).toBe(true);
    // (From near by all is told; the other way about something would be missing.)
    expect([does(p, { ...p, far: true }), does({ ...p, far: true }, p)]).toEqual([true, false]);
    expect(does({ ...p, has: Has.ROCK }, p)).toBe(false);
    expect([does({ ...p, has: Has.ROCK }, { ...p, has: Has.CAVE }), does({ ...p, has: Has.CAVE }, { ...p, has: Has.ROCK })]).toEqual([true, false]);
    expect([does({ ...p, has: Has.NOTHING }, { ...p, has: Has.BARE }), does({ ...p, has: Has.BARE }, { ...p, has: Has.NOTHING })]).toEqual([true, false]);
    expect([hasOf(WILD.WATER | WILD.FALL), does({ ...p, has: Has.FALL }, { ...p, has: Has.MARSH }), does({ ...p, has: Has.MARSH }, { ...p, has: Has.FALL })]).toEqual([Has.FALL, true, false]);
    expect([[Has.MARSH, Has.BOG], [Has.WATER, Has.BOG], [Has.BOG, Has.NOTHING], [Has.CAVE, Has.BARE]].map(([a, b]) => does({ ...p, has: a! }, { ...p, has: b! }))).toEqual([true, false, true, false]);
    // (Broken land is dry.)
    expect([Has.NOTHING, Has.WATER, Has.MARSH].map((has) => does({ ...p, has: Has.BROKEN }, { ...p, has }))).toEqual([true, false, false]);
  });
});
