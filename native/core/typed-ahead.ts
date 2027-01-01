// What the player typed before the game could take it (the app was busy, or
// the line to MUME was not there yet), so that no word is lost at a start.
//
// - Lines for the first connection of a start wait for it. The first goes when
//   it is there, one more when MUME hides what is typed (so a password is
//   never sent, shown or recorded as an ordinary line), the rest when that is
//   over. One typed meanwhile goes at once, and what still waited is dropped,
//   which is said: the player answers something else.
// - Not at a later connection: what is typed as a link is lost is for a fight
//   that is over, not for the question who one is.
// - A line typed under the window's mask (`masked`) is the hidden question's
//   answer, sent as one. If that has had its answer and MUME hides nothing any
//   more, it is an ordinary line. If MUME has not said anything since the
//   answer, it waits for that: only then is it known which of the two it is.

export interface AheadHost {
  /** To the game. */
  send(text: string, secret?: boolean): void;
  /** As if it were typed without a mask. */
  ordinary(text: string): void;
  hidden(): boolean;
  say(text: string): void;
}
const MOST = 20;
/** MUME says nothing for so long, ms: what waits is sent as it was typed. */
const SILENT = 3000;

export class TypedAhead {
  private lines: string[] = [];
  /** The first connection is still to come. */
  private first = true;
  private answered = false;
  private waits: string[] = [];
  private silent: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly h: AheadHost) {}

  /** Before there is a connection; false: it is not kept. */
  keep(text: string): boolean {
    if (!this.first || !text.trim() || this.lines.length >= MOST) return false;
    this.lines.push(text);
    return true;
  }
  /** The connection is there. */
  opened(): void {
    this.first = false;
    this.next();
  }
  closed(): void {
    this.first = this.answered = false;
    this.waits = [];
    clearTimeout(this.silent);
    this.drop();
  }
  /** MUME hides what is typed, or no longer. */
  hides(on: boolean): void {
    if (on) {
      this.answered = false;
      return this.next();
    }
    for (const l of this.lines.splice(0)) this.h.send(l);
  }
  /** Something was sent that nobody is to see. */
  secret(): void {
    this.answered = true;
  }
  /** The hidden question has had its answer. */
  get told(): boolean {
    return this.answered;
  }
  /** The player types a line now. */
  typed(): void {
    if (!this.first) this.drop();
  }
  masked(text: string): void {
    this.typed();
    if (!this.answered) return this.h.send(text, true);
    if (!this.h.hidden()) return this.h.ordinary(text);
    this.waits.push(text);
    this.wait();
  }
  /** MUME has said something: what it hides now is what it is. */
  heard(): void {
    while (this.waits.length) {
      const l = this.waits.shift()!;
      // (An answer again: the next one waits for what MUME says to it.)
      if (this.h.hidden()) {
        this.h.send(l, true);
        return this.wait();
      }
      this.h.ordinary(l);
    }
  }
  private wait(): void {
    clearTimeout(this.silent);
    if (this.waits.length) this.silent = setTimeout(() => this.heard(), SILENT);
  }
  private next(): void {
    const l = this.lines.shift();
    if (l !== undefined) this.h.send(l);
  }
  private drop(): void {
    const n = this.lines.splice(0).length;
    if (n) this.h.say(`${n === 1 ? 'A line' : `${n} lines`} that you typed before the connection was there ${n === 1 ? 'was' : 'were'} not sent.`);
  }
}
