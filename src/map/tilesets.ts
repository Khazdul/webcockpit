// Map tilesets (ADR 0082): the catalogue of bundled alternatives to
// MMapper's default pixmaps, and how a choice resolves to files.
//
// A set lives in `public/map/tilesets/<dir>/` under MMapper's pixmap file
// names and overrides the default `pixmaps/` file by file, as MMapper's
// custom resource folder does: a file the set lacks (`lacks`) comes from
// the default set. Adding a set = its folder + one `TILESETS` entry (+ a
// `TILESET_CHOICES` row and a `TILESET_CARDS` card) + its preview
// (`scripts/build-tileset-previews.py`, ADR 0118); the unit test checks
// `lacks` against the folder and that the preview is there.
// A set may also draw a file with another of its own (`aliases`), carry
// the background it is drawn for (`background`) and draw its flow marks
// untinted (`streamsAsIs`); ADR 0088.
//
// `NEW_PLAYER_TILESET`, `LENS_TILESET` and `SHARED_TILESET` name the sets
// the client itself chooses: any id of `TILESET_CHOICES`.
//
// Pure.

import type { RoomTints, TilesetOverlay } from './protocol';
export { overlayPath } from './assets';
import { RENDERER_PIXMAPS } from './render/textures';

/** A concrete set of tiles. */
export interface Tileset {
  id: string;
  name: string;
  /** One short line for Options → Mapper. */
  credit: string;
  /** Folder under `map/tilesets/`. */
  dir: string;
  /** Renderer pixmaps (file names under `pixmaps/`) the set does not have: they come from the default set. */
  lacks: readonly string[];
  /**
   * Renderer pixmaps the set draws with another of its own files (ADR 0088):
   * `{ 'terrain-rapids.png': 'terrain-water.png' }` reads rapids from the
   * set's water file. Neither in the folder nor in `lacks`.
   */
  aliases?: Readonly<Record<string, string>>;
  /**
   * The map background the set is drawn for (`#rrggbb`, one of
   * src/map/backgrounds.ts; ADR 0088): choosing the set in Options switches
   * `mapper.background` to it, and leaving it for a set without one
   * restores the user's colour.
   */
  background?: string;
  /** The set's `stream-*` flow marks are drawn as they are, not tinted by the river colour (ADR 0088). */
  streamsAsIs?: boolean;
  /**
   * The set's room tints (ADR 0088 addendum): the multipliers for dark and
   * no-sundeath rooms in place of MMapper's `#a19494` / `#d4c7c7`. Keep
   * no-sundeath lighter than dark, as MMapper does.
   */
  tints?: RoomTints;
}

export const DEFAULT_TILESET = 'default';

const DEFAULT_CREDIT = "MMapper's default tiles";

/**
 * What Gefe & Rik (v0.1) does not draw: the character arrows, most load
 * icons, two mobs. Its flow marks are WebCockpit's own (ADR 0088).
 */
const GEFE_RIK_LACKS: readonly string[] = [
  'char-arrows.png',
  'load-armour.png',
  'load-boat.png',
  'load-clock.png',
  'load-coach.png',
  'load-darkword.png',
  'load-deathtrap.png',
  'load-equipment.png',
  'load-ferry.png',
  'load-food.png',
  'load-herb.png',
  'load-horse.png',
  'load-key.png',
  'load-mail.png',
  'load-mule.png',
  'load-pack.png',
  'load-rohirrim.png',
  'load-stable.png',
  'load-trained.png',
  'load-treasure.png',
  'load-warg.png',
  'load-watch.png',
  'load-weapon.png',
  'load-whiteword.png',
  'mob-milkable.png',
  'mob-rattlesnake.png',
];

/**
 * What Gray's Map (v1.1) does not draw: walls, up/down doors and exits,
 * the character square and arrows, several loads and mobs, no-ride,
 * indoors and road terrain. Rapids are its water (an alias); its flow
 * marks are WebCockpit's own (ADR 0088).
 */
const GRAYS_MAP_LACKS: readonly string[] = [
  'char-arrows.png',
  'char-room-sel.png',
  'door-down.png',
  'door-up.png',
  'exit-climb-down.png',
  'exit-climb-up.png',
  'exit-down.png',
  'exit-up.png',
  'load-armour.png',
  'load-attention.png',
  'load-clock.png',
  'load-coach.png',
  'load-darkword.png',
  'load-deathtrap.png',
  'load-equipment.png',
  'load-ferry.png',
  'load-key.png',
  'load-mail.png',
  'load-treasure.png',
  'load-warg.png',
  'load-watch.png',
  'load-water.png',
  'load-weapon.png',
  'load-whiteword.png',
  'mob-elitemob.png',
  'mob-milkable.png',
  'mob-passivemob.png',
  'mob-questmob.png',
  'mob-rattlesnake.png',
  'mob-smob.png',
  'no-ride.png',
  'terrain-indoors.png',
  'terrain-road.png',
  'wall-east.png',
  'wall-north.png',
  'wall-south.png',
  'wall-west.png',
];

/** The background both community sets are drawn for (ADR 0088). */
const WHITE_BG = '#ffffff';

/** Room tints for a white map: just darker than white (owner, ADR 0088 addendum). */
const LIGHT_TINTS: RoomTints = { dark: '#e3dcdc', noSundeath: '#f1eded' };

export const TILESETS: readonly Tileset[] = [
  {
    id: 'gefe-rik',
    name: 'Gefe & Rik',
    credit: "Tiles by Octavia, after Gefe & Rik's maps",
    dir: 'gefe-rik',
    lacks: GEFE_RIK_LACKS,
    background: WHITE_BG,
    streamsAsIs: true,
    tints: LIGHT_TINTS,
  },
  {
    id: 'grays-map',
    name: "Gray's Map",
    credit: "Tiles by Sunnyl75, after Gray's Mapeditor",
    dir: 'grays-map',
    lacks: GRAYS_MAP_LACKS,
    aliases: { 'terrain-rapids.png': 'terrain-water.png' },
    background: WHITE_BG,
    streamsAsIs: true,
    tints: LIGHT_TINTS,
  },
];

/** A row of Options → Mapper "Tileset", in display order. */
export interface TilesetChoice {
  id: string;
  name: string;
  credit: string;
  /** The set's recommended map background (`Tileset.background`). */
  background?: string;
}

const setById = (id: string): Tileset | undefined => TILESETS.find((t) => t.id === id);

function choice(id: string): TilesetChoice {
  if (id === DEFAULT_TILESET) return { id, name: 'MMapper', credit: DEFAULT_CREDIT };
  const t = setById(id);
  if (!t) throw new Error(`tileset ${id}: not in the catalogue`);
  return { id, name: t.name, credit: t.credit, ...(t.background ? { background: t.background } : {}) };
}

/** Options → Mapper order. */
export const TILESET_CHOICES: readonly TilesetChoice[] = [
  DEFAULT_TILESET,
  'gefe-rik',
  'grays-map',
].map(choice);

export const TILESET_IDS: readonly string[] = TILESET_CHOICES.map((c) => c.id);

/** A card of the tileset picker (Settings → Mapper, ADR 0118). */
export interface TilesetCard {
  id: string;
  /** The short name under the preview (the choice's full name is its accessible name). */
  label: string;
}

/**
 * The picker's cards in grid order, one row: the default, then the two
 * community sets. Every choice once.
 */
export const TILESET_CARDS: readonly TilesetCard[] = [
  { id: DEFAULT_TILESET, label: 'MMapper' },
  { id: 'gefe-rik', label: 'Gefe & Rik' },
  { id: 'grays-map', label: "Gray's Map" },
];

/**
 * A choice's preview (an unknown id: the default's), relative to the map
 * asset root: one 6 × 6 scene in the set's own tiles, 144 × 144
 * (`scripts/build-tileset-previews.py`, ADR 0118).
 */
export function tilesetPreviewPath(id: string): string {
  return `tilesets/previews/${tilesetChoice(id).id}.png`;
}

/** The choice for a stored id (an unknown id: the default). */
export function tilesetChoice(id: string): TilesetChoice {
  return TILESET_CHOICES.find((c) => c.id === id) ?? TILESET_CHOICES[0]!;
}

/** The mapper settings a tileset choice touches. */
export interface TilesetBackground {
  tileset: string;
  background: string;
  backgroundBefore: string;
}

/**
 * The mapper settings after choosing tileset `next` (ADR 0088). A set with
 * a recommended background switches the map to it and remembers the
 * user's colour, unless the set left also had one (Gefe & Rik → Gray's
 * Map keeps the colour remembered from before Gefe & Rik). Leaving such a
 * set for one without a background restores the remembered colour, but
 * only when the background is still the recommended one (a colour the
 * user picked on the light set stays), and forgets it.
 */
export function chooseTileset(cur: TilesetBackground, next: string): TilesetBackground {
  const from = tilesetChoice(cur.tileset).background;
  const to = tilesetChoice(next).background;
  const bg = cur.background.toLowerCase();
  if (to) return { tileset: next, background: to, backgroundBefore: from ? cur.backgroundBefore : bg };
  if (!from) return { ...cur, tileset: next };
  const restore = bg === from && cur.backgroundBefore !== '';
  return { tileset: next, background: restore ? cur.backgroundBefore : cur.background, backgroundBefore: '' };
}

/** The set a choice draws; null (the default or an unknown id): the default pixmaps. */
export function resolveTileset(id: string): Tileset | null {
  return setById(id) ?? null;
}

/** The asset overlay for a resolved set (undefined: the default pixmaps). */
export function tilesetOverlay(t: Tileset | null): TilesetOverlay | undefined {
  if (!t) return undefined;
  const aliases = t.aliases ?? {};
  const lacks = new Set([...t.lacks, ...Object.keys(aliases)]);
  const files = RENDERER_PIXMAPS.map((p) => p.slice('pixmaps/'.length)).filter((f) => !lacks.has(f));
  return {
    dir: `tilesets/${t.dir}/`,
    files,
    ...(t.aliases ? { aliases: t.aliases } : {}),
    ...(t.streamsAsIs ? { streamsAsIs: true } : {}),
    ...(t.tints ? { tints: t.tints } : {}),
  };
}

/** The overlay for a choice (undefined: the default pixmaps). */
export function overlayFor(id: string): TilesetOverlay | undefined {
  return tilesetOverlay(resolveTileset(id));
}

/**
 * The tileset a new player starts with (`defaultSettings`), on a
 * transparent map unless the set has a background of its own.
 */
export const NEW_PLAYER_TILESET: string = 'default';

/** The tileset of the round map lens, the phone's and a shared run's on a computer. */
export const LENS_TILESET: string = 'default';

/**
 * The tileset of a shared run (a share link or a Community log; ADR 0154
 * addendum), whatever set the sender draws.
 */
export const SHARED_TILESET: string = 'default';

/** The overlay a shared run's map is drawn with (`SHARED_TILESET`; undefined: the default pixmaps). */
export function sharedOverlay(): TilesetOverlay | undefined {
  return overlayFor(SHARED_TILESET);
}
