import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { areasOf, mapOf } from '../core/map3d/areas';
import { Grown } from '../core/map3d/land/grow';
import { HOME, type Homes, homeEdge } from '../core/map3d/land/homes';
import { EACH, LINE, edgesOf } from '../core/map3d/land/ink';
import { MARK, PASS, passageOf } from '../core/map3d/land/passage';
import { whole as slowWhole } from '../core/map3d/slow';
import { BUILDING, OUTSIDE, type World, roomOn, worldOf } from '../core/map3d/world';

/** The whole map as the app has it: the land, and each place that has a map of its own. */
let all: { name: string; o: World; homes: Homes }[];
let whole: World;
beforeAll(async () => {
  whole = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  const areas = areasOf(whole.map);
  all = [null, ...areas.list].map((a) => {
    const o = worldOf(mapOf(whole.map, areas, a)), grown = new Grown(o);
    slowWhole(grown.grow());
    return { name: a ? a.place.name : 'the land', o, homes: { home: (r) => grown.home(r), group: grown.group, bare: new Set() } };
  });
}, 60_000);

/** Its borders on the ground with a house on one side at least: the room south or west, the other (-1: none), the way, where. */
function* borders(o: World, h: Homes): Generator<[number, number, number, string]> {
  const { map } = o;
  for (let r = 0; r < map.roomCount; r++) if (map.z[r] === 0) for (const d of [0, 1, 2, 3]) {
    const to = roomOn(o, map.x[r]! + [0, 0, 1, -1][d]!, map.y[r]! + [1, -1, 0, 0][d]!, 0);
    if ((to >= 0 && d % 2) || !(h.home(r) || (to >= 0 && h.home(to)))) continue;
    yield [r, to, d, `${map.x[r]! + (d === 2 ? 1 : 0)},${map.y[r]! + (d === 0 ? 1 : 0)},${d < 2 ? 0 : 1}`];
  }
}
const linesOf = (o: World, h: Homes): Map<string, [what: number, home: number]> => {
  const { lines } = edgesOf(o, 0, h), out = new Map<string, [number, number]>();
  for (let i = 0; i < lines.length; i += EACH) if (Math.floor(lines[i + 3]!) !== LINE.WALL) out.set(`${lines[i]},${lines[i + 1]},${lines[i + 2]}`, [Math.floor(lines[i + 3]!), lines[i + 7]!]);
  return out;
};

describe('the borders of houses, over the whole map', () => {
  it('each that is closed has its line, each door its bar, and each open way in its sill', () => {
    const n = { shut: 0, door: 0, sill: 0, beside: 0 }, wrong: string[] = [];
    for (const { name, o, homes } of all) {
      const lines = linesOf(o, homes);
      for (const [r, to, d, key] of borders(o, homes)) {
        const p = passageOf(o.map, r, d, to), [what, home] = lines.get(key) ?? [0, 0];
        if (p.own & p.theirs & MARK.RANDOM || (to < 0 && p.marks & MARK.AWAY)) continue;
        const wanted = p.marks & MARK.HIDDEN ? LINE.HIDDEN : p.marks & MARK.DOOR ? LINE.DOOR : p.pass !== PASS.OPEN ? LINE.SHUT
          : to >= 0 && homes.home(r) !== homes.home(to) && (o.inside[r] === OUTSIDE || o.inside[to] === OUTSIDE) ? LINE.STEP : 0;
        if (what !== wanted) wrong.push(`${name} ${key}: ${what} for ${wanted}`);
        if (what && home !== homeEdge(homes, r, to)) wrong.push(`${name} ${key}: another's`);
        if (what === LINE.SHUT) n.shut++, (n.beside += to >= 0 && homes.home(r) && homes.home(to) && home === HOME.OUTER ? 1 : 0);
        else if (what === LINE.STEP) n.sill++;
        else if (what) n.door++;
      }
    }
    expect(wrong).toEqual([]);
    expect(n.beside).toBeGreaterThan(400);
    expect(n.shut).toBeGreaterThan(4000);
    expect(n.door).toBeGreaterThan(700);
    expect(n.sill).toBeGreaterThan(250);
  });
  it('houses hang together only where one can walk from the one into the other', () => {
    const wrong: string[] = [];
    for (const { name, o, homes } of all) {
      const joined = new Map<number, Set<number>>();
      for (const [r, to, d] of borders(o, homes)) if (to >= 0 && homeEdge(homes, r, to) === HOME.WITHIN && passageOf(o.map, r, d, to).pass !== PASS.SHUT) for (const [a, b] of [[r, to], [to, r]] as const) (joined.get(a) ?? joined.set(a, new Set()).get(a)!).add(b);
      const seen = new Map<number, number>();
      for (let r = 0; r < o.map.roomCount; r++) {
        if (o.map.z[r] !== 0 || !homes.home(r) || seen.has(r)) continue;
        const from = [r];
        for (const q of from) { seen.set(q, r); for (const t of joined.get(q) ?? []) if (!seen.has(t)) seen.set(t, r), from.push(t); }
      }
      const first = new Map<number, number>();
      for (const [r, s] of seen) { const g = homes.group[r]!; if ((first.get(g) ?? s) !== s) wrong.push(`${name}: ${o.map.names[r]} (${r})`); else first.set(g, s); }
    }
    expect(wrong).toEqual([]);
  });
  it('in Bree the bakery and the retreat beside it are two houses with a line between them', () => {
    const said = (r: number, o: World): string => o.map.names[r]!.toLowerCase();
    const found = all.flatMap(({ name, o, homes }) => [...borders(o, homes)].filter(([r, to]) => to >= 0 && [said(r, o), said(to, o)].sort().join() === "brightly lit bakery,ranger's retreat").map(([, , , key]) => [name, ...linesOf(o, homes).get(key)!]));
    expect(found).toEqual([['Bree', LINE.SHUT, HOME.OUTER]]);
  });
});

describe('a city', () => {
  const at = (name: string, x: number, y: number): number => { const { map } = whole; for (let r = 0; r < map.roomCount; r++) if (!map.z[r] && map.x[r] === x && map.y[r] === y) { expect(map.names[r]).toBe(name); return r; } throw new Error(name); };
  it('has houses where somebody lives or sells, and streets between them', () => {
    for (const a of [['Small Bakery', 221, -6], ['Post Office', 220, -6], ['The Weapon Shop', 229, -184], ['Seagull Inn', 37, -87], ['The Stables', 27, -83]] as const) expect(whole.inside[at(...a)], a[0]).toBe(BUILDING);
    for (const a of [['Narrow Pier', 47, -94], ['Overgrown Garden', 213, -2], ['A Graceful Bridge', 424, -144], ['Arnor Park', 226, 6]] as const) expect(whole.inside[at(...a)], a[0]).toBe(OUTSIDE);
    const { map } = whole;
    for (let r = 0; r < map.roomCount; r++) if (/\b(street|lane|alley|square)$/i.test(map.names[r]!) && map.terrain[r] === 2 && !map.z[r]) expect(whole.inside[r], map.names[r]).not.toBe(BUILDING);
  });
});

it('a house\'s back against land without rooms is no wall of rock, a hobbit\'s hole\'s neither', () => {
  for (const { o, homes } of all) {
    const { lines } = edgesOf(o, homes);
    for (let i = 0; i < lines.length; i += EACH) {
      if (lines[i + 3] !== LINE.WALL) continue;
      const [x, y, n] = [lines[i]!, lines[i + 1]!, lines[i + 2]!], sides = [n ? roomOn(o, x - 1, y, 0) : roomOn(o, x, y - 1, 0), roomOn(o, x, y, 0)].filter((r) => r >= 0);
      expect(sides.some((r) => !homes.home(r))).toBe(true);
    }
  }
});
