// What is in a room, as small signs drawn with the parchment's pen: guilds and
// shops, what is dangerous, water, herbs, keys … One a room from some way off,
// more when nearer. Our own drawings, not the tileset's pictures. Pure.

import { DIR_COUNT, LOAD_FLAGS, MOB_FLAGS, type MapData } from '../../../../src/map/model';
import { FLAGS, type Flag, badgesOf } from '../../../../src/map/signs';
import { gateMarks } from '../gates';
import { type Stair, stairsOf } from '../stairs';
import { type World, inRock } from '../world';
import { SIGN_AT, type SignName } from './pen';
import { DIRE } from './ways';

/** Numbers a sign: x, y, drawing, from how many CSS px a room, its colour (TONE), 1 on cave ink. */
export const SIGN = 6;
export const TONE = { ink: 0, red: 1, water: 2, herb: 3, hidden: 4 } as const;

const bits = (all: readonly string[], names: string): number => names.split(' ').reduce((n, k) => {
  const i = all.indexOf(k);
  if (i < 0) throw new Error(`no flag ${k}`);
  return n | (1 << i);
}, 0);
interface Kind {
  sign: SignName;
  mob: number;
  load: number;
  /** Seen from this many CSS px a room. */
  from: number;
  tone: number;
}
const kind = (sign: SignName, mob: string, load: string, from: number, tone: keyof typeof TONE = 'ink'): Kind => ({ sign, mob: mob && bits(MOB_FLAGS, mob), load: load && bits(LOAD_FLAGS, load), from, tone: TONE[tone] }) as Kind;
/** The most important first: those a room shows when it has not space for all. */
const KINDS: readonly Kind[] = [
  kind('skull', '', 'deathtrap', 12, 'red'),
  kind('mage', 'mage_guild', '', 17),
  kind('cleric', 'cleric_guild', '', 17),
  kind('warrior', 'warrior_guild', '', 17),
  kind('ranger', 'ranger_guild', '', 17),
  kind('scout', 'scout_guild', '', 17),
  kind('guild', 'guild', '', 17),
  kind('bed', 'rent', '', 17),
  kind('sword', 'weapon_shop', '', 19),
  kind('shield', 'armour_shop', '', 19),
  kind('mug', 'food_shop', '', 19),
  kind('paw', 'pet_shop', '', 19),
  kind('purse', 'shop', '', 19),
  kind('crown', 'elite_mob super_mob', '', 19, 'red'),
  kind('quest', 'quest_mob', '', 24),
  kind('claws', 'aggressive_mob rattlesnake', '', 24, 'red'),
  kind('attention', '', 'attention', 26, 'red'),
  kind('key', '', 'key', 24),
  kind('boat', '', 'boat ferry', 24),
  kind('horseshoe', '', 'stable mule horse pack_horse trained_horse rohirrim warg', 24),
  kind('wheel', '', 'coach', 24),
  kind('letter', '', 'mail', 24),
  kind('chest', '', 'treasure', 28),
  kind('drop', '', 'water', 28, 'water'),
  kind('herb', '', 'herb', 28, 'herb'),
  kind('apple', '', 'food', 40),
  kind('helm', '', 'armour weapon equipment', 46),
  kind('rune', '', 'white_word dark_word', 36),
];
const FLAGS_OF = new Map<number, Flag[]>(KINDS.map((k) => [SIGN_AT[k.sign], [...MOB_FLAGS.filter((_, i) => k.mob & (1 << i)), ...LOAD_FLAGS.filter((_, i) => k.load & (1 << i))]]));
/** What a sign drawn in that room stands for there; none: a way up or down. */
export const flagOf = (map: MapData, room: number, cell: number): Flag | undefined => FLAGS_OF.get(cell)?.find((f) => badgesOf(map.mobFlags[room]!, map.loadFlags[room]!).some((k) => FLAGS[k] === f));
/** Where in the room, and the scale from which there is space for so many. */
const PLACES = [[0.27, 0.23, 0], [0.75, 0.23, 38], [0.51, 0.23, 62], [0.12, 0.62, 80], [0.88, 0.62, 80]] as const;

/** How the ways up and down are drawn (../stairs.ts), and from how many CSS px a room. */
const WAYS: Readonly<Record<Stair, SignName>> = { stair: 'stair', bank: 'stair', ladder: 'ladder', cliff: 'ladder', tree: 'perch', well: 'flight', steps: 'flight', pit: 'flight', trail: 'flight', hatch: 'shaft', drop: 'shaft', mouth: 'mouth' };
export const WAYS_FROM = 23;
/** From here each room says that it is dangerous; further out one does for those round it. */
const EACH = 40;

/** The signs of one room. */
export function kindsOf(map: MapData, room: number): SignName[] {
  return found(map, room).map((k) => k.sign);
}
function found(map: MapData, room: number): Kind[] {
  const [m, l] = [map.mobFlags[room]!, map.loadFlags[room]!];
  const all = m || l ? KINDS.filter((k) => (m & k.mob) !== 0 || (l & k.load) !== 0) : [];
  // A guild or a shop of a kind says so; the general sign beside it says nothing more.
  const names = new Set(all.map((k) => k.sign));
  const guild = ['mage', 'cleric', 'warrior', 'ranger', 'scout'].some((k) => names.has(k as SignName));
  const shop = ['sword', 'shield', 'mug', 'paw'].some((k) => names.has(k as SignName));
  return all.filter((k) => !(k.sign === 'guild' && guild) && !(k.sign === 'purse' && shop) && !(k.sign === 'apple' && names.has('mug')) && !(k.sign === 'claws' && names.has('crown')));
}

/** All signs of a floor, those that matter less first (what is drawn last lies on top). */
export function* signsOf(o: World, layer: number, rock: Uint8Array): Generator<void, Float32Array> {
  const { map } = o;
  const out: [number, number[]][] = [];
  const ways = stairsOf(o);
  /** By a gate they lie before it, and those of the room behind it further back. */
  const gates = new Map(layer === 0 ? gateMarks(map).flatMap((g) => [[map.y[g.room]! * 4096 + map.x[g.room]!, -1], [(map.y[g.room]! + 1) * 4096 + map.x[g.room]!, 1]] as const) : []);
  /** Where danger is marked from afar: once for rooms close to each other. */
  const told = new Set<number>();
  const dangerFrom = (r: number): number => {
    const [x, y] = [map.x[r]!, map.y[r]!];
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (told.has((y + v) * 4096 + x + u)) return EACH;
    told.add(y * 4096 + x);
    return 0;
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] === layer) {
      const gate = gates.get(map.y[r]! * 4096 + map.x[r]!) ?? 0;
      const dark = (inRock(o.inside[r]!) && !o.earth[r]) || rock[(map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0] ? 1 : 0;
      found(map, r).slice(0, PLACES.length).forEach((k, i) => {
        const [x, y, from] = PLACES[i]!;
        // (The upper corners are where the ways up and down are.)
        if (i > 2 && ways.at(r, i === 3 ? 1 : 0)) return;
        out.push([KINDS.indexOf(k), [map.x[r]! + x, map.y[r]! + (gate < 0 ? 0.13 : gate && y < 0.4 ? 0.62 : y), SIGN_AT[k.sign], Math.max(from, k.from, k.sign === 'claws' ? dangerFrom(r) : 0), k.tone, dark]]);
      });
      for (const down of [0, 1] as const) {
        const w = ways.at(r, down);
        if (w) out.push([KINDS.length, [map.x[r]! + (down ? 0.21 : 0.79), map.y[r]! + (gate < 0 ? 0.15 : 0.57), SIGN_AT[w.what ? WAYS[w.what] : down ? 'shaft' : 'ladder'], WAYS_FROM, w.hidden ? TONE.hidden : map.exitFlags[r * DIR_COUNT + (down ? 5 : 4)]! & DIRE ? TONE.red : TONE.ink, dark]]);
      }
    }
    if (r % 4000 === 3999) yield;
  }
  out.sort((a, b) => b[0] - a[0]);
  yield;
  return new Float32Array(out.flatMap((s) => s[1]));
}
