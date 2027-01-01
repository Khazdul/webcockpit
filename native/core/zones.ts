// The zones of the scenery (notes/lab/scenery-zones.md): which lands of the map's atlas (map3d/atlas-lands.ts) look alike enough
// to be drawn in one manner, and what stands on the horizon as seen from each. How a zone is drawn: sky2/passes/land/zones/. Pure.

import { LANDS, ROADS } from './map3d/atlas-lands';

export interface ZoneName {
  id: string;
  name: string;
  lands: readonly string[];
}
export const ZONES: readonly ZoneName[] = [
  { id: 'shire', name: 'The Shire', lands: ['shire', 'buckland', 'far-downs'] },
  { id: 'old-forest', name: 'The Old Forest', lands: ['old-forest'] },
  { id: 'barrow-downs', name: 'The Barrow-downs', lands: ['barrow-downs'] },
  { id: 'bree', name: 'Bree-land', lands: ['bree'] },
  { id: 'midgewater', name: 'Midgewater', lands: ['midgewater'] },
  { id: 'fornost', name: 'Fornost', lands: ['fornost', 'north-downs'] },
  { id: 'weathertop', name: 'Weathertop', lands: ['weathertop', 'lone-lands'] },
  { id: 'havens', name: 'The Grey Havens', lands: ['havens'] },
  { id: 'tower-hills', name: 'The Tower Hills', lands: ['tower-hills'] },
  { id: 'lhun', name: 'Lhûn', lands: ['lhun', 'blue-mountains'] },
  { id: 'trollshaws', name: 'The Trollshaws', lands: ['trollshaws', 'warrens'] },
  { id: 'rivendell', name: 'Rivendell', lands: ['rivendell'] },
  { id: 'ettenmoors', name: 'The Ettenmoors', lands: ['ettenmoors', 'angmar'] },
  { id: 'misty-mountains', name: 'The Misty Mountains', lands: ['misty-mountains', 'goblin-town', 'redhorn-pass'] },
  { id: 'eregion', name: 'Eregion', lands: ['eregion', 'ost-in-edhil'] },
  { id: 'moria', name: "Moria's gates", lands: ['moria', 'dimrill-dale'] },
  { id: 'swanfleet', name: 'The Swanfleet', lands: ['swanfleet', 'tharbad'] },
  { id: 'minhiriath', name: 'Minhiriath', lands: ['minhiriath', 'enedwaith', 'south-downs'] },
  { id: 'broken-road', name: 'The Broken Road', lands: ['angle'] },
  { id: 'dunland', name: 'Dunland', lands: ['dunland'] },
  { id: 'rohan', name: 'Rohan', lands: ['rohan', 'isen'] },
  { id: 'isengard', name: 'Isengard', lands: ['isengard'] },
  { id: 'fangorn', name: 'Fangorn', lands: ['fangorn'] },
  { id: 'lorien', name: 'Lórien', lands: ['lorien'] },
  { id: 'anduin', name: 'The Anduin', lands: ['anduin', 'wold', 'gladden'] },
  { id: 'beorn', name: "Beorn's land", lands: ['beorn'] },
  { id: 'mirkwood', name: 'Mirkwood', lands: ['mirkwood', 'emyn-nu-fuin'] },
  { id: 'dol-guldur', name: 'Dol Guldur', lands: ['dol-guldur'] },
];
/** Outside the game, or of no known land: today's pictures, by the terrain. */
export const NO_ZONE: readonly string[] = ['plain', 'plain-wood', 'plain-hills', 'plain-mountains', 'aman', 'ainur'];

const OF = new Map(ZONES.flatMap((z) => z.lands.map((l) => [l, z.id] as const)));
export const zoneOf = (land: string | null): string | null => (land === null ? null : (OF.get(land) ?? null));

const AREAS = new Map(LANDS.flatMap((l) => (l.areas ?? []).map((a) => [a.toLowerCase(), l.id] as const)));
const SILENT = new Set(['', ...ROADS.map((r) => r.toLowerCase())]);
/** The land that MUME's own name of an area says; undefined: it says nothing (a road, no name), null: it is of no land we know. */
export const landByArea = (area: string): string | null | undefined => (SILENT.has(area.toLowerCase()) ? undefined : (AREAS.get(area.toLowerCase()) ?? null));

/** What can stand on the horizon (sky2/passes/land/horizon.ts): snowy mountains, lower blue ones, the dark edge of a wood, three white towers, a lone hill with a ruin on it. */
export type Far = 'mountains' | 'ridge' | 'wood' | 'towers' | 'crown';
/** `high`: 0 to 1, by how near it is. */
export interface Horizon {
  what: Far;
  high: number;
}
/** By land. No row: nothing. No mountains behind open land (the owner, 2026-12-28: one takes it for a mountain room); Lórien's they like. */
export const HORIZON: Readonly<Record<string, Horizon>> = {
  buckland: { what: 'wood', high: 0.6 },
  midgewater: { what: 'crown', high: 0.35 }, 'lone-lands': { what: 'crown', high: 0.7 },
  lorien: { what: 'mountains', high: 0.55 },
};
