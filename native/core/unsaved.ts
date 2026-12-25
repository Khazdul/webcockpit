// What could not be written (a full disk): it is kept here or on the storage
// thread (app/src/store.rs), tried again and again, and the player is told
// at once, now and then while it lasts, and when it is over.

export const AGAIN_MS = 5_000;
export const REMIND_MS = 300_000;

export interface UnsavedHost {
  say(text: string): void;
  /** The mark in the bar and the question at the end; null: all is saved. */
  mark(why: string | null): void;
  write(path: string, text: string, soon?: boolean): void;
}

export class Unsaved {
  private readonly why = new Map<string, string>();
  private readonly late = new Map<string, string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private told = 0;
  constructor(private readonly h: UnsavedHost) {}

  /** `what` could not be saved, for this reason; null: it is saved now. */
  set(what: string, why: string | null): void {
    const before = [...this.why.values()][0] ?? null;
    if (why === null) this.why.delete(what);
    else this.why.set(what, why);
    const now = [...this.why.values()][0] ?? null;
    if (now === before) return;
    this.h.mark(now);
    console.info(now === null ? 'saved again' : `not saved: ${now}`);
    if (now !== null) this.tell();
    else this.h.say('Everything is saved again.');
  }
  private tell(): void {
    this.told = Date.now();
    this.h.say(`NOT SAVED: ${[...this.why.values()][0]}. What is new is kept only while the app is open, and is tried again every few seconds.`);
    setTimeout(() => this.why.size > 0 && Date.now() - this.told >= REMIND_MS && this.tell(), REMIND_MS);
  }

  /** Writes a file of the app's (`soon`: without waiting for the disk). One that cannot be written now is read from here until it is. */
  write(path: string, text: string, soon = false): void {
    try {
      this.h.write(path, text, soon);
      this.late.delete(path);
      this.set(path, null);
    } catch (e) {
      this.late.set(path, text);
      this.set(path, e instanceof Error ? e.message : String(e));
      this.timer ??= setTimeout(() => this.again(), AGAIN_MS);
    }
  }
  /** The text that waits to be written there. */
  waiting(path: string): string | undefined {
    return this.late.get(path);
  }
  /** Another file took its place, or it is not wanted any more. */
  drop(path: string): void {
    if (this.late.delete(path)) this.set(path, null);
  }
  again(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const [path, text] of [...this.late]) this.write(path, text);
  }
}
