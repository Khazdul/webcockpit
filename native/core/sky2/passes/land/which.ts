// Which land a place has, and how much of it: at a change of place there is some of two, and what is drawn follows from this alone. Pure.

import type { PlaceKind } from '../../../place';
import type { Trait } from '../../../place-look';

export type Which = 'town' | 'foul' | 'elven' | 'shire' | 'wood' | 'mirkwood' | 'lightwood' | 'water' | 'under' | 'heights' | 'field';

const PLACES_OUT: readonly PlaceKind[] = ['unknown', 'open', 'road', 'forest', 'heights', 'water', 'city'];

const part = (trait: number, kind: number): number => Math.min(1, trait / Math.max(kind, 0.01));

/** So little of the open sky is left when a land begins to give way: until then it is all there and only its light goes, with the sky's. (Thinned as
 *  well it went twice as fast, and stars stood where a hill had been.) */
const LAST = 0.1;
export const solid = (out: number): number => Math.min(1, out / LAST);

/** `out`: how much of a land there is out of doors, 0 to 1. Under a roof there is none; in the water one sees it all the same.
 *  On the way in or out it is the one that was or comes, whole: how far one is in is no matter of its own. */
export function landsOf(p: Readonly<Record<PlaceKind, number>>, l: Readonly<Record<Trait, number>>, out: number): Record<Which, number> {
  // (On the way from a town to Mirkwood there is half a forest and half of its dark: that is Mirkwood by half, not another wood.)
  // (Woods and towns share this one: between the two nobody knows whose it is.)
  const hobbits = part(l.shire, p.city + p.forest);
  // A town is one kind of town: elves before orcs before hobbits.
  const elven = part(l.elven, p.city), foul = part(l.foul, p.city) * (1 - elven), shire = hobbits * (1 - elven - foul);
  // (How dark a wood must be said to be to be a dark one: state.ts `go`.)
  const mirk = part(l.mirk, p.forest), light = hobbits * (1 - mirk), under = part(l.under, p.water);
  const open = PLACES_OUT.reduce((a, k) => a + p[k], 0);
  if (open > 0) out /= open;
  return {
    town: p.city * (1 - elven - foul - shire) * out, foul: p.city * foul * out, elven: p.city * elven * out, shire: p.city * shire * out,
    wood: p.forest * (1 - mirk - light) * out, mirkwood: p.forest * mirk * out, lightwood: p.forest * light * out,
    water: p.water * (1 - under) * out, under: p.water * under,
    heights: p.heights * out, field: Math.min(1, (p.open + p.road) * out),
  };
}
