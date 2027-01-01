// Which portrait the Character card shows (stage 77 part E, decision 22,
// ADR 0166 addenda 10–12). Pure but for the build-time file list.
//
// - The subrace picks it when it is known (`subraceKind`, src/gmcp/race.ts,
//   ADR 0166 addendum 11: one portrait per subrace, the owner), else the
//   race (`raceKind`, the balloon passengers' matching: one per race, the
//   fallbacks), else the neutral figure: anything else, and nothing at all.
// - Every id is drawn as a man and as a woman (src/panes/portraits/, the
//   portrait pass, addendum 12); the neutral figure is one. The card asks
//   for the character's sex (`game.sex`: GMCP Char.StatusVars' `sex`, else
//   remembered or read, src/gmcp/sex.ts, ADR 0207), `male` while it is not
//   known.
// - A raster file `public/portraits/<id>-<sex>.webp` (or `neutral.webp`;
//   public/portraits/README.md) replaces the drawing when it exists: the
//   subrace's own file, else its race's file of the same sex (a real image
//   beats a drawing), else the subrace's own drawing. Never the other sex's
//   file: both sexes are drawn. Which files exist is known at build time:
//   `import.meta.glob` reduced to its keys (Vite drops the imports and
//   bundles no image), so a missing file is never requested. Nothing falls
//   back to `neutral.webp`, which is the neutral figure's only.
// - The replay runtime (`__WC_REPLAY__`: the exported HTML file, ADR
//   0019, and the share frame) has no files beside it and asks for none;
//   it shows no Character pane today, and carries no drawings either
//   (portraits/index.ts).
// - Bear form (stage 80): `race` "Bear" gives the id `bear`, drawn for the
//   character's sex like the others.
// - Dev server only: `?portrait=<id or race words>` shows that portrait
//   whatever the race, and `?sex=female` (or `male`) that sex whatever the
//   character's (to look at all of them; the stage's test guide).

import { type RaceKind, SUBRACE_RACE, type SubraceKind, raceKind, raceWords, subraceKind } from '../gmcp/race';
import type { PortraitId, Sex } from './portraits/types';

export type { PortraitId, Sex };

/** The races' portraits (the fallbacks) in the mockup's order, each followed by its subraces', and the neutral figure. */
const RACE_ORDER: readonly RaceKind[] = ['human', 'elf', 'halfelf', 'dwarf', 'hobbit', 'beorning', 'orc', 'troll', 'numenorean'];
export const PORTRAIT_IDS: readonly PortraitId[] = [
  ...RACE_ORDER.flatMap((r): PortraitId[] => [r, ...(Object.keys(SUBRACE_RACE) as SubraceKind[]).filter((s) => SUBRACE_RACE[s] === r), ...(r === 'beorning' ? (['bear'] as const) : [])]),
  'neutral',
];

/** The race a subrace's portrait falls back to, or null for a race's own and the neutral one. */
export const portraitRace = (id: PortraitId): RaceKind | null => (Object.hasOwn(SUBRACE_RACE, id) ? SUBRACE_RACE[id as SubraceKind] : null);

export const isPortraitId = (s: string): s is PortraitId => (PORTRAIT_IDS as readonly string[]).includes(s);

declare const __WC_REPLAY__: boolean | undefined;
const IN_REPLAY = typeof __WC_REPLAY__ === 'boolean' && __WC_REPLAY__;

const DIR = '/public/portraits/';

/** A raster file's name without `.webp`: `<id>-<sex>`, or `neutral`. */
export const rasterName = (id: PortraitId, sex: Sex): string => (id === 'neutral' ? 'neutral' : `${id}-${sex}`);

const NAMES: ReadonlySet<string> = new Set(['neutral', ...PORTRAIT_IDS.filter((i) => i !== 'neutral').flatMap((i) => [`${i}-male`, `${i}-female`])]);

/** The raster files the build found, from the glob's keys (`/public/portraits/orc-male.webp`): their names. */
export function rasterIds(files: readonly string[]): ReadonlySet<string> {
  const names = files.filter((f) => f.startsWith(DIR) && f.endsWith('.webp')).map((f) => f.slice(DIR.length, -'.webp'.length));
  return new Set(names.filter((n) => NAMES.has(n)));
}

const BUNDLED: ReadonlySet<string> = IN_REPLAY ? new Set() : rasterIds(Object.keys(import.meta.glob('/public/portraits/*.webp')));
const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';

/** The URL of `id`'s raster file for `sex` (its own, else its race's), or null: show the drawing. */
export function portraitImage(id: PortraitId, sex: Sex = 'male', have: ReadonlySet<string> = BUNDLED, base = BASE): string | null {
  const race = portraitRace(id);
  const own = rasterName(id, sex);
  const file = have.has(own) ? own : race !== null && have.has(rasterName(race, sex)) ? rasterName(race, sex) : null;
  return file === null ? null : `${base}portraits/${file}.webp`;
}

/**
 * A Beorning in bear form (stage 80, ADR 0169): MUME sends `race` "Bear"
 * and no subrace while the form lasts. The form is read from the race word
 * alone; `raceKind` still says `beorning` (the age factor, the balloon and
 * the race line depend on it).
 */
export const isBearForm = (race: string | null | undefined): boolean => raceWords(race).some((w) => w === 'bear' || w === 'bears');

/** The portrait for a race and subrace, with no `?portrait=`. */
export function portraitFor(race: string | null | undefined, subrace?: string | null): PortraitId {
  if (isBearForm(race)) return 'bear';
  return subraceKind(race, subrace) ?? raceKind(race, subrace) ?? 'neutral';
}

/** The dev server's `?portrait=`, read once. */
const FORCED: PortraitId | null = (() => {
  if (!import.meta.env?.DEV || typeof location === 'undefined') return null;
  const p = new URLSearchParams(location.search).get('portrait');
  if (!p) return null;
  return isPortraitId(p) ? p : portraitFor(p);
})();

/** The dev server's `?portrait=` is in force (a chosen look is not shown then). */
export const PORTRAIT_FORCED = FORCED !== null;

/** The portrait for a race and subrace (either may be missing). */
export function portraitOf(race: string | null | undefined, subrace?: string | null): PortraitId {
  return FORCED ?? portraitFor(race, subrace);
}

/** The dev server's `?sex=male|female`, read once: it wins over the character's sex. Null: none. */
export const PORTRAIT_SEX: Sex | null = (() => {
  if (!import.meta.env?.DEV || typeof location === 'undefined') return null;
  const s = new URLSearchParams(location.search).get('sex');
  return s === 'female' || s === 'male' ? s : null;
})();
