import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { areasOf, mapOf } from '../core/map3d/areas';
import { MODELS, furnish, instead, skin } from '../core/map3d/areas/rivendell-things';
import { CORNER } from '../core/map3d/land/dusk/kit';
import { CASCADES, RILL, RILLS, SIGHT, aloft, grows, offRill, poured, vineyard } from '../core/map3d/areas/rivendell-ground';
import { type World, heightAt, worldOf } from '../core/map3d/world';

let o: World;
beforeAll(async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  const areas = areasOf(map);
  o = worldOf(mapOf(map, areas, areas.list.find((a) => a.place?.id === 'rivendell')!));
}, 60_000);
const cells = function* (): Generator<[x: number, y: number, room: number]> {
  for (let j = 1; j < o.h - 1; j++) for (let i = 1; i < o.w - 1; i++) yield [o.x0 + i, o.y0 + j, o.room[j * o.w + i]!];
};

/** The points of a thing's model, on the floor. */
const make = (name: string): (readonly [number, number])[] => {
  const { data } = MODELS[name]!(0);
  return Array.from({ length: data.length / CORNER }, (_, i) => [data[i * CORNER]!, data[i * CORNER + 1]!] as const);
};

describe('the land of Rivendell', () => {
  it('is a valley: the moor lies over every room, all the way round', () => {
    const rooms = [...cells()].filter(([, , r]) => r >= 0).map(([x, y]) => heightAt(o, x + 0.5, y + 0.5)).sort((a, b) => a - b);
    // (All but the way in from the moor.)
    const high = rooms[Math.floor(rooms.length * 0.95)]!;
    expect(high).toBeLessThan(3);
    const [cx, cy] = [385, -12];
    let over = 0;
    for (let k = 0; k < 24; k++) {
      const [dx, dy] = [Math.cos((k / 24) * 2 * Math.PI), Math.sin((k / 24) * 2 * Math.PI)];
      let top = 0;
      for (let s = 4; s < 36; s += 0.5) top = Math.max(top, heightAt(o, cx + dx * s, cy + dy * s));
      if (top > high + 2) over++;
    }
    // (The river goes out somewhere.)
    expect(over).toBeGreaterThanOrEqual(21);
  });

  it('lets nothing grow where one walks, nor in the vineyards', () => {
    let grown = 0;
    for (const [x, y, r] of cells()) grows(o, x, y, (_, px, py) => {
      grown++;
      expect(vineyard(x, y)).toBe(0);
      expect(r).toBe(-1);
      expect(o.room[(Math.floor(py) - o.y0) * o.w + Math.floor(px) - o.x0]).toBe(-1);
    });
    expect(grown).toBeGreaterThan(3000);
  });

  it('hides no room behind the hill or a tree, from whichever side one looks', () => {
    const rooms = [...cells()].filter(([, , r]) => r >= 0);
    /** So much of the nearest room (rooms, from its edge) is hidden by what stands at x, y so high. */
    const hides = (x: number, y: number, top: number): readonly [much: number, x: number, y: number] => {
      let most: readonly [number, number, number] = [0, 0, 0];
      for (const [a, b] of rooms) {
        const off = Math.hypot(Math.max(a - x, 0, x - a - 1), Math.max(b - y, 0, y - b - 1));
        if (off > 9) continue;
        const [ex, ey] = [Math.min(a + 1, Math.max(a, x)), Math.min(b + 1, Math.max(b, y))];
        const much = (top - heightAt(o, ex, ey)) / SIGHT.tree - off;
        if (much > most[0]) most = [much, a, b];
      }
      return most;
    };
    const bad: string[] = [];
    for (const [x, y, r] of cells()) {
      if (r >= 0 || o.dist[(y - o.y0) * o.w + x - o.x0]! > 9) continue;
      const [land, a, b] = hides(x + 0.5, y + 0.5, heightAt(o, x + 0.5, y + 0.5));
      if (land > 0.4) bad.push(`land ${x},${y} over ${a},${b}: ${land.toFixed(2)}`);
      grows(o, x, y, (kind, px, py, _t, _a, _b, high) => {
        const [tree, c, d] = hides(px, py, heightAt(o, px, py) + high * 0.9);
        if (tree > 0.26) bad.push(`${kind} ${px.toFixed(1)},${py.toFixed(1)} over ${c},${d}: ${tree.toFixed(2)}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('has a rill that runs downhill, through no room, with nothing growing in it', () => {
    const at = (x: number, y: number): number => o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0]!;
    let last = Infinity, wet = 0;
    for (let i = 1; i < RILL.length; i++) for (let k = 0; k < 10; k++) {
      const [[a, b], [c, d]] = [RILL[i - 1]!, RILL[i]!], [x, y] = [a + ((c - a) * k) / 10, b + ((d - b) * k) / 10];
      expect(at(x, y), `${x},${y}`).toBe(-1);
      const z = heightAt(o, x, y);
      expect(z, `${x},${y}`).toBeLessThan(last + 0.25);
      last = Math.min(last, z);
      if (poured(o, Math.floor(x), Math.floor(y))) wet++;
    }
    expect(wet).toBeGreaterThan(120);
    for (const { x, y } of CASCADES) expect(offRill(x, y)).toBeLessThan(RILLS);
    for (const [x, y, r] of cells()) if (r < 0 && offRill(x + 0.5, y + 0.5) < 1.2) grows(o, x, y, (kind, px, py) => expect(kind === 'rock' || offRill(px, py) > RILLS).toBe(true));
  });

  it('has its vineyards on ground without rooms', () => {
    for (const [x, y, r] of cells()) if (vineyard(x, y)) expect(r, `${x} ${y}`).toBe(-1);
  });

  it('keeps the crown under and round the platforms, never over them', () => {
    const deck = Math.max(...[...cells()].filter(([x, y, r]) => r >= 0 && aloft(x, y)).map(([x, y]) => heightAt(o, x + 0.5, y + 0.5)));
    for (const [x, y] of cells()) {
      if (![-1, 0, 1].some((j) => [-1, 0, 1].some((i) => aloft(x + i, y + j) && o.room[(y + j - o.y0) * o.w + x + i - o.x0]! >= 0))) continue;
      grows(o, x, y, (kind, px, py, _t, _a, _b, high) => { if (kind === 'oak') expect(heightAt(o, px, py) + high * 0.86).toBeLessThan(deck + 0.45); });
    }
  });

  it('makes each of its things, plainer from afar', () => {
    for (const [name, make] of Object.entries(MODELS)) {
      const [a, b, c] = ([0, 1, 2] as const).map((d) => make(d).data.length);
      expect(c, name).toBeGreaterThan(0);
      expect(b, name).toBeLessThanOrEqual(a!);
      expect(c, name).toBeLessThanOrEqual(b!);
    }
  });

  it('has no case, table, pillar nor carpet\'s end before a way out', () => {
    const stood = new Set<string>();
    for (const [x, y, r] of cells()) {
      if (r < 0) continue;
      furnish(o, { add: (name, px, py, turn) => {
        stood.add(name);
        // Its corners on the floor, as it is turned.
        const at = make(name).map(([a, b]) => [px + a * Math.cos(turn) - b * Math.sin(turn) - x - 0.5, py + a * Math.sin(turn) + b * Math.cos(turn) - y - 0.5] as const);
        const [us, vs] = [at.map((p) => p[0]), at.map((p) => p[1])];
        const [x0, x1, y0, y1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
        const of = `${name} in ${o.map.extId[r]}`;
        for (const [d, [a0, a1, b0, b1]] of ([[-0.16, 0.16, 0, 0.5], [-0.16, 0.16, -0.5, 0], [0, 0.5, -0.16, 0.16], [-0.5, 0, -0.16, 0.16]] as const).entries()) {
          const open = (o.side[r * 4 + d]! & 7) !== 0;
          if (/^runner/.test(name)) {
            // (It lies along x: through a way out, or it ends before a wall.)
            if (d > 1) expect(d === 2 ? x1 > 0.49 : x0 < -0.49, of).toBe(open);
          } else if (open) expect(x1 > a0 && x0 < a1 && y1 > b0 && y0 < b1, `${of}, ${'NSEW'[d]}`).toBe(false);
        }
      } }, r);
    }
    for (const name of ['runner', 'runnerEnd', 'table', 'tableShort', 'shelves', 'stack', 'pillar']) expect(stood).toContain(name);
  });

  it('has the houses of Elves only: no thatch, no boards, no bronze', () => {
    for (const key of ['home:cottage', 'home:hut:2', 'home:thatched', 'home:hive', 'home:pavilion', 'hall:straw:end', 'porchOn:boards']) for (let x = 372; x < 402; x += 3) {
      const now = instead(o, key, x + 0.5, -15.5);
      expect(now, key).toMatch(/^home:(elven|pavilion)|:leafed/);
      for (const had of [3, 14, 17]) expect([6, 7, 18], key).toContain(skin(o, key, /pavilion/.test(key) ? 17 : had, x + 0.5, -15.5));
    }
    expect(instead(o, 'stack:straw', 390, -3)).toBe('');
    // (A door that is hidden stays so.)
    expect(skin(o, 'home:hut', 14 + 32, 384.5, -15.5)).toBeGreaterThanOrEqual(32);
    expect(skin(o, 'yard:bench', 3, 384.5, -15.5)).toBe(3);
  });
});
