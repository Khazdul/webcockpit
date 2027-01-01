// The drawn zones as `#weather` has them: a word for each kind of place in them (`shire-wood`), and for each layout of it (`shire-wood-2`).

import { type Look, lookFor } from './place-look';
import type { PlaceKind } from './place';
import { DRAWN, drawnFor } from './sky2/passes/land/zones';
import { KINDS, type Kind, type Zone, seatsOf } from './sky2/passes/land/zones/zone';
import { ZONES } from './zones';

export const isDrawn = (land: string): boolean => !!drawnFor(land);

export interface ZonePlace {
  /** The first is without a number. */
  words: readonly string[];
  zone: string;
  /** The first layout of its kind. */
  first: boolean;
  title: string;
  say: string;
  look: Look;
}
const PLACE = Object.fromEntries(Object.entries(KINDS).map(([place, kind]) => [kind, place])) as Record<Kind, PlaceKind>;
const TITLES: Readonly<Record<Kind, string>> = { town: 'town', wood: 'wood', open: 'open land', road: 'road', heights: 'heights', water: 'water' };

const placesOf = (z: Zone): ZonePlace[] => {
  const { name, lands } = ZONES.find((o) => o.id === z.id)!;
  return (Object.keys(TITLES) as Kind[]).flatMap((kind) => {
    const scene = z.scenes[kind];
    if (!scene) return [];
    const word = `${z.id}-${kind}`, title = `${name}, ${TITLES[kind]}`;
    const at = (land: string, seat: number): Look => ({ ...lookFor(PLACE[kind], { flame: 1 }), land, seat });
    if (typeof scene === 'string') return [{ words: [word], first: true, zone: name, title, say: 'as before the zones', look: at(lands[0]!, 0) }];
    return Array.from({ length: scene.seats ?? 1 }, (_, n) => {
      const land = Object.keys(scene.only ?? {}).find((l) => scene.only![l]!.includes(n)) ?? lands[0]!;
      return { words: n ? [`${word}-${n + 1}`] : [word, `${word}-1`], first: !n, zone: name, title, say: scene.say, look: at(land, seatsOf(scene, land).indexOf(n)) };
    });
  });
};
export const ZONE_PLACES: readonly ZonePlace[] = Object.values(DRAWN).flatMap(placesOf);
