// New versions of the app (app/src/update.rs fetches, checks and puts them in
// place): what is said of one, and when it is fetched. A line on the start
// page and a mark in the bar. Nothing is fetched before the press, and nothing
// while the player is in the game: there a press waits for Exit.

export interface UpdateHost {
  /** In the game view. */
  playing(): boolean;
  /** The start page itself is what the player sees, no page over it. */
  atMenu(): boolean;
  /** Why the app cannot start again now, or null. */
  refuse(): string | null;
  say(text: string, bad?: boolean): void;
  browse(address: string): void;
  restart(): void;
  changed(): void;
  /** The player's switch (settings.json). */
  on(): boolean;
}
export interface UpdateLine {
  text: string;
  /** What the press does; none while it is at work. */
  action: string | null;
}
interface News {
  version: string;
  /** False: this app cannot replace itself where it lies; the press opens `page`. */
  own: boolean;
  page: string;
}

const FIRST_MS = 3000;
const EVERY_MS = 4 * 3600_000;
/** After one that got no answer. */
const AGAIN_MS = 30 * 60_000;

export class Update {
  private news: News | null = null;
  private at: 'news' | 'wanted' | 'fetching' | 'placed' = 'news';
  /** Why the last try did not work. */
  private why = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private shows: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly h: UpdateHost) {}

  /** This app asks for new versions at all (not one that was built here). */
  get able(): boolean {
    return host.updates() !== null;
  }

  /** This app's number, when it is a package that has one of its own. */
  static version(): string | null {
    const own = host.updates();
    return own && (JSON.parse(own) as { version: string }).version;
  }

  start(): void {
    const own = host.updates();
    if (own === null) return;
    const { version, failed, say } = JSON.parse(own) as { version: string; failed: string; say: boolean };
    if (say) this.h.say(`Version ${failed} did not start here. ${version} is back.`, true);
    this.later(FIRST_MS);
  }
  /** The switch was turned. */
  turned(): void {
    clearTimeout(this.timer);
    if (this.h.on()) this.later(0);
    else if (this.at === 'news' || this.at === 'wanted') [this.news, this.at] = [null, 'news'];
    this.h.changed();
  }
  private later(ms: number): void {
    clearTimeout(this.timer);
    if (this.h.on()) this.timer = setTimeout(() => void this.look(), ms);
  }
  private async look(): Promise<void> {
    let next = EVERY_MS;
    try {
      const { status, body } = await answered((id) => host.updateLook(id));
      const idle = this.at === 'news' || this.at === 'wanted';
      if (!this.h.on()) return;
      if (idle && status === 200) this.news = JSON.parse(host.decode(new Uint8Array(body))) as News;
      else if (idle) [this.news, this.at] = [null, 'news'];
      this.h.changed();
    } catch {
      next = AGAIN_MS; // (no network, most often: nobody asked for it)
    }
    this.later(next);
  }

  /** The start page's line, or none. */
  line(): UpdateLine | null {
    const { news } = this;
    if (!news) return null;
    if (this.at === 'fetching') return { text: `Fetching version ${news.version}: ${Math.floor(host.updateSoFar() * 100)} %`, action: null };
    if (this.at === 'placed') return { text: `Version ${news.version} is in place.`, action: 'Start it' };
    return this.why ? { text: this.why, action: 'Try again' } : { text: `Version ${news.version} is here.`, action: 'Update' };
  }
  /** The bar's mark: what its tooltip says, or none. */
  tip(): string | null {
    if (!this.news) return null;
    const v = `Version ${this.news.version}`;
    if (!this.news.own) return `${v} is here: click for its page`;
    if (this.at === 'placed') return `${v} is in place, and starts when you leave the game`;
    return this.at === 'wanted' ? `${v} is fetched when you leave the game: click to wait with it` : `${v} is here: click to have it when you leave the game`;
  }

  /** Pressed: the mark steps back. */
  get waits(): boolean {
    return this.at !== 'news';
  }

  press(): void {
    const { news, h } = this;
    if (!news) return;
    if (!news.own) return h.browse(news.page);
    if (h.playing()) {
      if (this.at !== 'placed') this.at = this.at === 'wanted' ? 'news' : 'wanted';
      return h.changed();
    }
    if (this.at === 'fetching') return;
    this.why = '';
    if (this.at === 'news') this.at = 'wanted';
    this.go(true);
  }
  /** The start page came, or what lay over it has gone. */
  atMenu(): void {
    this.go(false);
  }
  /** The game view came: its link is for the game alone. */
  entered(): void {
    if (this.at === 'fetching') host.updateStop();
  }

  private go(asked: boolean): void {
    const { h } = this;
    if ((this.at !== 'wanted' && this.at !== 'placed') || h.playing() || !h.atMenu()) return;
    const no = h.refuse();
    if (no) {
      if (asked && this.at === 'wanted') this.at = 'news';
      return h.say(no, true);
    }
    if (this.at === 'placed') return h.restart();
    void this.fetch();
  }
  private async fetch(): Promise<void> {
    const { h } = this;
    this.at = 'fetching';
    this.shows = setInterval(() => h.playing() || h.changed(), 250);
    h.changed();
    try {
      const { status } = await answered((id) => host.updateFetch(id));
      // 204: stopped, for a game.
      this.at = status === 200 ? 'placed' : 'wanted';
    } catch (e) {
      this.at = 'news';
      this.why = `The update did not work: ${e instanceof Error ? e.message : String(e)}.`;
    }
    clearInterval(this.shows);
    h.changed();
    this.go(false);
  }
}
