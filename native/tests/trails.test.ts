import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { ACT, actOf, offTrail, trailsOf } from '../core/map3d/parchment/ways';
import { NEXT, SIDE, T, type World, worldOf } from '../core/map3d/world';

let o: World;
beforeAll(async () => {
  const map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))), async (b: Uint8Array) => new Uint8Array(inflateSync(b)));
  o = worldOf(map);
}, 60000);

describe('trails', () => {
  it('are where the exits say that a road goes on over other ground', () => {
    const t = trailsOf(o);
    expect(t.filter((w) => w > 0).length).toBeGreaterThan(2000);
    expect(t[o.map.x.findIndex((_, r) => /Redhorn/i.test(o.map.names[r]!) && t[r]! > 0)]).toBeGreaterThan(0);
    for (let r = 0; r < t.length; r++) if (t[r]) expect(o.map.terrain[r]).not.toBe(T.ROAD);
  });
  it('go on in the room beside, and never through a wall', () => {
    const t = trailsOf(o);
    for (let r = 0; r < t.length; r++) for (let d = 0; d < 4; d++) {
      if (!(t[r]! >> d & 1)) continue;
      const s = o.side[r * 4 + d]!;
      expect(s & 7).not.toBe(SIDE.WALL);
      if (!(s & NEXT)) continue;
      const to = o.map.outTo[o.map.outStart[r * 7 + d]!]!;
      if (o.map.terrain[to] !== T.ROAD && (o.side[to * 4 + (d ^ 1)]! & 7) !== SIDE.WALL) expect(t[to]! >> (d ^ 1) & 1).toBe(1);
    }
  });
  it('stand beside what an exit does: thorns, falls, climbs and the current', () => {
    const n = new Map<number, number>();
    for (let r = 0; r < o.map.roomCount; r++) for (let d = 0; d < 4; d++) {
      const a = actOf(o, r, d);
      for (const k of [a & 7, a & ACT.CURRENT]) if (k) n.set(k, (n.get(k) ?? 0) + 1);
    }
    for (const k of Object.values(ACT)) expect(n.get(k)).toBeGreaterThan(5);
  });
  it('tell how far a place is from them', () => {
    expect(offTrail(0, 0.5, 0.5)).toBe(9);
    expect(offTrail(4, 0.9, 0.5)).toBeCloseTo(0);
    expect(offTrail(4, 0.1, 0.5)).toBeCloseTo(0.4);
    expect(offTrail(3, 0.8, 0.9)).toBeCloseTo(0.3);
  });
});
