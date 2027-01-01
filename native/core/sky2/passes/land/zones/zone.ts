// What a zone is made of: a picture for each kind of place in it, in several layouts. A zone has a file of its own beside
// this one and a line in index.ts. How one is made: notes/lab/scenery-zones.md, "How a zone is made".

import type { PlaceKind } from '../../../../place';
import type { Look as PlaceLook } from '../../../../place-look';
import type { Rgb } from '../../../state';
import type { Look } from '../air';
import type { Shape, Thing } from '../draw';
import type { Grown } from '../grown';
import type { Drawn, Made } from '../scenes';
import type { Which } from '../which';

export type Kind = 'town' | 'wood' | 'open' | 'road' | 'heights' | 'water';
export const KINDS: Readonly<Partial<Record<PlaceKind, Kind>>> = { city: 'town', forest: 'wood', open: 'open', road: 'road', heights: 'heights', water: 'water' };

/** Something living that goes through the picture now and then, or stands there a while; by the switch Life. */
export interface Goer {
  /** Its look, drawn once: foot in the middle of a strip that is 200 px high, at (X, 190). */
  make(o: Drawn, X: number): void;
  /** From where to where its foot goes, px of a window 1440 high from the right edge and the top (the same twice: it stands). How long it takes, s. */
  from: readonly [number, number];
  to: readonly [number, number];
  seconds: number;
  /** Seconds between two, at the least and at the most. Seldom: some minutes. */
  every: readonly [number, number];
  when?: 'day' | 'night';
  /** It rises and falls so many px, once in so many seconds. */
  bob?: readonly [number, number];
}
interface Common {
  /** How many layouts it has (1). Which one is by where one is, zone-settle.ts. */
  seats?: number;
  /** Layouts that are one land's own (atlas-lands.ts), and no other's: Far Downs. */
  only?: Readonly<Record<string, readonly number[]>>;
  /** What is best in each layout: so far from the right edge, px of a window 1440 high. It comes to the free strip beside the panes. */
  best: readonly number[];
  goers?: readonly Goer[];
  /** What to look at, for `#weather test`. */
  say: string;
}
/** In depths of air (scenes.ts, draw.ts): all lands that one looks out over. */
export interface AirScene extends Common, Omit<Look, 'make'> {
  make(W: number, H: number, seat: number): Made;
  /** Layouts with an air of their own: what differs from the scene's. */
  own?: Readonly<Record<number, Partial<Omit<Look, 'make'>>>>;
}
/** Trunks round one, over all the height (woods.ts, grown.ts). */
export interface WoodScene extends Common {
  grow(o: Grown, seat: number): Generator<void, void>;
  /** Whose light it has, and what that is multiplied by: the haze, the bark, the leaves. */
  like: 'mirk' | 'light';
  tint?: { far?: Rgb; lit?: Rgb; leaf?: Rgb; glow?: Rgb };
  /** Where it is lightest: from the right edge and the top, how wide and high, px of 1440. */
  within?: readonly [number, number, number, number];
  /** In the dark one: how much of its threads is seen (without: by the room's words), and whether something looks. */
  webs?: number;
  eyes?: boolean;
  /** Lamps in the trees, for each layout: X, y, how large, px of 1440 (six at the most); and their colour. They hang there by day too, hardly lit. */
  lamps?: readonly (readonly (readonly [number, number, number])[])[];
  lamp?: Rgb;
  /** Layouts with a light of their own: what differs from the scene's. */
  own?: Readonly<Record<number, Partial<Pick<WoodScene, 'like' | 'tint' | 'within' | 'webs' | 'eyes'>>>>;
}
export type Scene = AirScene | WoodScene;
export interface Zone {
  /** zones.ts */
  id: string;
  /** For each kind its own picture, or one of today's by its name. What is left out is as today; a road without its own is open land. */
  scenes: Readonly<Partial<Record<Kind, Scene | Which>>>;
  /** Forms that only this zone has, numbered from 32 (draw.ts). */
  shapes?: readonly Shape[];
}

export const isWood = (s: Scene): s is WoodScene => 'grow' in s;
/** The layouts that a land has a choice of. */
export function seatsOf(s: Scene, land: string): readonly number[] {
  const own = s.only?.[land];
  if (own) return own;
  const taken = new Set(Object.values(s.only ?? {}).flat());
  return Array.from({ length: s.seats ?? 1 }, (_, i) => i).filter((i) => !taken.has(i));
}
/** Which picture of a zone a place has: the zone's own, or (`as`) one of today's. */
export function sceneFor(z: Zone, look: Readonly<PlaceLook>): { key: string; scene: Scene; seat: number } | { as: Which } | null {
  let kind = KINDS[look.kind];
  if (!kind || (kind === 'water' && look.under > 0.5)) return null;
  if (kind === 'road' && !z.scenes.road) kind = 'open';
  const scene = z.scenes[kind];
  if (!scene) return null;
  if (typeof scene === 'string') return { as: scene };
  const all = seatsOf(scene, look.land ?? ''), seat = all[(look.seat ?? 0) % all.length] ?? 0;
  return { key: `${z.id}/${kind}/${seat}`, scene: scene.own?.[seat] ? ({ ...scene, ...scene.own[seat] } as Scene) : scene, seat };
}
export type { Drawn, Made, Thing };
