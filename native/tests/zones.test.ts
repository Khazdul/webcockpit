// The scenery by zone: every land has one, a long walk changes it now and then and never back and forth, and two pictures at the most are there.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { type Dir, type MapData, exitTargets } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { LANDS, PLAINS } from '../core/map3d/atlas';
import { atlasSlowly, worldOf } from '../core/map3d/world';
import { whole } from '../core/map3d/slow';
import { MapLand } from '../core/map-land';
import { Turns } from '../core/sky2/passes/land/turns';
import { DRAWN, drawnFor } from '../core/sky2/passes/land/zones';
import { KINDS, isWood, sceneFor, seatsOf } from '../core/sky2/passes/land/zones/zone';
import { TRY_PLACES, lookFor } from '../core/place-look';
import type { PlaceKind } from '../core/place';
import { ZONE_PLACES } from '../core/zone-try';
import { type RoomLand, STAND_MS, ZoneSettle } from '../core/zone-settle';
import { HORIZON, NO_ZONE, ZONES, landByArea, zoneOf } from '../core/zones';

const ids = LANDS.map((l) => l.id);

it('has every land in one zone, or in none on purpose', () => {
  const said = [...ZONES.flatMap((z) => z.lands), ...NO_ZONE];
  expect([...said].sort()).toEqual([...ids].sort());
  expect(Object.keys(HORIZON).filter((l) => !ids.includes(l))).toEqual([]);
  expect(Object.keys(DRAWN).filter((z) => !ZONES.some((o) => o.id === z))).toEqual([]);
});

it('goes by the name of an area where no map says more; a road says nothing', () => {
  expect(landByArea('The Shire')).toBe('shire');
  expect(landByArea('the Old East Road')).toBeUndefined();
  expect(landByArea('')).toBeUndefined();
  expect(landByArea('Nowhere At All')).toBeNull();
});

it('gives each drawn kind a best place and a word for every layout, and none for a zone that is not drawn', () => {
  for (const z of Object.values(DRAWN)) {
    const lands = ZONES.find((o) => o.id === z.id)!.lands;
    for (const scene of Object.values(z.scenes)) {
      if (typeof scene === 'string') continue;
      expect(scene.best.length).toBe(scene.seats ?? 1);
      for (const l of lands) expect(seatsOf(scene, l).length).toBeGreaterThan(0);
    }
    for (const place of Object.keys(KINDS) as PlaceKind[]) for (const land of lands) for (let seat = 0; seat < 6; seat++) {
      const at = sceneFor(z, { ...lookFor(place), land, seat });
      if (at && 'scene' in at && !isWood(at.scene)) expect(at.scene.make(1000, 700, at.seat).things.length).toBeGreaterThan(5);
    }
  }
  expect(new Set(ZONE_PLACES.flatMap((z) => z.words)).size).toBe(ZONE_PLACES.flatMap((z) => z.words).length);
  expect(ZONE_PLACES.flatMap((z) => z.words).filter((w) => w in TRY_PLACES)).toEqual([]);
  expect(drawnFor('ainur')).toBeNull();
  expect(drawnFor(undefined)).toBeNull();
});

// ---- the walk
const map: MapData = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
const atlas = worldOf(map).atlas;
const id = (l: number): string | null => (l < PLAINS ? null : LANDS[l]!.id);
const at = (r: number): RoomLand => ({ land: id(atlas.land[r]!), next: id(atlas.next[r]!), blend: atlas.blend[r]!, x: map.x[r]!, y: map.y[r]! });
/** The shortest way between two rooms, by the exits. */
function way(from: number, to: number): number[] {
  const back = new Int32Array(map.roomCount).fill(-1), queue = [from];
  back[from] = from;
  for (const r of queue) {
    if (r === to) break;
    for (const dir of [0, 1, 2, 3, 4, 5] as Dir[]) for (const n of exitTargets(map, r, dir)) if (back[n] === -1) (back[n] = r), queue.push(n);
  }
  const out = [to];
  while (out.at(-1) !== from) out.push(back[out.at(-1)!]!);
  return out.reverse();
}
/** A room about the middle of a land. */
function middle(land: string): number {
  const of = [...Array(map.roomCount).keys()].filter((r) => map.z[r] === 0 && id(atlas.land[r]!) === land && atlas.blend[r]! === 0);
  const mean = (v: Int32Array): number => of.reduce((s, r) => s + v[r]!, 0) / of.length, [mx, my] = [mean(map.x), mean(map.y)];
  return of.reduce((a, b) => (Math.hypot(map.x[a]! - mx, map.y[a]! - my) <= Math.hypot(map.x[b]! - mx, map.y[b]! - my) ? a : b));
}
/** Which zones one has been in on the way, by a room each `ms`. */
function walked(rooms: readonly number[], ms = 300, z = new ZoneSettle()): { zones: (string | null)[]; long: number[]; seats: number } {
  const zones: (string | null)[] = [], long: number[] = [];
  let [seats, was] = [0, ''];
  rooms.forEach((r, i) => {
    z.room(at(r), i * ms), z.step(i * ms);
    const { land, seat } = z.now, now = zoneOf(land);
    if (!zones.length || now !== zones.at(-1)) zones.push(now), long.push(0);
    long[long.length - 1]!++;
    if (`${now} ${seat}` !== was) (was = `${now} ${seat}`), seats++;
  });
  return { zones, long, seats };
}

it('changes a few times from the Shire by Bree to Rivendell, and never there and back', () => {
  const road = [...way(middle('shire'), middle('bree')), ...way(middle('bree'), middle('rivendell'))];
  const { zones, long, seats } = walked(road);
  expect(zones[0]).toBe('shire');
  expect(zones).toContain('bree');
  expect(zones.at(-1)).toBe('rivendell');
  expect(zones.length).toBeGreaterThanOrEqual(5);
  expect(zones.length).toBeLessThanOrEqual(12);
  // (No zone for a few rooms only: it would hardly have come when it went.)
  expect(Math.min(...long)).toBeGreaterThanOrEqual(6);
  // (The same way as it is without settling.)
  const raw = road.map((r) => zoneOf(id(atlas.land[r]!))).filter((v, i, l) => i === 0 || v !== l[i - 1]);
  expect(zones.length).toBeLessThanOrEqual(raw.length);
  expect(seats).toBeLessThan(road.length / 12);
});

it('keeps its land for one who goes back and forth over a border, and its layout', () => {
  const road = way(middle('shire'), middle('bree')), z = new ZoneSettle();
  const cross = road.findIndex((r, i) => i > 0 && zoneOf(id(atlas.land[r]!)) !== zoneOf(id(atlas.land[road[i - 1]!]!)));
  const pace = Array.from({ length: 60 }, (_, i) => road[cross - 1 + (i % 2)]!);
  expect(walked([...road.slice(0, cross), ...pace], 300, z).zones).toHaveLength(1);
  const here = z.now;
  walked(pace, 300, z);
  expect(z.now).toEqual(here);
});

it('takes the land of one who stands well inside it, and of one who has leapt', () => {
  const [a, b] = [at(middle('shire')), at(middle('rivendell'))], z = new ZoneSettle();
  z.room(a, 0), z.room(b, 100);
  expect(z.now.land).toBe('rivendell');
  const y = new ZoneSettle();
  y.room(a, 0), y.room({ ...b, x: a.x + 1, y: a.y }, 100);
  expect(y.now.land).toBe('shire');
  expect(y.step(200)).toBeGreaterThan(0);
  expect(y.step(100 + STAND_MS)).toBe(0);
  expect(y.now.land).toBe('rivendell');
});

it('makes the same atlas alone as with its world, in slices, for a map nobody draws', () => {
  const own = whole(atlasSlowly({ ...map }));
  expect(own.land).toEqual(atlas.land);
  expect(own.blend).toEqual(atlas.blend);
  const said: (RoomLand | null)[] = [], due: (() => void)[] = [], fresh = { ...map };
  const l = new MapLand({ say: (v) => said.push(v), later: (f) => due.push(f) }), r = middle('bree');
  l.here(fresh, r);
  expect(said).toEqual([]);
  let n = 0;
  for (; due.length && n < 10_000; n++) due.shift()!();
  expect(n).toBeGreaterThan(5);
  expect(said).toEqual([at(r)]);
  l.here(fresh, r);
  expect(said).toHaveLength(2);
});

it('has two pictures at the most, waits for one that is not made, and turns back from where it is', () => {
  const t = new Turns(3), here = (): string[] => ['', 'a', 'b', 'c'].filter((k) => t.share(k) > 0);
  for (let i = 0; i < 30; i++) t.step('a', 0.1, () => false);
  expect(here()).toEqual(['']);
  for (let i = 0; i < 10; i++) t.step('a', 0.1, () => true);
  const k = t.share('a');
  expect(k).toBeGreaterThan(0);
  t.step('', 0.0001, () => true);
  expect(t.share('a')).toBeCloseTo(k, 2);
  let seed = 7;
  for (let i = 0; i < 3000; i++) {
    seed = (seed * 16807) % 2147483647;
    t.step(['', 'a', 'b', 'c'][seed % 40 < 4 ? seed % 4 : i % 97 < 50 ? 1 : 2]!, 0.05, () => seed % 5 > 0);
    expect(here().length).toBeLessThanOrEqual(2);
    expect(here().reduce((s, w) => s + t.share(w), 0)).toBeCloseTo(1, 6);
  }
  for (let i = 0; i < 200; i++) t.step('c', 0.05, () => true);
  expect(here()).toEqual(['c']);
});
