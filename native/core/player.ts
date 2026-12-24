// A recorded run, played in the place of the game (src/app/player-host.ts
// without a page): the web's own engine drives a session, a game state and
// panes of this run's own, on the log's clock. Nothing of it reaches MUME,
// the recorder, the profile or a script: it has none of them.
//
// While the engine is on its way to another place nothing is shown: the
// text waits here, and the window gets what is left of it when it is there.

import { attachUiMessages } from '../../src/app/ui-messages';
import type { PlayerInfo } from '../../src/app/player-host';
import { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';
import { GameState } from '../../src/gmcp/state';
import { LIVE_ONLY, MENU_HIDDEN, PANE_IDS, PANE_LABELS, type PaneId, type ScriptPaneId, isScriptPaneId, isTempPaneId, paneScript } from '../../src/layout/types';
import { MapMarkHub } from '../../src/map/marks';
import { RoomNotes } from '../../src/map/notes';
import { Session } from '../../src/net/session';
import { lazyDb } from '../../src/panes/context';
import { PaneContent, type PaneSnapshot } from '../../src/panes/script-content';
import { applyPaneRecord, splitPaneRecord } from '../../src/panes/script-record';
import type { ReplayClock } from '../../src/player/clock';
import { PlayerEngine, type PlayerTarget, type Wall } from '../../src/player/engine';
import { VIEW_KEYS, overlayView, parseView, playerFontSize } from '../../src/player/fit';
import { type PlacedMark, markersOf } from '../../src/player/strip';
import { type PlayedRun, type Timeline, type TimelineEdits, buildTimeline, playAtLogUs, scriptPaneIdsOf } from '../../src/player/timeline';
import type { ViewerControls } from '../../src/player/view';
import { type ViewerOverrides, applyViewer, hasLayoutOverride, noOverrides, resetLayout, themeColors, withLayout, withPane } from '../../src/player/viewer';
import { RunEventDeriver, type RunEvent } from '../../src/runs/events';
import { ScriptEngine } from '../../src/script/engine';
import { MAX_SCRIPT_PANES, migrateSettings } from '../../src/settings/migrate';
import { SettingsStore } from '../../src/settings/store';
import { type Settings, type ViewSnapshot, paneSettingsOf } from '../../src/settings/types';
import { LineAssembler } from '../../src/text/assembler';
import { LEGACY_INPUT_COLOR } from '../../src/theme/presets';
import { Cockpit, type CockpitWire } from './cockpit';
import { type Look, lookOf } from './look';
import { Looks } from './looks';
import { ExitsLine } from './exits-line';
import type { Lab } from './lab';
import type { MapFiles } from './map-files';
import { GameText, type TextWire } from './text';
import type { PaneEnv } from './views/builtin';
import { CharacterView } from './views/character';
import { CommView } from './views/comm';
import { GroupView } from './views/group';
import { PlaceWatch } from './place';
import { MapView } from './views/map';
import { ScriptView } from './views/script';
import { TimersView } from './views/timers';

export type PlayerWire =
  | TextWire
  | CockpitWire
  | ['look', Look]
  | ['at', number] // the time of the lines from here on, us
  | ['clear'] // it begins again
  | ['mark', Mark] // the cursor line
  | ['behind', boolean]; // much text comes: what is shown stays until this is false
type Mark = 'off' | 'end' | { by: number };

export interface PlayerHost {
  out(w: PlayerWire): void;
  /** The viewer's settings: read, never written. */
  settings: SettingsStore;
  files: MapFiles;
  /** The game's own map, which lends its thread. */
  map: MapView;
  /** Spells, kills and what scripts report, in the text. */
  events(): boolean;
  /** What the exits line gets from the map (exits-line.ts); absent: nothing. */
  said?(): Lab['text'];
}

/** A reel of moments, not a session (ui/spotlight-viewer.ts): the text alone. */
export interface ReelOptions {
  edits: TimelineEdits;
  /** Colours of the palette, while the viewer has chosen none. */
  tweak: Readonly<Record<number, string>>;
  viewer: Pick<ViewerOverrides, 'font' | 'theme'>;
}

/** What waits while nothing is shown: more is not kept in the window either. */
const WAITING = 60_000;
/** So much of it goes to the window at a time: some ms of the core's thread. */
const PIECE = 4000;

const wall = (): Wall => ({
  now: Date.now,
  after: (fn, ms) => setTimeout(fn, ms),
  cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  task: (fn) => void setTimeout(fn, 0),
  // (Nobody says when a picture is on the screen: about one is let through.)
  frame: (fn) => void setTimeout(fn, 8),
});

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export class Player {
  readonly engine: PlayerEngine;
  readonly marks: readonly PlacedMark[];
  readonly timeline: Timeline;
  private cockpit: Cockpit | null = null;
  private map: MapView | null = null;
  private store: SettingsStore | null = null;
  /** The recorded settings so far, without the viewer's own choices. */
  private base: Settings | null = null;
  private viewer: ViewerOverrides = noOverrides();
  private applying = false;
  private readonly scriptIds: ScriptPaneId[];
  /** Text on its way to the window while the engine is on its way; null: it goes at once. */
  private waiting: PlayerWire[] | null = null;
  private at = -1;
  private look = '';
  private stage = { w: 0, h: 0, dpr: 1 };
  private size: Parameters<Cockpit['resize']> | null = null;
  private cell = { w: 0, h: 0, dpr: 1 };
  private closed = false;
  /** Something the page shows has changed. */
  changed: () => void = () => {};

  constructor(private readonly h: PlayerHost, chain: readonly PlayedRun[], events: readonly RunEvent[], readonly info: PlayerInfo, private readonly reel?: ReelOptions) {
    this.timeline = buildTimeline(chain, reel?.edits);
    this.scriptIds = scriptPaneIdsOf(this.timeline).filter(isScriptPaneId);
    if (reel) this.viewer = { ...reel.viewer, panes: Object.fromEntries([...PANE_IDS, ...this.scriptIds].map((id) => [id, false])) };
    this.marks = markersOf(events).map((m) => ({ letter: m.letter, offset: playAtLogUs(this.timeline, m.us), tip: m.tip }));
    this.engine = new PlayerEngine({ timeline: this.timeline, build: (clock) => this.build(clock), wall: wall() });
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.engine.dispose();
    this.cockpit?.hide();
  }

  /** The run's header: which one of the session, and when it began. */
  head(): { character: string; level: number | undefined; run: number; runs: number; startUs: number } {
    const { run } = this.engine;
    const r = this.timeline.runs[run]?.meta;
    return { character: this.info.character, level: r?.summary?.level ?? this.info.level, run, runs: this.timeline.runs.length, startUs: r ? (r.summary?.startUs ?? r.startedUs) : 0 };
  }
  /** Playback time of a line that came at `us`. */
  playAt = (us: number): number => playAtLogUs(this.timeline, us);
  /** The background it is played on. */
  get bg(): string {
    return (this.store ?? this.h.settings).get().appearance.bg;
  }

  /** Its letters, logical px. */
  fontSize = 16;

  // ----------------------------------------------------------- the window

  /** The room it has, logical px: the letters are as recorded, or as big as go in. */
  room(w: number, h: number, dpr: number): void {
    this.stage = { w, h, dpr };
    this.tellLook();
  }
  resize(cols: number, rows: number, view: Parameters<Cockpit['resize']>[2] & object, cell: { w: number; h: number; dpr: number }): void {
    this.size = [cols, rows, view];
    this.cell = cell;
    this.cockpit?.resize(cols, rows, view);
    this.map?.sync();
  }
  mouse = (what: 'move' | 'down' | 'up' | 'leave', x: number, y: number, shift = false): void => this.cockpit?.mouse('', what, x, y, shift);
  wheel = (x: number, y: number, dx: number, dy: number, shift = false): void => this.cockpit?.wheel('', x, y, dx, dy, shift);

  flush(): void {
    if (!this.waiting) this.cockpit?.flush();
  }

  private say(w: PlayerWire): void {
    const q = this.waiting;
    if (!q) return this.h.out(w);
    q.push(w);
    if (q.length < 2 * WAITING) return;
    // The oldest go, but whole lines with all that belongs to them.
    let from = q.length - WAITING;
    while (from < q.length && q[from]![0] !== 'at') from++;
    // (No gap: what the window has from before goes too.)
    this.waiting = [['clear'], ...q.slice(from)];
  }

  /** What waited goes to the window in pieces, which shows none of it before all is there. */
  private hand = (): void => {
    const q = this.waiting;
    // (On its way again, or gone.)
    if (!q || this.fast || this.closed) return void (this.handing = false);
    for (const w of q.splice(0, PIECE)) this.h.out(w);
    if (q.length) return void setTimeout(this.hand, 0);
    this.waiting = null;
    this.handing = false;
    this.h.out(['behind', false]);
    this.changed();
  };
  private handing = false;
  private fast = false;
  /** The cursor line moves: after all that is still on its way. */
  mark(m: Mark): void {
    this.say(['mark', m]);
  }

  private tellLook(): void {
    const { store, stage } = this;
    if (!store || !stage.w) return;
    const s = store.get();
    const size = playerFontSize(s.appearance, stage.w, stage.h, 0, stage.dpr, 'device');
    this.fontSize = size;
    const l = lookOf({ ...s, appearance: { ...s.appearance, size } });
    const json = JSON.stringify(l);
    if (json === this.look) return;
    this.look = json;
    this.h.out(['look', l]);
  }

  // -------------------------------------------------------------- one build

  private build(clock: ReplayClock): PlayerTarget {
    const { h } = this;
    const now = (): number => clock.now();
    const was = this.cockpit;
    // A step back begins the log again: what is shown stays until it is there.
    if (was) this.waiting = [['clear']];

    const store = new SettingsStore({ factory: null, storage: null, win: null });
    void store.load();
    const base = clone(h.settings.get()) as Settings;
    // The input colour is the player's, never the viewer's (ADR 0035).
    base.appearance.inputColor = LEGACY_INPUT_COLOR;
    this.base = base;
    this.store = store;

    const bus = new Bus();
    const deriver = new RunEventDeriver({ now, scheduler: clock }).attach(bus);
    attachUiMessages(bus);
    const game = new GameState({ now, storage: null, timers: { openDb: lazyDb(null), win: null, scheduler: clock } });
    const assembler = new LineAssembler(bus);
    const session = new Session({ bus, sink: assembler, clockUs: () => clock.nowUs(), onMssp: (vars) => game.mssp(vars) });
    // (Its own rules only: they tell the panes what the text says.)
    const engine = new ScriptEngine({ send: () => {}, message: () => {}, client: () => {}, scheduler: clock });

    const cockpit = new Cockpit(store, {}, () => {}, (w) => h.out(w), () => {}, undefined, undefined, undefined, true);
    if (was) cockpit.follow(was);
    this.cockpit = cockpit;
    const wakes = new Map<string, unknown>();
    const env: PaneEnv = {
      game, settings: store, now, still: true, send: () => {}, playing: () => false, canCommand: () => false,
      changed: (p) => cockpit.changed(p.id),
      wake: (p, at) => {
        clock.clear(wakes.get(p.id));
        wakes.set(p.id, clock.set(() => cockpit.changed(p.id), at - now()));
      },
    };
    const looks = new Looks(game, store, lazyDb(null), false);
    looks.subscribe(() => {
      for (const id of ['character', 'group'] as const) cockpit.changed(id);
    });
    const notes = new RoomNotes({ enabled: () => store.get().mapper.notes });
    const exits = new ExitsLine(() => (!this.reel && h.said?.()) || { hiddenExits: false, exitWarnings: false });
    const character = new CharacterView(env, looks, null);
    const comm = new CommView({ ...env, tip: (t) => cockpit.say('comm', t), copy: (t) => (h.out(['copy', t, false]), h.out(['copy', t, true])), focus: () => {} }, looks, bus, lazyDb(null));
    const map = new MapView({ ...env, bus, place: new PlaceWatch(bus), files: h.files, marks: new MapMarkHub(), notes, exits, looks, cell: () => this.cell, tell: (draw) => cockpit.tell('map', draw) }, h.map);
    this.map = map;
    for (const p of [character, new GroupView(env, looks, null), new TimersView(env), comm, map]) cockpit.add(p);
    game.subscribe((part) => {
      if (part === 'char') character.settle();
      if (part !== 'clock') for (const id of ['character', 'group', 'timers'] as const) cockpit.changed(id);
      if (part === 'char') cockpit.relayout();
    });

    const text = new GameText((w) => {
      const us = clock.nowUs();
      if (us !== this.at && (w[0] === 'line' || w[0] === 'echo' || w[0] === 'after')) this.say(['at', (this.at = us)]);
      this.say(w);
    }, this.h.events);
    this.at = -1;
    store.subscribe((next, prev) => {
      if (this.store !== store) return;
      if (!this.applying) {
        // The viewer moved, resized or hid a pane: it stays so after a step back.
        let { viewer } = this;
        if (JSON.stringify(next.layout) !== JSON.stringify(prev.layout)) viewer = withLayout(viewer, next.layout);
        for (const id of Object.keys(next.panes) as PaneId[]) {
          const on = next.panes[id]?.on;
          if (on !== undefined && on !== prev.panes[id]?.on) viewer = withPane(viewer, id, on);
        }
        this.viewer = viewer;
      }
      this.tellLook();
      this.changed();
    });
    this.compose();
    this.tellLook();

    game.attach(bus);
    deriver.shareGroup(game);
    engine.attach(bus);
    game.installRules(engine.system);
    game.timers.installRules(engine.system);
    deriver.installRules(engine.system);
    text.attach(bus, notes, exits);
    let name = '';
    bus.on('gmcp', (m) => {
      game.take(m);
      map.keep(gmcpKey(m), m);
      const n = gmcpKey(m) === 'char.name' ? (m.data as { name?: unknown } | undefined)?.name : null;
      if (typeof n === 'string' && n) name = n;
    });
    bus.on('conn.state', ({ state }) => {
      if (state === 'connecting') assembler.reset();
      // (A moment is no login: its log only begins there.)
      if (state === 'playing' && !this.reel) bus.emit('sys.message', { text: `${name || 'Character'} logged in.` });
    });
    if (this.size) cockpit.resize(...this.size);

    // The scripts' panes as they were (ADR 0053), without the scripts.
    const spanes = new Map<ScriptPaneId, { snap: PaneSnapshot; content: PaneContent; closed: boolean }>();
    const drop = (id: ScriptPaneId): void => void (spanes.delete(id) && cockpit.remove(id));
    const spane = (body: string): void => {
      const rec = splitPaneRecord(body);
      const temp = !!rec && isTempPaneId(rec.id);
      if (!rec || this.reel || (!temp && !isScriptPaneId(rec.id))) return;
      const id = rec.id as ScriptPaneId;
      const cur = spanes.get(id);
      if (!cur && spanes.size >= MAX_SCRIPT_PANES) return;
      const snap = applyPaneRecord(cur?.snap ?? null, rec.json);
      if (!snap) return drop(id);
      const content = cur?.content ?? PaneContent.fromSnapshot(snap);
      const entry = cur ?? { snap, content, closed: false };
      if (cur) {
        const { title } = content;
        cur.snap = snap;
        content.load(snap);
        cockpit.changed(id);
        if (title !== content.title) cockpit.relayout();
      } else {
        spanes.set(id, entry);
        const view = new ScriptView(id, content, { onLink: () => {}, onResize: () => {} }, () => store.get().appearance.fg, true);
        const t = snap.temp ?? { rows: 8, cols: 30 };
        if (temp) {
          const onClose = (): void => {
            entry.closed = true;
            cockpit.setOn(id, false);
          };
          cockpit.add(view, { temp: { rows: t.rows, cols: t.cols, ...(t.at ? { at: t.at } : {}), onClose, onPlace: () => {} } });
        } else cockpit.add(view, { bare: paneSettingsOf(store.get().panes, id).border === false });
        this.changed();
      }
      if (temp) {
        const t = cockpit.temp(id)!;
        const { off, rect } = snap.temp ?? {};
        t.rect = rect ?? null;
        cockpit.setOn(id, !off && !entry.closed);
        cockpit.relayout();
      }
    };

    return {
      connect: (sock) => {
        // Each run writes the panes it has at its start.
        for (const id of [...spanes.keys()]) drop(id);
        session.connect(sock);
      },
      spane,
      view: (json) => {
        const v = parseView(json);
        if (!v) return;
        overlayView(base, v as Partial<ViewSnapshot>);
        // As the settings take them: a damaged part must not go on as it came (ADR 0154).
        const clean = migrateSettings(base, { recorded: true }) as unknown as Record<string, unknown>;
        for (const k of VIEW_KEYS) (base as unknown as Record<string, unknown>)[k] = clean[k];
        const look = (v as { appearance?: Record<string, unknown> }).appearance;
        if (look && !('inputColor' in look)) base.appearance.inputColor = LEGACY_INPUT_COLOR;
        if (this.base === base) this.compose();
      },
      size: () => {},
      blank: (rows) => {
        for (let i = 0; i < rows; i++) this.say(['line', '', [], 2]);
      },
      paint: (on) => {
        const q = this.waiting;
        this.fast = !on;
        if (!on) this.waiting ??= [];
        else if (q && !this.handing) {
          this.handing = true;
          h.out(['behind', true]);
          this.hand();
        }
      },
      dispose: () => {
        map.dispose();
        for (const w of wakes.values()) clock.clear(w);
      },
    };
  }

  /** The settings it is shown with: the recorded ones, and over them the viewer's choices. */
  private compose(): void {
    const { store, base } = this;
    if (!store || !base) return;
    this.applying = true;
    try {
      store.update((draft) => {
        const d = clone(base);
        applyViewer(d, this.viewer);
        if (this.viewer.theme === 'default') for (const [i, c] of Object.entries(this.reel?.tweak ?? {})) d.appearance.ansi[Number(i)] = c;
        Object.assign(draft, d);
      });
    } finally {
      this.applying = false;
    }
  }
  private choose(o: ViewerOverrides): void {
    this.viewer = o;
    this.compose();
    this.changed();
  }

  /** What the page's Panes and Display change. They last as long as the player does. */
  readonly controls: ViewerControls & { panes: NonNullable<ViewerControls['panes']> } = {
    panes: {
      list: () => [
        ...PANE_IDS.filter((id) => !LIVE_ONLY.has(id) && !MENU_HIDDEN.has(id) && this.cockpit?.has(id)).map((id) => ({ id, label: PANE_LABELS[id] as string, on: this.isOn(id) })),
        ...this.scriptIds.map((id) => ({ id, label: `${this.cockpit?.list().find((p) => p.id === id)?.title ?? id.slice(id.indexOf('/') + 1)} (${paneScript(id)})`, on: this.isOn(id), wide: true })),
      ],
      toggle: (id) => this.choose(withPane(this.viewer, id as PaneId, !this.isOn(id as PaneId))),
      canReset: () => hasLayoutOverride(this.viewer),
      reset: () => this.choose(resetLayout(this.viewer)),
    },
    font: () => this.viewer.font,
    setFont: (font) => this.choose({ ...this.viewer, font }),
    theme: () => this.viewer.theme,
    setTheme: (theme) => this.choose({ ...this.viewer, theme }),
    swatch: (t) => themeColors(t)?.bg ?? this.base?.appearance.bg ?? this.h.settings.get().appearance.bg,
  };
  private isOn(id: PaneId): boolean {
    const s = this.store?.get();
    return s ? paneSettingsOf(s.panes, id).on : false;
  }
}
