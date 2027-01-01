// What the place looks like, read from what the game says of it: the kind
// (place.ts), and by its area, its name and its words what kind of a town
// or a wood it is. Everything a number from 0 to 1, so that the weather can go from one to
// the next without a step (sky2/state.ts eases them). Pure.

import type { Place, PlaceKind } from './place';

export const TRAITS = [
  /** Somebody carries a light, or one hangs there: how far one sees on the map under a roof. */
  'flame',
  // Woods and towns.
  'mirk', 'shire', 'web', 'elven', 'foul',
  /** In the water, not on it. */
  'under',
] as const;
export type Trait = (typeof TRAITS)[number];
export type Look = { kind: PlaceKind } & Record<Trait, number> & {
  /** Where its zone has pictures of its own (zones.ts): the land one is in, and which layout of them (zone-settle.ts). */
  land?: string;
  seat?: number;
};

export function lookFor(kind: PlaceKind, traits: Partial<Record<Trait, number>> = {}): Look {
  return { kind, ...(Object.fromEntries(TRAITS.map((t) => [t, traits[t] ?? 0])) as Record<Trait, number>) };
}

export const UNKNOWN_LOOK: Readonly<Look> = lookFor('unknown', { flame: 0.7 });

const FOUL = /\b(goblins?|orcs?|orkish|trolls?|filthy|foul|smelly|stinking|warrens?|wargs?|bones|crude|lair)\b/i;
const ELVEN = /\b(elven|elves|elrond|rivendell|imladris|grey havens|lindon|lothl[oó]rien|galadh\w*|mithlond|hall of fire|caras)\b/i;
const SMIAL = /\b(hobbit\w*|smials?|burrows?|brockenbores|bag end|the shire|michel delving|hobbiton|bywater)\b/i;
const WEB = /\b(webs?|webbed|spiders?|sticky|cobwebs?)\b/i;
const MIRK = /\b(mirkwood|dol guldur|old forest|dark|gloomy|black|twisted|shadow\w*|dense|tangled|webs?|webbed|spiders?)\b/i;
const SHIRE = /\b(shire|hobbit\w*|orchard|garden|glade|grove|sunny|birch\w*|lothl[oó]rien|golden|beech\w*|rivendell)\b/i;

/** Rooms that the map calls indoors and that are caves for all who stand in them. */
const HOUSE = /\b(house|cottage|inn|tavern|tower|barn|stables?|shop|cabin|shack)\b/i;
const CAVE_INSIDE = /\b(tunnel|cave|cavern|chasm|mines?|mineshaft|fissure)\b/i;

export interface Seen extends Readonly<Place> {
  /** The room's description, when it came along. */
  desc?: string;
}

/** `light`: Char.Vitals' own (`*` the sun, `!` a lamp or a fire, `)` the moon, `o` dark). */
export function lookOf(p: Seen, light = ''): Look {
  const said = `${p.name} ${p.area}`;
  const is = (r: RegExp, inName = 1, inText = 0): number => (r.test(said) ? inName : inText && p.desc && r.test(p.desc) ? inText : 0);
  const flame = light === 'o' || light === ')' ? 0 : light === '!' ? 1 : 0.7;
  const kind: PlaceKind = p.kind === 'building' && (CAVE_INSIDE.test(p.name) || (FOUL.test(said) && !HOUSE.test(p.name))) ? 'cave' : p.kind;
  if (kind === 'forest') {
    const mirk = is(MIRK, 1, 0.3);
    return lookFor(kind, { flame, mirk, shire: mirk ? 0 : is(SHIRE), web: is(WEB, 1, 0.5) });
  }
  if (kind === 'water') return lookFor(kind, { flame, under: p.environment.toLowerCase() === 'underwater' ? 1 : 0 });
  if (kind === 'city') return lookFor(kind, { flame, elven: is(ELVEN), foul: is(FOUL), shire: is(SMIAL) });
  return lookFor(kind, { flame });
}

const flamed = (kind: PlaceKind, t: Partial<Record<Trait, number>> = {}): (() => Look) => () => lookFor(kind, { flame: 1, ...t });
/** What `#weather` can put the character in. */
export const TRY_PLACES: Readonly<Record<string, () => Look>> = {
  cave: flamed('cave'),
  house: flamed('building'),
  town: flamed('city'),
  orctown: flamed('city', { foul: 1 }),
  elventown: flamed('city', { elven: 1 }),
  smials: flamed('city', { shire: 1 }),
  forest: flamed('forest'),
  mirkwood: flamed('forest', { mirk: 1, web: 1 }),
  shire: flamed('forest', { shire: 1 }),
  mountains: flamed('heights'),
  river: flamed('water'),
  underwater: flamed('water', { under: 1 }),
  field: flamed('open'),
};
/** A room that the map knows to lie in the rock, whatever its terrain: a cave to all who stand in it. (Under water it is dark enough as it is.) */
export const inRock = (look: Look): Look => (isInside(look.kind) || look.kind === 'unknown' || look.under ? look : lookFor('cave', { flame: look.flame }));
/** Under a roof: there is no weather, and the map dims what lies outside. */
export const isInside = (k: PlaceKind): boolean => k === 'cave' || k === 'building';
