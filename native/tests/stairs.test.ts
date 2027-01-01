import { groundless } from '../core/map3d/land/rift';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, EXIT_FLAG } from '../../src/map/model';
import { SEEN, markSeen } from '../core/map3d/stair-signs';
import { DOWNS, type Stairs, UPS, onStairs, stairsOf } from '../core/map3d/stairs';
import { dryBy, stairLists, stairShapes, rocky } from '../core/map3d/land/stairs';
import { signsOf } from '../core/map3d/parchment/signs';
import { WAYS_AT } from '../core/map3d/parchment/pen';
import { OUTSIDE, type World, inRock, isWet, worldOf } from '../core/map3d/world';

let o: World;
let s: Stairs;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  s = stairsOf(o);
});

describe('the ways up and down', () => {
  it('are told for every room that has one', () => {
    let n = 0;
    for (let r = 0; r < o.map.roomCount; r++) {
      for (const down of [0, 1] as const) {
        const has = (o.map.exitFlags[r * DIR_COUNT + 4 + down]! & EXIT_FLAG.EXIT) !== 0;
        if (has) n++;
        expect(!!s.at(r, down)).toBe(has);
      }
    }
    expect(s.all.length).toBe(n);
    expect(n).toBeGreaterThan(4000);
  });
  it('never look alike, and stand each in its corner', () => {
    for (const w of s.all) {
      if (w.what && !(w.what in (w.up ? UPS : DOWNS))) throw new Error(`${w.room} ${w.what}`);
      expect(w.up ? w.x > 0.7 : w.x < 0.3).toBe(true);
    }
  });
  it('go by the place', () => {
    const of = (name: RegExp, up: boolean) => s.all.filter((w) => w.up === up && name.test(o.map.names[w.room]!)).map((w) => w.what);
    expect(of(/^Under the Great Mallorn$/, true)).toContain('tree');
    expect(of(/^In the Branches of the Great Mallorn$/, false)).toContain('hatch');
    for (const w of s.all) {
      if (w.what === 'mouth') expect(o.inside[w.room]).toBe(OUTSIDE);
      if (w.what === 'pit') expect(inRock(o.inside[w.room]!)).toBe(true);
    }
  });
  it('keep their corners free, and only those', () => {
    const w = s.all.find((k) => k.up && k.what && !s.at(k.room, 1))!;
    expect(onStairs(s, w.room, w.x, w.y)).toBe(true);
    expect(onStairs(s, w.room, 1 - w.x, w.y)).toBe(false);
    expect(onStairs(s, w.room, 0.5, 0.5)).toBe(false);
  });
  it('stand in the land block by block, all of them', () => {
    let n = 0;
    for (const { data, start } of stairLists(o, () => 0, () => false).values()) expect(start.at(-1)! * 8).toBe(data.length), (n += data.length / 8);
    expect(n).toBe(s.all.filter((w) => w.what && o.map.z[w.room] === 0 && !groundless(o, w.room)).length);
    for (const shapes of Object.values(stairShapes())) for (const [i, most] of [400, 90, 30].entries()) expect(shapes[i]!.length / 21).toBeLessThanOrEqual(most);
  });
  it('are of rock in the mountains only, and still say whether they go down', () => {
    const ups = s.all.filter((w) => w.what && o.map.z[w.room] === 0 && !groundless(o, w.room));
    let [rock, down] = [0, 0];
    for (const { data } of stairLists(o, () => 0, () => false).values()) for (let i = 7; i < data.length; i += 8) (rock += data[i]! >> 1 & 1), (down += data[i]! & 1);
    expect(rock).toBe(ups.filter((w) => rocky(o, w.room)).length);
    expect(rock).toBeGreaterThan(200);
    expect(down).toBe(ups.filter((w) => !w.up).length);
  });
  it('in the water take their colour from dry ground, or from none', () => {
    const wet = s.all.filter((w) => w.what && o.map.z[w.room] === 0 && isWet(o.map.terrain[w.room]!) && !inRock(o.inside[w.room]!));
    expect(wet.length).toBeGreaterThan(20);
    let some = 0;
    for (const w of wet) {
      const by = dryBy(o, w.room) - 1;
      const [x, y] = [o.map.x[w.room]! - o.x0, o.map.y[w.room]! - o.y0];
      if (by >= 0) some++, expect(isWet(o.kind[(y + Math.floor(by / 7) - 3) * o.w + x + (by % 7) - 3]!)).toBe(false);
      else for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        const c = (y + j) * o.w + x + i;
        expect(isWet(o.kind[c]!) || o.room[c]! >= 0, o.map.names[w.room]).toBe(true);
      }
    }
    expect(some).toBeGreaterThan(wet.length / 2);
  });
  it('have a mark until the stairs themselves are seen, and always where they are covered', () => {
    expect([10, 40, SEEN, 200].map((px) => markSeen(px, false))).toEqual([0, 1, 1, 0]);
    expect(markSeen(200, true)).toBe(1);
  });
  it('are drawn on the parchment too', () => {
    const it_ = signsOf(o, 0, new Uint8Array(o.w * o.h));
    let r = it_.next();
    while (!r.done) r = it_.next();
    let n = 0;
    for (let i = 2; i < r.value.length; i += 6) if (r.value[i]! >= WAYS_AT) n++;
    expect(n).toBe(s.all.filter((w) => o.map.z[w.room] === 0).length);
  });
});
