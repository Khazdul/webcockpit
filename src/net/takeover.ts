// The character is taken over: another device (or another client) logs in as
// the character this connection plays. MUME says so to the connection that
// loses it and closes it, and the browser reports that close as it reports a
// link that went away (code 1006, seen once on the live game, 2026-11-22;
// ADR 0141, addendum 2026-12-27). Nothing but MUME's own line tells the two
// apart, so the line is what is looked for, whatever the close's code is.
//
// - Only a whole line (or an unfinished last one) of the game's text that is
//   these words and nothing else, but for signs around them. Somebody who
//   says them in a chat has their name and the channel's words on the line;
//   a script's own output is not the game's text (`text.display`).
// - The line alone does nothing. It tells what the connection's end meant,
//   and the end must follow: anything the game sends more than
//   `GOES_ON_US` after it shows that the connection lives (somebody wrote
//   the words on a board), and it is forgotten. No clock runs: a phone may
//   sleep between the line and the close.

import type { Bus } from '../core/bus';
import type { Line } from '../core/types';

/**
 * Reason given when MUME gave the character to another connection,
 * in place of the socket's own: the link is not lost, and
 * nothing may reconnect by itself (it would take the character back).
 */
export const REASON_TAKEN_OVER = 'the character is played from another place';

const WORDS = /^[^\p{L}\p{N}]*player called by another user[^\p{L}\p{N}]*$/iu;
/** Longer lines are not looked at. */
const MAX_LENGTH = 60;
/** How long after the line the game's last bytes may still come, µs. */
export const GOES_ON_US = 5_000_000;

export function isTakeoverLine(text: string): boolean {
  return text.length <= MAX_LENGTH && WORDS.test(text);
}

export class TakeoverWatch {
  /** When MUME said it on this connection (µs), or null. */
  private saidUs: number | null = null;
  private readonly unsubs: (() => void)[];

  constructor(bus: Bus) {
    const line = (l: Line): void => {
      if (isTakeoverLine(l.text)) this.saidUs = l.ts;
    };
    this.unsubs = [bus.on('text.line', line), bus.on('text.partial', line)];
  }

  /** A frame of the game's came at `us`. */
  frame(us: number): void {
    if (this.saidUs !== null && us - this.saidUs > GOES_ON_US) this.saidUs = null;
  }

  /** MUME has said it, and nothing came after to show that the game goes on. */
  get said(): boolean {
    return this.saidUs !== null;
  }

  /** A new connection. */
  reset(): void {
    this.saidUs = null;
  }

  dispose(): void {
    for (const u of this.unsubs.splice(0)) u();
  }
}
