// Whom the map follows, between the panes (stage 109 session 4, ADR 0218
// addendum): the Map pane attaches while it exists and says whom its worker
// follows; a press on a name in the Group pane asks for it. One for the live
// app; there is none in a saved run. A phone's map is a lens, and a press
// opens the large one for it (`opener`, ADR 0221).

import type { Led, LedState } from './company';

/** What the Map pane gives. */
export interface FollowPort {
  /** Follows this one of the group; null: the player again. */
  follow(id: number | null): void;
  /** The map is on the screen with its map loaded. */
  shown(): boolean;
}

export class MapFollow {
  private port: FollowPort | null = null;
  private readonly fns = new Set<() => void>();
  private was = '';
  /** The `Group.*` id of the one the map goes with, also while nobody knows where they are; null: the player. */
  follows: number | null = null;
  /** A phone's large map: opens it, and calls back once it is there; false: it cannot now. Null: there is none. */
  opener: ((then: () => void) => boolean) | null = null;

  attach(port: FollowPort): () => void {
    this.port = port;
    return () => {
      if (this.port !== port) return;
      this.port = null;
      this.say(null, 'with');
    };
  }

  get shown(): boolean {
    return this.port?.shown() ?? false;
  }

  /** A press on a name does something: the map is shown, or opens for it. */
  get ready(): boolean {
    return this.shown || this.opener !== null;
  }

  /** A press on a name: follows them, or ends it when they are the one. Nothing while the map is not shown and does not open. */
  press(id: number): void {
    if (this.shown) this.port!.follow(this.follows === id ? null : id);
    else this.opener?.(() => this.shown && this.port!.follow(id));
  }

  /** From the Map pane: whom its worker follows now. */
  say(led: Led | null, state: LedState): void {
    this.follows = state === 'left' ? null : (led?.id ?? null);
    this.changed();
  }

  /** From the Map pane: it was shown or hidden, or something else that changes the answer. */
  changed(): void {
    const now = `${this.shown}|${this.ready}|${this.follows}`;
    if (now === this.was) return;
    this.was = now;
    for (const fn of [...this.fns]) fn();
  }

  subscribe(fn: () => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }
}
