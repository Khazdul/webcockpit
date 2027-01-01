// The scenery: which land a room gets, and that nothing of it is made or drawn while its switch is off.
import { afterEach, expect, it, vi } from 'vitest';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry } from '../../src/weather/protocol';
import { kindOf } from '../core/place';
import { type Look, TRY_PLACES, lookOf } from '../core/place-look';
import { forget, prepare, prepared } from '../core/sky2/gl';
import { Sky2, type SkyHost } from '../core/sky2/engine';
import { Layers } from '../core/sky2/passes';
import { BEST, Glide, bestAt, moved } from '../core/sky2/passes/land/place';
import { type Which, landsOf, solid } from '../core/sky2/passes/land/which';
import { ALL_SHOWN, NONE_SHOWN } from '../core/sky2/shows';
import { SkyState } from '../core/sky2/state';

const PLACES = ['unknown', 'open', 'road', 'forest', 'heights', 'water', 'city', 'building', 'cave'] as const;
const lands = (l: Look, out = 1): Partial<Record<Which, number>> => {
  const all = landsOf(Object.fromEntries(PLACES.map((k) => [k, k === l.kind ? 1 : 0])) as Record<(typeof PLACES)[number], number>, l, out);
  return Object.fromEntries(Object.entries(all).filter(([, k]) => k > 0));
};
const room = (name: string, environment: string, area = ''): Partial<Record<Which, number>> => lands(lookOf({ kind: kindOf(environment), environment, name, area, id: 1 }));

it('gives each room the one land it stands in', () => {
  expect(room('Market Square', 'city', 'Bree')).toEqual({ town: 1 });
  expect(room('A Filthy Street', 'city', 'Goblin-town')).toEqual({ foul: 1 });
  expect(room('The Quays', 'city', 'Grey Havens')).toEqual({ elven: 1 });
  expect(room('Bagshot Row', 'city', 'Hobbiton')).toEqual({ shire: 1 });
  expect(room('Among the Trees', 'forest', 'Chetwood')).toEqual({ wood: 1 });
  expect(room('Among Twisted Trees', 'forest', 'Southern Mirkwood')).toEqual({ mirkwood: 1 });
  expect(room('A Birch Grove', 'forest', 'the Shire')).toEqual({ lightwood: 1 });
  expect(room('The Brandywine', 'water')).toEqual({ water: 1 });
  expect(room('Under the Brandywine', 'underwater')).toEqual({ under: 1 });
  expect(room('A High Pass', 'mountains', 'Misty Mountains')).toEqual({ heights: 1 });
  expect(room('The Great East Road', 'road')).toEqual({ field: 1 });
  expect(room('An Open Field', 'field')).toEqual({ field: 1 });
  expect(room('The Prancing Pony Inn', 'indoors')).toEqual({});
});
it('has every land among the words of #weather', () => {
  const all = new Set(Object.values(TRY_PLACES).flatMap((f) => Object.keys(lands(f()))));
  expect([...all].sort()).toEqual(['elven', 'field', 'foul', 'heights', 'lightwood', 'mirkwood', 'shire', 'town', 'under', 'water', 'wood']);
});
it('has never more than one land in all, between two of them too, and none under a roof', () => {
  const some = [0, 0.3, 0.5, 0.8, 1];
  for (const kind of ['city', 'forest', 'water'] as const) for (const a of some) for (const b of some) for (const c of some) {
    const l = { kind, flame: 1, web: 0, mirk: a, shire: b, elven: c, foul: a, under: c };
    const k = Object.values(lands(l));
    expect(k.every((v) => v >= 0)).toBe(true);
    expect(k.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 6);
    if (kind !== 'water') expect(lands(l, 0)).toEqual({});
  }
});

it('keeps its land whole on the way in at a door and out of it: only the light goes, with the sky\'s', () => {
  const none = Object.fromEntries(PLACES.map((k) => [k, 0])) as Record<(typeof PLACES)[number], number>;
  const town = lookOf({ kind: 'city', environment: 'city', name: 'Market Square', area: 'Bree', id: 1 });
  for (const inside of ['building', 'cave'] as const) for (const k of [0.1, 0.5, 0.9]) {
    expect(landsOf({ ...none, city: 1 - k, [inside]: k }, town, solid(0.3)).town).toBeCloseTo(1, 6);
    expect(landsOf({ ...none, water: 1 - k, [inside]: k }, { ...town, under: 1 - k }, solid(0.3)).under).toBeCloseTo(1 - k, 6);
  }
  expect(solid(0)).toBe(0);
});

it('goes from a town straight to Mirkwood, and into the water, without another land between', () => {
  const none = Object.fromEntries(PLACES.map((k) => [k, 0])) as Record<(typeof PLACES)[number], number>;
  const look = { flame: 1, web: 0, mirk: 0, shire: 0, elven: 0, foul: 0, under: 0 };
  for (const k of [0.1, 0.4, 0.7]) {
    expect(landsOf({ ...none, city: 1 - k, forest: k }, { ...look, mirk: k }, 1)).toMatchObject({ wood: 0, mirkwood: k, town: 1 - k });
    expect(landsOf({ ...none, open: 1 - k, forest: k }, { ...look, shire: k }, 1)).toMatchObject({ wood: 0, lightwood: k });
    expect(landsOf({ ...none, open: 1 - k, water: k }, { ...look, under: k }, 1)).toMatchObject({ water: 0, under: k, field: 1 - k });
  }
});

it('has the best of each land in the free strip beside the panes, and by the right edge without any', () => {
  const at = (W: number, H: number, end: number): number => bestAt({ geom: { W, H, out: { x: 0, y: 0, w: end, h: H }, cell: { w: 9.6 } } } as unknown as SkyState);
  for (const [W, H, end] of [[1358, 858, 842], [2560, 1440, 1790]] as const) for (const [which, far] of Object.entries(BEST)) {
    const x = W - (far * H) / 1440 - moved(which as Which, W, H, at(W, H, end), end);
    expect(x).toBeGreaterThan(82 * 9.6 - 60);
    expect(x).toBeLessThan(end - 60);
  }
  expect(moved('town', 1358, 858, at(1358, 858, 1358), 1358)).toBe(0);
});
it('glides when a pane is moved: no jump whatever the pictures a second, and it comes to rest', () => {
  for (const dt of [1 / 60, 1 / 15]) {
    const g = new Glide();
    g.step(700, dt, true);
    let most = 0;
    for (let t = 0; t < 8; t += dt) {
      const was = g.now;
      g.step(500, dt, true);
      expect(g.now).toBeLessThanOrEqual(was);
      most = Math.max(most, (was - g.now) / dt);
    }
    expect(most).toBeLessThan(260);
    expect([g.now, g.fps]).toEqual([500, 0]);
  }
});

/** A card that only takes notes. */
function card() {
  const did = { sources: [] as string[], textures: 0, draws: 0 };
  const g = new Proxy({} as Record<string, unknown>, {
    // (Nor has it anybody beside it who builds.)
    get: (_, name: string) => (name === 'build' ? undefined : (...a: unknown[]) => {
      if (name === 'shaderSource') did.sources.push(String(a[1]));
      if (name === 'createTexture') did.textures++;
      if (name.startsWith('draw')) did.draws++;
      // (Its driver is always done.)
      return name === 'linking' ? false : name.startsWith('get') ? 1 : {};
    }),
  });
  vi.stubGlobal('mapGl', g);
  return did;
}
afterEach(() => (forget(), vi.unstubAllGlobals()));

it('makes nothing of it before its switch is on, and leaves it out when that is off again', () => {
  const did = card();
  const layers = new Layers();
  const ids = (shows = NONE_SHOWN): string[] => layers.of(shows).map((p) => p.id);
  const all = (): void => { while (!prepared()) prepare(() => 0, 1); };
  expect(ids()).not.toContain('ground');
  expect(ids({ weather: true, scenery: false, life: true })).not.toContain('ground');
  all();
  const before = { sources: did.sources.length, textures: did.textures };
  expect(did.sources.some((s) => s.includes('uLand'))).toBe(false);
  expect(ids(ALL_SHOWN)).toContain('ground');
  all();
  expect(did.sources.length).toBeGreaterThan(before.sources);
  expect(did.sources.some((s) => s.includes('uLand'))).toBe(true);
  // (Its pictures wait until a land is to be seen.)
  expect(did.textures).toBe(before.textures);
  const made = did.sources.length;
  expect(ids({ weather: true, scenery: false, life: true })).not.toContain('ground');
  expect(ids(ALL_SHOWN)).toContain('ground');
  expect(did.sources.length).toBe(made);
});
it('asks for no pictures where there is no land', () => {
  card();
  const ground = new Layers().of(ALL_SHOWN).find((p) => p.id === 'ground')!;
  let now = 1_800_000_000_000;
  const geom: Geometry = { W: 1700, H: 1000, dpr: 1, out: { x: 0, y: 0, w: 1200, h: 970 }, panes: [], protect: { solidTop: 970, fadeTop: 930, left: 0 }, cell: { w: 10, h: 18, size: 17, font: '17px Hack' } };
  const s = new SkyState({ ...DEFAULT_STATE, weather: ' ', clock: 'day', sunU: 0.5 }, { ...ALL_CATEGORIES }, geom, () => now);
  for (let i = 0; i < 10; i++) s.step((now += 33), 1 / 30);
  for (const k of PLACES) s.place[k] = 0;
  expect(ground.wants(s)).toBe(0);
  s.place.city = 1;
  expect(ground.wants(s)).toBeGreaterThan(0);
});

it('goes and comes by its own switch, and life by its own, while the sky stays as it is', () => {
  card();
  const pane = { id: 'p', x: 900, y: 0, w: 300, h: 700, floating: false, rims: [], border: 0, z: 0 };
  const geom = { W: 1200, H: 700, dpr: 1, out: { x: 0, y: 0, w: 900, h: 680 }, panes: [pane], protect: { solidTop: 680, fadeTop: 640, left: 0 }, cell: { w: 9, h: 18, size: 14, font: '' } } as unknown as Geometry;
  let clock = 0;
  const host = { begin: () => [{}, {}], mains: () => true, date: () => 1.8e12 + clock, error: (w: string, e: unknown) => { throw new Error(`${w} ${e}`); } } as unknown as SkyHost;
  const sky = new Sky2(host, { geom, cats: { ...ALL_CATEGORIES }, state: { ...DEFAULT_STATE, weather: ' ' }, shows: ALL_SHOWN, scale: 1 } as never, []);
  const { s } = sky;
  const see = () => { sky.step((clock += 50)); return [(sky as unknown as { veil: number }).veil, 1 - s.roof, s.lands, s.lives]; };
  for (let i = 0; i < 100; i++) see();
  for (const [scenery, life] of [[false, true], [true, true], [true, false], [false, true], [true, true]] as const) {
    sky.handle({ t: 'shows', on: { weather: true, scenery, life } } as never);
    let was = [s.lands, s.lives];
    for (let i = 0; i < 60; i++) {
      const [veil, open, ...k] = see();
      expect([veil, open]).toEqual([1, 1]);
      if (i && i < 29) k.forEach((v, j) => expect(Math.abs(v - was[j]!)).toBeLessThan(0.05));
      was = k;
    }
    expect(s.shows).toEqual({ weather: true, scenery, life });
    expect([s.lands, s.lives]).toEqual([1, 1]);
  }
});
it('goes from one wood to another as evenly as from one place to another', () => {
  const s = new SkyState({ ...DEFAULT_STATE, weather: ' ' }, { ...ALL_CATEGORIES }, { W: 1200, H: 700, dpr: 1, out: { x: 0, y: 0, w: 900, h: 680 }, panes: [], protect: { solidTop: 680, fadeTop: 640, left: 0 }, cell: { w: 9, h: 18, size: 14, font: '' } });
  s.go(TRY_PLACES.mirkwood!(), true);
  s.go(lookOf({ kind: 'forest', environment: 'forest', name: 'A Dense Wood', area: 'Eriador', id: 1 }));
  s.go(TRY_PLACES.forest!());
  let was = 1;
  for (let ms = 0; ms < 12_000; ms += 50) {
    s.step(ms, 0.05);
    const l = landsOf(s.place, s.look, 1);
    // (Never more than a third in a second.)
    expect(was - l.mirkwood).toBeLessThan(0.33 * 0.066);
    was = l.mirkwood;
  }
  expect(was).toBeLessThan(0.02);
});
