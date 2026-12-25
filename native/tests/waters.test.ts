import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { ROCKS, coverOf } from '../core/map3d/land/bake';
import { fallsOf, flowOf, footOf } from '../core/map3d/land/flow';
import { whole } from '../core/map3d/slow';
import { inRock, isWet, worldOf } from '../core/map3d/world';

describe('how water goes', async () => {
  const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
  const o = worldOf(map);
  const { data, deep } = whole(flowOf(o));
  const cell = (name: string): number => { const r = map.names.findIndex((n, i) => n === name && map.z[i] === 0); return ((map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0) * 4; };
  const pace = (c: number): number => Math.hypot(data[c]! - 128, data[c + 1]! - 128) / 127;

  it('a river runs, also one of which the map says no way', () => {
    for (const n of ['River Lhun', 'The Mitheithel', 'The Anduin', 'Withywindle']) { expect(pace(cell(n)), n).toBeGreaterThan(0.2); expect(data[cell(n) + 3], n).toBe(0); }
  });
  it('a lake stands, and Mirrormere is a mirror', () => {
    expect(data[cell('Mirrormere') + 3]).toBe(255);
    for (const n of ['Beautiful Lake', 'Midgewater Marshes']) expect(data[cell(n) + 3], n).toBeGreaterThan(110);
  });
  it('rapids are white, and calm water beside them less so', () => {
    const c = cell('Rapids in the River Bruinen');
    expect(data[c + 2]).toBeGreaterThan(200);
    expect(data[c + 6]).toBeLessThan(130);
  });
  it('is deeper the farther from the shore', () => {
    for (let c = 0; c < deep.length; c++) if (!isWet(o.kind[c]!)) { if (deep[c]) throw new Error(`deep on land at ${c}`); }
    expect(deep.reduce((a, b) => Math.max(a, b), 0)).toBeGreaterThan(80);
  });
  it('falls where the map says, once each, and always beside water', () => {
    const all = fallsOf(o);
    expect(all.length).toBeGreaterThan(20);
    expect(new Set(all.map((f) => `${f.x},${f.y}`)).size).toBe(all.length);
    expect(all.some((f) => f.high)).toBe(true);
  });
  it('a fall ends in water, on the side it falls to, and says so to the ground', () => {
    const all = fallsOf(o);
    for (const f of all) for (const [c, bits] of footOf(o, f)) {
      const [x, y] = [o.x0 + (c % o.w) + 0.5, o.y0 + Math.floor(c / o.w) + 0.5];
      expect(isWet(o.kind[c]!)).toBe(true);
      expect([(y - f.y) * 2, (f.y - y) * 2, (x - f.x) * 2, (f.x - x) * 2][f.way]).toBe(1);
      expect(bits).toBe(4 + f.way + (f.high ? 8 : 0));
    }
    for (const f of all) if (!f.high) expect(footOf(o, f).length).toBe(1 + f.wide[0] + f.wide[1]);
  });
  it('water in the rock is water, also where earth lies over it', () => {
    const rooms = Array.from({ length: map.roomCount }, (_, r) => r).filter((r) => map.z[r] === 0 && inRock(o.inside[r]!) && isWet(map.terrain[r]!));
    expect(rooms.length).toBeGreaterThan(300);
    expect(rooms.filter((r) => coverOf(o, r) === 5).length).toBeGreaterThan(50);
    expect(rooms.filter((r) => !(ROCKS as readonly number[]).includes(coverOf(o, r)))).toEqual([]);
  });
});
