import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { roomHash, type MapData } from '../../src/map/model';
import { type Atlas, HOW, LANDS, PLAINS, folkOf, landAt, landNamed, landOf, saidIn } from '../core/map3d/atlas';
import { buildWorld, worldOf } from '../core/map3d/world';

let map: MapData;
let a: Atlas;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  a = worldOf(map).atlas;
});
const of = (name: string): number[] => {
  const all = [...map.names.keys()].filter((r) => map.names[r] === name);
  expect(all.length, name).toBeGreaterThan(0);
  return all;
};

/** Of the rooms that `m` has of the bundled map (`from`: which each was), how many lie in the same land; and how many in none. */
function agreement(m: MapData, from: (r: number) => number): { same: number; none: number } {
  const b = buildWorld(m).atlas;
  let [same, none] = [0, 0];
  for (let r = 0; r < m.roomCount; r++) {
    if (b.land[r] === a.land[from(r)]) same++;
    if (b.how[r] === HOW.NONE) none++;
  }
  return { same: same / m.roomCount, none: none / m.roomCount };
}

/** A map of some of the rooms, in the order given; ways to those left out are gone. `text`: name, words and area of a room. */
function part(keep: readonly number[], o: { move?: readonly [number, number]; ids?: boolean; areas?: boolean; marks?: boolean; name?: (r: number) => string; desc?: (r: number) => string } = {}): MapData {
  const n = keep.length;
  const now = new Map(keep.map((r, i) => [r, i]));
  const pick = <A extends Int32Array | Uint32Array | Uint8Array>(from: A): A => (from as Int32Array).constructor && ((from as Int32Array).slice(0, 0), Reflect.construct(from.constructor, [keep.map((r) => from[r]!)]) as A);
  const [dx, dy] = o.move ?? [0, 0];
  const x = pick(map.x).map((v) => v + dx);
  const y = pick(map.y).map((v) => v + dy);
  const names = keep.map((r) => (o.name ? o.name(r) : map.names[r]!));
  const descs = keep.map((r) => (o.desc ? o.desc(r) : map.descs[r]!));
  const textHash = Uint32Array.from(keep, (r) => (o.desc ? 0 : (map.textHash?.[r] ?? 0)));
  const serverId = o.ids === false ? new Uint32Array(n) : pick(map.serverId);
  const outStart = new Uint32Array(n * 7 + 1);
  const out: number[] = [];
  const exitFlags = new Uint16Array(n * 7);
  const doorFlags = new Uint16Array(n * 7);
  const into: number[][] = Array.from({ length: n * 7 }, () => []);
  keep.forEach((r, i) => {
    for (let d = 0; d < 7; d++) {
      const s = r * 7 + d;
      outStart[i * 7 + d] = out.length;
      exitFlags[i * 7 + d] = map.exitFlags[s]!;
      doorFlags[i * 7 + d] = map.doorFlags[s]!;
      for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) {
        const to = now.get(map.outTo[k]!);
        if (to !== undefined) out.push(to), into[to * 7 + [1, 0, 3, 2, 5, 4, 6][d]!]!.push(i);
      }
    }
  });
  outStart[n * 7] = out.length;
  const inStart = new Uint32Array(n * 7 + 1);
  into.forEach((l, s) => (inStart[s + 1] = inStart[s]! + l.length));
  const byNameDesc = new Map<number, number[]>();
  names.forEach((_, i) => {
    const h = roomHash({ names, descs, textHash }, i);
    byNameDesc.set(h, [...(byNameDesc.get(h) ?? []), i]);
  });
  const m = map.infomarks;
  const span = (v: Int32Array): [number, number] => [v.reduce((p, q) => Math.min(p, q), Infinity), v.reduce((p, q) => Math.max(p, q), -Infinity)];
  const [[minX, maxX], [minY, maxY]] = [span(x), span(y)];
  return {
    ...map, roomCount: n, x, y, z: pick(map.z), extId: pick(map.extId), serverId, terrain: pick(map.terrain), light: pick(map.light), align: pick(map.align), portable: pick(map.portable), ridable: pick(map.ridable),
    sundeath: pick(map.sundeath), mobFlags: pick(map.mobFlags), loadFlags: pick(map.loadFlags), names, descs, textHash, areas: keep.map((r) => (o.areas === false ? '' : map.areas[r]!)), contents: keep.map(() => ''), notes: keep.map(() => ''),
    exitFlags, doorFlags, doorNames: new Map(), outStart, outTo: Uint32Array.from(out), inStart, inFrom: Uint32Array.from(into.flat()),
    infomarks: o.marks === false ? { ...m, count: 0 } : { ...m, x1: m.x1.map((v) => v + dx * 100), y1: m.y1.map((v) => v + dy * 100), x2: m.x2.map((v) => v + dx * 100), y2: m.y2.map((v) => v + dy * 100) },
    byServerId: new Map([...serverId.entries()].filter(([, id]) => id).map(([i, id]) => [id, i])), byNameDesc, bounds: { ...map.bounds, minX, maxX, minY, maxY, count: n }, layers: new Map(),
  };
}
const all = (): number[] => [...map.names.keys()];
/** The same every time, and not in order. */
const shuffled = (): number[] => all().sort((p, q) => ((p * 7919) % 30089) - ((q * 7919) % 30089));

describe('the atlas', () => {
  it('knows the land of nearly every room, and says how', () => {
    const none = all().filter((r) => a.how[r] === HOW.NONE);
    expect(none.length).toBeLessThan(150);
    for (const r of none) expect(a.land[r]).toBeLessThan(PLAINS);
    for (let r = 0; r < map.roomCount; r++) {
      expect(a.blend[r]).toBeGreaterThanOrEqual(0);
      expect(a.blend[r]).toBeLessThanOrEqual(0.5);
    }
  });
  it('takes places to be where they are', () => {
    const at: [string, string][] = [
      ['Bag End', 'shire'], ['Inside Brandy Hall', 'buckland'], ['Sign of the Prancing Pony Inn', 'bree'], ['Withywindle', 'old-forest'], ['The Great Hall of Celepharn', 'weathertop'],
      ['Dum Khazdul', 'blue-mountains'], ['Valinor Street', 'havens'], ['Inside Elostirion', 'tower-hills'], ['Arnor Lane', 'fornost'], ['Hillmen House', 'ettenmoors'],
      ['Obsidian Hall', 'moria'], ['Golden Wood', 'lorien'], ['River Isen', 'isen'], ['Road to Isengard', 'isengard'], ['River Entwash', 'fangorn'], ['Dunland Plains', 'dunland'], ['The Road to Dol Guldur', 'dol-guldur'],
      ['Shadowed Crags', 'emyn-nu-fuin'], ['Mirkwood Morass', 'mirkwood'], ['The Black Throne', 'angmar'],
    ];
    for (const [name, land] of at) {
      const rooms = of(name);
      expect(rooms.filter((r) => landOf(a, r).id === land).length / rooms.length, `${name}: ${[...new Set(rooms.map((r) => landOf(a, r).id))]}`).toBeGreaterThan(0.7);
    }
  });
  it('believes MUME about its areas, but not of a road', () => {
    for (let r = 0; r < map.roomCount; r++) if (map.areas[r] === 'Tharbad') expect(landOf(a, r).id).toBe('tharbad');
    const road = all().filter((r) => map.areas[r] === 'the Old East Road');
    expect(new Set(road.map((r) => a.land[r])).size).toBeGreaterThan(3);
  });
  it('blends over a border and not in the middle of a land', () => {
    expect(all().filter((r) => a.blend[r]! > 0.2).length).toBeGreaterThan(500);
    expect(all().filter((r) => a.blend[r]! > 0).length).toBeLessThan(map.roomCount * 0.45);
  });
  it('gives the ground between the rooms the land of the nearest', () => {
    const o = worldOf(map);
    for (let c = 0; c < o.room.length; c += 97) {
      expect(a.near[c]).toBeGreaterThanOrEqual(0);
      if (o.room[c]! >= 0) expect(a.near[c]).toBe(o.room[c]);
    }
    expect(landAt(a, 0)).toBeDefined();
  });
  it("leaves an elf's house an elf's", () => {
    for (const r of of('Bag End')) expect(folkOf(a, r)).toBe('hobbits');
    for (const r of of('Dunlending Hut')) expect(folkOf(a, r)).toBe('dunlendings');
    for (const r of of('Orc Living Area')) expect(folkOf(a, r)).toBe('orcs');
    for (let r = 0; r < map.roomCount; r++) if (/\bElven\b/.test(map.names[r]!) && map.terrain[r] === 1) expect(folkOf(a, r), map.names[r]).toBe('elves');
  });
  it('a way to a place is not the place', () => {
    expect(saidIn('Road to Tharbad', true)).toBe(-1);
    expect(saidIn('Tharbad', true)).toBe(landNamed('tharbad'));
    expect(saidIn('Old Forest Road', true)).toBe(landNamed('mirkwood'));
    expect(saidIn('Livestock', true)).toBe(-1);
    // (A place seen far off says nothing; one spoken of only near it does; a line may end in it.)
    expect(saidIn('Far away you see the Misty Mountains.', false)).toBe(-1);
    expect(saidIn('The road from Michel\nDelving ends here.', false)).toBe(landNamed('shire'));
  });
  it('every land has a whole sheet', () => {
    expect(LANDS.length).toBeLessThan(64);
    expect(new Set(LANDS.map((l) => l.id)).size).toBe(LANDS.length);
    LANDS.forEach((l, i) => i >= PLAINS && expect(all().some((r) => a.land[r] === i), l.id).toBe(true));
    for (const l of LANDS) for (const v of [...l.rock, l.ruin, ...(l.light ?? [])]) expect(v >= 0 && v <= 1, l.id).toBe(true);
  });
});

describe('another map file', () => {
  it('drawn elsewhere: the same', () => {
    expect(agreement(part(all(), { move: [1234, -777] }), (r) => r).same).toBe(1);
  });
  it('with its rooms in another order: the same but where two lands are as near', () => {
    const k = shuffled();
    expect(agreement(part(k), (r) => k[r]!).same).toBeGreaterThan(0.98);
  });
  it('without areas and numbers', () => {
    expect(agreement(part(all(), { areas: false, ids: false }), (r) => r).same).toBeGreaterThan(0.93);
  });
  it('without areas, numbers and marks, its texts written otherwise: by the names alone', () => {
    const got = agreement(part(all(), { areas: false, ids: false, marks: false, desc: (r) => `${map.descs[r]} .` }), (r) => r);
    // (0.75 until the bundled map had MUME's areas nearly everywhere, ADR 0222: the names cannot know all of those borders.)
    expect(got.same).toBeGreaterThan(0.72);
  });
  it('a third of it', () => {
    // (One who has walked in the east only, and one who has gone out from the Prancing Pony.)
    const east = all().filter((r) => map.x[r]! > 380);
    expect(agreement(part(east), (r) => east[r]!).same).toBeGreaterThan(0.97);
    const walked = [...new Set(of('Sign of the Prancing Pony Inn'))];
    const met = new Set(walked);
    for (let q = 0; q < walked.length && walked.length < 10000; q++) {
      for (let k = map.outStart[walked[q]! * 7]!; k < map.outStart[walked[q]! * 7 + 6]!; k++) if (!met.has(map.outTo[k]!)) met.add(map.outTo[k]!), walked.push(map.outTo[k]!);
    }
    expect(walked.length).toBeGreaterThan(9000);
    expect(agreement(part(walked, { areas: false }), (r) => walked[r]!).same).toBeGreaterThan(0.95);
    // (Every third room and hardly a way between them: what it cannot know it says, and is right about most of the rest.)
    const third = all().filter((r) => (r * 7919) % 3 === 0);
    const got = agreement(part(third), (r) => third[r]!);
    expect(got.same / (1 - got.none)).toBeGreaterThan(0.85);
  });
  it('with nothing in it that is known: a plain land by the terrain', () => {
    const m = part(all().slice(0, 4000), { areas: false, ids: false, marks: false, name: () => 'A Room', desc: () => 'Nothing special.' });
    const b = buildWorld(m).atlas;
    for (let r = 0; r < m.roomCount; r++) {
      expect(b.how[r]).toBe(HOW.NONE);
      expect(b.land[r]).toBeLessThan(PLAINS);
    }
    expect(landOf(b, m.terrain.indexOf(4)).woods).toBe('mixed');
  });
  it('a single room', () => {
    expect(buildWorld(part([5])).atlas.near.every((r) => r === 0)).toBe(true);
  });
});
