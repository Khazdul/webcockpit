import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { aloftAt } from '../core/map3d/land/dusk/aloft';
import { ferryAt, openDeck, shipOf } from '../core/map3d/land/crossing';
import { NOON, lightOf, skyAt } from '../core/map3d/light';
import { T, type World, worldOf } from '../core/map3d/world';

let o: World;
let open: (r: number) => boolean;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  const ships = shipOf(o);
  open = (r) => aloftAt(o, r) !== null || openDeck(o, r, ships.get(r), ferryAt(o, r));
});
const names = (pick: (r: number) => boolean): string[] => [...new Set([...o.map.names.keys()].filter(pick).map((r) => o.map.names[r]!))].sort();

describe('aboard and up on a flet', () => {
  it('one is under the sky in all of them that the game calls indoors, and in no other room', () => {
    expect(names((r) => o.map.terrain[r] === T.INDOORS && open(r))).toEqual([
      'Bucklebury Ferry', 'Ferry at Avallone', 'Ferry in the Anduin', 'On High Branches', 'On a Flet', 'On a White Swan', 'On the Grey Ship',
      'The Aftdeck', 'The Foredeck', 'Up in a Tree', 'Upon the White Ship',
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
