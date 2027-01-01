// Moria: a city of the dwarves deep under the mountain.

import type { Place } from './place';
import { KNOWN } from './known';

/** The one room of it that is out of doors. */
const PEAK = /\bPeak of Zirakzigil\b/i;
/** The rock round the halls: a shelf that one can look over. */
const SHELF = 1.5;
/** Terrain (world.ts `T`), and what a room is under. */
const [MOUNTAINS, OUTSIDE, BUILDING, CAVE, HALL] = [6, 0, 1, 2, 3];

export const MORIA: Place = {
  id: 'moria',
  name: 'Moria',
  inside: [[17903, 2714221359], [34357, 2792196226]],
  rooms: 1373,
  known: KNOWN.moria,
  deep: true,
  // (The Chamber of Mazarbul.)
  named: [37201],
  first: ["durin's bridge", 'east gate moria', 'west gate moria', 'chamber of mazarbul'],
  great: [["Durin's Way", "Durin's Way"], ["Azaghal's Way", "Azaghal's Way", true], ["Mahal's Way", "Mahal's Way"], ['The Endless Stair', 'Endless Stair'], ["Hwain's Way", "Hwain's Way", true],
    ['Hall of Lore', 'Hall of Lore'], ["Fror's Avenue", "Fror's Avenue"], ['The Copper Road', 'Copper Road'], ['The Emerald Way', 'Emerald Way']],
  // (The gates' arches.)
  keeps: [[34357, -0.7, 0.1], [34357, -0.95, 0.3], [34357, -0.6, 0.7], [17903, 0.7, 0.1], [17903, 0.95, 0.3], [17903, 0.6, 0.7]],
  // (Some twenty rooms under the rock have a wood's or a lake's terrain in the file: no sky for them.)
  roof: (map, r, now) => (PEAK.test(map.names[r]!) ? OUTSIDE : now === BUILDING ? HALL : now === OUTSIDE ? CAVE : now),
  around(g) {
    for (let c = 0; c < g.kind.length; c++) if (g.room[c]! < 0) [g.kind[c], g.wild[c]] = [MOUNTAINS, SHELF];
  },
  light: (l) => ({ ...l, mist: [0.004, 0.004, 0.005], sky: [l.sky[0] * 1.6, l.sky[1] * 1.6, l.sky[2] * 1.6] }),
};
