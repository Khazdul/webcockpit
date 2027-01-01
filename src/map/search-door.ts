// `#map …` typed by the player, to the Map pane's search (stage 109 session
// 5a, ADR 0219) and its notes (session 6b, ADR 0220): the pane attaches while
// it exists. One for the live app; there is none in a saved run. A phone's
// map is a lens: what needs the large one opens it (`opener`, ADR 0221),
// and `stop` and a note that is written at once do without.

import { PINS, type PinKind } from './own-notes';

/** What the Map pane gives. */
export interface SearchPort {
  /** The map is on the screen with its map loaded. */
  shown(): boolean;
  /** Its map is loaded and follows the player, also where it is only a lens: a note can be written on the room. */
  ready(): boolean;
  /** Opens the search with these words in it (`sage`, `note:sage`; none: empty). */
  look(text: string): void;
  /** The marks and the way go from the map; false: there were none. */
  stop(): boolean;
  /** The player's note on the room where they are: its field opens (null), it is written, or goes. */
  note(what: NoteWords | 'remove' | null): void;
}
export interface NoteWords {
  text?: string;
  pin?: PinKind;
}

/** `#map note …`: `herb sage by the well`, `danger`, `remove`, nothing; null: something else. */
export function noteWords(args: string): NoteWords | 'remove' | 'write' | null {
  const m = /^note(?:\s+([^]*))?$/i.exec(args.trim());
  if (!m) return null;
  const rest = (m[1] ?? '').trim();
  if (!rest) return 'write';
  if (/^remove$/i.test(rest)) return 'remove';
  const first = /^\S+/.exec(rest)![0];
  const pin = PINS.find((p) => p === first.toLowerCase());
  if (!pin) return { text: rest };
  const text = rest.slice(first.length).trim();
  return text ? { text, pin } : { pin };
}

export class MapSearchDoor {
  private port: SearchPort | null = null;
  /** A phone's large map: opens it, and calls back once it is there; false: it cannot now. Null: there is none. */
  opener: ((then: () => void) => boolean) | null = null;

  /** `keyFree`: Ctrl+F over the map is the search's, and not a macro of the player's. */
  constructor(readonly keyFree: () => boolean = () => true) {}

  attach(port: SearchPort): () => void {
    this.port = port;
    return () => {
      if (this.port === port) this.port = null;
    };
  }

  /** `#map` with these arguments; what is to be told the player, or null. */
  command(args: string): string | null {
    const text = args.trim();
    const { port, opener } = this;
    if (!port || !(port.shown() || opener)) return 'The map is not shown: turn on the Map pane.';
    if (text.toLowerCase() === 'stop') return port.stop() ? null : 'No way is shown, and nothing is marked on the map.';
    const note = noteWords(text);
    const go = (): void => (note ? port.note(note === 'write' ? null : note) : port.look(text));
    if (port.shown() || (note && note !== 'write' && port.ready())) go();
    // (On a phone `#map` alone is the map itself.)
    else if (!opener!(text ? go : () => undefined)) return note && note !== 'write' ? 'Not noted: there is no room for the map on this screen now.' : 'There is no room for the map on this screen now.';
    return null;
  }
}

/** The commands of a typed line, given how `;` splits it: what a note says may have a `;` in it, so all after `#map note` is its. */
export function noteWhole(parts: readonly string[]): string[] {
  const at = parts.findIndex((p) => /^\s*#map\s+note(\s|$)/i.test(p));
  return at < 0 ? [...parts] : [...parts.slice(0, at), parts.slice(at).join('; ')];
}

/** The arguments of a typed `#map`; null: it is something else. */
export const mapCommand = (line: string): string | null => /^\s*#map(?:\s+([^]*))?$/i.exec(line)?.slice(1).map((a) => a ?? '')[0] ?? null;
