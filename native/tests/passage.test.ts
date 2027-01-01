import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, EXIT_FLAG, LOAD_FLAGS, type MapData } from '../../src/map/model';
import { areasOf, mapOf } from '../core/map3d/areas';
import { LEDGE, SIGN_EACH, UNTOLD, giveSign } from '../core/map3d/land/edge-signs';
import { EACH, type Edges, HAND, LINE, SIDES, TWO, edgesOf, endsOf, handOf, inBox, placed } from '../core/map3d/land/ink';
import { HOME } from '../core/map3d/land/homes';
import { shutIn } from '../core/map3d/land/grow';
import { MARK, PASS, type PassageKind, SIGN, deadly, kindOf, passageOf, signOf } from '../core/map3d/land/passage';
import { OUTSIDE, type World, roomOn, worldOf } from '../core/map3d/world';

/** Two rooms, the second north of the first, with these exits between them (null: none), as `passageOf` reads a map. */
function two(out: number | null, back: number | null, door = 0, elsewhere = false): MapData {
  const n = 3 * DIR_COUNT;
  const [exitFlags, doorFlags, outStart] = [new Uint16Array(n), new Uint16Array(n), new Uint32Array(n + 1)];
  const outTo: number[] = [];
  for (let s = 0; s < n; s++) {
    outStart[s] = outTo.length;
    const f = s === 0 ? out : s === DIR_COUNT + 1 ? back : null;
    if (f === null) continue;
    [exitFlags[s], doorFlags[s]] = [f | EXIT_FLAG.EXIT, f & EXIT_FLAG.DOOR ? door : 0];
    outTo.push(elsewhere ? 2 : s === 0 ? 1 : 0);
  }
  outStart[n] = outTo.length;
  return { exitFlags, doorFlags, outStart, outTo: Uint32Array.from(outTo), loadFlags: new Uint32Array(3) } as unknown as MapData;
}
/** The map of 2026: a number that changes with a new map file is looked at, and written anew. SHUT: under the sky, of them those with a door's line, and those without any. */
const [SHUT, ONE_WAY, CURRENTS, SIGNS] = [[6295, 228, 4], 530, 735, { [SIGN.NONE]: 735, [SIGN.DEATH]: 54, [SIGN.DAMAGE]: 152, [SIGN.FALL]: 10, [SIGN.RANDOM]: 363, [SIGN.CLIMB]: 1056, [SIGN.NOTE]: 198, [SIGN.GUARD]: 202 }];
const kind = (m: MapData, r = 0, d = 0, to = 1): PassageKind => kindOf(passageOf(m, r, d, to));

describe('an edge between two rooms', () => {
  it('is told from both sides, by where the exits really lead', () => {
    expect(kind(two(0, 0))).toBe('open');
    expect(kind(two(null, null))).toBe('closed');
    expect([kind(two(0, null)), kind(two(0, null), 1, 1, 0)]).toEqual(['one way out', 'one way in']);
    expect([kind(two(null, 0)), kind(two(null, 0), 1, 1, 0)]).toEqual(['one way in', 'one way out']);
    // (Both have an exit there, and neither leads to the other.)
    expect(kind(two(0, 0, 0, true))).toBe('other');
    expect(kind(two(0, null), 0, 0, -1)).toBe('other');
    expect(kind(two(null, null), 0, 0, -1)).toBe('closed');
  });
  it('has what either side says of the way', () => {
    expect(kind(two(EXIT_FLAG.CLIMB, 0))).toBe('climb');
    expect(kind(two(0, EXIT_FLAG.CLIMB))).toBe('climb');
    expect(kind(two(EXIT_FLAG.DOOR, EXIT_FLAG.DOOR))).toBe('door');
    expect(kind(two(EXIT_FLAG.DOOR, EXIT_FLAG.DOOR, 1))).toBe('hidden door');
    expect(kind(two(EXIT_FLAG.FALL, 0))).toBe('fall');
    expect(kind(two(EXIT_FLAG.NO_FLEE, 0))).toBe('no flee');
    expect(kind(two(EXIT_FLAG.RANDOM, 0))).toBe('random');
    expect(passageOf(two(EXIT_FLAG.CLIMB, null), 0, 0, 1)).toEqual({ pass: PASS.OUT, marks: MARK.CLIMB, own: MARK.CLIMB, theirs: 0 });
    // (Each side keeps its own: it hurts one way only.)
    expect(passageOf(two(EXIT_FLAG.DAMAGE, 0), 1, 1, 0)).toMatchObject({ pass: PASS.OPEN, marks: MARK.DAMAGE, own: 0, theirs: MARK.DAMAGE });
  });
});

describe('what is drawn in a room\'s half', () => {
  it('is the worst of what its own exit has, and nothing of the other\'s', () => {
    const own = (f: number): number => signOf(passageOf(two(f, 0), 0, 0, 1).own);
    expect([EXIT_FLAG.DAMAGE | EXIT_FLAG.FALL, EXIT_FLAG.FALL | EXIT_FLAG.RANDOM, EXIT_FLAG.RANDOM | EXIT_FLAG.CLIMB, EXIT_FLAG.CLIMB | EXIT_FLAG.GUARDED, EXIT_FLAG.GUARDED, EXIT_FLAG.SPECIAL, EXIT_FLAG.NO_FLEE, EXIT_FLAG.DOOR, 0].map(own))
      .toEqual([SIGN.DAMAGE, SIGN.FALL, SIGN.RANDOM, SIGN.CLIMB, SIGN.GUARD, SIGN.NOTE, SIGN.NOTE, SIGN.NONE, SIGN.NONE]);
    expect(signOf(passageOf(two(EXIT_FLAG.CLIMB, 0), 0, 0, 1).theirs)).toBe(SIGN.NONE);
  });
  it('is death where the way goes to a room that kills', () => {
    const m = two(EXIT_FLAG.DAMAGE, 0);
    (m.loadFlags as unknown as Uint32Array)[1] = 1 << LOAD_FLAGS.indexOf('deathtrap');
    expect(signOf(passageOf(m, 0, 0, 1).own)).toBe(SIGN.DEATH);
    expect(signOf(passageOf(m, 1, 1, 0).own)).toBe(SIGN.NONE);
  });
});

/** The marks of an edge, by where it begins and which way it goes. */
const keysOf = (all: Float32Array, each: number, only: (e: Float32Array) => boolean = () => true): string[] => {
  const out: string[] = [];
  for (let i = 0; i < all.length; i += each) { const e = all.subarray(i, i + each); if (only(e)) out.push(`${e[0]},${e[1]},${e[2]}`); }
  return out;
};
/** The edges between two rooms of a layer: the room south or west of it, the other, the key. */
function* pairs(o: World, layer = 0): Generator<[number, number, number, string]> {
  const { map } = o;
  for (let r = 0; r < map.roomCount; r++) if (map.z[r] === layer) for (const d of [0, 2]) {
    const [x, y] = [map.x[r]! + (d ? 1 : 0), map.y[r]! + (d ? 0 : 1)], q = roomOn(o, x, y, layer);
    if (q >= 0) yield [r, q, d, `${x},${y},${d ? 1 : 0}`];
  }
}
/** What is not drawn as the exits have it. */
function wrongs(o: World, e: Edges, layer = 0): string[] {
  const { map } = o, wrong: string[] = [];
  const lines = new Set(keysOf(e.lines, EACH)), arrows = new Map<string, number[]>(), signs = new Map<string, Map<number, number>>();
  for (let i = 0; i < e.arrows.length; i += EACH) if (e.arrows[i + 3] !== 9) { const [k] = keysOf(e.arrows.subarray(i, i + EACH), EACH); arrows.set(k!, [...(arrows.get(k!) ?? []), e.arrows[i + 4]!]); }
  for (let i = 0; i < e.signs.length; i += SIGN_EACH) { const [k] = keysOf(e.signs.subarray(i, i + SIGN_EACH), SIGN_EACH); (signs.get(k!) ?? signs.set(k!, new Map()).get(k!)!).set(e.signs[i + 4]!, e.signs[i + 3]!); }
  for (const [r, q, d, key] of pairs(o, layer)) {
    const p = passageOf(map, r, d, q), sky = !layer && (o.inside[r] === OUTSIDE || o.inside[q] === OUTSIDE);
    const one = p.pass === PASS.OUT ? 1 : p.pass === PASS.IN ? -1 : 0;
    if (((sky && p.pass === PASS.SHUT && !(p.own & p.theirs & MARK.RANDOM)) || one) && !lines.has(key)) wrong.push(`no line ${key}`);
    if (String(arrows.get(key) ?? []) !== String(one ? [one] : [])) wrong.push(`one way ${key}`);
    // (Whose half: the room south or west of it is -1.)
    for (const [side, half] of [[p.own, -1], [p.theirs, 1]] as const) if ((signs.get(key)?.get(half) ?? 0) !== signOf(side)) wrong.push(`sign ${key}`);
  }
  return wrong;
}

it('a round sign keeps to its own side of the line only where the other half has another one', () => {
  const more = (beyond: number): number => { const out: number[] = []; giveSign(out, 0, 0, 0, 1, MARK.GUARDED, false, 1, 0, 0, undefined, beyond); return out[7]!; };
  expect(signOf(MARK.GUARDED)).toBe(SIGN.GUARD);
  expect([SIGN.NONE, SIGN.GUARD, SIGN.CLIMB, SIGN.RANDOM].map(more)).toEqual([0, 0, 0, LEDGE.HIGH]);
});

describe('on the map', () => {
  let o: World;
  beforeAll(async () => void (o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))))));
  it('the two sides of an edge agree, and there are some hundreds that go one way', () => {
    const { map } = o;
    let [one, shut, wrong] = [0, 0, 0];
    for (let c = 0; c < o.room.length; c++) for (const [d, by] of [[0, o.w], [2, 1]] as const) {
      const [r, q] = [o.room[c]!, o.room[c + by] ?? -1];
      if (r < 0 || q < 0) continue;
      const [a, b] = [passageOf(map, r, d, q), passageOf(map, q, d ^ 1, r)];
      if (b.pass !== (a.pass === PASS.OUT ? PASS.IN : a.pass === PASS.IN ? PASS.OUT : a.pass)) wrong++;
      if (a.pass === PASS.SHUT) shut++;
      else if (a.pass !== PASS.OPEN) one++;
    }
    expect(wrong).toBe(0);
    expect(one).toBeGreaterThan(400);
    expect(shut).toBeGreaterThan(8000);
  });
  it('every edge is drawn as its two exits have it, on every layer', () => {
    for (const layer of [0, ...new Set([...o.map.z].filter((z) => z))]) expect(wrongs(o, edgesOf(o, layer), layer)).toEqual([]);
  });
  it('land that rooms close in has no line round it but where there is a door or a house, and land outside has', () => {
    const e = edgesOf(o), at = new Set(keysOf(e.lines, EACH));
    let [bare, lined] = [0, 0];
    for (let c = 0; c < o.room.length; c++) {
      const r = o.room[c]!;
      if (r < 0 || o.inside[r] !== OUTSIDE) continue;
      for (const [d, by] of [[0, o.w], [2, 1]] as const) {
        if ((o.room[c + by] ?? -1) >= 0 || passageOf(o.map, r, d, -1).pass !== PASS.SHUT || passageOf(o.map, r, d, -1).marks) continue;
        const has = at.has(`${o.map.x[r]! + (d === 2 ? 1 : 0)},${o.map.y[r]! + (d === 0 ? 1 : 0)},${d === 0 ? 0 : 1}`);
        if (shutIn(o, c + by) && !has) bare++;
        else if (!shutIn(o, c + by)) expect(has).toBe(true), lined++;
      }
    }
    expect(bare).toBeGreaterThan(100);
    expect(lined).toBeGreaterThan(1000);
  });
  it('there are so many of each', () => {
    const e = edgesOf(o), n = new Map<number, number>();
    let currents = 0;
    for (let i = 0; i < e.signs.length; i += SIGN_EACH) n.set(e.signs[i + 3]!, (n.get(e.signs[i + 3]!) ?? 0) + 1), (currents += e.signs[i + 7]! & 1);
    const shut = [...pairs(o)].filter(([r, q, d]) => o.inside[r] === OUTSIDE && o.inside[q] === OUTSIDE && passageOf(o.map, r, d, q).pass === PASS.SHUT);
    const lines = new Set(keysOf(e.lines, EACH, (l) => Math.floor(l[3]!) === LINE.SHUT));
    // (Without a line only where both ways lead anywhere, which is not shut; a door has a line of its own.)
    const bare = shut.filter(([, , , k]) => !lines.has(k)), doors = new Set(keysOf(e.lines, EACH, (l) => Math.floor(l[3]!) !== LINE.SHUT));
    const anywhere = bare.filter(([, , , k]) => !doors.has(k));
    expect(anywhere.every(([r, q, d]) => { const p = passageOf(o.map, r, d, q); return p.own & p.theirs & MARK.RANDOM; })).toBe(true);
    expect([shut.length, bare.length - anywhere.length, anywhere.length]).toEqual(SHUT);
    expect(Object.fromEntries([...n].sort((a, b) => a[0] - b[0]))).toEqual(SIGNS);
    expect(currents).toBe(CURRENTS);
    expect(keysOf(e.arrows, EACH, (a) => a[3] !== 9).length).toBe(ONE_WAY);
  });
  it('who has been in one of two rooms alone is told what its own exit has, and nothing of the other side', () => {
    const e = edgesOf(o), at = new Map(keysOf(e.lines, EACH).map((k, i) => [k, i] as const).filter(([, i]) => e.lines[i * EACH + 3] !== LINE.WALL));
    const wrong: string[] = [];
    let secret = 0;
    for (const [r, q, d, key] of pairs(o)) {
      const i = at.get(key);
      if (i === undefined) continue;
      expect(e.sides[i]! >= TWO).toBe(true);
      const p = passageOf(o.map, r, d, q), told = [e.sides[i]! % SIDES, Math.floor((e.sides[i]! % TWO) / SIDES)];
      for (const [k, own, out] of [[0, p.own, p.pass === PASS.OPEN || p.pass === PASS.OUT], [1, p.theirs, p.pass === PASS.OPEN || p.pass === PASS.IN]] as const) {
        if ((told[k] === LINE.HIDDEN) !== !!(own & MARK.HIDDEN) || (told[k] === LINE.DOOR) !== ((own & (MARK.HIDDEN | MARK.DOOR)) === MARK.DOOR)) wrong.push(`a door ${key}`);
        if (out && told[k] === LINE.SHUT) wrong.push(`shut ${key}`);
        if (Math.floor(e.lines[i * EACH + 3]!) === LINE.HIDDEN && !(own & MARK.HIDDEN)) secret++;
      }
    }
    expect(wrong).toEqual([]);
    expect(secret).toBeGreaterThan(100);
    // (Where there is no other room there is no other side.)
    expect([...e.sides].filter((v) => v && v < TWO)).toEqual([]);
  });
  it('a way that kills has the place of the room that does, and what else is said while nobody has seen it', () => {
    const e = edgesOf(o);
    let n = 0;
    for (let i = 0; i < e.signs.length; i += SIGN_EACH) {
      if (e.signs[i + 3] !== SIGN.DEATH) { expect(e.signs[i + 7]).toBeLessThan(UNTOLD); continue; }
      n++;
      const [x, y, more] = [e.signs[i + 8]!, e.signs[i + 9]!, e.signs[i + 7]!];
      expect(Math.floor(more / UNTOLD)).not.toBe(SIGN.DEATH);
      if (x < 9e5) expect(deadly(o.map, roomOn(o, Math.floor(x), Math.floor(y), 0))).toBe(true);
    }
    expect(n).toBe(SIGNS[SIGN.DEATH]);
    expect(e.goals.length).toBe((e.arrows.length / EACH) * 2);
  });
  it('all lines of a corner lean alike, and none where a house or a wall stands', () => {
    const { lines } = edgesOf(o), hand = handOf(o, lines), leans = new Map<string, number>(), stiff = new Set<string>(), wrong: string[] = [];
    for (let i = 0; i < hand.length; i++) for (const e of [0, 1]) {
      const [x, y, north] = [lines[i * EACH]!, lines[i * EACH + 1]!, lines[i * EACH + 2]!], c = `${x + (e && !north ? 1 : 0)},${y + (e && north ? 1 : 0)}`, k = (hand[i]! >> e) & HAND.LEANS;
      if ((leans.get(c) ?? k) !== k) wrong.push(c);
      leans.set(c, k);
      if (lines[i * EACH + 7]) stiff.add(c);
    }
    expect(wrong).toEqual([]);
    expect([...stiff].filter((c) => leans.get(c))).toEqual([]);
  });
  it('the places with maps of their own have theirs right too, where their rooms now lie', () => {
    const areas = areasOf(o.map);
    for (const a of [null, ...areas.list]) { const w = worldOf(mapOf(o.map, areas, a)); expect(wrongs(w, edgesOf(w))).toEqual([]); }
  });
  it('no line lies on another where they meet', () => {
    const e = edgesOf(o), ends = endsOf(o, e);
    // (A cave's cut wall lies on its own plan, and what is within a house is not always seen: they are no lines that meet.)
    const isLine = (i: number): boolean => e.lines[i * EACH + 3]! < LINE.WALL && e.lines[i * EACH + 7] !== HOME.WITHIN;
    const keys = keysOf(e.lines, EACH), on = new Set(keys.filter((_, i) => isLine(i)));
    const wrong: string[] = [];
    keys.forEach((key, i) => {
      if (!isLine(i)) return;
      const [x, y, north] = key.split(',').map(Number) as [number, number, number], end = ends.subarray(i * 3, i * 3 + 3);
      for (const [k, cx, cy] of [[0, x, y], [1, x + 1 - north, y + north]] as const) {
        const [across, along] = [on.has(`${cx},${cy},${1 - north}`) || on.has(`${cx - north},${cy - 1 + north},${1 - north}`), k ? on.has(`${cx},${cy},${north}`) : on.has(`${cx - 1 + north},${cy - north},${north}`)];
        if (end[k] !== (north ? (across ? -1 : 0) : across && !along ? 1 : 0)) wrong.push(key);
      }
    });
    expect(wrong).toEqual([]);
  });
});

describe('what of the edges is drawn', () => {
  const o = { x0: -5, y0: 3, w: 37, h: 21 }, l: number[] = [];
  for (let x = -5; x <= 32; x++) for (let y = 3; y <= 24; y += 2) l.push(x, y, x * 100 + y);
  it('all that is in the picture, and little that is not', () => {
    const all = placed(o, l, 3);
    expect(all.data).toHaveLength(l.length);
    for (const b of [{ minX: 4.2, minY: 6, maxX: 11.9, maxY: 9.5 }, { minX: -50, minY: -50, maxX: -4, maxY: 90 }, { minX: 30, minY: 20, maxX: 99, maxY: 99 }]) {
      const got: number[][] = [];
      for (const [first, n] of inBox(o, all, b)) for (let i = first; i < first + n; i++) got.push([...all.data.subarray(i * 3, i * 3 + 3)]);
      const has = new Set(got.map(([, , id]) => id));
      expect(has.size).toBe(got.length);
      for (let i = 0; i < l.length; i += 3) {
        const [x, y, id] = l.slice(i, i + 3) as [number, number, number];
        if (x >= b.minX - 1 && x <= b.maxX && y >= b.minY - 1 && y <= b.maxY) expect(has.has(id)).toBe(true);
        if (x < b.minX - 9 || x > b.maxX + 9 || y < b.minY - 9 || y > b.maxY + 9) expect(has.has(id)).toBe(false);
      }
    }
    expect(inBox(o, all, { minX: 90, minY: 5, maxX: 95, maxY: 6 })).toEqual([]);
  });
});
