// Which of the files that 0.2.0 and older kept have been taken into the
// account's (or this computer's) own things, and by whom: `taken.json`.
// Those files stay as they are, for who goes back to an older version, and
// are not read again (stage 109 session 7, ADR 0217 and 0220).

import { keeper } from './disk';
import { type Space, currentSpace } from '../../src/core/space';

/** The last two are no files: that the weather was turned off once, and on again (weather-rest.ts). */
export type OldFile = 'weather.json' | 'map-notes.json' | 'weather rested' | 'weather woken';

/** An account's or this computer's, as `weather.json` has always said it. */
export const spaceName = (space: Space = currentSpace()): string => (space.kind === 'account' ? `account ${space.nameKey}` : 'device');

export class Taken {
  private all: Record<string, unknown> = {};

  constructor(text: string | null, private readonly save: (text: string) => void) {
    try {
      const v: unknown = JSON.parse(text ?? '{}');
      if (typeof v === 'object' && v !== null && !Array.isArray(v)) this.all = v as Record<string, unknown>;
    } catch {
      // (What was taken in is then taken in once more, which does no harm.)
    }
  }
  /** Who has taken from `file`, the first one first. */
  by(file: OldFile): readonly string[] {
    const v = Object.hasOwn(this.all, file) ? this.all[file] : null;
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  }
  note(file: OldFile, space: string): void {
    const by = this.by(file);
    if (by.includes(space)) return;
    this.all = { ...this.all, [file]: [...by, space] };
    this.save(`${JSON.stringify(this.all, null, 2)}\n`);
  }
}

// (A unit test has no window's side to read from.)
export const there = typeof host !== 'undefined' && typeof host.read === 'function';
export const taken = new Taken(there ? host.read('taken.json') : null, (text) => there && keeper.write('taken.json', text));
