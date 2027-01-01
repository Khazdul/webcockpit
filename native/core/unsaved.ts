// What could not be written (a full disk): it is kept here or on the storage
// thread (app/src/store.rs), tried again and again, and the player is told
// at once, now and then while it lasts, and when it is over.

export const AGAIN_MS = 5_000;
export const REMIND_MS = 300_000;

export interface UnsavedHost {
  say(text: string): void;
  /** The mark in the bar and the question at the end; null: all is saved. */
  mark(why: string | null): void;
  /** Comes back at once; the promise fails when the disk did not take it (disk.ts). */
  write(path: string, text: string, soon: boolean): Promise<void>;
}

export class Unsaved {
  private readonly why = new Map<string, string>();
  /** The newest text of each file that is not known to be on the disk: on its way there, or refused by it. */
  private readonly late = new Map<string, { text: string; soon: boolean; refused: boolean }>();
  private readonly under = new Set<Promise<void>>();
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

  /** Writes a file of the app's, and does not wait for it. Until it is on the disk its text is read from here. */
  write(path: string, text: string, soon = false): void {
    const mine = { text, soon, refused: false };
    this.late.set(path, mine);
    // (What came after it, or took it away, has the last word.)
    const newest = (): boolean => this.late.get(path) === mine;
    const sent = this.h.write(path, text, soon).then(
      () => {
        if (!newest()) return;
        this.late.delete(path);
        this.set(path, null);
      },
      (e: unknown) => {
        if (!newest()) return;
        mine.refused = true;
        this.set(path, e instanceof Error ? e.message : String(e));
        this.timer ??= setTimeout(() => this.again(), AGAIN_MS);
      },
    ).finally(() => this.under.delete(sent));
    this.under.add(sent);
  }
  /** The text that waits to be written there. */
  waiting(path: string): string | undefined {
    return this.late.get(path)?.text;
  }
  /** The files in `dir/` that do, by their names there. */
  names(dir: string): string[] {
    return [...this.late.keys()].filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length));
  }
  /** Another file took its place, or it is not wanted any more. */
  drop(path: string): void {
    if (this.late.delete(path)) this.set(path, null);
  }
  /** What the disk refused is tried again. */
  again(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const [path, l] of [...this.late]) if (l.refused) this.write(path, l.text, l.soon);
  }
  /** Resolves when the disk has said something of all that was written so far. */
  async idle(): Promise<void> {
    await Promise.all([...this.under]);
  }
}
