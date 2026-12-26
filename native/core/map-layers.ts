// The map's layers: kinds of room that can be lit over it, chosen in the
// map's settings (ui/layer-rows.ts), kept in `lab.map.layers`. What a layer
// lights is worked out on the map's thread and goes to whatever draws the
// map as plain data (`RoomLayers`, src/map/render/renderer.ts).

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, LIGHT, LOAD_FLAGS, MOB_FLAGS, type MapData, RIDABLE, SUNDEATH, TERRAIN } from '../../src/map/model';
import type { RoomLayer, RoomLayers } from '../../src/map/render/renderer';

export interface LayerKind {
  id: string;
  label: string;
  /** What of the map's own data it is, for the menu. */
  help: string;
  /** 0xRRGGBB. Told apart by hue and by lightness, on light ground and on dark. */
  color: number;
}
type Lit = (m: MapData, room: number) => boolean;

const bits = (names: readonly string[], ...of: string[]): number => of.reduce((n, k) => n | (1 << names.indexOf(k)), 0);
const mob = (...of: (typeof MOB_FLAGS)[number][]): Lit => {
  const b = bits(MOB_FLAGS, ...of);
  return (m, r) => (m.mobFlags[r]! & b) !== 0;
};
const load = (...of: (typeof LOAD_FLAGS)[number][]): Lit => {
  const b = bits(LOAD_FLAGS, ...of);
  return (m, r) => (m.loadFlags[r]! & b) !== 0;
};
const either = (...f: Lit[]): Lit => (m, r) => f.some((g) => g(m, r));
const exit = (f: (exit: number, door: number) => boolean): Lit => (m, r) => {
  for (let s = r * DIR_COUNT, end = s + DIR_COUNT; s < end; s++) if (f(m.exitFlags[s]!, m.doorFlags[s]!)) return true;
  return false;
};
const PERIL = EXIT_FLAG.NO_FLEE | EXIT_FLAG.DAMAGE | EXIT_FLAG.FALL;

const KINDS: readonly { title: string; layers: readonly (LayerKind & { lit: Lit })[] }[] = [
  {
    title: 'Danger',
    layers: [
      { id: 'aggressive', label: 'Aggressive mobs', help: 'They attack on sight', color: 0xff4a3d, lit: mob('aggressive_mob') },
      { id: 'elite', label: 'Quest and elite', help: 'And super mobs', color: 0xb67bff, lit: mob('quest_mob', 'elite_mob', 'super_mob') },
      { id: 'exits', label: 'Dangerous exits', help: 'Falls, harm, no flee', color: 0xff9326, lit: exit((e) => (e & PERIL) !== 0) },
      { id: 'deathtraps', label: 'Death traps', help: 'Entering kills', color: 0xff2fae, lit: load('deathtrap') },
    ],
  },
  {
    title: 'To find',
    layers: [
      { id: 'herbs', label: 'Herbs', help: 'Where they load', color: 0x63e04f, lit: load('herb') },
      { id: 'water', label: 'Water', help: 'To drink and fill', color: 0x3da9ff, lit: load('water') },
      { id: 'food', label: 'Food', help: 'Loads or is sold', color: 0xffd23e, lit: either(load('food'), mob('food_shop')) },
      { id: 'shops', label: 'Shops and guilds', help: 'Inns and stables too', color: 0x2fe0c8, lit: either(mob('rent', 'shop', 'weapon_shop', 'armour_shop', 'food_shop', 'pet_shop', 'guild', 'scout_guild', 'mage_guild', 'cleric_guild', 'warrior_guild', 'ranger_guild'), load('stable')) },
      { id: 'hidden', label: 'Hidden doors', help: 'Rooms that have one', color: 0xffa8d2, lit: exit((e, d) => (e & EXIT_FLAG.DOOR) !== 0 && (d & DOOR_FLAG.HIDDEN) !== 0) },
    ],
  },
  {
    title: 'Light and ground',
    layers: [
      { id: 'sunlit', label: 'Sunlit rooms', help: 'Death to trolls by day', color: 0xffe9a0, lit: (m, r) => m.sundeath[r] === SUNDEATH.SUNDEATH },
      { id: 'shade', label: 'Safe from the sun', help: 'Trolls can wait here', color: 0x6c7dff, lit: (m, r) => m.sundeath[r] === SUNDEATH.NO_SUNDEATH },
      { id: 'dark', label: 'Dark rooms', help: 'A light is needed', color: 0x9b6bc9, lit: (m, r) => m.light[r] === LIGHT.DARK },
      { id: 'noride', label: 'Not ridable', help: 'Mounts stay outside', color: 0xc98a52, lit: (m, r) => m.ridable[r] === RIDABLE.NOT_RIDABLE },
    ],
  },
];
/** The layer that takes the tiles' place. */
export const TERRAIN_LAYER = 'terrain';

export const LAYER_GROUPS: readonly { title: string; layers: readonly LayerKind[] }[] = KINDS;
const ALL = KINDS.flatMap((k) => k.layers);
export const layerKind = (id: string): LayerKind | undefined => ALL.find((k) => k.id === id);
/** Those of `ids` that there are, in the menu's order. */
export const shownLayers = (ids: readonly string[]): LayerKind[] => ALL.filter((k) => ids.includes(k.id));
/** `ids` with `id` lit or put out. */
export const toggledLayer = (ids: readonly string[], id: string): string[] => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** A calm colour for each kind of ground (TERRAIN's order), and its name for the legend; those that look alike are of a kind. */
export const TERRAIN_COLORS: readonly number[] = [
  0x55585a, 0x96694b, 0xb0a894, 0x93ad6a, 0x4b7546, 0xa9905c, 0x8f8a88, 0x79b2c4,
  0x4583b0, 0x3a6c9e, 0x2c5480, 0xd8c48c, 0x7f9455, 0x6a5b52, 0x584f5c,
];
export const TERRAIN_NAMES: readonly string[] = TERRAIN;

/** Kept while the map is: the renderers keep what they make of a layer by its `rooms`. */
const found = new WeakMap<MapData, Map<string, RoomLayer>>();
const grounds = new WeakMap<MapData, Uint32Array>();
/** What `ids` light in `map`; null: nothing. */
export function litRooms(map: MapData, ids: readonly string[]): RoomLayers | null {
  const lit: RoomLayer[] = [];
  let kept = found.get(map);
  if (!kept) found.set(map, (kept = new Map()));
  for (const k of ALL) {
    if (!ids.includes(k.id)) continue;
    let one = kept.get(k.id);
    if (!one) {
      const rooms = new Uint8Array(map.roomCount);
      for (let r = 0; r < map.roomCount; r++) if (k.lit(map, r)) rooms[r] = 255;
      kept.set(k.id, (one = { id: k.id, color: k.color, rooms }));
    }
    lit.push(one);
  }
  let ground: Uint32Array | null = null;
  if (ids.includes(TERRAIN_LAYER)) {
    ground = grounds.get(map) ?? Uint32Array.from(map.terrain, (t) => TERRAIN_COLORS[t] ?? TERRAIN_COLORS[0]!);
    grounds.set(map, ground);
  }
  return lit.length || ground ? { lit, ground } : null;
}

/**
 * For a renderer that gives a room one colour: the mean of what lights it
 * (0xRRGGBB) and how strongly (0…1); null: nothing does. `bands` gives the
 * colours apart instead, for one that can draw them side by side.
 */
export function roomLight(l: RoomLayers, room: number): { color: number; strength: number } | null {
  const on = l.lit.filter((k) => k.rooms[room]! > 0);
  if (!on.length) return null;
  const all = on.reduce((n, k) => n + k.rooms[room]!, 0);
  const c = (s: number): number => Math.round(on.reduce((n, k) => n + ((k.color >> s) & 255) * k.rooms[room]!, 0) / all) << s;
  return { color: c(16) | c(8) | c(0), strength: Math.max(...on.map((k) => k.rooms[room]!)) / 255 };
}
export const bands = (l: RoomLayers, room: number): number[] => l.lit.filter((k) => k.rooms[room]! > 0).map((k) => k.color);
