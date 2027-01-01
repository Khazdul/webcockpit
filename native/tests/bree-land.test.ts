import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { buildIndexes } from '../../src/map/model';
import { areasOf, mapOf, placeOf } from '../core/map3d/areas';
import { DITCH, HEDGE, LAID, LEDGES, OPEN, PIECE, TROD, WATERWAY, WET, grows, inTown, laid, poured, soft } from '../core/map3d/areas/bree-ground';
import { PARTS } from '../core/map3d/areas/bree-pony';
import { BREE_ROOMS } from '../core/map3d/areas/bree-rooms';
import { MODELS, builds, instead } from '../core/map3d/areas/bree-things';
import { STAND } from '../core/map3d/areas/bree-yards';
import { namesOf } from '../core/map3d/labels';
import { whole } from '../core/map3d/slow';
import { OUTSIDE, type World, heightAt, isWet, worldOf } from '../core/map3d/world';

let o: World;
beforeAll(async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  const areas = areasOf(map);
  o = worldOf(mapOf(map, areas, areas.list.find((a) => a.place?.id === 'bree')!));
}, 60_000);
const roomAt = (x: number, y: number): number => o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0]!;
const find = (ext: number): number => o.map.extId.indexOf(ext);
const high = (ext: number): number => heightAt(o, o.map.x[find(ext)]! + 0.5, o.map.y[find(ext)]! + 0.5);
/** The rooms on the ground. */
const ground = (): number[] => Array.from({ length: o.map.roomCount }, (_, r) => r).filter((r) => o.map.z[r] === 0);

describe('the land of Bree', () => {
  it('has its hedge outside every room, whole all the way', () => {
    for (const { x, y } of HEDGE) expect(roomAt(x, y), `${x.toFixed(2)} ${y.toFixed(2)}`).toBe(-1);
    // (It opens at the west gate's arch, at the stone wall and where the arms begin: the arch, two arms, the wall.)
    let gaps = 0;
    for (let i = 1; i < HEDGE.length; i++) if (Math.hypot(HEDGE[i]!.x - HEDGE[i - 1]!.x, HEDGE[i]!.y - HEDGE[i - 1]!.y) > PIECE * 1.15) gaps++;
    expect(gaps).toBeLessThanOrEqual(3);
  });

  it('has the town within the hedge, and its dike under no room', () => {
    const out = ground().filter((r) => !inTown(o.map.x[r]! + 0.5, o.map.y[r]! + 0.5)).map((r) => o.map.extId[r]!);
    // (The roads before the gates, and the bridge.)
    expect(out.length).toBeLessThan(12);
    for (const e of out) expect(['outside', 'gate', 'highroad', 'tower', 'guard'], `${e}`).toContain(BREE_ROOMS.get(e)?.[0] ?? 'outside');
    for (const { x, y, turn } of WATERWAY) for (const s of [-WET, WET]) expect(roomAt(x - Math.sin(turn) * s, y + Math.cos(turn) * s), `${x} ${y}`).toBe(-1);
  });

  it('leads its dike into the pond by the bridge, one band all the way', () => {
    const [x, y] = DITCH.at(-1)!;
    expect(isWet(o.kind[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0]!)).toBe(true);
    WATERWAY.forEach((p, i) => {
      expect(poured(o, Math.floor(p.x), Math.floor(p.y)), `${p.x} ${p.y}`).toBe(true);
      if (i) expect(Math.hypot(p.x - WATERWAY[i - 1]!.x, p.y - WATERWAY[i - 1]!.y)).toBeLessThan(PIECE * 1.1);
    });
    expect(poured(o, 237, -96)).toBe(false);
  });

  it('is open where the East Road goes in, and nothing hangs over it', () => {
    for (const { x, y } of HEDGE) expect(x > OPEN.x - 0.4 && x < 231 && Math.abs(y - OPEN.y) < OPEN.half, `${x} ${y}`).toBe(false);
    const put: [string, number, number][] = [];
    builds(o, { add: (name, x, y) => { put.push([name, x, y]); }, spot: () => undefined });
    expect(put.filter(([, x, y]) => x > 228.8 && x < 231 && Math.abs(y - OPEN.y) < 0.4)).toEqual([]);
  });

  it('goes on between two rooms where the map has none between them', () => {
    const ends = TROD.map((l) => [l[0]!, l.at(-1)!].map(([x, y], i) => o.map.extId[roomAt(x, y + (i ? 0.12 : -0.12) * Math.sign(l.at(-1)![1] - l[0]![1]))]));
    expect(ends).toEqual([[117666, 117667], [117618, 117707], [117631, 117632]]);
    for (const l of [...TROD, ...LEDGES]) for (const { x, y } of soft(l, 0.3)) expect(roomAt(x, y), `${x} ${y}`).toBe(-1);
  });

  it('rises from the East Road to its two hills', () => {
    const road = high(117078);
    for (const top of [117674, 117728, 117711]) expect(high(top), `${top}`).toBeGreaterThan(road + 0.8);
    expect(high(117664)).toBeGreaterThan(road);
  });

  it('lets nothing grow on a room or in the hedge', () => {
    let grown = 0;
    for (let y = o.y0 + 1; y < o.y0 + o.h - 1; y++) for (let x = o.x0 + 1; x < o.x0 + o.w - 1; x++) grows(o, x, y, (_, px, py) => {
      grown++;
      expect(roomAt(px, py), `${px} ${py}`).toBe(-1);
      expect(WATERWAY.every((h) => Math.hypot(h.x - px, h.y - py) > WET), `${px} ${py}`).toBe(true);
      expect(HEDGE.every((h) => Math.hypot(h.x - px, h.y - py) > 0.2), `${px} ${py}`).toBe(true);
    });
    expect(grown).toBeGreaterThan(1000);
  });

  it('gives every street a ground of its own', () => {
    let streets = 0;
    for (const [ext, [kind]] of BREE_ROOMS) if (['highroad', 'street', 'lane', 'alley', 'square', 'gate'].includes(kind) && find(ext) >= 0 && o.map.z[find(ext)] === 0 && o.inside[find(ext)] === OUTSIDE) {
      streets++;
      expect(laid(ext) & 15, `${ext}`).toBeGreaterThan(0);
      expect(laid(ext) & 15, `${ext}`).not.toBe(LAID.LAWN);
    }
    expect(streets).toBeGreaterThan(40);
  });

  it('puts up what it has made, on rooms that are there', () => {
    const put: string[] = [];
    builds(o, { add: (name) => { put.push(name); }, spot: () => undefined });
    for (const name of put) expect(Object.keys(MODELS)).toContain(name);
    for (const one of ['mouth', 'sign']) expect(put.filter((n) => n === one), one).toHaveLength(1);
    for (const [what, room] of STAND) { expect(find(room), `${what} ${room}`).toBeGreaterThanOrEqual(0); expect(put).toContain(what); }
  });

  it('has its own gates and the Pony in place of the plain ones, and leaves the rest', () => {
    expect(instead(o, 'yard:gate', 241, -100.5)).toBe('own:bree:eastGate');
    expect(instead(o, 'yard:gate', 231, -97.5)).toBe('own:bree:westGate');
    expect(PARTS.map((p) => instead(o, 'hall:tiled', p.x, p.y))).toEqual(PARTS.map((p) => `own:bree:${p.name}`));
    expect(instead(o, 'home:hut', 233.5, -96.5)).toBe('home:hut');
  });

  it('writes the names of its parts in their own streets, and the way to them only where they are not seen', () => {
    const names = whole(namesOf(o));
    for (const [text, room] of [['Westhill', 117678], ['Oak Hill', 117710], ['Southern Bluffs', 117633]] as const) {
      const own = names.find((n) => n.text === text)!;
      expect(Math.hypot(own.x - o.map.x[find(room)]! - 0.5, own.y - o.map.y[find(room)]! - 0.5), text).toBeLessThan(2);
      for (const n of names) if (n.text === `to ${text}`) expect(n.twin, n.text).toBe(own);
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
});

describe('another map file', () => {
  it('has a plain Bree when more than a share of its rooms is unknown: no names, streets or paint where its own rooms do not lie', async () => {
    const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
    const descs = map.descs.slice();
    const extId = map.extId.slice();
    for (const r of areasOf(map).list[0]!.rooms.slice(10, 80)) [descs[r], extId[r]] = [`${descs[r]} New.`, 9_000_000 + r];
    const other = { ...map, descs, extId, byServerId: new Map(), byNameDesc: new Map(), layers: new Map() };
    buildIndexes(other);
    const areas = areasOf(other);
    const bree = mapOf(other, areas, areas.list.find((a) => a.place.id === 'bree')!);
    expect(placeOf(bree)).toMatchObject({ id: 'bree', name: 'Bree' });
    for (const k of ['titles', 'tidy', 'paint', 'builds', 'around'] as const) expect(placeOf(bree)![k], k).toBeUndefined();
    const w = worldOf(bree);
    const at = whole(namesOf(w)).find((n) => n.text === 'Westhill');
    if (at) expect([at.x, at.y]).not.toEqual([230.5, -87.35]);
  }, 60_000);
});
