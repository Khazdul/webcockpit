// What the place looks like, read from what the game says of it: the kind
// (place.ts), and by its area, its name and its words what kind of a cave, a house
// or a wood it is. Everything a number from 0 to 1, so that the weather can go from one to
// the next without a step (sky2/state.ts eases them). Pure.

import type { Place, PlaceKind } from './place';

export const TRAITS = [
  /** Somebody carries a light, or one hangs there. */
  'flame',
  // Caves.
  'narrow', 'hewn', 'cold', 'damp', 'hot', 'web', 'crystal', 'pool',
  // Buildings.
  'hearth', 'forge', 'elven', 'smial', 'stone', 'window',
  // Orcs and their like live there: smoke, dirt, a redder flame.
  'foul',
  // Woods.
  'mirk', 'shire',
  'under',
] as const;
export type Trait = (typeof TRAITS)[number];
export type Look = { kind: PlaceKind } & Record<Trait, number>;

export function lookFor(kind: PlaceKind, traits: Partial<Record<Trait, number>> = {}): Look {
  return { kind, ...(Object.fromEntries(TRAITS.map((t) => [t, traits[t] ?? 0])) as Record<Trait, number>) };
}

export const UNKNOWN_LOOK: Readonly<Look> = lookFor('unknown', { flame: 0.7 });

/** The same number for the same area: its caves have the same rock. */
export function seedOf(area: string): number {
  let h = 0;
  for (let i = 0; i < area.length; i++) h = (Math.imul(h, 31) + area.charCodeAt(i)) >>> 0;
  return h % 3;
}

const MORIA = /\b(moria|khazad|durin|mahal|azaghal|barakun|balin)/i;
const HEWN = /\b(hewn|carved|hall|avenue|dwar\w+|stairs?|stairway|staircase|stairwell|corridor|hallway|crypt|tombs?|chamber|vault\w*|armoury|guard\w*|cell|cellar|gate|throne)\b/i;
const HOT = /\b(lava|magma|molten|scorch\w*|smoulder\w*|volcan\w*|burning|fiery|sulph\w*|blackened)\b/i;
const WEB = /\b(webs?|webbed|spiders?|sticky|cobwebs?)\b/i;
const CRYSTAL = /\b(crystals?|glitter\w*|gems?|sparkling|quartz|mithril|glimmer\w*|glowing)\b/i;
const DAMP = /\b(damp|dank|moist|wet|slimy|mossy|moss|muddy|watery|humid|dripping|fungus|mushrooms?|roots?|earthy|burrow|well|stream|river|swamp\w*)\b/i;
const POOL = /\b(pool|lake|water|watery|stream|river|well|grotto)\b/i;
const TIGHT = /\b(tunnel|passage\w*|crawl\w*|crack|fissure|crevice|narrow|cramped|shaft|chute|burrow|bend|tight)\b/i;
const WIDE = /\b(cavern|vast|huge|hall|great|large|wide|chamber|grotto|avenue|chasm)\b/i;
const FOUL = /\b(goblins?|orcs?|orkish|trolls?|filthy|foul|smelly|stinking|warrens?|wargs?|bones|crude|lair)\b/i;
const COLD = /\b(ice|icy|frozen|frost\w*|snow\w*|cold|chill\w*|freezing|barrow\w*|crypt|tombs?)\b/i;

const FORGE = /\b(smith\w*|forge|foundry|armourer|weaponsmith|anvil)\b/i;
const INN = /\b(inn|tavern|pub|taproom|common room|kitchen|hearth|fireplace|bakery|dining|lounge|living|parlou?r|cosy|cozy|home|cottage|farmhouse|lodge)\b/i;
const ELVEN = /\b(elven|elves|elrond|rivendell|imladris|grey havens|lindon|lothl[oó]rien|galadh\w*|mithlond|hall of fire|caras)\b/i;
const SMIAL = /\b(hobbit\w*|smials?|burrows?|brockenbores|bag end|the shire|michel delving|hobbiton|bywater)\b/i;
const STONE = /\b(tower|castle|keep|dungeon|prison|barracks|guard\w*|hall|crypt|tomb|catacombs?|temple|cellar|vault|ruin\w*|fortress|stone|armoury|sanctuary|watchtower)\b/i;
const BLIND = /\b(cellar|basement|dungeon|crypt|tombs?|catacombs?|vault|underground|cell|tunnel|secret|hidden|cave|cavern|mines?|below|beneath|under|burrow|smials?|shaft|chasm)\b/i;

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
  const all = `${said} ${p.desc ?? ''}`;
  const is = (r: RegExp, inName = 1, inText = 0): number => (r.test(said) ? inName : inText && p.desc && r.test(p.desc) ? inText : 0);
  // (Not told: a small light, so that a cave is not only a black page.)
  const flame = light === 'o' || light === ')' ? 0 : light === '!' ? 1 : 0.7;
  const kind: PlaceKind = p.kind === 'building' && (CAVE_INSIDE.test(p.name) || (FOUL.test(said) && !HOUSE.test(p.name))) ? 'cave' : p.kind;
  const foul = is(FOUL);
  if (kind === 'cave') {
    const moria = is(MORIA);
    const tunnel = p.environment.toLowerCase() === 'tunnel' || (p.environment.toLowerCase() !== 'cavern' && TIGHT.test(p.name));
    const hot = is(HOT);
    return lookFor(kind, {
      flame,
      narrow: tunnel ? (WIDE.test(p.name) && !TIGHT.test(p.name) ? 0 : 1) : 0,
      hewn: moria && !/\b(natural|rough|cave|collapsed|caved|lava|chasm)\b/i.test(p.name) ? 1 : foul ? 0 : is(HEWN),
      cold: Math.max(moria, is(COLD)), damp: hot ? 0 : is(DAMP, 1, 0.5), hot, web: is(WEB, 1, 0.6), crystal: is(CRYSTAL, 1, 0.5), pool: hot ? 0 : is(POOL, 1, 0.6), foul,
    });
  }
  if (kind === 'building') {
    const forge = is(FORGE);
    const elven = is(ELVEN);
    const smial = elven ? 0 : is(SMIAL);
    const blind = BLIND.test(p.name) || foul > 0;
    return lookFor(kind, {
      flame, forge, elven, smial, foul,
      hearth: forge ? 0 : is(INN, 1, 0.5) || (/\bfire(place)?\b|\bhearth\b/i.test(all) ? 0.8 : 0), stone: elven || smial ? 0 : is(STONE),
      window: light === '*' || light === ')' ? 1 : blind ? 0 : 0.8, cold: is(COLD, 0.6),
    });
  }
  if (kind === 'forest') {
    const mirk = is(MIRK, 1, 0.3);
    return lookFor(kind, { flame, mirk, shire: mirk ? 0 : is(SHIRE), web: is(WEB, 1, 0.5) });
  }
  if (kind === 'water') return lookFor(kind, { flame, under: p.environment.toLowerCase() === 'underwater' ? 1 : 0 });
  if (kind === 'city') return lookFor(kind, { flame, elven: is(ELVEN), foul, shire: is(SMIAL) });
  return lookFor(kind, { flame });
}

const flamed = (kind: PlaceKind, t: Partial<Record<Trait, number>> = {}): (() => Look) => () => lookFor(kind, { flame: 1, ...t });
/** What `#weather` can put the character in. */
export const TRY_PLACES: Readonly<Record<string, () => Look>> = {
  cave: flamed('cave', { damp: 0.4, pool: 1 }),
  tunnel: flamed('cave', { narrow: 1 }),
  moria: flamed('cave', { hewn: 1, cold: 1 }),
  lava: flamed('cave', { hot: 1, flame: 0.4 }),
  webs: flamed('cave', { narrow: 1, damp: 0.8, web: 1 }),
  crystal: flamed('cave', { crystal: 1, cold: 0.6, flame: 0.5 }),
  den: flamed('cave', { narrow: 1, foul: 1 }),
  inn: flamed('building', { hearth: 1, window: 1 }),
  smithy: flamed('building', { forge: 1, window: 1 }),
  tower: flamed('building', { stone: 1, window: 1 }),
  elven: flamed('building', { elven: 1, window: 1 }),
  smial: flamed('building', { smial: 1, hearth: 1, window: 1 }),
  town: flamed('city'),
  forest: flamed('forest'),
  mirkwood: flamed('forest', { mirk: 1, web: 1 }),
  shire: flamed('forest', { shire: 1 }),
  mountains: flamed('heights'),
  river: flamed('water'),
  underwater: flamed('water', { under: 1 }),
  field: flamed('open'),
};
/** Nobody carries a light: `#weather moria unlit`. */
export const UNLIT = 'unlit';

/** Indoors for the sky and for the map. */
export const isInside = (k: PlaceKind): boolean => k === 'cave' || k === 'building';
