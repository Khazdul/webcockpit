// Rooms in the rock whose terrain is that of open land: the scenery has a cave there (core/map3d/under-rock.ts), from the map's word to the sky's.
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import { type MapData, TERRAIN } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { SettingsStore } from '../../src/settings/store';
import type { Cockpit } from '../core/cockpit';
import { MapLand } from '../core/map-land';
import { areasOf } from '../core/map3d/areas';
import { whole } from '../core/map3d/slow';
import { underRock } from '../core/map3d/under-rock';
import { worldOf } from '../core/map3d/world';
import { PlaceWatch } from '../core/place';
import { inRock, lookFor } from '../core/place-look';
import type { ToSky } from '../core/sky';
import { Weather } from '../core/weather';
import type { RoomLand } from '../core/zone-settle';

const map: MapData = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
const rock = whole(underRock(map, worldOf(map).inside));
const by = (id: number): number => map.extId.indexOf(id);
const roofed = (r: number): boolean => ['indoors', 'tunnel', 'cavern', 'underwater'].includes(TERRAIN[map.terrain[r]!]!);

it('has all of Moria in the rock but its gate, its ledge and its peak', () => {
  const moria = areasOf(map).list.find((a) => a.place.id === 'moria')!;
  const open = moria.rooms.filter((r) => !roofed(r) && !rock[r]).map((r) => map.names[r]);
  expect(open.sort()).toEqual(['On a High Ledge', 'The Great Gates', 'Upon the Peak of Zirakzigil']);
  expect(moria.rooms.filter((r) => rock[r]).length).toBeGreaterThan(190);
});
it('has underground waters and halls elsewhere, and neither streets, ledges, meadows nor woods', () => {
  // A river under Bree, Goblin-town's lake, the catacombs, a hall of the Mirdain.
  for (const id of [117975, 9354, 11648, 13348]) expect([id, rock[by(id)]]).toEqual([id, 1]);
  // Angmar's streets, an elven valley that a tunnel leads to, a meadow, a ledge, a wood full of webs.
  for (const id of [102805, 102796, 1506, 16259, 96200, 106512]) expect([id, rock[by(id)]]).toEqual([id, 0]);
  let many = 0;
  for (let r = 0; r < map.roomCount; r++) if (rock[r]) many++, expect(roofed(r)).toBe(false);
  expect(many).toBeGreaterThan(300);
  expect(many).toBeLessThan(500);
});

it('has the caves, burrows and tunnels that say so themselves, whatever their terrain, and not what lies before one or is only like one', () => {
  // The frozen cave with its crack and the lair behind it; a burrow of beasts; Haudh-en-Morgwaith with its middle; a water cave; Mirkwood's webbed tunnels and the spiders' larder.
  for (const id of [8671, 8672, 8673, 8674, 8675, 7388, 20658, 12929, 12930, 12931, 9214, 100980, 103385, 106922, 122287, 111354]) expect([id, rock[by(id)]]).toEqual([id, 1]);
  // An entrance, a forest and a trail at a cavern, outside a lair, a mouth; a bower like a cave; tunnels of brambles, brush, branches and willows; the edge of a crack; webs and nests among trees; the mound itself.
  for (const id of [112053, 112068, 8437, 119834, 115161, 115163, 107265, 103124, 109437, 115124, 13777, 20983, 12715, 18471, 21512, 107065, 107089, 112320, 106301, 12926]) expect([id, rock[by(id)]]).toEqual([id, 0]);
});

it('makes a cave of what is open, and leaves a house, the deep water and the unknown', () => {
  expect(inRock(lookFor('road', { flame: 1 }))).toEqual(lookFor('cave', { flame: 1 }));
  expect(inRock(lookFor('city', { elven: 1 })).kind).toBe('cave');
  for (const l of [lookFor('building'), lookFor('unknown'), lookFor('water', { under: 1 })]) expect(inRock(l)).toBe(l);
});

it("is told by the map's thread, and the sky gets a cave for a road and a lake in Moria, with no land in between", () => {
  vi.useFakeTimers();
  try {
    const said: (RoomLand | null)[] = [], due: (() => void)[] = [];
    const land = new MapLand({ say: (v) => said.push(v), later: (f) => due.push(f) });
    const told = (r: number): RoomLand => {
      land.here(map, r);
      while (due.length) due.shift()!();
      return said.at(-1)!;
    };
    const moria = areasOf(map).list.find((a) => a.place.id === 'moria')!.rooms;
    const of = (t: string): number[] => moria.filter((r) => TERRAIN[map.terrain[r]!] === t && rock[r]);
    const bree = by(117975), out = Array.from({ length: map.roomCount }, (_, r) => r).find((r) => TERRAIN[map.terrain[r]!] === 'field' && worldOf(map).atlas.how[r]! > 0)!;
    expect(told(bree).rock).toBe(true);
    expect('rock' in told(out)).toBe(false);

    const bus = new Bus(), all: ToSky[] = [], under: string[] = [];
    const settings = new SettingsStore({ win: null, factory: null, storage: null });
    const weather = new Weather({
      bus, game: new GameState(), settings, own: { get: () => ({ enabled: true, scenery: true, life: true, body: false, balloons: false }) as never }, place: new PlaceWatch(bus),
      cockpit: { setSky: () => {}, drawn: 0, words: () => [], inWeather: () => ({ W: 1200, H: 900, out: { x: 0, y: 0, w: 900, h: 880 }, panes: [], cell: { w: 9, h: 18, dpr: 2 } }) } as unknown as Cockpit,
      sys: () => {}, playing: () => true, post: (m) => all.push(m), under: (l) => under.push(l.kind),
      runs: { subscribe: () => () => {}, live: () => [], chain: () => Promise.resolve([]) },
    });
    weather.sync();
    const go = (r: number): void => {
      bus.emit('gmcp', { pkg: 'Room.Info', data: { environment: TERRAIN[map.terrain[r]!], name: map.names[r], area: '', id: map.extId[r] }, raw: '' } as never);
      vi.advanceTimersByTime(20);
      weather.land(told(r));
      vi.advanceTimersByTime(8000);
    };
    const place = (): string | undefined => all.flatMap((m) => (m.t === 'place' ? [m.look.kind] : [])).at(-1);
    go(of('road')[0]!);
    expect(place()).toBe('cave');
    under.length = 0;
    for (const r of [...of('road').slice(1, 6), ...of('water').slice(0, 3), ...of('shallow').slice(0, 2)]) go(r);
    expect(place()).toBe('cave');
    expect(under.filter((k) => k !== 'cave')).toEqual([]);
    go(out);
    expect(place()).toBe('open');
  } finally {
    vi.useRealTimers();
  }
});
