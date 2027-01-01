// The back button (or the back gesture) for what is open over the game
// (ADR 0221): each level that is open is one entry of the page's history,
// and Back closes the level opened last instead of leaving the game.
//
// - `set(n)`: so many levels are open now. More: entries are added; fewer
//   (closed by a key on the screen, a fight): the history goes back over
//   theirs, so that no press of Back is ever one that does nothing.
// - `onBack(n)`: the user went back; what is open closes down to `n`.
// - Nothing is ever added while a Back is being answered: Chrome passes over
//   an entry that came without a press of the user since, and the next Back
//   would leave the game.
// - An entry carries this object's own mark. One of a page load before this
//   (a reload) counts as none: Back there does nothing once.

const MARK = 'wcBack';
/** The browser answers a step back within this, or it never does, ms. */
const LOST_MS = 1000;

export class BackSteps {
  private readonly id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  /** So many levels are open; so many entries of ours the history stands at. */
  private want = 0;
  private at = 0;
  /** A step of our own is on its way. */
  private moving: ReturnType<typeof setTimeout> | null = null;
  private due = false;

  constructor(
    private readonly win: Window,
    private readonly onBack: (to: number) => void,
  ) {
    win.addEventListener('popstate', this.onPop);
  }

  set(n: number): void {
    this.want = n;
    // (One room's box after another, the search in the box's place: only what is there at the end.)
    if (this.due) return;
    this.due = true;
    queueMicrotask(() => {
      this.due = false;
      this.settle();
    });
  }

  dispose(): void {
    this.want = 0;
    this.settle();
    this.win.removeEventListener('popstate', this.onPop);
    if (this.moving !== null) clearTimeout(this.moving);
    this.moving = null;
  }

  private settle(): void {
    if (this.moving !== null || this.want === this.at) return;
    const { history } = this.win;
    if (this.want > this.at) {
      while (this.at < this.want) history.pushState({ [MARK]: this.id, n: ++this.at }, '');
      return;
    }
    const by = this.want - this.at;
    this.moving = setTimeout(() => {
      this.moving = null;
      this.at = this.read();
    }, LOST_MS);
    history.go(by);
  }

  /** How many of our entries the history stands at. */
  private read(state: unknown = this.win.history.state): number {
    const s = state as { [MARK]?: unknown; n?: unknown } | null;
    return s?.[MARK] === this.id && typeof s.n === 'number' ? s.n : 0;
  }

  private readonly onPop = (e: PopStateEvent): void => {
    this.at = this.read(e.state);
    if (this.moving !== null) {
      clearTimeout(this.moving);
      this.moving = null;
      return this.settle();
    }
    if (this.at < this.want) {
      this.want = this.at;
      this.onBack(this.at);
    } else this.settle();
  };
}
