// Of what stone each quarter of Moria is built, and where its great roads go (notes/lab/key-moria.md, "Walls"). A room whose
// own words name a stone has it; the others have that of the nearest hall that does. Pure.

import { DIR_COUNT, type MapData } from '../../../../src/map/model';
import { BALROG, type MoriaClass, moriaClass } from './moria-rooms';

/** A colour, linear 0..1. */
export type Rgb = readonly [number, number, number];
export interface Stone {
  readonly name: string;
  /** Its slabs, the darker and the lighter. */
  readonly dark: Rgb;
  readonly pale: Rgb;
  /** What is laid into it, and how bright that is beside a lantern. */
  readonly inlay: Rgb;
  readonly shine: number;
  /** How much a floor of it mirrors. */
  readonly polish: number;
}
const s = (name: string, dark: Rgb, pale: Rgb, inlay: Rgb, shine: number, polish: number): Stone => ({ name, dark, pale, inlay, shine, polish });
/** The number of each is that in the shaders. */
export const STONES: readonly Stone[] = [
  s('plain', [0.068, 0.070, 0.076], [0.100, 0.102, 0.108], [0.30, 0.30, 0.29], 0.5, 0.3),
  s('granite and white marble', [0.066, 0.071, 0.082], [0.104, 0.110, 0.124], [0.46, 0.45, 0.42], 0.9, 0.5), // Durin's Way
  s('basalt and obsidian', [0.022, 0.024, 0.031], [0.044, 0.046, 0.058], [0.36, 0.37, 0.40], 1.1, 0.9), // the gathering halls
  s('white marble', [0.142, 0.142, 0.145], [0.204, 0.201, 0.194], [0.060, 0.074, 0.094], 0.4, 0.8), // Colonnade, Fror's Avenue
  s('rose quartz', [0.190, 0.132, 0.126], [0.262, 0.200, 0.188], [0.50, 0.44, 0.38], 0.8, 0.7), // the Rising Hall
  s('purple marble', [0.062, 0.045, 0.071], [0.102, 0.077, 0.113], [0.52, 0.38, 0.17], 1.2, 0.8), // the Large Dome, the king's rooms
  s('black marble and gold', [0.026, 0.025, 0.027], [0.054, 0.051, 0.049], [0.54, 0.36, 0.12], 1.4, 0.9), // the Hall of Lore
  s('blue stone and diamonds', [0.032, 0.044, 0.074], [0.054, 0.072, 0.112], [0.50, 0.55, 0.64], 1.5, 0.8), // Dimrill Road, Avenue of Stars
  s('granite and gold', [0.088, 0.074, 0.055], [0.130, 0.110, 0.082], [0.60, 0.38, 0.10], 1.5, 0.5), // the Golden Road
  s('granite and emerald', [0.050, 0.070, 0.062], [0.076, 0.106, 0.092], [0.10, 0.42, 0.27], 1.5, 0.6), // the Emerald Way
  s('blue-green stone', [0.043, 0.067, 0.072], [0.070, 0.102, 0.108], [0.42, 0.54, 0.54], 1.1, 0.8), // Hwain's Well Hall
  s('iron', [0.054, 0.054, 0.058], [0.086, 0.083, 0.084], [0.27, 0.16, 0.10], 0.7, 0.4), // the Avenue of Iron
  s('bronze', [0.078, 0.057, 0.040], [0.120, 0.088, 0.060], [0.56, 0.34, 0.14], 1.4, 0.6), // the Bronze Hall
  s('grey granite', [0.056, 0.060, 0.066], [0.086, 0.092, 0.100], [0.42, 0.33, 0.24], 0.9, 0.8), // Azaghal's Way
  s('alabaster', [0.140, 0.128, 0.110], [0.200, 0.184, 0.158], [0.40, 0.25, 0.13], 0.9, 0.6), // Mahal's Way
  s('red stone and silver', [0.080, 0.038, 0.034], [0.122, 0.060, 0.052], [0.50, 0.49, 0.50], 1.2, 0.8), // the Red Avenue
  s('light grey and mithril', [0.094, 0.102, 0.116], [0.140, 0.150, 0.168], [0.50, 0.57, 0.66], 1.4, 0.6), // Hwain's Way, the Royal Way
  s('copper', [0.074, 0.058, 0.050], [0.110, 0.086, 0.073], [0.52, 0.26, 0.13], 1.3, 0.4), // the Copper Road
  s('black and silver lace', [0.030, 0.030, 0.034], [0.058, 0.058, 0.065], [0.50, 0.52, 0.56], 1.3, 0.9), // Silver Lace Alley
];
const of = (name: string): number => STONES.findIndex((q) => q.name === name);

/** By a hall's name: the first that fits. */
const NAMED: readonly (readonly [RegExp, number])[] = [
  [/Silver Lace|Hall of Mourning|Obsidian|Ebony|Watcher's Hall|Dark Hall|Dark Alley/, of('black and silver lace')],
  [/Gathering Hall|Ceremonial Chamber|Chamber of Skulls|Outer Passage/, of('basalt and obsidian')],
  [/Rising Hall|^Antechamber$|^Colonnade$/, of('rose quartz')],
  [/White Colonnade|Marble Tunnel|Fror's Avenue|A Wide Path|Marble Tomb|Decayed Avenue|Underground Plaza|Old Dome/, of('white marble')],
  [/Large Dome|King's Chamber|Throne Room|Great Throne|Repose Room/, of('purple marble')],
  [/Hall of Lore|Lore Stairs/, of('black marble and gold')],
  [/Dimrill Road|Avenue of Stars|Hallway of Aule|A Vast Chamber/, of('blue stone and diamonds')],
  [/Golden|Avenue of Gold|Treasury|An Arched Hall|Ore Stairs/, of('granite and gold')],
  [/Emerald|A Junction Chamber|Winding Accessway|Bottom of a Stairwell/, of('granite and emerald')],
  [/Hwain's Well/, of('blue-green stone')],
  [/Iron Hall|Avenue of Iron|Ironworks|Armou?ry/, of('iron')],
  [/Bronze/, of('bronze')],
  [/Azaghal|Narvi|Nain's Way/, of('grey granite')],
  [/Mahal's|^A Ceremonial Hall$|Vault of Glory|Vault of the Maker/, of('alabaster')],
  [/Red Avenue|Crossing in the Avenue|Bend in the Avenue|Entrance to the Tomb/, of('red stone and silver')],
  [/Hwain's Way|Royal Way|Vaulted Corridor|Endless Stair/, of('light grey and mithril')],
  [/Copper/, of('copper')],
  [/Durin's|First Hall|Great Hall|Great Gates|Eastern Gate|Granite Hallway|Mazarbul|Mustering Hall|Western Hall|Carven|Yavanna|Curving Underground/, of('granite and white marble')],
  [/Avenue of the Guard|Dwarven Road|Troll Hall|Dark Road|Khoin's/, of('plain')],
];
/** Roads and halls with a band laid along them. */
const ROADS = /Durin's (Way|Bridge|Gate)|First Hall|Eastern Gate|Great Gates|A Great Hall|Gathering Hall|Curving Underground|Azaghal's Way|Hwain's Way|Royal Way|Fror's Avenue|Mahal's Way|Emerald Way|Golden|Avenue of (Gold|Stars|Iron)|Bronze (Avenue|Hall)|Iron Hall|Yavanna's|Dimrill Road|Red Avenue|(Crossing|Bend) in the Avenue|Copper Road|Nain's Way|Road of Narvi|Wide Path|White Colonnade|Colonnade|Large Dome|Vault of|Western Hall|Rising Hall|^Antechamber$|Silver Lace|Dreadful Avenue|Ruined Avenue|Carven|Hall of Lore|Hallway of Aule|Vaulted Corridor|Wide Road/;
/** Round rooms. */
const ROUND = /\bdome\b|\bround\b|rotunda|vault of/i;
/** Where there is no floor. */
const VOID = /^Durin's (Chimney|Bridge)$|Chasm of Moria/i;
/** So many rooms on a hall still has the stone of the one that is named. */
const GOES = 3;

export interface Room {
  /** `void`: Durin's Chimney and the chasm at Durin's Bridge, with a bridge over it or none. */
  cls: MoriaClass | 'void';
  stone: number;
  /** A band is laid along it. */
  road: boolean;
  round: boolean;
  /** One of the Balrog's. */
  balrog: boolean;
}

/** Of every room of Moria on this map what it is and is made of; undefined for others. */
export function roomsOf(map: MapData): readonly (Room | undefined)[] {
  const his = new Set(BALROG);
  const out: (Room | undefined)[] = new Array(map.roomCount).fill(undefined);
  const queue: number[] = [];
  const far = new Map<number, number>();
  for (let r = 0; r < map.roomCount; r++) {
    const name = map.names[r]!;
    const was = moriaClass(map.extId[r]!);
    if (!was) continue;
    const cls = VOID.test(name) ? 'void' : was;
    const balrog = his.has(map.extId[r]!);
    const hall = cls === 'hall' && !balrog;
    const stone = hall ? (NAMED.find(([is]) => is.test(name))?.[1] ?? -1) : -1;
    out[r] = { cls, stone, road: hall && ROADS.test(name), round: (hall || cls === 'orc') && ROUND.test(name), balrog };
    if (stone >= 0) queue.push(r), far.set(r, 0);
  }
  for (const r of queue) {
    const d = far.get(r)!;
    if (d >= GOES) continue;
    for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
      const q = map.outTo[k]!;
      const o = out[q];
      if (!o || o.cls !== 'hall' || o.balrog || o.stone >= 0) continue;
      o.stone = out[r]!.stone;
      far.set(q, d + 1);
      queue.push(q);
    }
  }
  for (const o of out) if (o && o.stone < 0) o.stone = 0;
  // A hall that a road goes straight through has its band.
  for (let r = 0; r < map.roomCount; r++) {
    const o = out[r];
    if (o?.cls !== 'hall' || o.balrog || o.road) continue;
    const to = (d: number): Room | undefined => {
      const k = map.outStart[r * DIR_COUNT + d]!;
      return k < map.outStart[r * DIR_COUNT + d + 1]! ? out[map.outTo[k]!] : undefined;
    };
    const through = (a: number, b: number): boolean => !!to(a)?.road && !!to(b)?.road;
    if (through(0, 1) || through(2, 3)) o.road = true;
  }
  return out;
}
