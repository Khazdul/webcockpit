// The Map pane: the web client's src/panes/map.ts without a page. The map's
// own thread (core/map.ts) loads, tracks and draws; this asks and answers.

import type { Bus } from '../../../src/core/bus';
import type { BusEvents } from '../../../src/core/types';
import { MAP_BG_TRANSPARENT } from '../../../src/map/backgrounds';
import { vitalTone } from '../../../src/gmcp/vital-tone';
import { MapEventForwarder } from '../../../src/map/client';
import type { MapMarkHub } from '../../../src/map/marks';
import type { MapNotesPort } from '../../../src/map/notes';
import { type AssetSource, MAP_PROTOCOL_VERSION, type TokenLook, type TokenState } from '../../../src/map/protocol';
import { mumeMonth, resolveTileset, tilesetOverlay } from '../../../src/map/tilesets';
import { TokenFeed } from '../../../src/map/tokens-feed';
import { idbLearnedIds } from '../../../src/map/worker/ids';
import { isPortraitId } from '../../../src/panes/portrait';
import { HOVER_REST_MS, HOVER_SLOP_PX } from '../../../src/panes/map-hover';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { isLight } from '../../../src/theme/color';
import type { Cockpit, Pane } from '../cockpit';
import type { FromMap, ToMap } from '../map';
import type { MapFiles } from '../map-files';
import type { Looks } from '../looks';
import { type Scene, hex } from '../scene';
import { drawn } from '../ui/art';
import { roomBox } from '../ui/room-box';
import { type OwnNotes, ownRows } from '../own-notes';
import { MapFinder } from './map-finder';
import type { PaneEnv } from './builtin';
import type { FieldEvent } from '../../../src/panes/script-pane';

export interface MapEnv extends PaneEnv {
  bus: Bus;
  marks: MapMarkHub;
  notes: MapNotesPort;
  looks: Looks;
  files: MapFiles;
  /** A cell in device pixels, and those to a CSS pixel. */
  cell(): { w: number; h: number; dpr: number };
  /** Shows a box where the mouse is (null takes it away). */
  tell: (draw: Parameters<Cockpit['tell']>[1]) => void;
  /** The search, the way to a room and the player's own notes; none in a played run. */
  finder?: { own: OwnNotes; button(): boolean; pins(): boolean; focus(field: number | null): void; copy(text: string): void; tip(text: string): void; sys(text: string): void };
}

const say = (m: ToMap): void => host.post(host.pack(m));

/** The HP as an arc shows it: a hundredth is a pixel or so on a token. Unhurt (no arc) and the bounds between the colours stay what they are. */
const arcHp = (hp: number | null): number | null => (hp === null || hp >= 1 ? hp : Math.min(0.99, Math.round(hp * 100) / 100));
/** `send`, but only when a token would look otherwise. */
export function unlessSame(send: (m: TokenState) => void): (m: TokenState) => void {
  let last = '';
  return (m) => {
    const key = JSON.stringify(m, (k, v) => (k === 'hp' && typeof v === 'number' ? [arcHp(v), vitalTone(v)] : v));
    if (key === last) return;
    last = key;
    send(m);
  };
}

/** The map's one thread: the game's pane and a played run's have it in turn. */
const thread = { state: 'idle' as 'idle' | 'loading' | 'ready' | 'failed', notice: '', by: null as MapView | null };

/** From the thread, for the pane that has it. */
export const fromMap = (m: FromMap): void => thread.by?.take(m);

export class MapView implements Pane {
  readonly id = 'map';
  private size = { cols: 0, rows: 0 };
  private sent = '';
  private bg = '';
  private tiles = '';
  private readonly forwarder = new MapEventForwarder((events) => say({ t: 'events', events }));
  private forwarding: (() => void)[] = [];
  private readonly ids = idbLearnedIds();
  /** The mouse in CSS px, while over the map. */
  private at = { x: 0, y: 0 };
  private rest: ReturnType<typeof setTimeout> | null = null;
  /** Where the pointer was when `rest` began. */
  private restAt = { x: 0, y: 0 };
  private asked = 0;
  private seq = 0;
  /** The square whose box is shown. */
  private shown: { x: number; y: number; w: number; h: number } | null = null;
  /** The search on the map, the way and the notes (map-finder.ts). */
  readonly finder: MapFinder | null = null;
  /** Where the button went down, until it has travelled. */
  private press: { x: number; y: number } | null = null;

  /** The tokens: the web's own feed, but for the drawings (it bakes them in a page). */
  private readonly tokens: TokenFeed;

  /** Given up again by `dispose`; the game's pane has it before and after. */
  constructor(private readonly env: MapEnv, private readonly game: MapView | null = null) {
    game?.lend();
    thread.by = this;
    this.tokens = new TokenFeed({
      game: env.game,
      looks: env.looks.store,
      settings: env.settings,
      doc: null as unknown as Document,
      light: () => isLight(this.background().background),
      // At once when the text is out: the map's picture then comes with the panes', not as one more after them.
      requestFrame: (cb) => void setTimeout(cb, 0),
      send: unlessSame((m) => say({ t: 'tokens', ...m })),
      answer: (key, a) => say({ t: 'tokenImage', key, ...a }),
      ownBytes: async (id) => ((await env.looks.bytes({ kind: 'own', id, from: 'choice' })) as Uint8Array<ArrayBuffer> | null)?.buffer ?? null,
      lib: 'app:tokens/t/',
    });
    this.forwarder.stampRooms = () => env.notes.wanted();
    env.settings.subscribe((n, p) => {
      if (n.mapper === p.mapper || this.idle) return;
      if (n.mapper.npcMode !== p.mapper.npcMode) say({ t: 'npcs', mode: n.mapper.npcMode });
      this.syncTiles();
      env.changed(this);
    });
    env.game.subscribe((part) => part === 'clock' && this.syncTiles());
    if (env.finder) {
      const { finder } = env;
      this.finder = new MapFinder({ ...finder, say, changed: () => env.changed(this), wake: (ms) => env.wake(this, env.now() + ms), hush: () => this.unhover() });
      finder.own.changed = () => this.finder!.noted();
    }
    if (game) return;
    // Another map file: the old one shows until it is read.
    env.files.store.subscribe(() => thread.state !== 'idle' && this.load());
    // An alternating tileset's season turns with MUME's clock.
    setInterval(() => this.syncTiles(), 60_000);
    env.marks.attach({
      find: (req, query) => say({ t: 'find', req, query }),
      mark: (id, target, style, ms, focus) => say({ t: 'mark', id, target, style, ms, focus }),
      unmark: (id) => say({ t: 'unmark', id }),
      ask: (req, ask) => say({ t: 'ask', req, ask }),
      shown: () => thread.state === 'ready' && this.size.cols > 0,
    });
  }
  title = (): string => 'Map';
  /** The thread has not begun, or shows another's map. */
  private get idle(): boolean {
    return thread.state === 'idle' || thread.by !== this;
  }
  /** Another pane has the thread for a while. */
  private lend(): void {
    this.leave();
    this.forward(false);
    this.sent = '';
  }
  /** A played run ends: the thread is the game's again. */
  dispose(): void {
    this.lend();
    this.tokens.dispose();
    thread.by = this.game;
    if (thread.state === 'idle') return;
    say({ t: 'visible', visible: false });
    this.game?.settle();
  }

  // ------------------------------------------------------------- the thread

  /** In a frame the map goes up to its band: so big, logical px. */
  private fill: { w: number; h: number } | null = null;
  onFill(size: { w: number; h: number } | null): void {
    if (size?.w === this.fill?.w && size?.h === this.fill?.h) return;
    this.fill = size;
    this.sync();
  }

  private css(): { width: number; height: number; dpr: number } {
    const c = this.env.cell();
    if (this.fill) return { width: this.fill.w, height: this.fill.h, dpr: c.dpr };
    return { width: (this.size.cols * c.w) / c.dpr, height: (this.size.rows * c.h) / c.dpr, dpr: c.dpr };
  }

  onSize(cols: number, rows: number): void {
    this.size = { cols, rows };
    this.leave();
    this.sync();
  }

  /** Follows the pane's size; starts the thread the first time it is shown. */
  sync(): void {
    if (thread.by !== this) return;
    const { cols, rows } = this.size;
    const shown = cols > 0 && rows > 0 && this.env.cell().w > 0;
    if (!shown || thread.state === 'failed') {
      if (this.sent !== '' && thread.state !== 'failed') say({ t: 'visible', visible: false });
      this.sent = '';
      this.forward(false);
      return;
    }
    const css = this.css();
    const key = JSON.stringify(css);
    if (key === this.sent) return;
    if (thread.state === 'idle') this.start(css);
    else {
      if (this.game && !this.told) this.settle();
      if (this.sent === '') say({ t: 'visible', visible: true });
      say({ t: 'resize', ...css });
    }
    this.sent = key;
    this.forward(thread.state === 'ready');
  }

  private told = false;
  private handed = false;
  /** What the thread is to know of this pane's settings, when it had another's. */
  private settle(): void {
    this.told = this.handed = true;
    this.sentBg = '';
    say({ t: 'npcs', mode: this.env.settings.get().mapper.npcMode });
    say({ t: 'assets', assets: this.assets() });
    say({ t: 'persistIds', on: !this.game });
  }
  private start(css: { width: number; height: number; dpr: number }): void {
    thread.state = 'loading';
    thread.notice = 'Loading the map…';
    say({ t: 'init', protocol: MAP_PROTOCOL_VERSION, ...css, assets: this.assets(), ...this.background() });
    say({ t: 'npcs', mode: this.env.settings.get().mapper.npcMode });
    say({ t: 'persistIds', on: !this.game });
    this.told = true;
    this.load();
  }
  private loads = 0;
  private load(): void {
    const req = ++this.loads;
    void this.env.files.store.source().then((source) => req === this.loads && say({ t: 'load', req, source }));
  }

  private assets(): AssetSource {
    const { mapper } = this.env.settings.get();
    const set = resolveTileset(mapper.tileset, mumeMonth(this.env.game.clock.state.epoch, this.env.now()));
    this.tiles = set?.id ?? 'default';
    const tileset = tilesetOverlay(set);
    return { kind: 'base', url: 'app:map/', ...(tileset ? { tileset } : {}) };
  }

  private syncTiles(): void {
    if (this.idle) return;
    const was = this.tiles;
    const assets = this.assets();
    if (this.tiles !== was) say({ t: 'assets', assets });
  }

  private background(paneBg = this.bg || '#000000'): { background: string; transparent?: boolean } {
    const { background } = this.env.settings.get().mapper;
    return background === MAP_BG_TRANSPARENT ? { background: paneBg, transparent: true } : { background };
  }

  /** So that a window's part of a cell at the right and at the bottom is no strip beside the map. */
  around(): string | null {
    const { background, transparent } = this.background();
    return transparent ? null : background;
  }

  /** A picture the map's thread cannot get itself. */
  private async art(key: string, look: TokenLook): Promise<void> {
    if (look.k !== 'drawn') return this.tokens.art(key, look);
    const svg = isPortraitId(look.portrait) ? await drawn(look.portrait, look.sex, 'medium') : null;
    say(svg ? { t: 'drawing', key, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 200 200">${svg}</svg>` } : { t: 'tokenImage', key, failed: true });
  }

  private forward(on: boolean): void {
    if (on === this.forwarding.length > 0) return;
    this.tokens.setActive(on);
    if (!on) {
      for (const off of this.forwarding.splice(0)) off();
      this.forwarder.stop();
      return;
    }
    const f = this.forwarder;
    const { bus } = this.env;
    this.forwarding = [bus.on('gmcp', f.onGmcp), bus.on('cmd.sent', f.onCmd), bus.on('text.line', f.onLine), bus.on('conn.state', f.onConn)];
    this.catchUp();
  }
  /** Where the player stood when the map was not listening, or was another. */
  private catchUp(): void {
    // (Who was with the other's player is not with this one.)
    if (this.handed) this.forwarder.onConn({ state: 'connecting', prev: 'idle' });
    this.handed = false;
    this.forwarder.resync();
    for (const m of this.last.values()) this.forwarder.onGmcp(m);
  }
  /** The last messages that say who and where the player is. */
  private readonly last = new Map<string, BusEvents['gmcp']>();
  keep(key: string, m: BusEvents['gmcp']): void {
    if (key !== 'room.info' && key !== 'char.statusvars') return;
    this.last.delete(key);
    this.last.set(key, m);
  }

  take(m: FromMap): void {
    const { marks, notes } = this.env;
    switch (m.t) {
      case 'loaded':
        thread.state = 'ready';
        thread.notice = '';
        this.finder?.ready();
        if (this.forwarding.length) this.catchUp();
        else this.forward(this.sent !== '');
        return this.env.changed(this);
      case 'checked':
        return this.env.files.checked(m.n, m.answer);
      case 'progress':
        if (thread.state !== 'loading' || !m.map) return;
        thread.notice = `Loading the map: ${m.map.phase}…`;
        return this.env.changed(this);
      case 'found':
        return marks.found(m.req, m.rooms, m.total);
      case 'answer':
        return marks.answered(m.req, m.answer);
      case 'marked':
        return marks.marked(m.id, m.rooms, m.total);
      case 'markEnded':
        return marks.ended(m.id);
      case 'roomNotes':
        for (const n of m.notes) {
          const info = this.forwarder.takeInfo(n.seq);
          if (info) notes.note(info, n.note, ownRows(this.env.finder?.own.in(n.room)));
        }
        return;
      case 'status':
        this.finder?.walked();
        return this.unhover(); // the view follows: another room is under the mouse
      case 'sought':
      case 'way':
      case 'owned':
      case 'about':
        return this.finder?.take(m);
      case 'roomAt':
        if (m.req !== this.asked || !m.rect || !m.info) return;
        this.shown = m.rect;
        const { info } = m;
        const mine = this.env.finder?.own.in(m.room);
        return this.env.tell((x, y, v) => roomBox(info, this.env.settings.get(), x, y, v, mine));
      case 'tokenArt':
        return void this.art(m.key, m.look);
      case 'shared':
        return void this.env.looks
          .bytes({ kind: 'pub', id: m.id, from: 'shared' })
          .catch(() => null)
          .then((bytes) => say({ t: 'shared', id: m.id, bytes }));
      case 'idsLoad':
        return void this.ids.load(m.hash).then(
          (rows) => say({ t: 'ids', n: m.n, rows }),
          () => say({ t: 'ids', n: m.n, rows: [] }),
        );
      case 'idsSave':
        return void this.ids.save(m.hash, m.ids).catch(() => {});
      case 'error':
        if (m.stage !== 'render') thread.state = 'failed';
        thread.notice = `The map ${m.stage === 'render' ? 'could not be drawn' : 'did not load'}: ${m.message}`;
        return this.env.changed(this);
      default:
    }
  }

  // --------------------------------------------------------------- the pane

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    this.bg = t.bg;
    this.over = s.over;
    const b = JSON.stringify(this.background());
    if (b !== this.sentBg && !this.idle) {
      this.sentBg = b;
      const { background, transparent } = this.background();
      say({ t: 'background', color: background, ...(transparent ? { transparent } : {}) });
    }
    if (!this.background().transparent) s.rect(0, 0, cols, rows, hex(this.background().background));
    s.map(0, 0);
    if (thread.notice) s.text(1, Math.floor(rows / 2), thread.notice, hex(t.ramp.label));
    if (thread.state === 'ready' && thread.by === this) this.finder?.render(s, cols, rows, t, this.env.settings.get());
  }
  private sentBg = '';

  /** The place in CSS px. */
  private px(x: number, y: number): { x: number; y: number } {
    const c = this.env.cell();
    return { x: (x * c.w) / c.dpr, y: (y * c.h) / c.dpr };
  }

  onWheel(_dx: number, dy: number, x: number, y: number): boolean {
    this.unhover();
    const c = this.env.cell();
    const p = this.px(x, y);
    if (this.finder?.onWheel(dy, p.x, p.y, c.w / c.dpr / 0.6)) return true;
    // Three rows are a notch of the wheel.
    if (thread.state === 'ready') say({ t: 'zoom', steps: -dy / 3, ...this.px(x, y) });
    return false;
  }

  onMouse(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number): boolean {
    if (thread.state !== 'ready') return false;
    if (what === 'leave') {
      this.leave();
      return false;
    }
    const p = this.px(x, y);
    const was = this.at;
    this.at = p;
    if (what === 'drag' && this.press) {
      // (A press that trembles is still a press.)
      if (Math.hypot(p.x - this.press.x, p.y - this.press.y) < 4) {
        this.at = was;
        return true;
      }
      this.press = null;
    }
    if (what === 'drag') {
      if (p.x !== was.x || p.y !== was.y) say({ t: 'pan', dx: p.x - was.x, dy: p.y - was.y });
      return true;
    }
    if (what === 'up' && this.press) {
      this.press = null;
      this.finder?.ask(p);
    }
    const r = this.shown;
    if (what === 'move' && r && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) return true;
    // A hand that trembles rests all the same, as on the web.
    const q = this.restAt;
    if (what === 'move' && this.rest !== null && Math.abs(p.x - q.x) <= HOVER_SLOP_PX && Math.abs(p.y - q.y) <= HOVER_SLOP_PX) return true;
    this.unhover();
    if (what === 'down') this.press = this.finder && !this.finder.justShut ? p : null;
    if (what !== 'down') this.arm();
    return true;
  }

  onMenu(x: number, y: number): void {
    if (thread.state !== 'ready') return;
    const p = this.px(x, y);
    this.finder?.onMenu(this.over, p.x, p.y);
  }
  /** The named place under the pointer when it was drawn last. */
  private over: string | null = null;
  onField(id: number, e: FieldEvent): void {
    this.finder?.onField(id, e);
  }
  get keepsFocus(): boolean {
    return !!this.finder?.keepsFocus;
  }
  get listOpen(): boolean {
    return !!this.finder?.listOpen;
  }
  closeList(): void {
    this.finder?.closeList();
  }

  private arm(): void {
    if (this.env.settings.get().mapper.hover === 'off') return;
    this.restAt = this.at;
    this.rest = setTimeout(() => {
      this.asked = ++this.seq;
      say({ t: 'roomAt', req: this.asked, ...this.at, full: this.env.settings.get().mapper.hover === 'full' });
    }, HOVER_REST_MS);
  }
  private unhover(): void {
    if (this.rest !== null) clearTimeout(this.rest);
    this.rest = null;
    this.asked = 0;
    if (this.shown) this.env.tell(null);
    this.shown = null;
  }
  private leave(): void {
    this.unhover();
  }
}
