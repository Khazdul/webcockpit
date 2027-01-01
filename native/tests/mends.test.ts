import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { DX, DY, campAt, deckAt } from '../core/map3d/land/crossing';
import { EACH, Placing } from '../core/map3d/land/dusk/place';
import { Grown } from '../core/map3d/land/grow';
import { waterNear } from '../core/map3d/land/shore';
import { whole } from '../core/map3d/slow';
import { NEXT, OUTSIDE, SIDE, inRock, isWet, worldOf } from '../core/map3d/world';

/** What an eye found wrong once, looked for on the whole of the real map. */
describe('nothing stands where it cannot', async () => {
  const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
  const o = worldOf(map);
  const grown = new Grown(o, false);
  whole(grown.grow());
  const placing = new Placing(o, grown);
  whole(placing.all());
  const over = grown.over;
  const roomAt = (x: number, y: number): number => o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0] ?? -1;
  const each = (re: RegExp, go: (x: number, y: number) => void): number => {
    let n = 0;
    for (const [key, of] of placing.out.lists) if (re.test(key)) for (const l of of.values()) for (let i = 0; i < l.n; i += EACH, n++) go(l.data[i]!, l.data[i + 1]!);
    return n;
  };

  it('no road or room on land lies under the water, nor the way between two', () => {
    const drowned: string[] = [];
    let by = 0;
    for (let r = 0; r < map.roomCount; r++) {
      if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE || isWet(map.terrain[r]!) || over(r)) continue;
      const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
      let most = waterNear(o, x, y, over);
      for (let d = 0; d < 4; d++) {
        const to = roomAt(x + DX[d]!, y + DY[d]!);
        const s = o.side[r * 4 + d]!;
        if (to < 0 || !(s & NEXT) || (s & 7) === SIDE.WALL || (isWet(map.terrain[to]!) && !over(to))) continue;
        for (const s_ of [0.25, 0.45]) most = Math.max(most, waterNear(o, x + DX[d]! * s_, y + DY[d]! * s_, over));
      }
      if (most > 0.06) by++;
      if (most > 0.4) drowned.push(`${map.names[r]} ${map.x[r]},${map.y[r]} ${most.toFixed(2)}`);
    }
    expect(by).toBeGreaterThan(150);
    expect(drowned).toEqual([]);
  });
  it('a ford does not end in the straight line of its rooms', () => {
    // (Below Nimrodel three rooms of ford lie in a row, with rock south of all of them.)
    const ends: number[] = [];
    for (let x = 385.6; x < 387.9; x += 0.1) {
      let y = -168.4;
      while (waterNear(o, x, y, over) > 0.39 && y > -170) y -= 0.02;
      if (y < -168.4) ends.push(y);
    }
    expect(ends.length).toBeGreaterThan(12);
    expect(Math.max(...ends) - Math.min(...ends)).toBeGreaterThan(0.2);
    expect(Math.min(...ends)).toBeGreaterThan(-169.4);
  });
  it('the Great Causeway is one bridge, with no gap in the middle', () => {
    const of = [273, 274, 275, 276].map((x) => grown.bridges.get(roomAt(x, -170))!);
    expect(of.map((b) => `${b.style} ${b.part}`)).toEqual(['road from', 'road mid', 'road mid', 'road to']);
    // Where two rooms meet, one deck.
    for (let i = 0; i < 3; i++) expect(deckAt(of[i]!, 0.5)).toBeCloseTo(deckAt(of[i + 1]!, -0.5), 3);
  });
  it('a pier stands in water, and no house in the river', () => {
    expect(grown.piers.size).toBeGreaterThan(15);
    const beside = (r: number): boolean => [0, 1, 2, 3].some((d) => isWet(o.kind[(map.y[r]! + DY[d]! - o.y0) * o.w + map.x[r]! + DX[d]! - o.x0]!));
    for (const r of grown.piers.keys()) expect(beside(r), map.names[r]).toBe(true);
    const wet: string[] = [];
    each(/^(home|hall|hole):/, (x, y) => void (over(roomAt(x, y)) && wet.push(`${x},${y}`)));
    expect(wet).toEqual([]);
    expect(each(/^yard:stepping/, (x, y) => expect(isWet(map.terrain[roomAt(x, y)]!)).toBe(true))).toBeGreaterThan(10);
  });
  it('no lamp and nothing else of a yard stands in the river', () => {
    const wet: string[] = [];
    expect(each(/^yard:(lamp|well|fountain|crates|cart|stall|logs|bales|bench|signpost|statue|flowers)/, (x, y) => void (!grown.dry(x, y, 0.3) && wet.push(`${x},${y}`)))).toBeGreaterThan(300);
    expect(wet).toEqual([]);
  });
  it('every mill has its sails, on a side where nothing is in their way', () => {
    const { mills } = placing.out;
    expect(mills.length / 7).toBe(each(/^home:mill/, () => {}));
    for (let i = 0; i < mills.length; i += 7) {
      const [x, y, , turn, long] = mills.slice(i, i + 7) as [number, number, number, number, number];
      const own = roomAt(x, y);
      // Their round, just before the wall.
      for (let a = 0; a < 6.28; a += 0.3) for (const r of [0.5, 1]) {
        const [u, v] = [Math.cos(a) * r * long, -0.5];
        const to = roomAt(x + Math.cos(turn) * u - Math.sin(turn) * v * 1.04, y + Math.sin(turn) * u + Math.cos(turn) * v * 1.04);
        expect(to < 0 || to === own || o.inside[to] === OUTSIDE, `${map.names[own]} ${x},${y}`).toBe(true);
      }
      // A whole turn, in depth too: no point of a sail within the gallery of any mill, its own not either.
      for (let a = 0; a < 6.28; a += 0.1) for (const [p, q] of [[1, 0], [0.96, 0.24], [0.6, 0.24], [0.6, 0]] as const) for (let j = 0; j < mills.length; j += 7) {
        const u = (Math.cos(a) * p - Math.sin(a) * q) * long;
        const [sx, sy] = [x + Math.cos(turn) * u + Math.sin(turn) * 0.49, y + Math.sin(turn) * u - Math.cos(turn) * 0.49];
        expect(Math.hypot(sx - mills[j]!, sy - mills[j + 1]!), `${x},${y} at ${mills[j]},${mills[j + 1]}`).toBeGreaterThan(0.485);
      }
      for (let j = 0; j < i; j += 7) expect(Math.hypot(mills[j]! - x, mills[j + 1]! - y) < 1.5 && mills[j + 3] === turn && mills[j + 4]! + long > 1.05).toBe(false);
    }
  });
  it('every camp has wood and stones under its fire', () => {
    let n = 0;
    for (let r = 0; r < map.roomCount; r++) if (campAt(o, r)) n++;
    expect(n).toBeGreaterThan(20);
    expect(each(/^yard:campfire/, () => {})).toBe(n);
  });
  it('the water that the map has no rooms for takes no room: each is what it was, and land beside it is seen as land', () => {
    const drowned: string[] = [];
    let by = 0;
    for (let c = 0; c < o.kind.length; c++) if (o.room[c]! >= 0 && !inRock(o.inside[o.room[c]!]!) && isWet(o.kind[c]!) !== isWet(map.terrain[o.room[c]!]!)) drowned.push(`${o.room[c]} itself`);
    for (let r = 0; r < map.roomCount; r++) {
      if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE || isWet(map.terrain[r]!) || over(r)) continue;
      const [x, y] = [map.x[r]!, map.y[r]!];
      const c = (y - o.y0) * o.w + x - o.x0;
      if (![-2, -1, 0, 1, 2].some((i) => [-2, -1, 0, 1, 2].some((j) => o.room[c + i + j * o.w] === -1 && isWet(o.kind[c + i + j * o.w]!)))) continue;
      by++;
      let dry = 0;
      for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) if (waterNear(o, x + (i + 0.5) / 10, y + (j + 0.5) / 10, over) < 0.38) dry++;
      // (Small Cove lies in water that is the map's own.)
      if (dry < (map.names[r] === 'Small Cove' ? 45 : 60)) drowned.push(`${r} ${map.names[r]} ${dry}`);
    }
    expect(by).toBeGreaterThan(150);
    expect(drowned).toEqual([]);
  });
});
