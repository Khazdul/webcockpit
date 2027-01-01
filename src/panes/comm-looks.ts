// The looks Comm draws (stage 81 part C, ADR 0174): a name's look, asked
// of the one resolver (src/looks/resolve.ts) and memoized per name until
// something it depends on changes (`reset`: a choice or the picker's
// preview, the directory's answers, an own image, the library's load, your
// race, sex or name). Pure TS (no DOM): the pane (comm.ts) paints.
//
// - A slot names who a token is for: `self` (your messages), `p:<name>` (a
//   player, lower case) or `n:<name>` (an NPC). A name that is your
//   character's resolves as yourself.
// - `face(slot)` is what Comm draws: the look when it is known
//   (`knownLook`: yourself, an assignment, a directory row, an NPC's
//   library match), else null (no token). `resolve(slot)` is the look
//   whatever it is (the Group cluster draws the silhouette too).
// - Stage 81 part E: every player whose look Comm asks for is asked of the
//   directory too (`wantDir`, on a memo miss: never an NPC, never yourself),
//   which gathers the names and asks in batches (src/looks/directory.ts).
// - `on` is false where no looks are drawn (the log player, the replay
//   bundle, tests without a looks store: ADR 0169 `mode: 'none'`): every
//   face is null, so the pane builds no slot at all and draws as before.

import type { Sex } from '../gmcp/sex';
import type { Library } from '../looks/library';
import { type DirectoryLook, type Look, autoMember, autoSelf, resolveMember, resolveSelf } from '../looks/resolve';
import type { LookRef } from '../looks/types';
import { knownLook, lookKey } from './token-model';

/** What the resolver needs from the looks store (`LooksStore`). */
export interface CommLooksStore {
  lookFor(name: string | null | undefined): LookRef | null;
  ownIds(): ReadonlySet<string> | null;
  ownSrc(id: string): string | null;
  dirFor(name: string | null | undefined): DirectoryLook | null;
  /** Ask the directory for a player's name (stage 81 part E). */
  wantDir?(name: string): void;
}

/** Your character as GMCP has it. */
export interface CommSelf {
  name: string | null;
  race: string | null;
  subrace: string | null;
  sex: Sex | null;
}

export interface CommLooksDeps {
  /** Null: no looks are drawn here. */
  looks: CommLooksStore | null;
  library: () => Library | null;
  self: () => CommSelf;
}

/** A resolved look: what to draw, its fallback, an own image's URL, its key, and whether it is known. */
export interface CommLook {
  look: Look;
  alt: Look;
  src: string | null;
  /** What the disc shows (`data-look`, signatures). */
  key: string;
  known: boolean;
}

/** The slot of a talker: `self` for your own messages, else by name and kind. */
export function commSlot(name: string, npc: boolean, mine: boolean): string {
  if (mine) return 'self';
  return `${npc ? 'n' : 'p'}:${name.trim().toLowerCase()}`;
}

/** The key of what your own look depends on (a `char` change is mostly vitals). */
export const selfKey = (s: CommSelf): string => `${s.name ?? ''}|${s.race ?? ''}|${s.subrace ?? ''}|${s.sex ?? ''}`;

export class CommLooks {
  private readonly memo = new Map<string, CommLook>();
  /** Bumped on every reset: the pane keys its column on it. */
  version = 0;

  constructor(private readonly deps: CommLooksDeps) {}

  get on(): boolean {
    return this.deps.looks !== null;
  }

  /** Something a look depends on changed: everything is asked again. */
  reset(): void {
    this.memo.clear();
    this.version++;
  }

  /** The look for `slot`, whatever it is (null: no looks here). */
  resolve(slot: string): CommLook | null {
    const looks = this.deps.looks;
    if (!looks) return null;
    let r = this.memo.get(slot);
    if (r) return r;
    const library = this.deps.library();
    const ownImages = looks.ownIds();
    const me = this.deps.self();
    const name = slot === 'self' ? me.name : slot.slice(2);
    let look: Look;
    let alt: Look;
    if (slot === 'self' || (me.name !== null && name === me.name.toLowerCase())) {
      const i = { mode: 'live' as const, choice: looks.lookFor(me.name), race: me.race, subrace: me.subrace, sex: me.sex, library, ownImages };
      look = resolveSelf(i);
      alt = autoSelf(i);
    } else {
      const npc = slot.startsWith('n:');
      if (!npc && name) looks.wantDir?.(name);
      const i = { mode: 'live' as const, name, npc, choice: looks.lookFor(name), library, ownImages, dir: npc ? null : looks.dirFor(name) };
      look = resolveMember(i);
      alt = autoMember(i);
    }
    const src = look.kind === 'own' ? looks.ownSrc(look.id) : null;
    const key = `${lookKey(look)}/${lookKey(alt)}${src ? `/${src.length}:${src.slice(-16)}` : ''}`;
    r = { look, alt, src, key, known: knownLook(look) };
    this.memo.set(slot, r);
    return r;
  }

  /** The look Comm draws for `slot`: known, else null. */
  face(slot: string): CommLook | null {
    const r = this.resolve(slot);
    return r && r.known ? r : null;
  }
}
