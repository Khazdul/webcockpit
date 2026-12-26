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
import { surfaceColors } from '../../../src/theme/surface';
import type { Cockpit, Pane } from '../cockpit';
import { lab } from '../lab-now';
import { QUALITIES, titled } from '../map3d/levels';
import { compassBox } from '../map3d/compass';
import { MapLight, settlePlace } from '../map-light';
import type { PlaceWatch } from '../place';
import type { FromMap, ToMap } from '../map';
import type { ToFog } from '../fog/fog';
import type { FogKeeper } from '../fog/keeper';
import type { ExitHint, ExitsLine } from '../exits-line';
import type { MapFiles } from '../map-files';
import type { Looks } from '../looks';
import { type Scene, UNDERLINE, hex } from '../scene';
import type { Look } from '../place-look';
import { Parts } from '../sheets';
import { drawn } from '../ui/art';
import { legend } from '../ui/legend';
import { roomBox } from '../ui/room-box';
import { type OwnNotes, ownRows } from '../own-notes';
import type { Rect } from '../ui/svg';
import { MapFinder } from './map-finder';
import { Hand } from '../map-throw';
import type { PaneEnv } from './builtin';
import { CompanyView } from './map-company';
import { HomeButton } from './map-home';
import type { FieldEvent } from '../../../src/panes/script-pane';

export interface MapEnv extends PaneEnv {
  bus: Bus;
  place: PlaceWatch;
  marks: MapMarkHub;
  notes: MapNotesPort;
  /** What the exits line gets from the map, also when the pane is off. */
  exits: ExitsLine;
  /** Where the character has been; none in a played run. */
  fog?: FogKeeper;
  looks: Looks;
  files: MapFiles;
  /** A cell in device pixels, and those to a CSS pixel. */
  cell(): { w: number; h: number; dpr: number };
  /** Shows a box where the mouse is (null takes it away). */
  tell: (draw: Parameters<Cockpit['tell']>[1]) => void;
  /** The search, the way to a room and the player's own notes; none in a played run. */
  finder?: { show(): boolean; home(): void; glance(): void; follow(name: string): void; /** The map follows another now, or nobody. */ followed(): void; own: OwnNotes; button(): boolean; pins(): boolean; focus(field: number | null): void; copy(text: string): void; tip(text: string): void; sys(text: string): void; run(text: string): void; /** The key back to the character is not a macro of the player's. */ homeKey(): boolean; eye?(): { all: boolean; turn(): void } | null };
}

/** The right button has turned the map, not clicked, when it has gone further than this, CSS px. */
const CLICK_PX = 4;

const say = (m: ToMap): void => host.post(host.pack(m));

/** Where the character has come to, for the light on the map (core/weather.ts `placed`). */
export function sayUnder(look: Readonly<Look>): void {
  say({ t: 'under', kind: look.kind, lamp: look.flame });
  settlePlace(look.kind);
}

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
    this.forwarder.stampRooms = () => env.notes.wanted() || env.exits.wanted() || !!env.fog;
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
    this.light = new MapLight({ game: env.game, now: env.now, send: (sky) => thread.by === this && say({ t: 'light', sky }) });
    const styled = (): void => {
      const { style } = lab.get().map;
      if (thread.by !== this) return;
      say({ t: 'grid', on: lab.get().map.grid, grey: lab.get().map.grey });
      say({ t: 'quality', quality: lab.get().map.quality, auto: lab.get().map.auto });
      say({ t: 'ties', modes: lab.get().map.connections });
      say({ t: 'style', name: style });
      this.light.on(style !== 'flat');
    };
    this.style = styled;
    this.unlab = lab.subscribe((n, w) => {
      if ((n.map.style !== w.map.style || n.map.grid !== w.map.grid || n.map.grey !== w.map.grey || n.map.quality !== w.map.quality || n.map.connections !== w.map.connections) && !this.idle) styled();
      if (n.map.layers === w.map.layers) return;
      if (!this.idle) this.layers();
      env.changed(this); // the legend
    });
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
  /** The map in 3D (map3d/): its light, the look chosen, and whether it is turned from north. */
  readonly light: MapLight;
  private readonly style: () => void;
  private readonly unlab: () => void;
  private turned = false;
  /** The drag turns the map, not moves it. */
  private turning = false;
  title = (): string => 'Map';
  /** The thread has not begun, or shows another's map. */
  private get idle(): boolean {
    return thread.state === 'idle' || thread.by !== this;
  }
  /** Another pane has the thread for a while. */
  private lend(): void {
    this.leave();
    this.follow(null);
    this.company.gone();
    this.forward(false);
    this.sent = '';
  }
  /** A played run ends: the thread is the game's again. */
  dispose(): void {
    this.lend();
    this.unlab();
    this.light.on(false);
    this.tokens.dispose();
    thread.by = this.game;
    if (thread.state === 'idle') return;
    say({ t: 'visible', visible: false });
    this.game?.settle();
    this.game?.sync();
  }

  // ------------------------------------------------------------- the thread

  /** In a frame the map goes up to its band: so big, logical px. */
  private fill: { w: number; h: number } | null = null;
  onFill(size: { w: number; h: number } | null): void {
    if (size?.w === this.fill?.w && size?.h === this.fill?.h) return;
    this.fill = size;
    this.sync();
  }

  /** The map's size. */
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
      return this.unseen();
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

  /** What is lit over the map; not in a played run, where nobody could put it out. */
  private layers(): void {
    say({ t: 'layers', ids: this.game ? [] : lab.get().map.layers });
  }

  /** No pane shows it: the thread still says what the exits line wants, once the character is somewhere. It draws nothing. */
  private unseen(): void {
    const on = thread.state !== 'failed' && ((this.last.has('room.info') && this.env.exits.wanted()) || !!this.env.fog?.wanted());
    if (on && thread.state === 'idle') {
      this.start({ width: 1, height: 1, dpr: 1 });
      say({ t: 'visible', visible: false });
    } else if (on && this.game && !this.told) this.settle();
    this.forward(on && thread.state === 'ready');
  }

  /** To the thread, while it is the game's. */
  toFog(m: ToFog): void {
    if (!this.idle) say(m);
  }
  /** The thread has the game's map, for the fog's memory (fog/keeper.ts). */
  get ready(): boolean {
    return thread.state === 'ready' && thread.by === this;
  }
  private fog(): void {
    if (this.env.fog) this.env.fog.tell();
    else say({ t: 'fog', on: false, live: false, all: false });
  }

  private told = false;
  private handed = false;
  /** What the thread is to know of this pane's settings, when it had another's. */
  private settle(): void {
    this.told = this.handed = true;
    this.sentBg = '';
    say({ t: 'npcs', mode: this.env.settings.get().mapper.npcMode });
    this.layers();
    say({ t: 'assets', assets: this.assets() });
    say({ t: 'persistIds', on: !this.game });
    this.style();
    this.fog();
  }
  private start(css: { width: number; height: number; dpr: number }): void {
    thread.state = 'loading';
    thread.notice = 'Loading the map…';
    say({ t: 'init', protocol: MAP_PROTOCOL_VERSION, ...css, assets: this.assets(), ...this.background() });
    say({ t: 'npcs', mode: this.env.settings.get().mapper.npcMode });
    this.layers();
    say({ t: 'persistIds', on: !this.game });
    this.told = true;
    this.style();
    this.fog();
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
    // (The tokens are only for the picture.)
    this.tokens.setActive(on && this.sent !== '');
    if (on === this.forwarding.length > 0) return;
    if (!on) {
      for (const off of this.forwarding.splice(0)) off();
      this.forwarder.stop();
      return;
    }
    const f = this.forwarder;
    const { bus } = this.env;
    this.forwarding = [bus.on('gmcp', f.onGmcp), bus.on('cmd.sent', f.onCmd), bus.on('text.line', f.onLine), bus.on('text.line', this.light.line), bus.on('conn.state', f.onConn)];
    this.catchUp();
  }
  /** Where the player stood when the map was not listening, or was another. */
  private catchUp(): void {
    // (Who was with the other's player is not with this one.)
    if (this.handed) this.forwarder.onConn({ state: 'connecting', prev: 'idle' });
    this.handed = false;
    this.forwarder.resync();
    // The rooms gone through while the map loaded: their exits lines wait too.
    for (const m of this.passed.splice(0)) this.forwarder.onGmcp(m);
    for (const m of this.last.values()) this.forwarder.onGmcp(m);
  }
  /** Rooms left before the map had loaded, as many as the window has lines that may get more (app/src/output.rs `anchor`). */
  private readonly passed: BusEvents['gmcp'][] = [];
  /** The last messages that say who and where the player is. */
  private readonly last = new Map<string, BusEvents['gmcp']>();
  keep(key: string, m: BusEvents['gmcp']): void {
    if (key !== 'room.info' && key !== 'char.statusvars') return;
    const left = this.last.get(key);
    if (left && key === 'room.info' && thread.state === 'loading' && this.passed.push(left) > 7) this.passed.shift();
    this.last.delete(key);
    this.last.set(key, m);
    if (key === 'room.info' && this.sent === '' && !this.forwarding.length) this.sync();
  }

  take(m: FromMap): void {
    const { marks, notes } = this.env;
    switch (m.t) {
      case 'loaded':
        thread.state = 'ready';
        thread.notice = '';
        this.finder?.ready();
        if (this.forwarding.length) this.catchUp();
        else if (this.sent !== '') this.forward(true);
        else this.sync();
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
          if (!info) continue;
          // (First what is on the line itself.)
          if (n.exits) this.env.exits.hints(info, n.exits as ExitHint[]);
          // (Room notes are the map pane's, as before: none while it is off.)
          if (this.sent !== '') notes.note(info, n.note, ownRows(this.env.finder?.own.in(n.room)));
        }
        return;
      case 'status':
        this.finder?.walked();
        return this.unhover(); // the view follows: another room is under the mouse
      case 'beacons':
      case 'company':
        this.company.take(m);
        return this.env.changed(this);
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
        return this.env.tell((x, y, v) => roomBox(info, this.env.settings.get(), x, y, v, mine, this.finder !== null));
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
      case 'fogSeen':
      case 'fogRead':
        return this.env.fog?.take(m);
      case 'turned':
        this.turned = m.on;
        // (The way back stands over the compass, or in its place.)
        return this.homing.away ? this.env.changed(this) : undefined;
      case 'away':
        clearTimeout(this.strays);
        if (!m.on) {
          this.homing.away = false;
          return this.env.changed(this);
        }
        // (For a moment while a look takes over from another it is nowhere.)
        this.strays = setTimeout(() => {
          this.homing.away = true;
          this.env.changed(this);
        }, 300);
        return;
      case 'auto':
        return lab.update({ map: { auto: m.level } });
      case 'slow':
        this.slow = m.ms;
        return this.env.changed(this);
      case 'fell':
        // The flat map is there already, whole: nothing stands over it. It stays, at the next start too, until the player chooses again.
        lab.update({ map: { style: 'flat' } });
        this.env.finder?.sys(m.why
          ? `The map in 3D could not be drawn here, so the flat one is shown. To try again, choose it in Settings, Mapper. (${m.why})`
          : 'The client ended last time before the map in 3D was ready, so the flat one is shown. To try again, choose it in Settings, Mapper.');
        return;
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
    if (thread.state === 'ready' && thread.by === this) {
      const { width, height } = this.css();
      this.finder?.render(s, width, height, t, this.env.settings.get());
    }
    if (this.slow && thread.state === 'ready' && thread.by === this) this.tooSlow(s, cols, rows, t);
    // (Over the way's card, and not with a card open: they are at the same place.)
    const open = !!this.finder?.listOpen;
    const legend = this.game || open ? null : this.legend(s, this.finder?.foot ?? 0);
    if (thread.state === 'ready' && thread.by === this) {
      const { width: w, height: h } = this.css();
      const place = compassBox(w, h);
      this.homing.render(s, !open, { w, h, place, compass: this.turned && lab.get().map.style !== 'flat' ? place : null, taken: [this.finder?.wayBox ?? null, legend], key: !!this.env.finder?.homeKey() }, t, this.env.settings.get());
      const slant = this.turned && lab.get().map.style !== 'flat';
      this.company.render(s, {
        w, h, free: this.finder?.beside ?? { x: 0, y: 0, w, h }, top: s.framed ? 0.6 * s.cell.h : s.titled ? 0 : s.cell.h, key: !!this.env.finder?.homeKey(),
        taken: [slant ? { x: place.x - place.r, y: place.y - place.r, w: 2 * place.r, h: 2 * place.r } : null, this.finder?.wayBox ?? null, legend],
      }, t, this.env.settings.get());
      if (s.over === 'home' || CompanyView.over(s.over)) this.unhover();
    }
  }
  /** Pictures of a level that was chosen by hand take so long, ms; 0: all is well. */
  private slow = 0;
  private tooSlow(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { quality } = lab.get().map;
    const at = QUALITIES.indexOf(quality);
    if (at < 2) return;
    const lower = QUALITIES[at - 1]!;
    const says = `${titled(quality)} is too much for this graphics card (${Math.max(1, Math.round(1000 / this.slow))} pictures a second). `;
    const does = `Use ${titled(lower)}`;
    const long = says.length + does.length <= cols - 2;
    const y = rows - 2;
    const x = Math.max(1, Math.floor((cols - (long ? says.length : 0) - does.length) / 2));
    s.rect(0, y - 0.25, cols, 1.5, hex(t.ramp.label), 0.92);
    const ink = hex(this.background().background);
    if (long) s.text(x, y, says, ink);
    s.text(x + (long ? says.length : 0), y, does, ink, UNDERLINE);
    s.spot(0, (y - 0.25) * s.cell.h, cols * s.cell.w, 1.5 * s.cell.h, 'slow', long ? '' : says.trim(), () => {
      this.slow = 0;
      this.env.finder?.tip('');
      lab.update({ map: { quality: lower } });
    });
  }
  private strays: ReturnType<typeof setTimeout> | undefined;
  private readonly homing: HomeButton = new HomeButton({ wake: (ms) => this.env.wake(this, this.env.now() + ms), press: () => this.goHome(), hush: () => this.env.finder?.tip('') });
  /** The others of the group: the plates that point to them, and whom the map follows. */
  readonly company: CompanyView = new CompanyView({
    follow: (id) => this.follow(id),
    names: () => this.env.game.group.displayed({ showPlayers: true, npcMode: 'off' }).map((m) => m.name),
    changed: () => this.env.finder?.followed(),
    hush: () => this.env.finder?.tip(''),
    wake: (ms) => this.env.wake(this, this.env.now() + ms),
  });
  /** The map goes to one of the group and stays with them; null: back to the character. */
  follow(id: number | null): void {
    if (thread.state === 'ready' && thread.by === this) say({ t: 'company', id });
  }
  /** The view goes back to the character. */
  goHome(): void {
    if (thread.state === 'ready' && thread.by === this) say({ t: 'home' });
  }
  private sentBg = '';

  private readonly parts = new Parts();
  /** The colours of what is lit; a press on one puts it out. */
  private legend(s: Scene, foot: number): Rect | null {
    const ids = lab.get().map.layers;
    if (!ids.length) return null;
    const over = s.over?.startsWith('legend:') ? s.over.slice(7) : null;
    if (over !== null) this.unhover();
    const sf = surfaceColors(this.env.settings.get().appearance.bg);
    const { width, height: H, dpr } = this.css();
    const height = H - foot;
    const px = s.cell.w / 0.60205;
    const l = legend(ids, sf, width, height, px, dpr, over);
    if (!l) return null;
    s.above.push({ ...this.parts.get('legend', JSON.stringify([ids, sf, width, height, px, dpr, over]), () => l.svg), at: l.at });
    for (const p of l.parts) {
      const go = p.id === null ? null : () => lab.update({ map: { layers: p.id === 'all' ? [] : ids.filter((x) => x !== p.id) } });
      s.spot(l.at.x + p.rect.x, l.at.y + p.rect.y, p.rect.w, p.rect.h, `legend:${p.id ?? ''}`, p.tip, go);
    }
    return { ...l.at, w: l.parts[0]!.rect.w, h: l.parts[0]!.rect.h };
  }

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

  /** The right button, or Shift with the left: turns and tilts the map in 3D. */
  onTurn(x: number, y: number): boolean {
    if (thread.state !== 'ready' || lab.get().map.style === 'flat') return false;
    this.unhover();
    this.at = this.px(x, y);
    this.grasp();
    this.pressed = this.at;
    return (this.turning = true);
  }
  private readonly hand = new Hand();
  /** The map lies still under the hand. */
  private grasp(): void {
    this.hand.down();
    this.hand.at(performance.now(), this.at.x, this.at.y);
    say({ t: 'hold' });
  }
  /** Where the right button went down, until it has moved: let go there it was a click. */
  private pressed: { x: number; y: number } | null = null;

  onMouse(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number, shift = false): boolean {
    if (thread.state !== 'ready') return false;
    if (what === 'leave') {
      this.leave();
      return false;
    }
    const p = this.px(x, y);
    let was = this.at;
    this.at = p;
    if (what === 'down') {
      this.grasp();
      if (this.onCompass(p)) {
        this.unhover();
        say({ t: 'north' });
        return true;
      }
      if (shift && this.onTurn(x, y)) {
        this.pressed = null;
        return true;
      }
    }
    if (what === 'up') {
      const click = this.pressed;
      const turns = this.turning;
      this.pressed = null;
      this.turning = false;
      if (click) {
        this.onMenu(x, y);
        return true;
      }
      const now = performance.now();
      const [vx, vy] = this.hand.speed(now);
      if (vx || vy) say({ t: 'throw', turns, vx, vy, ago: this.hand.ago(now) });
    }
    if (what === 'drag') {
      // (A hand that clicks trembles: nothing turns until it has gone somewhere.)
      if (this.pressed) {
        if (Math.hypot(p.x - this.pressed.x, p.y - this.pressed.y) <= CLICK_PX) return true;
        [was, this.pressed] = [this.pressed, null];
        this.finder?.turned();
      }
      this.hand.at(performance.now(), p.x, p.y);
      if (p.x !== was.x || p.y !== was.y) say(this.turning ? { t: 'turn', dx: p.x - was.x, dy: p.y - was.y } : { t: 'pan', dx: p.x - was.x, dy: p.y - was.y });
      return true;
    }
    const r = this.shown;
    if (what === 'move' && r && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) return true;
    // A hand that trembles rests all the same, as on the web.
    const q = this.restAt;
    if (what === 'move' && this.rest !== null && Math.abs(p.x - q.x) <= HOVER_SLOP_PX && Math.abs(p.y - q.y) <= HOVER_SLOP_PX) return true;
    this.unhover();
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

  private onCompass(p: { x: number; y: number }): boolean {
    if (!this.turned || lab.get().map.style === 'flat') return false;
    const { width, height } = this.css();
    const c = compassBox(width, height);
    return Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 3;
  }
  cursorAt(x: number, y: number): 'pointer' | null {
    return this.onCompass(this.px(x, y)) ? 'pointer' : null;
  }

  private arm(): void {
    // (Without the box the map is told all the same where the mouse is: its connections show there. No one hears the answer.)
    const box = this.env.settings.get().mapper.hover !== 'off';
    this.restAt = this.at;
    this.rest = setTimeout(() => {
      this.asked = box ? ++this.seq : 0;
      say({ t: 'roomAt', req: box ? this.asked : -1, ...this.at, full: this.env.settings.get().mapper.hover === 'full' });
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
    if (thread.by === this) say({ t: 'away' });
  }
}
