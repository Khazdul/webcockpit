// What feeds the directory of shared looks from the game (stage 80 part E,
// spec §9, ADR 0173): your character's report and the group members' asks.
// Every hook only notes what changed; the directory sends on idle time.
//
// - Report: when the name and the race are known (the sex may come later,
//   from the info poll), and again when the race, the sex or the stored look
//   changes. The token only for a library look; an automatic look and an own
//   image send null. Race and subrace as kinds (`dirKinds`): a bear stays a
//   Beorning, so a change of form sends nothing new. Not with the switch
//   `character.shareLook` off; turning it off sends the DELETE.
// - Ask: the group's players (never an NPC, never yourself), whenever the
//   group changes; the directory asks only for names without a fresh answer.
//   (Comm asks for its talkers itself, through `LooksStore.wantDir`.)
// - Stage 81 part E (ADR 0176): an own image chosen for your character is
//   reported as `own`, and its public copy (src/looks/public-copy.ts) is sent
//   after the report: only with the switch on, logged in (the shelf is
//   account only) and while the image is on the shelf. The copy is made
//   when it is sent, never on the game path.

import type { GameState } from '../gmcp/state';
import type { Settings } from '../settings/types';
import type { LookDirectory, MakeCopy, SelfReport } from './directory';
import { publicCopy } from './public-copy';
import { dirKinds } from './resolve';
import type { LooksStore } from './store';

export interface DirectoryFeedOptions {
  game: GameState;
  looks: LooksStore;
  dir: Pick<LookDirectory, 'report' | 'unshare' | 'wantNames' | 'subscribe'> & Partial<Pick<LookDirectory, 'shareImage'>>;
  /** The public copy of a shelf image (tests: a fake). */
  copy?: (id: string) => MakeCopy;
  settings: { get(): Readonly<Settings>; subscribe(fn: (next: Readonly<Settings>, prev: Readonly<Settings>) => void): () => void };
}

/** Your character's report as it stands, or null while the name or the race is not known. */
export function selfReport(game: GameState, looks: Pick<LooksStore, 'stored'>): SelfReport | null {
  const name = game.char.name;
  const sv = game.char.statusVars;
  const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
  const kinds = dirKinds(str(sv.get('race')), str(sv.get('subrace')));
  if (!name || kinds.race === null) return null;
  const stored = looks.stored(name);
  return { name, race: kinds.race, subrace: kinds.subrace, sex: game.sex, token: stored?.src === 'lib' ? stored.id : null, ...(stored?.src === 'own' ? { own: true } : {}) };
}

/** The group's players' names (no NPC, not yourself). */
export function memberNames(game: GameState): string[] {
  const self = game.char.name?.toLowerCase() ?? null;
  return [...game.group.list(), ...game.group.unlabeled()].filter((m) => m.type !== 'npc' && m.name && m.name.toLowerCase() !== self).map((m) => m.name);
}

/** Starts the feed; returns the function that stops it. */
export function attachDirectory(o: DirectoryFeedOptions): () => void {
  const { game, looks, dir, settings } = o;
  const copy = o.copy ?? ((id: string): MakeCopy => () => publicCopy(looks.images?.bytes(id) ?? null));
  // What the report is made of, as GMCP and the store have it: the report is
  // made again only when this changed (a `char` change is mostly vitals).
  let last = '';
  let lastNames = '';
  const report = (): void => {
    if (!settings.get().character.shareLook) return;
    const sv = game.char.statusVars;
    const name = game.char.name;
    const l = looks.stored(name);
    const own = l?.src === 'own' && looks.ownIds()?.has(l.id) ? l.id : null;
    const raw = `${name}|${String(sv.get('race'))}|${String(sv.get('subrace'))}|${game.sex}|${l?.src === 'lib' ? l.id : ''}|${l?.src === 'own' ? l.id : ''}|${own ?? ''}`;
    if (raw === last) return;
    last = raw;
    const r = selfReport(game, looks);
    if (!r) return;
    dir.report(r);
    // The copy follows the report (the directory sends it after its row).
    if (own) dir.shareImage?.(r.name, own, copy(own));
  };
  const offs = [
    game.subscribe((part) => {
      if (part === 'char' || part === 'info') report();
      else if (part === 'group') {
        const names = memberNames(game);
        const key = names.join(',');
        if (key === lastNames) return;
        lastNames = key;
        dir.wantNames(names);
      }
    }),
    looks.subscribe(report),
    settings.subscribe((next, prev) => {
      if (next.character.shareLook === prev.character.shareLook) return;
      last = '';
      if (next.character.shareLook) report();
      else dir.unshare();
    }),
    dir.subscribe(() => looks.directoryChanged()),
  ];
  return () => {
    for (const off of offs.splice(0)) off();
  };
}
