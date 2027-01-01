import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { Taken, closer } from '../core/map3d/labels';
import { EACH, STUFF, roomsOf } from '../core/map3d/land/layer';
import { aloftAt, floorAt } from '../core/map3d/land/dusk/aloft';
import { BODIES, BODY, bodyModel, isBody } from '../core/map3d/land/dusk/crags';
import { CORNER } from '../core/map3d/land/dusk/kit';
import { FAINT, faint } from '../core/map3d/land/line';
import type { Light } from '../core/map3d/light';
import { apart } from '../core/map3d/overlay';
import { type World, heightAt, worldOf } from '../core/map3d/world';

let o: World;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
});

describe('the rooms of another layer', () => {
  it('are all there, where the map has them', () => {
    let n = 0;
    for (const layer of new Set(o.map.z)) {
      if (layer === 0) continue;
      const { data, rooms } = roomsOf(o, layer);
      expect(data.length).toBe(rooms.length * EACH);
      rooms.forEach((r, i) => expect([data[i * EACH], data[i * EACH + 1], layer]).toEqual([o.map.x[r], o.map.y[r], o.map.z[r]]));
      n += rooms.length;
    }
    expect(n).toBe(o.map.z.reduce((m, z) => m + (z !== 0 ? 1 : 0), 0));
  });
  it('are water where they are water, and open to each other', () => {
    const { data, rooms } = roomsOf(o, -1);
    const at = new Map(rooms.map((r, i) => [`${o.map.x[r]},${o.map.y[r]}`, i]));
    let on = 0;
    rooms.forEach((r, i) => {
      if (o.map.terrain[r] === 8) expect(data[i * EACH + 2]).toBe(STUFF.WATER);
      const sides = data[i * EACH + 3]!;
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dy], d) => {
        if (((sides >> (d * 2)) & 3) === 2) {
          on++;
          expect(at.has(`${o.map.x[r]! + dx!},${o.map.y[r]! + dy!}`)).toBe(true);
        }
      });
    });
    expect(on).toBeGreaterThan(20);
  });
});

const named = (name: string): number => o.map.names.findIndex((n, r) => n === name && o.map.z[r]! > 0);
describe('up in a tree', () => {
  it('is a level floor over all of the ground below, one for flets with a way between them', () => {
    for (const name of ['Small Flet', 'Upon a Flet', 'A Large Flet', 'In a Tree']) {
      const r = named(name);
      for (const i of [0.1, 0.5, 0.9]) for (const j of [0.1, 0.5, 0.9]) expect(floorAt(o, r)!).toBeGreaterThan(heightAt(o, o.map.x[r]! + i, o.map.y[r]! + j) + 0.05);
    }
    expect(floorAt(o, named('A White Flet'))).toBe(floorAt(o, named('A Large Flet')));
  });
  it('is known by its name', () => {
    for (const [name, what] of [['On a White Swan', 'swan'], ['Small Flet', 'flet'], ['Top of the Hill', 'hill'], ['Woody Slope', 'hill'], ['Above a Mine Entrance', 'hill'], ['Steep, Rugged Slope', 'crag'], ['Atop the Carrock', 'crag'],
      ['Among the Boulders', 'crag'], ['Down a Waterfall', 'spout'], ['The Overgrown Cave', 'hollow'], ['Inside a Cabin', 'hut'], ['Up in the Outlook Post', 'post'], ['Crumbling Tower', 'tower'], ['Narrow, Wooden Rope-bridge', 'rope'],
      // (Over a house, and where nothing would do, it is a quiet square.)
      ['Grassy Field', null], ['Dense Bushes behind a House', null], ['Thorny Bushes', null], ['Inside a Long-Ruined Village', null]] as const) expect(aloftAt(o, named(name)), name).toBe(what);
  });
});

describe('what a room over open land stands on', () => {
  const bodies = (): number[] => Array.from({ length: o.map.roomCount }, (_, r) => r).filter((r) => isBody(aloftAt(o, r) ?? ''));
  const wide = (m: Float32Array, z0: number, z1: number): number => { let w = 0; for (let i = 0; i < m.length; i += CORNER) if (m[i + 2]! >= z0 && m[i + 2]! <= z1) w = Math.max(w, Math.hypot(m[i]!, m[i + 1]!)); return w; };
  it('is wider at its foot than above, goes to the ground, and has fewer corners from afar', () => {
    for (const what of BODIES) for (const v of [0, 1]) {
      const [a, b, c] = ([0, 1, 2] as const).map((d) => bodyModel(what, v === 0, 0, v, d).data) as [Float32Array, Float32Array, Float32Array];
      expect(a.length, what).toBeGreaterThan(b.length);
      expect(b.length, what).toBeGreaterThanOrEqual(c.length);
      for (const m of [a, b, c]) {
        expect(m.every(Number.isFinite), what).toBe(true);
        let low = 0;
        for (let i = 0; i < m.length; i += CORNER) low = Math.min(low, m[i + 2]!);
        expect(low, what).toBeLessThanOrEqual(-BODY + 1e-6);
      }
      if (what !== 'hut' && what !== 'ruined') expect(wide(a, -9, -BODY + 0.01), what).toBeGreaterThan(wide(a, -0.1, 0.02) * 1.1);
    }
  });
  it('is over all of the ground in the middle of it, and one floor for rooms side by side', () => {
    expect(bodies().length).toBeGreaterThan(20);
    for (const r of bodies()) expect(floorAt(o, r)! - heightAt(o, o.map.x[r]! + 0.5, o.map.y[r]! + 0.5), o.map.names[r]).toBeGreaterThan(0.05);
    expect(floorAt(o, named('Woody Slope'))).toBe(floorAt(o, named('Above a Mine Entrance')));
  });
  it('goes on to the room beside it without a side between', () => {
    const m = bodyModel('hill', false, 1, 0, 0).data;
    let far = 0;
    for (let i = 0; i < m.length; i += CORNER) far = Math.max(far, m[i + 1]!);
    expect(far).toBeCloseTo(0.5, 5);
  });
});

describe('what lies on top', () => {
  it('knows what is taken, over the squares too', () => {
    const t = new Taken();
    t.add(50, 50, 200, 70);
    t.round(-30, -30, 10);
    expect(t.free(190, 60, 260, 90)).toBe(false);
    expect(t.free(201, 60, 260, 90)).toBe(true);
    expect(t.free(60, 71, 190, 90)).toBe(true);
    expect(t.free(-25, -25, -10, -10)).toBe(false);
  });
  it('comes to rest, a dimmed name too', () => {
    for (const [from, want] of [[0, 0.45], [1, 0.45], [0, 1], [1, 0], [0.45, 0]] as const) {
      let a: number = from;
      for (let i = 0; i < 60; i++) a = closer(a, want, 1 / 60);
      expect(a).toBe(want);
      expect(closer(a, want, 1 / 60)).toBe(want);
    }
  });
  it('moves tokens that lie over each other, but never the player\'s, and none far', () => {
    const at = (x: number, y: number, still = false) => ({ p: { x, y, d: 10 }, still });
    const all = [at(100, 100, true), at(100, 80), at(110, 75), at(400, 400)];
    const out = apart(all, () => 40);
    expect(out[0]).toEqual(all[0]!.p);
    expect(out[3]).toEqual(all[3]!.p);
    expect(Math.hypot(out[1]!.x - 100, out[1]!.y - 100)).toBeGreaterThan(26);
    out.forEach((q, i) => expect(Math.hypot(q!.x - all[i]!.p.x, q!.y - all[i]!.p.y)).toBeLessThanOrEqual(28.01));
  });
  it('has a fainter grid where the land is dimmed, and the same in the open and in the rock', () => {
    const light = (outside: number, cave: number): Light => ({ outside, cave }) as Light;
    expect(faint(light(1, 0))).toBe(FAINT);
    expect(faint(light(0.1, 1))).toBe(FAINT);
    expect(faint(light(0.1, 0))).toBeLessThan(FAINT * 0.5);
  });
});
