// The rooms that the game calls indoors and that lie under the open sky all the
// same: a ship's deck, a ferry, a flet, a castle's yard, a garden, a bridge, a
// place one falls to. The land about them keeps the light and the weather of
// outdoors, in every look alike (styled.ts asks, and nobody else decides). Only
// the map's light: what the game says goes for all else. Pure.

import { ferryAt, openDeck, shipOf } from './land/crossing';
import { aloftAt } from './land/dusk/aloft';
import { OUTSIDE, T, type World } from './world';
import { tells } from './told';

/** Something is over one's head there, by its own words. */
const ROOF = /\b(roof\w*|ceilings?)\b/i;
const roof = tells('roof', (d) => ROOF.test(d));
const COVERED = /\bcovered\b/i;
const SHIPS = new WeakMap<World, ReturnType<typeof shipOf>>();

export function underSky(o: World, r: number): boolean {
  if (r < 0 || r >= o.map.roomCount) return false;
  const up = aloftAt(o, r);
  if (up) return up !== 'hollow' && up !== 'hut' && up !== 'ruined';
  if (o.map.terrain[r] !== T.INDOORS) return false;
  // (`World.inside`: a house, a hall and a cave are not; a yard and a garden are, by open.ts.)
  if (o.inside[r] === OUTSIDE) return !COVERED.test(o.map.names[r]!) && !roof(o.map, r);
  let ships = SHIPS.get(o);
  if (!ships) SHIPS.set(o, (ships = shipOf(o)));
  return openDeck(o, r, ships.get(r), ferryAt(o, r));
}
