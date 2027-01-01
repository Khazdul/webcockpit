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
import { resolveTileset, tilesetOverlay } from '../../../src/map/tilesets';
import { TokenFeed } from '../../../src/map/tokens-feed';
import { idbLearnedIds } from '../../../src/map/worker/ids';
import { isPortraitId } from '../../../src/panes/portrait';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { isLight } from '../../../src/theme/color';
import { surfaceColors } from '../../../src/theme/surface';
import type { Cockpit, Pane } from '../cockpit';
import { lab } from '../lab-now';
import { QUALITIES, titled } from '../map3d/levels';
import type { Facing } from '../map3d/camera';
import { compassBox } from '../map3d/compass';
import { MapLight, settlePlace } from '../map-light';
import type { PlaceWatch } from '../place';
import type { FromMap, ToMap } from '../map';
import type { RoomLand } from '../zone-settle';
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
import type { MapNotes } from '../../../src/map/map-notes-store';
import { ownRows } from '../../../src/map/own-notes';
import type { Rect } from '../ui/svg';
import { MapBox, NOTE } from './map-box';
import { MapFinder } from './map-finder';
import { Hand } from '../map-throw';
import type { PaneEnv } from './builtin';
import { CompanyView } from './map-company';
import { CompassRose } from './map-compass';
import { HomeButton } from './map-home';
import { SideButton } from './map-side';
import { MapTitle } from './map-title';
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
  /** The map is read. */
  loaded?(): void;
  /** The land of the room the character has come to (map-land.ts); none in a played run. */
  land?(at: RoomLand | null): void;
  /** A cell in device pixels, and those to a CSS pixel. */
  cell(): { w: number; h: number; dpr: number };
  /** What shows the pane: a room's box lies over all of it. */
  over(): Pick<Cockpit, 'guest' | 'groundOf' | 'spare' | 'focusField'>;
  /** The search, the way to a room and the player's own notes; none in a played run. */
  finder?: { show(): boolean; home(): void; glance(): void; follow(name: string): void; /** The map follows another now, or nobody. */ followed(): void; own: MapNotes; button(): boolean; pins(): boolean; focus(field: number | null): void; copy(text: string): void; tip(text: string): void; sys(text: string): void; run(text: string): void; /** The key back to the character is not a macro of the player's; nor the one that looks out of a place. */ homeKey(): boolean; outside(): void; outKey(): boolean; eye?(): { all: boolean; turn(): void } | null };
}

/** A press has moved or turned the map, not clicked, when it has gone further than this, CSS px. */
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
  /** The search on the map, the way and the notes (map-finder.ts). */
  readonly finder: MapFinder | null = null;
  /** The box of a room (map-box.ts). */
  readonly box: MapBox;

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
    env.game.subscribe(() => this.fighting());
    if (env.finder) {
      const { finder } = env;
      this.finder = new MapFinder({ ...finder, say, changed: () => env.changed(this), wake: (ms) => this.soon(ms), box: () => this.box, view: (to, usual) => (to && this.face(to, usual), this.facing) });
      finder.own.subscribe(() => this.noted());
    }
    this.box = new MapBox({
      own: env.finder?.own ?? null, say, changed: () => env.changed(this), now: env.now, style: () => lab.get().map.style, bg: () => env.settings.get().appearance.bg,
      ground: () => (this.size.cols > 0 && thread.by === this ? env.over().groundOf('map') : null),
      spare: () => env.over().spare(), sys: (text) => env.finder?.sys(text),
      guest: (g) => env.over().guest(g),
      focus: (field, own) => (field === null ? env.finder?.focus(null) : env.over().focusField(own ? 'map' : null, field, false)),
      copy: (text) => env.finder?.copy(text), way: () => this.finder?.leads ?? null, lead: (room, name) => this.finder?.lead(room, name), stop: () => this.finder?.stop(),
    });
    this.light = new MapLight({ game: env.game, now: env.now, send: (sky) => thread.by === this && say({ t: 'light', sky }) });
    const styled = (): void => {
      const { style } = lab.get().map;
      if (thread.by !== this) return;
      say({ t: 'grid', on: lab.get().map.grid, grey: lab.get().map.grey, names: lab.get().map.names });
      say({ t: 'places', on: lab.get().map.places });
      say({ t: 'quality', quality: lab.get().map.quality, auto: lab.get().map.auto });
      say({ t: 'ties', modes: lab.get().map.connections });
      say({ t: 'style', name: style });
      if (this.box.writing) this.box.update();
      else this.box.close();
      this.light.on(style !== 'flat');
    };
    this.style = styled;
    this.unlab = lab.subscribe((n, w) => {
      if ((n.map.style !== w.map.style || n.map.grid !== w.map.grid || n.map.grey !== w.map.grey || n.map.places !== w.map.places || n.map.quality !== w.map.quality || n.map.connections !== w.map.connections) && !this.idle) styled();
      const { view } = n.map;
      const was = w.map.view;
      if ((view.heading !== was.heading || view.top !== was.top) && (view.heading !== this.facing.heading || view.top !== this.facing.top)) {
        // (Settings, or another pane. Not any other change: what a hand turned is kept only a moment later.)
        this.facing = view;
        if (!this.idle) say({ t: 'view', ...view });
        env.changed(this);
      }
      if (n.map.layers === w.map.layers) return;
      if (!this.idle) this.layers();
      env.changed(this); // the legend
    });
    if (game) return;
    // Another map file: the old one shows until it is read.
    env.files.store.subscribe(() => thread.state !== 'idle' && this.load());
    env.marks.attach({
      find: (req, query) => say({ t: 'find', req, query }),
      mark: (id, target, style, ms, focus) => say({ t: 'mark', id, target, style, ms, focus }),
      unmark: (id) => say({ t: 'unmark', id }),
      ask: (req, ask) => say({ t: 'ask', req, ask }),
      shown: () => thread.state === 'ready' && this.size.cols > 0,
    });
  }
  /** The map in 3D (map3d/): its light, the look chosen, and how it is turned (lab.ts `view`). */
  readonly light: MapLight;
  private readonly style: () => void;
  private readonly unlab: () => void;
  private facing: Facing = lab.get().map.view;
  /** A map in 3D is drawn; the hand has tilted it. */
  private slants = false;
  private leans = false;
  private saves: ReturnType<typeof setTimeout> | undefined;
  /** The map turns so, and is found so at the next start. `usual`: with the slant it has from the start. */
  face(to: Facing, usual = false): void {
    clearTimeout(this.saves);
    this.facing = { ...to };
    if (!this.idle) say({ t: 'view', ...to, usual });
    lab.update({ map: { view: { ...to } } });
    this.env.changed(this);
  }
  /** As it was left, at once: the thread is new to it. */
  private faceAgain(): void {
    this.facing = lab.get().map.view;
    say({ t: 'view', ...this.facing, still: true });
    this.rose.anew();
  }
  private readonly rose: CompassRose = new CompassRose({
    now: () => performance.now(), changed: () => this.env.changed(this), turn: (to, usual) => this.face(to, usual),
    tell: (open, up) => this.idle || say({ t: 'rose', open, up }), hush: () => this.env.finder?.tip(''),
  });
  /** The drag turns the map, not moves it. */
  private turning = false;
  title = (): string => 'Map';
  /** The thread has not begun, or shows another's map. */
  private get idle(): boolean {
    return thread.state === 'idle' || thread.by !== this;
  }
  /** Another pane has the thread for a while. */
  private lend(): void {
    this.box.gone();
    this.follow(null);
    this.company.gone();
    this.rose.gone();
    this.forward(false);
    this.sent = '';
  }
  /** The player's own notes, or whether they are drawn, may be others: written here, or come from the account. */
  noted(): void {
    // (The thread hears of them when it has the map, and only while it is the game's.)
    if (this.ready) this.finder!.noted();
    this.box.update();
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
    if (!cols) this.box.update();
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
    this.faceAgain();
    this.style();
    this.fighting(true);
    this.fog();
    // (No note of the player's own is drawn in a played run.)
    if (this.finder) this.finder.ready();
    else say({ t: 'own', notes: [], drawn: false });
  }
  private start(css: { width: number; height: number; dpr: number }): void {
    thread.state = 'loading';
    thread.notice = 'Loading the map…';
    say({ t: 'init', protocol: MAP_PROTOCOL_VERSION, ...css, assets: this.assets(), ...this.background() });
    say({ t: 'npcs', mode: this.env.settings.get().mapper.npcMode });
    this.layers();
    say({ t: 'persistIds', on: !this.game });
    this.told = true;
    this.faceAgain();
    this.style();
    this.fighting(true);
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
    const set = resolveTileset(mapper.tileset);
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

  /** What is made ahead in the map's thread waits while the text comes. */
  private readonly stirs = (): void => {
    const now = this.env.now();
    if (now - this.stirred < 500) return;
    this.stirred = now;
    say({ t: 'lively' });
  };
  private stirred = -Infinity;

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
    this.forwarding = [bus.on('gmcp', f.onGmcp), bus.on('cmd.sent', f.onCmd), bus.on('text.line', f.onLine), bus.on('text.line', this.light.line), bus.on('text.line', this.stirs), bus.on('cmd.sent', this.stirs), bus.on('conn.state', f.onConn)];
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
        this.env.loaded?.();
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
          if (this.sent !== '') notes.note(info, n.note, this.env.finder?.own.in(n.room).flatMap((o) => ownRows(o)));
        }
        return;
      case 'status':
        return this.finder?.walked();
      case 'beacons':
      case 'company':
        this.company.take(m);
        return this.env.changed(this);
      case 'sought':
      case 'way':
      case 'owned':
        return this.finder?.take(m);
      case 'box':
      case 'boxAt':
        return this.box.take(m);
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
      case 'land':
        return this.env.land?.(m.at);
      case 'entered':
        this.entering.entered(m.place, m.name, m.title);
        return this.env.changed(this);
      case 'sides':
        this.siding.sides = m;
        this.entering.sides(m);
        return this.env.changed(this);
      case 'noOutside':
        return this.env.finder?.sys('There is no other map to look at here: Bree, Moria and Rivendell have one of their own, on Landscape and Parchment. A press on a gate shows its place.');
      case 'facing': {
        const was = this.slants;
        this.slants = m.there;
        if (m.there) {
          [this.facing, this.leans] = [{ heading: m.heading, top: m.top }, m.leans];
          clearTimeout(this.saves);
          // (The hand turns it: kept when it has rested.)
          this.saves = setTimeout(() => {
            const { view } = lab.get().map;
            if (view.heading !== this.facing.heading || view.top !== this.facing.top) lab.update({ map: { view: { ...this.facing } } });
          }, 500);
        }
        // (The way back stands over the compass, or in its place.)
        return was !== m.there || this.rose.open ? this.env.changed(this) : undefined;
      }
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
    this.wakes = Infinity;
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
    const mine = this.box.inOwn;
    const legend = this.game || open || mine ? null : this.legend(s, this.finder?.foot ?? 0);
    if (thread.state === 'ready' && thread.by === this) {
      const { width: w, height: h } = this.css();
      const lying = [this.finder?.wayBox ?? null, legend, mine];
      const round = { w, h, taken: lying, there: this.slants && lab.get().map.style !== 'flat', busy: open || this.held };
      this.rose.step(s, round);
      const place = compassBox(w, h, this.rose.up);
      const at = { w, h, place, compass: round.there ? place : null, taken: lying, under: this.rose.open };
      // (The compass and the way home come and go: their corner is kept for them.)
      const corner = { x: place.x - place.r - 6, y: place.y - 3 * place.r - 14, w: w - place.x + place.r + 6, h: h - place.y + 3 * place.r + 14 };
      const side = this.siding.render(s, { w, h, taken: [...at.taken, open ? this.finder!.head : null, corner], key: !!this.env.finder?.outKey() }, t, this.env.settings.get());
      this.keepsOff(side);
      this.homing.render(s, !open && !this.siding.sides.making, { ...at, key: !!this.env.finder?.homeKey() }, t, this.env.settings.get());
      const top = s.framed ? 0.6 * s.cell.h : s.titled ? 0 : s.cell.h;
      this.company.render(s, {
        w, h, free: this.finder?.beside ?? { x: 0, y: 0, w, h }, top, key: !!this.env.finder?.homeKey(), said: !!side && this.siding.turn === 'in',
        taken: [round.there ? { x: place.x - place.r, y: place.y - place.r, w: 2 * place.r, h: 2 * place.r } : null, this.finder?.wayBox ?? null, legend, mine, side, this.entering.box],
      }, t, this.env.settings.get());
      const lies = s.hots.map((q) => ({ x: q.x * s.cell.w, y: q.y * s.cell.h, w: q.w * s.cell.w, h: q.h * s.cell.h })).filter((q) => q.h < 0.4 * h);
      this.entering.render(s, { w, h, top, taken: [this.finder?.head ?? null, ...lies], free: !open && !mine }, t, this.env.settings.get());
      this.rose.draw(s, round, this.facing, this.leans, t, this.env.settings.get());
      // (Over all of it, in the map's own window; else it lies over the panes.)
      this.box.inPane(s);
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
  /** When the pane is drawn next because something of it asked for that: the pane has one clock (`PaneEnv.wake`), and who waits long is not to hold up who fades. Each picture asks anew. */
  private wakes = Infinity;
  private soon(ms: number): void {
    const at = this.env.now() + ms;
    if (at >= this.wakes) return;
    this.wakes = at;
    this.env.wake(this, at);
  }
  private fights = false;
  /** (In a fight the map goes over a gate at a stroke, and says nothing.) */
  private fighting(again = false): void {
    const on = this.env.game.group.fight().opponent !== null;
    if ((on === this.fights && !again) || this.idle) return;
    this.fights = on;
    say({ t: 'fights', on });
    if (on && this.entering.box) this.env.changed(this);
  }
  private readonly entering: MapTitle = new MapTitle({ now: () => this.env.now(), wake: (ms) => this.soon(ms), fights: () => this.fights, clear: (at) => say({ t: 'title', at }) });
  /** The map's names keep off the button. */
  private keepsOff(at: Rect | null): void {
    const key = JSON.stringify(at);
    if (key === this.kept) return;
    this.kept = key;
    say({ t: 'button', at });
  }
  private kept = 'null';
  private strays: ReturnType<typeof setTimeout> | undefined;
  private readonly homing: HomeButton = new HomeButton({ wake: (ms) => this.soon(ms), press: () => this.goHome(), hush: () => this.env.finder?.tip('') });
  /** From a place with a map of its own to the land outside, and back. */
  private readonly siding: SideButton = new SideButton({ wake: (ms) => this.soon(ms), press: () => this.turnOut(), hush: () => this.env.finder?.tip('') });
  turnOut(): void {
    if (this.ready) say({ t: 'outside' });
  }
  /** The others of the group: the plates that point to them, and whom the map follows. */
  readonly company: CompanyView = new CompanyView({
    follow: (id) => this.follow(id),
    names: () => this.env.game.group.displayed({ showPlayers: true, npcMode: 'off' }).map((m) => m.name),
    changed: () => this.env.finder?.followed(),
    hush: () => this.env.finder?.tip(''),
    wake: (ms) => this.soon(ms),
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
    const c = this.env.cell();
    const p = this.px(x, y);
    if (this.box.has(p.x, p.y)) return this.box.onWheel(dy);
    if (this.finder?.onWheel(dy, p.x, p.y, c.w / c.dpr / 0.6)) return true;
    // Three rows are a notch of the wheel.
    if (thread.state === 'ready') say({ t: 'zoom', steps: -dy / 3, ...this.px(x, y) });
    return false;
  }

  /** The right button, or Shift with the left: turns and tilts the map in 3D. */
  onTurn(x: number, y: number): boolean {
    if (thread.state !== 'ready' || lab.get().map.style === 'flat' || this.over?.startsWith('rose')) return false;
    this.at = this.px(x, y);
    this.grasp();
    this.pressed = this.at;
    return (this.turning = true);
  }
  private readonly hand = new Hand();
  private held = false;
  /** The map lies still under the hand. */
  private grasp(): void {
    this.held = true;
    this.hand.down();
    this.hand.at(performance.now(), this.at.x, this.at.y);
    say({ t: 'hold' });
  }
  /** Where a button went down, until it has moved: let go there it was a click. */
  private pressed: { x: number; y: number } | null = null;

  onMouse(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number, shift = false): boolean {
    if (thread.state !== 'ready') return false;
    if (what === 'leave') {
        return false;
    }
    const p = this.px(x, y);
    let was = this.at;
    this.at = p;
    if (what === 'down') {
      this.box.regain();
      this.grasp();
      this.pressed = null;
      if (shift && this.onTurn(x, y)) return true;
      this.pressed = p;
    }
    if (what === 'up') {
      this.held = false;
      const click = this.pressed;
      const turns = this.turning;
      this.pressed = null;
      this.turning = false;
      if (click) {
        this.onMenu(x, y, !turns);
        return true;
      }
      const now = performance.now();
      const [vx, vy] = this.hand.speed(now);
      if (vx || vy) say({ t: 'throw', turns, vx, vy, ago: this.hand.ago(now) });
    }
    if (what === 'drag') {
      // (A hand that clicks trembles: nothing moves until it has gone somewhere.)
      if (this.pressed) {
        if (Math.hypot(p.x - this.pressed.x, p.y - this.pressed.y) <= CLICK_PX) return true;
        [was, this.pressed] = [this.pressed, null];
      }
      this.hand.at(performance.now(), p.x, p.y);
      if (p.x !== was.x || p.y !== was.y) say(this.turning ? { t: 'turn', dx: p.x - was.x, dy: p.y - was.y } : { t: 'pan', dx: p.x - was.x, dy: p.y - was.y });
      return true;
    }
    return true;
  }

  /** `press`: of the left button. */
  onMenu(x: number, y: number, press = false): void {
    if (thread.state !== 'ready') return;
    const p = this.px(x, y);
    if (this.over?.startsWith('rose') || this.box.has(p.x, p.y) || this.finder?.onMenu(this.over, p.x, p.y)) return;
    this.box.ask(p, { press });
  }
  /** The named place under the pointer when it was drawn last. */
  private over: string | null = null;
  onField(id: number, e: FieldEvent): void {
    if (id === NOTE) this.box.onField(id, e);
    else this.finder?.onField(id, e);
  }
  onAway(id: number, text: string): boolean {
    if (id === NOTE) this.box.away(text);
    return id === NOTE;
  }
  get keepsFocus(): boolean {
    return !!this.finder?.keepsFocus;
  }
  get listOpen(): boolean {
    return !!this.finder?.listOpen;
  }
  closeList(here = false): void {
    this.finder?.closeList(here);
  }
}
