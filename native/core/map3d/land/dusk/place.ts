// What of the near view stands where: houses by who lives there and what the
// room is called, roofs over houses of several rooms, their insides, walls
// and gates, and the small things of a yard. Pure; the same every time.
//
// The rule of the map comes first: a room's middle and its ways out are free.

import { placeOf } from '../../areas';
import type { Place } from '../../areas/place';
import { terrainOf } from '../../world';
import { aloftAt, besideAt, bodyBeside, footAt, golden, stonyAt, waysAt } from './aloft';
import { isBody } from './crags';
import { gapes, perils } from '../peril';
import { DIR_COUNT, DOOR_FLAG } from '../../../../../src/map/model';
import { Floats } from '../../gl';
import type { Slow } from '../../slow';
import { BUILDING, CAVE, NEXT, OUTSIDE, SIDE, T, type World, heightAt, inRock, isWet } from '../../world';
import { CAMP_AT, DX, DY, PIER_UP, burns, campAt, ferryOf, fordAt, stageAt } from '../crossing';
import { KIND, SHINE, kindOf, lookOf, shineOf, torchesOf } from '../rock';
import { landNamed, landOf } from '../../atlas';
import type { Roofs } from '../../atlas-lands';
import { LAY, edgeOf, tilled } from '../lay';
import { HALF, type Stairs, onStairs, stairsOf } from '../../stairs';
import { doorOf, isHall, pillarsOf, torchOn } from '../hall';
import { CHUNK, EACH as OLD, type Grown, chance } from '../grow';
import { FOLK, HIVE, type Home, folkAt, homeOf, isFlet, keptUp, roofOf, useOf, wasteAt } from './folk';
import { pieceFor } from './halls';
import type { Hole } from './hobbits';
import type { Fall } from '../flow';
import { DEEP, DEEPS, type Deep, HUE, STANDS_AT, deepsAt } from './deep';
import { FURNISH, type Inner, instead } from './insides';
import { HIDES, ROUND, SECRET } from './glsl';
import { homeModel, shapesOf } from './houses';
import { SPOT } from './touch';
import { CORNER } from './kit';
import { SHELLS, type Shell, type ShellPart } from './shells';
import { TALAN, type Yard } from './yards';
import { tells } from '../../told';

const unrailed = tells('unrailed', (d) => /\bno railings?\b/i.test(d));

/** x, y, turned, size; height, skin, group, seed; where the ground is asked. */
export const EACH = 10;
/** `home:timber`, `home:timber:2`, `hall:tiled:end`, `porch:tiled`, `inn:tiled`, `stack:tiled`, `hole:hill` (hobbits.ts), `in:table`, `in:dug:bank` (seen in the open house only), `on:table` (always), `rock:table` (in the cave one is in), `yard:well`. */
export type Key = string;

const SKINS: Readonly<Record<Home, readonly number[]>> = {
  timber: [0, 1, 2, 15], gabled: [15, 0, 1, 2], cottage: [3, 4], shop: [0, 2, 1, 15], barn: [14], smial: [5], burrowed: [5], elven: [6, 7, 17, 18], pavilion: [6, 17], flet: [6], dwarven: [8], thatched: [9], hut: [14, 3],
  tent: [12], tower: [13], ruin: [10], barrow: [10], dugout: [10], hovel: [11], mill: [3], wagon: [12], coach: [14], fallen: [7, 6], hive: [0],
};
/** What a town's roofs are of in a land (skins, by the atlas's word for it). */
const TILED: Partial<Record<Roofs, readonly number[]>> = { tile: [0, 15, 0, 2], slate: [1, 1, 2], shingle: [2, 0] };
const TOWN: ReadonlySet<Home> = new Set<Home>(['timber', 'gabled', 'shop']);
const of = (l: readonly number[], v: number): number => l[Math.min(l.length - 1, Math.floor(v * l.length))]!;
const WALLS: readonly Yard[] = ['drystone', 'picket', 'arches', 'kerb', 'rail', 'palisade', 'broken', 'broken'];
const GATES: readonly Yard[] = ['gatePale', 'gateBloom', 'gateSlim', 'gateHewn', 'gatePale', 'gatePale', 'gatePale', 'gatePale'];
/** What a door is called says what it is in. */
const CALLED: readonly (readonly [RegExp, Yard])[] = [
  [/hedge|bush|brush|scrub|shrub|thorn|bramble|bri[ae]r|branch|thicket|tangle|foliage|vegetation|growth|vine|creeper|fern|gorse|lea(f|ves)|trunk|tree|bark|root|green|reed|twig|forest|oak|birch|bough|moss|grass|turf/i, 'gateHedge'],
  [/(?<!cliff|mountain)wall|brick|marble|stone(gate|door)/i, 'gateWall'],
  [/rock|boulder|stone|slab|cliff|crevice|fissure|crack|cleft|cave|tunnel|scree|rubble|(hill|mountain)side/i, 'gateRock'],
];
/** A seed with which a door is plain brown wood (glsl.ts `DOORS`). */
const WOODEN = 0.0433;
/** What a wall out of doors is of, by people. */
const YARDS: readonly number[] = [0, 5, 6, 8, 9, 11, 10, 7];
/** As a house's front is turned (it looks to −y): N S E W. */
const FACE = [Math.PI, 0, Math.PI / 2, -Math.PI / 2];
/** A skin whose floor is of flags (glsl.ts: the Dwarves'). */
const FLAGS = 8;
/** What stands with its back to a side, or a hill outside it: its +y goes out there. */
const AWAY = [0, Math.PI, -Math.PI / 2, Math.PI / 2];
/** Half as wide as a thing along a wall. */
/** What throws light in a room, and how much: a hearth 1. */
const SHINES: Partial<Record<Inner, number>> = { hearth: 1.15, forge: 1.15, longfire: 1.3, spit: 1.1, altar: 0.6, lantern: 0.75, desk: 0.6, counter: 0.6, table: 0.6, brazier: 0.95, round: 0.65, cauldron: 0.7 };
const WIDE: Partial<Record<Inner, number>> = {
  roots: 0.2, prop: 0.2, hearth: 0.15, counter: 0.19, shelf: 0.16, books: 0.16, table: 0.2, kegs: 0.15, arms: 0.19, loaves: 0.19, dresser: 0.17, cages: 0.18, bolts: 0.18, herbs: 0.18, forge: 0.2, stall: 0.18, altar: 0.19, maps: 0.14, antlers: 0.13, letters: 0.16, chains: 0.13, throne: 0.19, banner: 0.09, desk: 0.14, bench: 0.17, longfire: 0.19, spit: 0.17, bow: 0.17, lantern: 0.09,
};
/** What a room in the rock is, for its things. */
interface InRock { pillars: boolean; wild: boolean; plain: boolean; deeps: readonly Deep[]; look: number; shine: number; taken: number }
/** What nobody has in a rough cave: a rug, a bed, a lamp that burns for nobody; and what is there instead. */
const WILD: Partial<Record<Inner, Inner | null>> = {
  bed: 'pallet', kegs: 'barrels', rug: null, hide: null, books: null, shelf: null, dresser: null, chair: null, round: null, table: null, counter: null, desk: null, plant: null, banner: null, maps: null, antlers: null, letters: null, bolts: null, cages: null, altar: null, bench: null,
  loaves: null, pillar: null, basin: null, orrery: null, dummy: null, lantern: null, hearth: null, brazier: null, longfire: null, spit: null, cauldron: null, throne: 'bones', herbs: null,
};
/** How often each kind of rock has what no word names. */
const LIES: Readonly<Record<number, readonly (readonly [Deep, number])[]>> = {
  [KIND.natural]: [['rubble', 0.1], ['spikes', 0.1]], [KIND.limestone]: [['spikes', 0.3], ['rubble', 0.05]], [KIND.earth]: [['roots', 0.2], ['rubble', 0.05]], [KIND.dug]: [['rubble', 0.12], ['skeleton', 0.07]],
  [KIND.hewn]: [['rubble', 0.12]], [KIND.ice]: [['spikes', 0.2]], [KIND.laid]: [['rubble', 0.08], ['web', 0.08]], [KIND.sewer]: [['rubble', 0.1]],
};
const OWN_TURN: ReadonlySet<Inner> = new Set<Inner>(['rubble', 'spikes', 'crystals', 'fungi', 'skeleton']);
/** A tower that has more rooms than itself. */
const KEEP = /\b(\w*towers?|keep)\b/i;
/** One great hive, a nest of paper, a row of small ones (houses.ts). */
const hiveOf = (name: string): number => (/hornet|wasp/i.test(name) ? 1 : /\bamong\b/i.test(name) ? 2 : 0);
/** A corner's way: NE, NW, SW, SE. */
const QUARTER = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;

/** How far a house's walls are from its middle, along x and y as it is made. */
const FOOT = new Map<Home, readonly [number, number]>();
function footOf(h: Home): readonly [number, number] {
  let f = FOOT.get(h);
  if (!f) FOOT.set(h, (f = homeModel(h, false)?.foot ?? [0.47, 0.47]));
  return f;
}

/** So low houses stand on a map one plays by: what would be seen far over the border behind it is drawn in (glsl.ts `within`). */
export const LOW = 0.9;
/** The ground under a house that stands level goes up and down no more than this. */
const LEVEL = 0.2;

/** Which of `n` shapes: never that of the house beside. */
export const shapeAt = (x: number, y: number, n: number): number => (((x + (n > 2 ? 2 : 1) * y) % n) + n) % n;

export interface Placed {
  lists: Map<Key, Map<number, Floats>>;
  spots: Floats;
  /** For live.ts, as a house of nothing: its smoke comes out where it is. */
  smoke: Floats;
  /** For live.ts, seven a mill: x, y of its middle, its axle's height over the ground, turned, the sails' length, seed (below 0: they stand still), group. */
  mills: number[];
}

const PEASANTS: ReadonlySet<string> = new Set(['hut', 'cottage', 'thatched', 'ruin']);

export class Placing {
  readonly out: Placed = { lists: new Map(), spots: new Floats(), smoke: new Floats(), mills: [] };
  /** Houses that have no roof. */
  readonly bare = new Set<number>();
  private readonly stairs: Stairs;
  private readonly place: Place | null;
  constructor(private readonly o: World, private readonly grown: Grown) {
    this.stairs = stairsOf(o);
    this.place = placeOf(o.map);
  }
  /** Is there a way up or down in that corner (QUARTER)? */
  private taken = (r: number, q: number): boolean => (q === 0 ? this.stairs.at(r, 0) : q === 1 ? this.stairs.at(r, 1) : null)?.what != null;

  private add(key: Key, x: number, y: number, turn: number, size: number, high: number, skin: number, group: number, seed: number, ax = x, ay = y): void {
    if (group > 0) high *= LOW;
    if (this.place?.skin) skin = this.place.skin(this.o, key, skin, x, y);
    if (this.place?.instead && !(key = this.place.instead(this.o, key, x, y))) return;
    let of = this.out.lists.get(key);
    if (!of) this.out.lists.set(key, (of = new Map()));
    const c = Math.floor((y - this.o.y0) / CHUNK) * this.grown.cols + Math.floor((x - this.o.x0) / CHUNK);
    let l = of.get(c);
    if (!l) of.set(c, (l = new Floats()));
    l.push(x, y, turn, size, high, skin, group, seed, ax, ay);
  }
  private spot(x: number, y: number, turn: number, a: number, b: number, what: number, much: number, whose = 0): void {
    this.out.spots.push(x, y, turn, a, b, what, much, whose);
  }
  private beside(r: number, d: number): number {
    const { o } = this;
    const [i, j] = [o.map.x[r]! + DX[d]! - o.x0, o.map.y[r]! + DY[d]! - o.y0];
    return i < 0 || j < 0 || i >= o.w || j >= o.h ? -1 : o.room[j * o.w + i]!;
  }
  /** For a house's turn: the sides and corners of a room on which others of `all` are (glsl.ts ROUND). */
  private goes(r: number, all?: ReadonlySet<number>): number {
    const { o } = this;
    const [i, j] = [o.map.x[r]! - o.x0, o.map.y[r]! - o.y0];
    const is = (dx: number, dy: number): boolean => !!all?.has(o.room[(j + dy) * o.w + i + dx] ?? -1);
    return ROUND * (1 + [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].reduce((n, [dx, dy], b) => n | (is(dx!, dy!) ? 1 << b : 0), 0));
  }
  /** What is between a room and the one beside (SIDE), seen from both. */
  private side(r: number, d: number): number {
    const { o } = this;
    const to = this.beside(r, d);
    const s = o.side[r * 4 + d]!;
    const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
    if ((s & 7) !== SIDE.WALL && (s & NEXT || to < 0)) return s & 7;
    return back & NEXT ? back & 7 : SIDE.WALL;
  }
  private hidden(r: number, d: number): boolean {
    const { o } = this;
    return (o.side[r * 4 + d]! & 7) === SIDE.HIDDEN || (o.map.doorFlags[r * DIR_COUNT + d]! & DOOR_FLAG.HIDDEN) !== 0;
  }

  /** Is the door between a room and the one beside hidden, from either side? */
  private secret(r: number, d: number): boolean {
    const to = this.beside(r, d);
    return this.side(r, d) === SIDE.HIDDEN || this.hidden(r, d) || (to >= 0 && this.hidden(to, d ^ 1) && (this.o.side[to * 4 + (d ^ 1)]! & NEXT) !== 0);
  }

  *all(): Slow {
    const { o, grown } = this;
    const { map } = o;
    const rooms = new Map<number, number[]>();
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 512 === 0) yield;
      if (map.z[r] !== 0) continue;
      if (grown.home(r)) {
        const g = grown.group[r]!;
        const l = rooms.get(g);
        if (l) l.push(r);
        else rooms.set(g, [r]);
      }
    }
    // The shade under what leads up or down.
    for (const w of this.stairs.all) if (w.what && map.z[w.room] === 0 && o.inside[w.room] === OUTSIDE) this.spot(map.x[w.room]! + w.x, map.y[w.room]! + w.y, 0, HALF[0] * w.size, HALF[1] * w.size, SPOT.BOX, w.what === 'trail' ? 0.4 : 0.8);
    let n = 0;
    for (const [g, l] of rooms) {
      this.house(g, l);
      if ((n += l.length) > 20) (n = 0), yield;
    }
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 512 === 0) yield;
      if (map.z[r] !== 0) continue;
      if (o.inside[r] === OUTSIDE || grown.over(r)) this.outside(r);
      else if (grown.cave[r]! >= 0) this.rock(r);
    }
    this.plots();
    for (let r = 0; r < map.roomCount; r++) if (map.z[r]! > 0) this.aloft(r);
    yield;
    for (const f of grown.falls) this.fall(f);
    yield;
    this.lanterns();
    const { id } = this.place ?? {};
    this.place?.builds?.(o, {
      add: (name, x, y, turn, how, { size = 1, high = size, seed = 0, skin = 13 } = {}) => typeof how === 'string' ? this.add(`${how === 'lies' ? 'ownOn' : 'own'}:${id}:${name}`, x, y, turn, size, high, skin, 0, seed) : this.add(`ownAt:${id}:${name}`, x, y, turn, size, high, skin, 0, seed, ...how),
      spot: (...a) => this.spot(...a),
    });
  }
  /** What somebody has in a room in the rock, where its name says what it is for: a smithy, a cell, a king's seat. */
  private rock(r: number): void {
    const { map } = this.o;
    // (Where one falls or burns nobody has put a bed; where the rock came down it lies.)
    const mark = perils(this.o)[r]!;
    if (gapes(mark)) return;
    if (mark) return this.add('yard:rubble', map.x[r]! + 0.5, map.y[r]! + 0.5, 0, 1, 1, YARDS[0]!, -this.grown.cave[r]! - 1, 0.4);
    const mobs = map.mobFlags[r]!;
    const said = useOf(map.names[r]!, mobs);
    // (What is called a room or a hole there is most often only that.)
    const use = said === 'cottage' || (said === 'parlour' && !/\b(home|house|living|parlour)\b/i.test(map.names[r]!)) ? 'plain' : said;
    const [x, y] = [map.x[r]!, map.y[r]!];
    const land = landOf(this.o.atlas, r);
    const rough = !isHall(this.o, r);
    let folk = folkAt(this.o, r);
    // The deep places that Orcs have taken are theirs, whoever hewed them.
    if (land.deep && land.also === 'orcs' && !keptUp(mobs)) folk = FOLK.ORC;
    const shine = rough ? shineOf(this.o, r) : SHINE.NONE;
    const torch = rough ? (torchesOf(this.o, r)[0] ?? -1) : torchOn(this.o, r, chance(x, y, 78));
    const free = [0, 1, 2, 3].filter((d) => this.side(r, d) === SIDE.WALL && d !== torch);
    const deeps = deepsAt(map, r);
    // Where the words name nothing: a little of what such rock has, here and there.
    if (rough && !deeps.length && use === 'plain') {
      const luck = chance(x, y, 131);
      const some = (LIES[kindOf(this.o, r)] ?? []).find(([, much], i, all) => luck < all.slice(0, i + 1).reduce((a, [, m]) => a + m, 0));
      if (some) deeps.push(some[0]);
    }
    if (use === 'plain' && !deeps.length) return;
    const taken = burns(map, r) === 'fire' ? 0 : -1;
    this.furnish(r, folk, free, 'rock', YARDS[folk]!, -this.grown.cave[r]! - 1, Math.floor(chance(x, y, 21) * 250) / 255, { pillars: pillarsOf(this.o, r, 0).length > 0, wild: rough && !keptUp(mobs), plain: use === 'plain', deeps, look: lookOf(this.o, r), shine, taken });
  }

  /** A house at an open yard (../../open.ts), with the yard and what else stands round it. */
  private kin(r: number): number[] {
    const { o } = this;
    const yard = (q: number): boolean => o.inside[q] === OUTSIDE && o.map.terrain[q] === T.INDOORS && !this.grown.gone(q);
    const all = [r];
    for (const q of all) for (let d = 0; d < 4; d++) {
      const to = this.beside(q, d);
      if (to >= 0 && !all.includes(to) && this.side(q, d) !== SIDE.WALL && (yard(to) || (yard(q) && this.grown.home(to)))) all.push(to);
    }
    return all;
  }
  /** What a single room is. (Where the map says that somebody lives or sells nothing has fallen.) */
  private home(r: number, folk: number, v: number): Home {
    const { map } = this.o;
    const kept = keptUp(map.mobFlags[r]!);
    const home = homeOf(map.names[r]!, folk, v, wasteAt(this.o, r) && !kept);
    return kept && home === 'fallen' ? 'elven' : home;
  }
  private house(g: number, l: readonly number[]): void {
    const { o } = this;
    const id = g + 1;
    const hole = this.grown.hole(l[0]!);
    const { map } = o;
    // (By where it stands and not by its number, or one house more in the land would change all after it.)
    const v = chance(map.x[l[0]!]!, map.y[l[0]!]!, 5);
    const seed = Math.floor(chance(map.x[l[0]!]!, map.y[l[0]!]!, 21) * 250) / 255;
    let folk = 0;
    {
      const votes = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const r of l) votes[folkAt(o, r)]!++;
      folk = votes.indexOf(Math.max(...votes));
    }
    const kin = l.length === 1 && !hole && PEASANTS.has(homeOf(map.names[l[0]!]!, folk, v)) ? this.kin(l[0]!) : l;
    const names = kin.map((r) => map.names[r]!);
    // (What is left of halls round an open yard is a hall, and no hut.)
    const hall = kin.length > 1 ? ({ hewn: 'dwarven', tiled: 'gabled', leafed: 'elven', boards: 'hovel' } as Partial<Record<string, Home>>)[roofOf(names, folk) ?? ''] : undefined;
    const inn = names.some((s) => /\b(inn|tavern|pony|pub)\b/i.test(s));
    let roofed = true;
    let skin = 0;
    // Dug into a hill, whose turf stands round it when it is open.
    let dug = hole;
    let shell: Shell | null = null;
    let sails: { face: number; high: number } | null = null;
    const [cx, cy] = [l.reduce((a, r) => a + map.x[r]!, 0) / l.length + 0.5, l.reduce((a, r) => a + map.y[r]!, 0) / l.length + 0.5];
    if (l.length === 1) {
      const r = l[0]!;
      const [x, y] = [map.x[r]!, map.y[r]!];
      const home = hole ? 'smial' : (hall ?? this.home(r, folk, v));
      dug = home === 'smial' || home === 'burrowed';
      shell = SHELLS.find((q) => q === home) ?? null;
      const own = TILED[landOf(o.atlas, r).roof];
      skin = of(own && TOWN.has(home) ? own : SKINS[home], chance(x, y, 8));
      let face = 1;
      for (const d of [2, 3, 0, 1]) if (this.side(r, d) !== SIDE.WALL && this.beside(r, d) >= 0 && o.inside[this.beside(r, d)] === OUTSIDE) face = d;
      if (hole && doorOf(o, r) >= 0) face = doorOf(o, r);
      const n = shapesOf(home);
      const other = n === 1 ? 0 : home === 'hive' ? hiveOf(map.names[r]!) : shapeAt(x, y, n);
      // (Its roof fills its room: houses.ts `FILLS`.)
      const s = home === 'flet' ? 0.98 + 0.08 * chance(x, y, 6) : 1;
      const [fx, fy] = footOf(home);
      const front = this.secrets(r, face, [fx * s, fy * s], id, seed) ? skin + HIDES : skin;
      if (home === 'mill') sails = { face, high: s * (0.94 + 0.16 * v) };
      if (home === 'smial') this.garden(r, face, skin, id, seed), this.add(`hole:${shapeAt(x, y, 2) ? 'hill' : 'tall'}`, x + 0.5, y + 0.5, FACE[face]! + this.goes(r), 1, 1.16 + 0.12 * v, front, id, seed);
      else this.add(`home:${home}${other ? `:${other + 1}` : ''}`, x + 0.5, y + 0.5, FACE[face]! + this.goes(r), s, s * (0.90 + 0.20 * v), front, id, seed);
    } else {
      // Hives, each on its own; a tower and what is built on to it are one keep.
      const hives = l.every((r) => HIVE.test(map.names[r]!));
      const keep = hole || hives || folk === FOLK.ELF || folk === FOLK.DWARF || folk === FOLK.ORC || folk === FOLK.HOBBIT ? -1 : l.findIndex((r) => KEEP.test(map.names[r]!) && !/\b(below|beneath|kitchen|hall|under|top)\b/i.test(map.names[r]!));
      const roof = hole ? 'turf' : hives ? 'boards' : ((q) => (keep === 0 && (q === 'tiled' || q === 'boards') ? 'hewn' : q))(roofOf(names, folk));
      dug = roof === 'turf';
      skin = roof === null ? YARDS[folk]! : roof === 'tiled' ? of(TILED[landOf(o.atlas, l[0]!).roof] ?? [0, 1, 2, 15], v) : roof === 'straw' ? (folk === FOLK.HOBBIT ? 5 : folk === FOLK.NORTH ? 9 : v < 0.5 ? 3 : 4) : roof === 'turf' ? 5 : roof === 'leafed' ? of(SKINS.elven, v) : roof === 'hewn' ? 8 : folk === FOLK.ORC ? 11 : 14;
      roofed = roof !== null;
      if (!roofed) this.bare.add(g);
      if (keep === 0 && roof === 'hewn') skin = of(SKINS.tower, v);
      if (hives) for (const r of l) { const n = hiveOf(map.names[r]!); this.add(`home:hive${n ? `:${n + 1}` : ''}`, map.x[r]! + 0.5, map.y[r]! + 0.5, FACE[Math.max(0, [0, 1, 2, 3].findIndex((d) => this.side(r, d) !== SIDE.WALL))]!, 1, 1, 0, id, seed); }
      else if (dug) for (const r of l) this.hill(r, new Set(l), skin, id, seed);
      else if (roof) {
        const h = l.map((r) => heightAt(o, map.x[r]! + 0.5, map.y[r]! + 0.5));
        // On a slope it follows the ground, all of it, so that its rooms' roofs are one.
        const level = Math.max(...h) - Math.min(...h) < LEVEL;
        const on = level ? '' : 'On';
        const in_ = new Set(l);
        let stacks = 0;
        let doors = 0;
        // A house that is wide both ways has long ridges side by side, along its longer way, with valleys between.
        const deep = l.length > 8 && l.some((r) => [0, 1, 2, 3].every((d) => in_.has(this.beside(r, d))));
        const span = (v: ArrayLike<number>): number => Math.max(...l.map((r) => v[r]!)) - Math.min(...l.map((r) => v[r]!));
        const long = span(map.x) >= span(map.y) ? 1 : 0;
        l.forEach((r, i) => {
          const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
          const [ax, ay] = level ? [cx, cy] : [x, y];
          const goes = [0, 2, 1, 3].map((d) => in_.has(this.beside(r, d)));
          const along = goes.map((g, i) => g && i % 2 === long);
          const rows = deep && along.includes(true);
          const p = pieceFor(rows ? along : goes);
          const its = this.goes(r, in_);
          if (deep) for (const d of long ? [0] : [2]) if (in_.has(this.beside(r, d))) this.add(`valley${on}:${roof}`, x + DX[d]! * 0.5, y + DY[d]! * 0.5, long ? 0 : Math.PI / 2, 1, 1, skin, id, seed, ax, ay);
          if (i === keep && (roof === 'hewn' || roof === 'tiled')) this.add('home:tower', x, y, its, 1.05, 1.2, of(SKINS.tower, v), id, seed);
          else if (p) this.add(`hall${on}:${roof}:${p.piece}`, x, y, p.turn + its, 1, 1, skin, id, seed, ax, ay);
          if (!deep && goes[0] && goes[1] && in_.has(o.room[(map.y[r]! + 1 - o.y0) * o.w + map.x[r]! + 1 - o.x0]!)) this.add(`fill${on}:${roof}`, x + 0.499, y + 0.499, 0, 1, 1, skin, id, seed, ax, ay);
          if (roof === 'leafed' && p?.piece === 'end') {
            const d = FACE.findIndex((t) => Math.abs(Math.sin((t - p.turn) / 2)) < 0.1);
            if (this.beside(r, d) < 0 || !this.grown.home(this.beside(r, d))) this.add(`tip${on}:${roof}`, x, y, p.turn + its, 1, 1, skin, id, seed, ax, ay);
          }
          for (let d = 0; d < 4; d++) {
            const to = this.beside(r, d);
            if (in_.has(to)) continue;
            if (this.side(r, d) !== SIDE.WALL && (to < 0 || o.inside[to] === OUTSIDE)) {
              this.add(`${inn && !doors++ ? 'inn' : 'porch'}${on}:${roof}`, x, y, FACE[d]! + its, 1, 1, this.secret(r, d) ? skin + HIDES : skin, id, seed, ax, ay);
            } else if (d !== 0 && stacks < Math.ceil(l.length / 4) && chance(g, i * 4 + d, 31) < 0.5 && (to < 0 || o.inside[to] === OUTSIDE)) {
              stacks++;
              if (roof !== 'leafed') this.add(`stack${on}:${roof}`, x, y, FACE[d]! + its, 1, 1, skin, id, seed, ax, ay);
            }
          }
        });
      }
    }
    if (sails) this.sails(l[0]!, sails, id, seed);
    for (const r of l) this.inside(r, dug ? FOLK.HOBBIT : folk, skin, roofed ? -id : 0, seed, dug, shell);
  }
  /** A mill's sails: where nothing stands in their way, sooner into the wind (it comes from the east: live.ts) than not, and rather not before its door. */
  private sails(r: number, { face, high }: { face: number; high: number }, id: number, seed: number): void {
    const { o } = this;
    const { mills } = this.out;
    const [x, y] = [o.map.x[r]!, o.map.y[r]!];
    const built = (i: number, j: number): boolean => { const q = o.room[(y + j - o.y0) * o.w + x + i - o.x0] ?? -1; return q >= 0 && (o.inside[q] !== OUTSIDE || this.grown.over(q)); };
    let [best, most, long] = [face, -Infinity, 0.5];
    for (const [i, d] of [2, 1, 0, 3].entries()) {
      const [dx, dy] = [DX[d]!, DY[d]!];
      // (Beside it or before its neighbours there is room for shorter ones only; another's before the same side would meet them.)
      const tight = built(dy, dx) || built(-dy, -dx) || built(dx + dy, dy + dx) || built(dx - dy, dy - dx);
      let met = false;
      for (let m = 0; m < mills.length; m += 7) if (Math.hypot(mills[m]! - x - 0.5, mills[m + 1]! - y - 0.5) < 1.5 && mills[m + 3] === FACE[d]) met = true;
      const rises = heightAt(o, x + 0.5 + dx * 0.6, y + 0.5 + dy * 0.6) - heightAt(o, x + 0.5, y + 0.5) > 0.12;
      const good = -(built(dx, dy) ? 100 : 0) - (met ? 20 : 0) - (rises ? 6 : 0) - (d === face ? 3 : 0) - (tight ? 2 : 0) - i;
      if (good > most) [best, most, long] = [d, good, tight ? 0.47 : 0.6];
    }
    mills.push(x + 0.5, y + 0.5, 0.76 * high * LOW, FACE[best]!, long, /\b(ruin(s|ed)?|broken|burned)\b/i.test(o.map.names[r]!) ? -0.1 - 0.5 * seed : 0.01 + seed * 0.98, id);
  }
  /** A closed house's hidden doors in other walls than its front; true: its front's is one. `foot`: how far out its walls are, as its front is turned. */
  private secrets(r: number, face: number, foot: readonly [number, number], id: number, seed: number, in_?: ReadonlySet<number>): boolean {
    let front = false;
    for (let d = 0; d < 4; d++) {
      if (this.side(r, d) === SIDE.WALL || !this.secret(r, d) || in_?.has(this.beside(r, d))) continue;
      if (d === face) front = true;
      else {
        const out = foot[d >> 1 === face >> 1 ? 1 : 0] + 0.012;
        this.add('yard:doorSecret', this.o.map.x[r]! + 0.5 + DX[d]! * out, this.o.map.y[r]! + 0.5 + DY[d]! * out, FACE[d]!, 1, 1, SECRET, id, seed);
      }
    }
    return front;
  }
  /** One room of a hole of several, closed: a front with a door where one goes out, else grass, here and there with a chimney. */
  private hill(r: number, all: ReadonlySet<number>, skin: number, id: number, seed: number): void {
    const { o } = this;
    const [x, y] = [o.map.x[r]!, o.map.y[r]!];
    const face = this.grown.hole(r) ? doorOf(o, r) : [1, 2, 3, 0].find((d) => { const to = this.beside(r, d); return !all.has(to) && this.side(r, d) !== SIDE.WALL && to >= 0 && o.inside[to] === OUTSIDE; }) ?? -1;
    const what: Hole = face < 0 ? (chance(x, y, 12) < 0.3 ? 'knoll' : 'grass') : shapeAt(x, y, 2) ? 'hill' : 'tall';
    this.add(`hole:${what}`, x + 0.5, y + 0.5, (face < 0 ? 0 : FACE[face]!) + this.goes(r, all), 1, 1.16 + 0.12 * chance(x, y, 6), this.secrets(r, face, [0.47, 0.47], id, seed, all) ? skin + HIDES : skin, id, seed);
    if (face >= 0) this.garden(r, face, skin, id, seed);
    const [e, n] = [this.beside(r, 2), this.beside(r, 0)];
    if (all.has(e) && all.has(n) && all.has(this.beside(n, 2))) this.add('hole:swell', x + 0.99, y + 0.99, 0, 1, 1, skin, id, seed);
  }

  /** Before a hole that is closed. */
  /** Close to the hobbits' houses, on the sides where no room is: what is grown, and the washing. */
  private plots(): void {
    const { o, grown } = this;
    const { map } = o;
    const had = new Set<number>();
    for (let r = 0; r < map.roomCount; r++) {
      if (map.z[r] !== 0 || o.inside[r] !== BUILDING || !grown.home(r) || folkAt(o, r) !== FOLK.HOBBIT) continue;
      for (let d = 0; d < 4; d++) {
        const [x, y] = [map.x[r]! + DX[d]!, map.y[r]! + DY[d]!];
        const c = (y - o.y0) * o.w + x - o.x0;
        if (o.room[c] !== -1 || had.has(c) || chance(x, y, 180) > 0.62 || !grown.dry(x + 0.5, y + 0.5, 0.45)) continue;
        had.add(c);
        const seed = Math.floor(chance(x, y, 21) * 250) / 255;
        const v = chance(x, y, 181);
        // (Side by side along the wall: what lies further out is not of the game, and grey.)
        const put = (what: Yard, out: number, along: number, size: number): void => {
          const [px, py] = [x + 0.5 + DX[d]! * out + (d < 2 ? along : 0), y + 0.5 + DY[d]! * out + (d < 2 ? 0 : along)];
          this.add(`yard:${what}`, px, py, d < 2 ? 0 : Math.PI / 2, size, size * 0.85, YARDS[FOLK.HOBBIT]!, 0, seed);
          this.spot(px, py, 0, 0.22, 0.22, SPOT.ROUND, 0.4);
        };
        const side = chance(x, y, 182) < 0.5 ? -1 : 1;
        put('cabbages', -0.36, side * 0.23, 1.3);
        put(v < 0.4 ? 'beans' : v < 0.85 ? 'washing' : 'wheelbarrow', -0.36, -side * 0.23, 1.3);
      }
    }
  }
  private garden(r: number, face: number, skin: number, id: number, seed: number): void {
    this.add('hole:garden', this.o.map.x[r]! + 0.5, this.o.map.y[r]! + 0.5, FACE[face]!, 1, 1, skin, id, seed);
  }

  private inside(r: number, folk: number, skin: number, group: number, seed: number, dug = false, shell: Shell | null = null): void {
    const { o } = this;
    const [x, y] = [o.map.x[r]!, o.map.y[r]!];
    const at = group < 0 ? 'in' : 'on';
    const put = (what: Inner | `dug:${Hole}` | `shell:${Shell}${ShellPart}`, px: number, py: number, turn: number): void => this.add(`${at}:${what}`, px, py, turn, 1, 1, skin, group, seed);
    // (Hobbits have flags under their kitchens, and boards elsewhere.)
    if (dug && /^(kitchen|bakery|store|smithy)$/.test(useOf(o.map.names[r]!, o.map.mobFlags[r]))) this.add(`${at}:floor`, x + 0.5, y + 0.5, 0, 1, 1, FLAGS, group, seed);
    else put(shell ? `shell:${shell}Floor` : 'floor', x + 0.5, y + 0.5, 0);
    const wall = shell ? 0.465 : 0.5;
    const free: number[] = [];
    const outer: boolean[] = [];
    for (let d = 0; d < 4; d++) {
      const to = this.beside(r, d);
      const s = this.side(r, d);
      if (s === SIDE.WALL) free.push(d);
      const same = to >= 0 && this.grown.home(to) && this.grown.group[to] === this.grown.group[r];
      outer.push(!same);
      if (same && (d === 1 || d === 3)) continue;
      const [mx, my, turn] = [x + 0.5 + DX[d]! * wall, y + 0.5 + DY[d]! * wall, dug ? AWAY[d]! : d < 2 ? 0 : Math.PI / 2];
      if (dug) put(`dug:${same ? (s === SIDE.WALL ? 'wall' : 'way') : s === SIDE.WALL ? 'bank' : 'bankWay'}`, mx, my, turn);
      else if (shell) put(`shell:${shell}${s === SIDE.WALL ? 'Wall' : 'Gap'}`, x + 0.5, y + 0.5, AWAY[d]!);
      // (Between two rooms of a house that nothing parts nothing stands.)
      else if (s === SIDE.WALL) put('wallIn', mx, my, turn);
      else if (!same || s === SIDE.DOOR || s === SIDE.HIDDEN) put('wallGap', mx, my, turn);
      if (s === SIDE.DOOR || s === SIDE.HIDDEN) {
        const from = (o.side[r * 4 + d]! & 7) === s ? [r, d] : [to, d ^ 1];
        this.add(`${at}:${dug ? 'dug:leaf' : 'doorIn'}`, mx, my, turn, 1, 1, s === SIDE.HIDDEN || (from[0]! >= 0 && this.hidden(from[0]!, from[1]!)) ? SECRET : skin, group, seed);
      }
    }
    // The hill goes round its corners, where no other room of it is.
    const across = (qx: number, qy: number): boolean => { const to = o.room[(y + qy - o.y0) * o.w + x + qx - o.x0] ?? -1; return to >= 0 && this.grown.home(to) && this.grown.group[to] === this.grown.group[r]; };
    if (dug) for (const [q, [qx, qy]] of QUARTER.entries()) if (outer[qy > 0 ? 0 : 1] && outer[qx > 0 ? 2 : 3] && !across(qx, qy)) put('dug:bankTurn', x + 0.5 + qx * 0.5, y + 0.5 + qy * 0.5, (q * Math.PI) / 2);
    // (A coach has its benches, and no room for more.)
    if (shell !== 'coach') this.furnish(r, folk, free, at, skin, group, seed);
  }
  /** What the room is used for, along its walls (`free`) and in its corners. */
  private furnish(r: number, folk: number, free: number[], at: string, skin: number, group: number, seed: number, cave: InRock | null = null): void {
    const [x, y] = [this.o.map.x[r]!, this.o.map.y[r]!];
    // (The rock's walls are thicker than a house's.)
    const rock = at === 'rock';
    const thick = rock ? 0.05 : 0;
    // (Not before a way up or down.)
    const stairs = stairsOf(this.o);
    const clear = (u: number, w: number, wide: number, deep = wide): boolean => ![-1, 0, 1].some((i) => [-1, 0, 1].some((j) => onStairs(stairs, r, u + i * wide, w + j * deep)));
    const deep = (what: Inner): what is Deep => (DEEPS as readonly string[]).includes(what);
    const skinOf = (what: Deep): number => DEEP + (what === 'crystals' ? HUE.CRYSTAL : what === 'fungi' ? (cave!.shine === SHINE.MOSS ? HUE.GLOW : HUE.CAP) : cave!.look);
    // (No two heaps or roots are one another's likeness: each of a size and a turn of its own.)
    const put = (what: Inner, px: number, py: number, turn: number): void => {
      if (deep(what)) this.add(`${at}:${what}`, px, py, turn + (OWN_TURN.has(what) ? (chance(x, y, 132) - 0.5) * 0.7 : 0), what === 'rails' ? 1 : 0.86 + 0.26 * chance(x, y, 133), what === 'rails' ? 1 : 0.8 + 0.4 * chance(x, y, 134), skinOf(what), group, chance(x, y, 135));
      else this.add(`${at}:${what}`, px, py, turn, 1, 1, skin, group, seed);
    };
    const mobs = this.o.map.mobFlags[r]!;
    const use = useOf(this.o.map.names[r]!, mobs);
    if (keptUp(mobs)) folk = folk === FOLK.RUIN ? FOLK.MEN : folk === FOLK.FALLEN ? FOLK.ELF : folk;
    const had = new Set<Inner>();
    const hung = new Set<number>();
    // (What says what the room is comes first, and to the north, where it is best seen: they are taken from the end.)
    const late = (north: boolean, k: number): number => chance(x, y, k) + (north ? 1 : 0);
    const corners = (cave?.pillars ? [] : [0, 1, 2, 3].filter((q) => q !== cave?.taken)).sort((a, b) => late(a < 2, 100 + a) - late(b < 2, 100 + b));
    const walls = free.sort((a, b) => late(a !== 1, 110 + a) - late(b !== 1, 110 + b));
    let left = use === 'plain' ? 1 : 6;
    const things: (readonly [Inner, 'w' | 'c' | 'm'])[] = [];
    // (Its own words first: what lies in a cave tells more of it than what somebody keeps there.)
    if (cave) for (const d of cave.deeps) things.push([d, STANDS_AT[d]]), left++;
    if (!cave?.plain) things.push(...FURNISH[use]);
    for (const [i, [was, where]] of things.entries()) {
      const its = deep(was) ? was : instead(was, folk, had);
      const what = cave?.wild && its && WILD[its] !== undefined ? WILD[its]! : its;
      if (!what || !left || (what !== was && cave?.wild && what !== 'pallet' && had.has(what))) continue;
      if (what === 'rails') {
        // Only where the way goes straight through: along it.
        const goes = [0, 1, 2, 3].map((d) => this.side(r, d) !== SIDE.WALL);
        const along = goes[0] && goes[1] ? 1 : goes[2] && goes[3] ? 0 : -1;
        if (along >= 0) put(what, x + 0.5, y + 0.5, along * Math.PI / 2);
        continue;
      }
      had.add(what);
      if (where === 'm') {
        put(what, x + 0.5, y + 0.5, chance(x, y, 120) < 0.5 ? 0 : Math.PI / 2);
        continue;
      }
      left--;
      if (where === 'w') {
        // As near the middle of a wall as it can stand.
        const wide = WIDE[what] ?? 0.1;
        let at_: [number, number] | null = null;
        let d = -1;
        while (!at_ && walls.length) {
          d = walls.pop()!;
          // (From the south one sees the back of what hangs on that wall.)
          if (d === 1 && (what === 'banner' || what === 'antlers' || what === 'maps')) {
            walls.unshift(d);
            if (walls.length === 1) break;
            continue;
          }
          for (const off of [0, -0.09, 0.09, -0.16, 0.16]) {
            const [u, w] = [0.5 + DX[d]! * (0.405 - thick) + Math.abs(DY[d]!) * off, 0.5 + DY[d]! * (0.405 - thick) + Math.abs(DX[d]!) * off];
            if (Math.abs(off) + wide > 0.43 - thick || !clear(u, w, d < 2 ? wide : 0.06, d < 2 ? 0.06 : wide)) continue;
            at_ = [u, w];
            break;
          }
        }
        // (A cell with a door in every wall: beside one of them.)
        if (!at_ && what === 'chains') for (const [e, off] of [[0, -0.34], [2, -0.34], [3, 0.34], [0, 0.34]] as const) {
          const [u, w] = [0.5 + DX[e]! * (0.405 - thick) + Math.abs(DY[e]!) * off, 0.5 + DY[e]! * (0.405 - thick) + Math.abs(DX[e]!) * off];
          const s = this.side(r, e);
          if (hung.has(e * 2 + (off > 0 ? 1 : 0)) || (s !== SIDE.WALL && s !== SIDE.DOOR && s !== SIDE.HIDDEN) || !clear(u, w, 0.1)) continue;
          hung.add(e * 2 + (off > 0 ? 1 : 0));
          [d, at_] = [e, [u, w]];
          break;
        }
        if (!at_) continue;
        const [px, py] = [x + at_[0], y + at_[1]];
        put(what, px, py, AWAY[d]!);
        const shines = SHINES[what];
        if (!rock && shines) this.spot(px - DX[d]! * 0.18, py - DY[d]! * 0.18, 0, 0.42 * shines, 0.42 * shines, SPOT.GLOW, Math.min(1, shines), 1);
      } else {
        const wide = what === 'bed' ? 0.13 : 0.09;
        // (Crystals that shine stand where their light is: rock.ts.)
        if (what === 'crystals' && cave?.shine === SHINE.CRYSTAL && corners.includes(1)) corners.push(...corners.splice(corners.indexOf(1), 1));
        let q = corners.pop();
        while (q !== undefined && !clear(0.5 + QUARTER[q]![0] * 0.33, 0.5 + QUARTER[q]![1] * 0.33, wide)) q = corners.pop();
        if (q === undefined) continue;
        const [qx, qy] = QUARTER[q]!;
        const out = (what === 'pillar' ? 0.36 : what === 'bed' ? 0.31 : 0.325) - thick;
        const shines = SHINES[what];
        if (!rock && shines) this.spot(x + 0.5 + qx * 0.28, y + 0.5 + qy * 0.28, 0, 0.42 * shines, 0.42 * shines, SPOT.GLOW, shines, 1);
        put(what, x + 0.5 + qx * ((what === 'bed' && q % 2 === 0 ? 0.37 - thick : out)), y + 0.5 + qy * ((what === 'bed' && q % 2 === 1 ? 0.37 - thick : out)), q * (Math.PI / 2) + (what === 'round' ? i : 0));
      }
    }
  }

  /** Elves lay flags where they walk: courts with whole corners, and paths from them to doors and into the gardens. */
  private walks(r: number, court: boolean): void {
    const { o } = this;
    const [x, y] = [o.map.x[r]! + 0.5, o.map.y[r]! + 0.5];
    const laid = (q: number): boolean => q >= 0 && o.inside[q] === OUTSIDE && terrainOf(o, q) === T.CITY;
    const to = [0, 1, 2, 3].map((d) => this.beside(r, d));
    if (court) {
      for (const [d, e] of [[0, 2], [1, 2]] as const) if (laid(to[d]!) && laid(to[e]!) && laid(this.beside(to[d]!, e))) this.spot(x + 0.5, y + (d ? -0.5 : 0.5), 0, 0.3, 0.3, SPOT.PAVED, 1, 1);
      return;
    }
    // (A garden: only that beside a court or a house.)
    const goes = [0, 1, 2, 3].filter((d) => this.side(r, d) !== SIDE.WALL && to[d]! >= 0);
    if (!goes.some((d) => laid(to[d]!) || o.inside[to[d]!] === BUILDING)) return;
    for (const d of goes) {
      const on = laid(to[d]!) || o.inside[to[d]!] === BUILDING;
      const half = on ? 0.36 : 0.27;
      const [dx, dy] = [DX[d]!, DY[d]!];
      this.spot(x + dx * (half - 0.12), y + dy * (half - 0.12), 0, dx ? half : 0.15, dy ? half : 0.15, SPOT.PAVED, on ? 1 : 0.85, 1);
    }
  }

  /** A floor of boards with a rail, high among the crowns: no lawn and no paving. */
  private flet(r: number, seed: number): void {
    const [x, y] = [this.o.map.x[r]! + 0.5, this.o.map.y[r]! + 0.5];
    const put = (what: Yard, px: number, py: number, turn: number): void => this.add(`yard:${what}`, px, py, turn, 1, 1, YARDS[FOLK.ELF]!, 0, seed);
    // (The shade it throws on what is below it.)
    this.spot(x + 0.05, y - 0.05, 0, 0.5, 0.5, SPOT.ROUND, 0.95);
    put('talan', x, y, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const d = i % 2 ? -1 : [2, 0, 3, 1][i / 2]!;
      const open = d >= 0 && this.side(r, d) !== SIDE.WALL;
      put(open ? 'talanEdge' : 'talanRail', x + c * (TALAN - 0.012), y + s * (TALAN - 0.012), a - Math.PI / 2);
      if (open) put('gangway', x + c * (TALAN + 0.06), y + s * (TALAN + 0.06), a - Math.PI / 2);
    }
  }
  /** Over the land, where one stands up in a tree. */
  private aloft(r: number): void {
    const { o } = this;
    const { map } = o;
    const what = aloftAt(o, r);
    if (!what) return;
    const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
    const foot = footAt(o, r, what);
    const seed = Math.floor(chance(x, y, 21) * 250) / 255;
    const skin = YARDS[golden(o, r) || what === 'swan' ? FOLK.ELF : FOLK.HOBBIT]!;
    const put = (piece: string, px: number, py: number, turn: number): void => this.add(`up${map.z[r]!}:${piece}`, px, py, turn, 1, 1, skin, 0, seed, foot, 0);
    const ways = waysAt(o, r);
    if (what === 'swan') return put('swan', x, y, ways[0] || ways[1] ? Math.PI / 2 : 0);
    // (Its low side is where one goes on.)
    if (what === 'rope') return put('bridge', x, y, ways[0] || ways[1] ? Math.PI / 2 : 0);
    if (isBody(what)) {
      const joined = bodyBeside(o, r).reduce((n, q, d) => n | (q >= 0 ? 1 << d : 0), 0);
      return put(`${what}:${joined}${stonyAt(o, r) ? 's' : 't'}${chance(x, y, 12) < 0.5 ? 0 : 1}`, x, y, joined ? 0 : FACE[ways.includes(true) ? ways.indexOf(true) : 1]!);
    }
    put(what === 'flet' ? 'tree' : 'boughs', x, y, 0);
    if (what !== 'flet') return;
    put('talan', x, y, 0);
    const beside = besideAt(o, r);
    // (Some have none, says the map: their people have lived high up for long.)
    const railed = !unrailed(map, r);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const d = i % 2 ? -1 : [2, 0, 3, 1][i / 2]!;
      if (d >= 0 && ways[d]) put('talanEdge', x + c * (TALAN - 0.012), y + s * (TALAN - 0.012), a - Math.PI / 2);
      else if (railed) put('talanRail', x + c * (TALAN - 0.012), y + s * (TALAN - 0.012), a - Math.PI / 2);
      if (d >= 0 && beside[d]! >= 0) put('gangway', x + c * (TALAN + 0.06), y + s * (TALAN + 0.06), a - Math.PI / 2);
    }
  }
  private outside(r: number): void {
    const { o, grown } = this;
    const { map } = o;
    const [x, y] = [map.x[r]!, map.y[r]!];
    const t = terrainOf(o, r);
    if (grown.plunges.has(r) || /^(deck|aft)$/.test(grown.ship.get(r) ?? '')) return;
    if (grown.over(r) || grown.bridges.has(r)) return this.spans(r);
    if (grown.gone(r)) return;
    if (isWet(t)) return this.ford(r);
    const folk = folkAt(o, r);
    const name = map.names[r]!;
    const skin = YARDS[folk]!;
    const seed = Math.floor(chance(x, y, 21) * 250) / 255;
    if (isFlet(map, o, r)) return this.flet(r, seed);
    // (Hobbits' lanes are of earth and gravel.)
    if (t === T.CITY && !this.place?.tidy && folk !== FOLK.HOBBIT) this.spot(x + 0.5, y + 0.5, 0, 0.66, 0.66, SPOT.PAVED, folk === FOLK.ORC ? 0.62 : folk === FOLK.RUIN || folk === FOLK.FALLEN ? 0.8 : 1, folk === FOLK.ELF || folk === FOLK.DWARF ? 1 : 0);
    if (folk === FOLK.ELF) this.walks(r, t === T.CITY);
    const shut: number[] = [];
    for (let d = 0; d < 4; d++) {
      const to = this.beside(r, d);
      const s = this.side(r, d);
      if (s === SIDE.WALL) shut.push(d);
      const [mx, my, turn] = [x + 0.5 + DX[d]! * 0.5, y + 0.5 + DY[d]! * 0.5, d < 2 ? 0 : Math.PI / 2];
      const both = to >= 0 && o.inside[to] === OUTSIDE;
      if (both && (d === 1 || d === 3)) continue;
      if (grown.over(to) || grown.gone(to)) continue;
      if (s === SIDE.DOOR || s === SIDE.HIDDEN) {
        const mine = (o.side[r * 4 + d]! & 7) === s;
        const secret = s === SIDE.HIDDEN || (mine ? this.hidden(r, d) : to >= 0 && this.hidden(to, d ^ 1));
        // (A house has its own door, violet when it is hidden: `house`. What has no roof has gates.)
        if (to >= 0 && this.grown.home(to) && !this.bare.has(this.grown.group[to]!)) continue;
        // (It stands in the rock where that is, else in what its name says, else in the fence or the wall that people there make.)
        const called = map.doorNames.get(r * DIR_COUNT + d) ?? (to < 0 ? '' : map.doorNames.get(to * DIR_COUNT + (d ^ 1))) ?? '';
        const rock = [t, to < 0 ? t : map.terrain[to]!].includes(T.MOUNTAINS);
        const gate = to >= 0 && inRock(o.inside[to]!) ? 'gateRock' : CALLED.find(([re]) => re.test(called))?.[1] ?? (GATES[folk] === 'gateHewn' ? 'gateHewn' : rock ? 'gateRock' : GATES[folk] === 'gatePale' && t === T.CITY ? 'gateWall' : GATES[folk]!);
        this.add(`yard:${gate}`, mx, my, turn, 1, 1, secret ? SECRET : skin, 0, WOODEN);
        continue;
      }
      if (!both || s !== SIDE.WALL) continue;
      const b = map.terrain[to]!;
      const hilly = t === T.MOUNTAINS || b === T.MOUNTAINS || (t === T.HILLS && b === T.HILLS);
      if (isWet(b) || hilly) continue;
      const town = t === T.CITY || b === T.CITY;
      const wood = t === T.FOREST || b === T.FOREST;
      const lane = t === T.ROAD || b === T.ROAD || chance(x >> 3, y >> 3, 7) < 0.4;
      const edge = !town && !wood && !lane ? edgeOf(o, r) : null;
      if (!town && (wood || !lane) && edge !== 'hedge' && edge !== 'bank') continue;
      const w = edge === 'hedge' || edge === 'bank' ? edge : !town && folk !== FOLK.ELF && folk !== FOLK.DWARF && folk !== FOLK.RUIN && folk !== FOLK.FALLEN ? (folk === FOLK.HOBBIT ? 'hedge' : chance(x >> 2, y >> 2, 8) < 0.5 ? 'rail' : 'drystone') : !town && folk === FOLK.ELF ? 'hedge' : folk === FOLK.HOBBIT && chance(x >> 2, y >> 2, 9) < 0.35 ? 'drystone' : WALLS[folk]!;
      this.add(`yard:${w}`, mx, my, turn, 1, 1, skin, 0, seed);
      this.spot(mx, my, turn, 0.5, 0.03, SPOT.BOX, 0.62);
    }

    if (!this.place?.busy?.has(map.extId[r]!)) this.fronts(r, folk);
    if (this.place?.tidy) return;
    // The small things, in the corners between closed sides: nobody walks there.
    const dry = (i: number): boolean => [0.33, 0.42].every((k) => grown.dry(x + 0.5 + QUARTER[i]![0] * k, y + 0.5 + QUARTER[i]![1] * k, 0.24));
    const corner = (k: number): [number, number, number] | null => {
      const q = QUARTER.map((_, i) => i).filter((i) => !this.taken(r, i) && shut.includes(QUARTER[i]![0] > 0 ? 2 : 3) && shut.includes(QUARTER[i]![1] > 0 ? 0 : 1) && dry(i));
      if (!q.length) return null;
      const i = q[Math.floor(chance(x, y, 130 + k) * q.length)]!;
      return [x + 0.5 + QUARTER[i]![0] * 0.33, y + 0.5 + QUARTER[i]![1] * 0.33, i * (Math.PI / 2)];
    };
    const any = (k: number): [number, number, number] | null => {
      const q = [0, 1, 2, 3].filter((i) => !this.taken(r, i) && dry(i));
      if (!q.length) return null;
      const i = q[Math.floor(chance(x, y, 140 + k) * q.length)]!;
      return [x + 0.5 + QUARTER[i]![0] * 0.345, y + 0.5 + QUARTER[i]![1] * 0.345, i * (Math.PI / 2)];
    };
    const v = chance(x, y, 150);
    const lay = grown.lay[(y - o.y0) * o.w + x - o.x0]!;
    const set = (what: Yard, p: [number, number, number] | null, shade = 0.12, sk = skin): void => {
      if (!p) return;
      this.add(`yard:${what}`, p[0], p[1], p[2], 1, 1, sk, 0, seed);
      this.spot(p[0], p[1], 0, shade * 2.1, shade * 2.1, SPOT.ROUND, 0.7);
    };
    if (campAt(o, r)) set('campfire', [x + CAMP_AT[0], y + CAMP_AT[1], seed * 6.28], 0.07);
    // On the downs the dead lie under long mounds, and stones stand.
    if (landOf(o.atlas, r).id === 'barrow-downs' && t !== T.ROAD && t !== T.CITY) {
      const named = /\bbarrows?\b/i.test(name) && !/barrow-downs/i.test(name);
      const what: Yard | null = named || v < 0.06 ? 'barrowDoor' : v < 0.17 ? 'barrow' : v < 0.27 ? 'stones' : null;
      if (what) {
        // (A field of them: in all the corners that nobody needs.)
        const at = [0, 1, 2, 3].filter((i) => !this.taken(r, i) && dry(i)).slice(0, named ? 3 : 1);
        at.forEach((i, n) => {
          const [px, py] = [x + 0.5 + QUARTER[i]![0] * 0.34, y + 0.5 + QUARTER[i]![1] * 0.34];
          this.add(`yard:${n === 1 ? 'barrow' : what}`, px, py, Math.floor(chance(x, y, 160 + n) * 4) * (Math.PI / 2) + 0.2 * (v - 0.5), 1 - 0.13 * n, 1 - 0.1 * n, skin, 0, seed);
          this.spot(px, py, 0, 0.23, 0.23, SPOT.ROUND, 0.5);
        });
        return;
      }
    }
    if (/\b(fountain)\b/i.test(name)) return set('fountain', any(1), 0.2);
    if (/\b(well)\b/i.test(name)) return set('well', any(1), 0.14, folk === FOLK.MEN ? [0, 2, 15][Math.floor(v * 3)]! : skin);
    if (/\b(statue|monument|memorial)\b/i.test(name)) return set('statue', any(1), 0.1);
    if (/\b(market|bazaar|fair)\b/i.test(name) && t === T.CITY) { set('stall', any(1), 0.2, [0, 1, 2, 15][Math.floor(v * 4)]!); return; }
    const nearHouse = [0, 1, 2, 3].some((d) => this.beside(r, d) >= 0 && o.inside[this.beside(r, d)] === BUILDING);
    if (folk === FOLK.HOBBIT && nearHouse && t !== T.ROAD && v < 0.75) {
      // What grows and hangs behind a hobbit's house.
      const what: readonly Yard[] = ['cabbages', 'beans', 'washing', 'wheelbarrow', 'cabbages', 'flowers', 'beans', 'bench'];
      return set(what[Math.floor(chance(x, y, 153) * what.length)]!, corner(3), 0.13);
    }
    if (t === T.CITY) {
      if (v < 0.24 && folk !== FOLK.RUIN && folk !== FOLK.FALLEN && folk !== FOLK.ORC && folk !== FOLK.HOBBIT) {
        const p = corner(2) ?? any(2);
        if (!p) return;
        const q = QUARTER[Math.round(p[2] / (Math.PI / 2))]!;
        const [lx, ly] = [x + 0.5 + q[0] * 0.42, y + 0.5 + q[1] * 0.42];
        const elf = folk === FOLK.ELF;
        this.add(`yard:${elf ? 'lampElf' : folk === FOLK.DWARF ? 'lampHewn' : 'lamp'}`, lx, ly, p[2] + Math.PI * 1.25, 1, 1, skin, 0, 1);
        this.spot(lx - q[0] * 0.07, ly - q[1] * 0.07, 0, elf ? 0.85 : 0.75, elf ? 0.85 : 0.75, SPOT.GLOW, 0.72, 1);
      } else if (v < 0.62) {
        const what: readonly Yard[] = folk === FOLK.HOBBIT ? ['flowers', 'bench', 'flowers', 'logs'] : folk === FOLK.ELF ? ['flowers', 'flowers', 'bench', 'statue'] : folk === FOLK.DWARF ? ['crates', 'statue', 'crates'] : folk === FOLK.ORC ? ['logs', 'crates'] : folk === FOLK.RUIN ? ['crates'] : ['crates', 'cart', 'washing', 'crates', 'bench', 'flowers', 'stall', 'washing', 'logs'];
        set(what[Math.floor(chance(x, y, 151) * what.length)]!, corner(3), 0.13);
      }
    } else if (nearHouse && v < 0.42) {
      const farm = /\b(farm|barn|field|mill|yard)\b/i.test(name);
      const what: readonly Yard[] = folk === FOLK.ORC ? ['logs'] : folk === FOLK.ELF ? ['flowers', 'bench'] : farm ? ['bales', 'cart', 'crates'] : ['logs', 'flowers', 'crates', 'bench', 'washing'];
      set(what[Math.floor(chance(x, y, 152) * what.length)]!, corner(4), 0.12);
    } else if (t === T.ROAD && 4 - shut.length >= 3 && v < 0.4) set('signpost', any(5), 0.05);
    else if (t === T.FIELD && /\b(farm|hay|field)\w*\b/i.test(name) && v < 0.12 && !tilled(lay)) set('bales', any(6), 0.14);
    else if (tilled(lay) === LAY.WHEAT && v < 0.22) set('bales', any(6), 0.14);
    else if (tilled(lay) && tilled(lay) !== LAY.ORCHARD && tilled(lay) !== LAY.VINES && v > 0.9) set('scarecrow', any(6), 0.06);
  }

  /** What people have before their houses, along the wall towards a street and beside their doors: a bench, a bed of flowers, crates, firewood, in a town a cart too. Low, and off everybody's way. */
  private fronts(r: number, folk: number): void {
    const { o } = this;
    if (o.inside[r] !== OUTSIDE || folk === FOLK.RUIN || folk === FOLK.FALLEN || folk === FOLK.ORC || isWet(terrainOf(o, r))) return;
    const [x, y] = [o.map.x[r]!, o.map.y[r]!];
    const what: readonly Yard[] = folk === FOLK.ELF ? ['flowers', 'flowers', 'bench'] : folk === FOLK.DWARF ? ['crates', 'crates', 'bench'] : folk === FOLK.HOBBIT ? ['flowers', 'bench', 'flowers', 'logs'] : ['bench', 'flowers', 'crates', 'flowers', 'logs', 'crates'];
    for (let d = 0; d < 4; d++) {
      const to = this.beside(r, d);
      // (A place that sets out its own things has enough of them.)
      const town = terrainOf(o, r) === T.CITY && !this.place?.busy, door = this.side(r, d) === SIDE.DOOR || this.side(r, d) === SIDE.OPEN;
      if ((this.side(r, d) !== SIDE.WALL && !(town && door)) || to < 0 || !this.grown.home(to) || chance(x, y, 180 + d) > (town ? 0.7 : 0.55)) continue;
      const k = chance(x, y, 184 + d) < 0.5 ? -1 : 1, off = (door ? 0.375 : 0.24) * k;
      const corner = QUARTER.findIndex((q) => (d < 2 ? q[1] === DY[d] && q[0] === k : q[0] === DX[d] && q[1] === k));
      if (corner >= 0 && this.taken(r, corner)) continue;
      const it = town && !door && (folk === FOLK.MEN || folk === FOLK.HOBBIT || folk === FOLK.NORTH) && chance(x, y, 196 + d) < 0.22 ? 'cart' : what[Math.floor(chance(x, y, 188 + d) * what.length)]!, deep = it === 'cart' ? 0.32 : it === 'flowers' ? 0.37 : 0.395, size = door ? 0.62 : 0.92;
      const [px, py] = [x + 0.5 + (d < 2 ? off : DX[d]! * deep), y + 0.5 + (d < 2 ? DY[d]! * deep : off)];
      if (!this.grown.dry(px, py, 0.3)) continue;
      this.add(`yard:${it}`, px, py, [0, Math.PI, -Math.PI / 2, Math.PI / 2][d]!, size, size, YARDS[folk]!, 0, Math.floor(chance(x, y, 192 + d) * 250) / 255);
      this.spot(px, py, d < 2 ? 0 : Math.PI / 2, 0.185 * size, 0.076 * size, SPOT.BOX, 0.6);
    }
  }

  /** A bridge, a pier or a ferry, over the water. */
  private spans(r: number): void {
    const { o, grown } = this;
    const [x, y] = [o.map.x[r]! + 0.5, o.map.y[r]! + 0.5];
    const seed = Math.floor(chance(x - 0.5, y - 0.5, 21) * 250) / 255;
    const skin = YARDS[folkAt(o, r)]!;
    const b = grown.bridges.get(r);
    if (b) return this.add(`span:${b.style}${b.part === 'alone' ? '' : `-${b.part}`}${b.worn && b.style === 'road' ? '-worn' : ''}`, x, y, b.north ? Math.PI / 2 : 0, 1, 1, skin, 0, seed, b.at, b.slope);
    const ship = grown.ship.get(r);
    if (ship === 'mid') return this.add('span:ship', x, y, Math.PI / 2, 1, 1, skin, 0, 1, heightAt(o, x, y), 0);
    if (ship === 'fore') return this.add('span:greyship', x, y - 0.5, Math.PI / 2, 1, 1, 7, 0, 1, heightAt(o, x, y), 0);
    const boat = stageAt(o, r);
    if (boat >= 0) return this.add('span:stage', x, y, boat < 2 ? Math.PI / 2 : 0, 1, 1, skin, 0, seed, heightAt(o, x, y) + PIER_UP, 0);
    const what = ship ? 'mole' : (grown.piers.get(r) ?? ferryOf(o, r));
    // (A pier's narrow way is from the land out; its boards lie across.)
    const land = (d: number): boolean => { const to = this.beside(r, d); return to >= 0 && this.side(r, d) !== SIDE.WALL; };
    const north = (Number(land(0)) + Number(land(1))) > (Number(land(2)) + Number(land(3)));
    this.add(`span:${what}`, x, y, north ? Math.PI / 2 : 0, 1, 1, skin, 0, seed, heightAt(o, x, y) + (grown.ferries.has(r) ? 0 : what === 'stumps' ? -0.02 : PIER_UP), 0);
  }
  /** In Lórien a pale lamp stands by a tree here and there, and its light lies under it. */
  private lanterns(): void {
    const { o, grown } = this;
    const lorien = landNamed('lorien');
    const lit = new Set<number>();
    for (const [x, y] of grown.places('oak')) {
      const [ix, iy] = [Math.floor(x), Math.floor(y)];
      const c = (iy - o.y0) * o.w + ix - o.x0;
      if (o.room[c]! < 0 || lit.has(c) || o.atlas.land[o.atlas.near[c]!] !== lorien || chance(ix, iy, 171) > (chance(ix >> 2, iy >> 2, 172) < 0.5 ? 0.3 : 0.08)) continue;
      lit.add(c);
      // (On the side of the way, at the crown's rim.)
      const turn = Math.atan2(iy + 0.5 - y, ix + 0.5 - x);
      const [lx, ly] = [x + Math.cos(turn) * 0.19, y + Math.sin(turn) * 0.19];
      this.add('yard:lantern', lx, ly, turn + Math.PI / 2, 1, 1, 6, 0, 1);
      this.spot(lx, ly, 0, 0.6, 0.6, SPOT.GLOW, 0.5, 1);
    }
  }
  /** A waterfall, from the lower water's height. */
  private fall(f: Fall): void {
    if (f.own) return;
    const { o } = this;
    const [x, y] = [f.x + DX[f.way]! * 0.3, f.y + DY[f.way]! * 0.3];
    const turn = [Math.PI, 0, Math.PI / 2, -Math.PI / 2][f.way]!;
    const high = heightAt(o, x, y);
    if (f.high) return this.add('span:fallhigh', f.x, f.y, turn, 1, 1, 13, 0, chance(f.x, f.y, 21), high, 0);
    const at = (i: number): [number, number] => (f.way < 2 ? [f.x + i, f.y] : [f.x, f.y + i]);
    // (Which end is its left one hangs on which way it looks. The seed says where along the river a piece lies, so that its threads fit the next one's.)
    const right = Math.cos(turn) + Math.sin(turn) > 0;
    const put = (key: Key, i: number): void => { const [px, py] = at(i); this.add(key, px, py, turn, 1, 1, 13, 0, (right ? 1 : -1) * (f.way < 2 ? px : py), high, 0); };
    for (let i = -f.wide[0]; i <= f.wide[1]; i++) put('span:sill', i);
    put(right ? 'span:sillRight' : 'span:sillLeft', f.wide[1] + 0.5);
    put(right ? 'span:sillLeft' : 'span:sillRight', -f.wide[0] - 0.5);
  }
  /** Stones to step on where a way goes through shallow water. */
  private ford(r: number): void {
    const { o } = this;
    const along = fordAt(o, r);
    if (along < 0) return;
    const [x, y] = [o.map.x[r]!, o.map.y[r]!];
    this.add('yard:stepping', x + 0.5, y + 0.5, along * (Math.PI / 2) + (chance(x, y, 160) < 0.5 ? Math.PI : 0), 1, 1, 13, 0, chance(x, y, 21));
  }

  /** The shade under what `grown` has made. */
  *shades(kind: string, data: Float32Array): Slow {
    const wide = kind === 'rock' ? 1.6 : kind === 'bush' ? 1.7 : 1.35;
    for (let i = 0; i < data.length; i += OLD) {
      if (i % (OLD * 2048) === 0) yield;
      const s = data[i + 3]! * wide;
      this.spot(data[i]!, data[i + 1]!, 0, s, s, SPOT.ROUND, kind === 'bush' || kind === 'rock' ? 0.85 : kind === 'log' ? 0.6 : kind === 'snag' ? 0.3 : 0.62);
    }
  }
}
