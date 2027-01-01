import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { openDeck, shipOf } from '../core/map3d/land/crossing';
import { underSky } from '../core/map3d/open-sky';
import { NOON, lightOf, skyAt } from '../core/map3d/light';
import { BUILDING, OUTSIDE, T, type World, inRock, worldOf } from '../core/map3d/world';

let o: World;
let open: (r: number) => boolean;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  open = (r) => underSky(o, r);
});
const names = (pick: (r: number) => boolean): string[] => [...new Set([...o.map.names.keys()].filter(pick).map((r) => o.map.names[r]!))].sort();

describe('what the game calls indoors and the map draws in the open', () => {
  const yards = (): number[] => [...o.map.names.keys()].filter((r) => o.map.terrain[r] === T.INDOORS && o.inside[r] === OUTSIDE);
  it('is under the sky: yards, gardens, terraces, bridges and what one falls to', () => {
    for (const n of ['Castle Yard', 'The High Garden', 'Broad Stone Terrace', 'On the Gleaming Bridge', 'Canyon', 'Fountain Court', 'Off the Tower-roof']) expect(yards().some((r) => o.map.names[r] === n && open(r)), n).toBe(true);
    expect(yards().filter(open).length).toBeGreaterThan(40);
  });
  it('but not where its own words tell of a roof', () => {
    expect([...new Set(yards().filter((r) => !open(r)).map((r) => o.map.names[r]!))].sort()).toEqual(['Covered Bridge over Loseithel', 'Flowery Terrace']);
  });
  it('and nothing that lies below ground, in a cave or under a roof as the map draws it', () => {
    for (let r = 0; r < o.map.roomCount; r++) {
      if (!open(r)) continue;
      expect(inRock(o.inside[r]!) || o.earth[r] !== 0 || o.map.z[r]! < 0, o.map.names[r]!).toBe(false);
      // (Houses that are none: decks, ferries, what is up in a tree, and a slope or a lookout that stands over the land.)
      if (o.inside[r] === BUILDING) expect(o.map.names[r]!).toMatch(/ship|deck|ferry|swan|flet|branches|tree|above a mine|tower|outlook/i);
    }
  });
  it('one rule tells it, and no look has one of its own', () => {
    const files = ['styled.ts', 'board.ts', 'board-weather.ts', 'parchment/index.ts', 'land/index.ts'].map((f) => [f, readFileSync(`native/core/map3d/${f}`, 'utf8')] as const);
    expect(files.filter(([, s]) => /underSky|skyAt/.test(s)).map(([f]) => f)).toEqual(['styled.ts']);
  });
});

describe('aboard and up on a flet', () => {
  it('one is under the sky in all of them that the game calls indoors, and in no house or hall besides', () => {
    expect(names((r) => o.map.terrain[r] === T.INDOORS && o.inside[r] !== OUTSIDE && open(r))).toEqual([
      'Aboard the Ferry', 'Above a Mine Entrance', 'Bucklebury Ferry', 'Crumbling Tower', 'Ferry at Alqualonde', 'Ferry at Avallone', 'Ferry in the Anduin', 'On High Branches', 'On a Flet', 'On a White Swan', 'On the Grey Ship',
      'The Aftdeck', 'The Foredeck', 'Up in a Tree', 'Up in the Outlook Post', 'Upon the White Ship',
    ]);
  });
  it('not below deck, in a cabin, a boat house or a tree with walls', () => {
    const shut = /\b(below decks?|cabin|hold|boat house|tree house|inside)\b/i;
    expect(names((r) => open(r) && shut.test(o.map.names[r]!))).toEqual([]);
    for (const n of ['Below Decks', 'The Hold', 'The Boat House', 'A Cosy Flet', 'In a Tree House']) expect(o.map.names, n).toContain(n);
    const ship = shipOf(o);
    const r = [...ship].find(([, part]) => part === 'mid')![0];
    expect(openDeck({ ...o, map: { ...o.map, names: o.map.names.map((n, q) => (q === r ? "The Captain's Cabin" : n)) } } as World, r, 'mid', false)).toBe(false);
  });
  it('the land keeps the light and the weather of outdoors there, and the rock stays dark', () => {
    const rain = { ...NOON, sun: -1, day: 0, moon: 0.6, weather: '"' as const, place: 'building' as const };
    expect(lightOf(rain).outside).toBeLessThan(0.2);
    expect(lightOf(skyAt(rain, false, true))).toEqual(lightOf({ ...rain, place: 'open' }));
    expect(skyAt(rain, false, false)).toBe(rain);
    expect(skyAt(rain, true, true).place).toBe('cave');
    expect(skyAt({ ...rain, place: 'cave' }, false, true).place).toBe('cave');
  });
});
