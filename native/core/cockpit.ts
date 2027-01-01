// The panes' places and everything the mouse does to them: the web client's
// cockpit (src/layout/cockpit.ts) without a page. `allocate` (shared) gives
// the boxes in cells; the window draws them and says what the mouse does.

import { FRAME_CELLS, type LayoutResult, type PaneBox, type Rect, allocate, clampFloat, floatMin, isSideDock, trackMin } from '../../src/layout/allocate';
import { DOCK_LABEL, gearLabel, lookLabel } from '../../src/layout/pane-buttons';
import { type ScriptPanePlace, aloneInTrack, findFloat, findPane, floatPane, lookPatch, movePane, moveToNewTrack, placeScriptPane, raisePane, resizeRect, setDesired, setFloatRect, setTrackSize, shiftBoundary, togglePatch, wantPaneSize } from '../../src/layout/model';
import { type TempPaneAt, saveTempPlace, tempPlace } from '../../src/layout/temp-places';
import { type TileCorner, originFor, tileCorner, tileRects } from '../../src/layout/tiles';
import { type DockId, type LayoutModel, PANE_IDS, type PaneId, type ScriptPaneId, defaultDockSize, isBuiltinPaneId, stackOf } from '../../src/layout/types';
import { type PaneTheme, paneTheme } from '../../src/panes/pane-theme';
import type { FieldEvent } from '../../src/panes/script-pane';
import type { PaneState } from '../../src/panes/script-surface';
import type { SettingsStore } from '../../src/settings/store';
import { SCRIPT_PANE_DEFAULTS, type Settings, paneLook, paneSettingsOf } from '../../src/settings/types';
import { cutRects } from '../../src/layout/float-holes';
import { paneBorder, paneOutline } from '../../src/theme/color';
import { frameRect, plateOf } from '../../src/weather/geometry';
import type { PaneGeom } from '../../src/weather/protocol';
import { UI_COLORS } from '../../src/theme/presets';
import { type Boundary, boundaryAt, dropPane } from './docking';
import { type Hot, type Op, Scene, hex, mix } from './scene';
import { type CellPx, Parts, type SceneSheet, Sheets, sheetRect } from './sheets';
import type { Ground, Guest } from './views/map-box';
import { parseColor } from './ui/color';
import { type HotLine, type Patch, dockButtons, docksInWeather, drawDocks, headSheet, hotSheets } from './ui/dock';
import { SKY } from './ui/dock-parts';
import { type FrameInk, type FrameShape, frameShape, holeOf, hoodEnd, hoodKeep, rimSheet, windowSheet } from './ui/frame';
import { metalOf } from './ui/ink';
import { accentOn } from './look';
import { type ButtonBox, type ButtonId, type ButtonLook, buttonBoxes, buttonRow, buttonSheet, framedInk, hoverCells } from './ui/pane-buttons';

/** The Gear in a pane's own window, left of ↙: from its last column, cells. */
const OWN_GEAR = { x: -3.5, w: 2 };
/** And left of it the map's way to all of its screen. */
const OWN_FULL = { x: -5.5, w: 2 };
/** The key for it, in any pane's own window (app/src/main.rs `on_press`). */
const FULL_KEY = 'F11';

/** A pane as the cockpit sees it. */
export interface Pane {
  readonly id: PaneId;
  title(): string;
  render(s: Scene, cols: number, rows: number, t: PaneTheme): void;
  onSize?(cols: number, rows: number): void;
  onField?(id: number, e: FieldEvent): void;
  /** Another window has the keys, not this field; it has them again with its own. True: heard (else it is a `blur`). */
  onAway?(id: number, text: string): boolean;
  /** Wheel in rows (positive down), and where; true when it must be drawn again. */
  onWheel?(dx: number, dy: number, x: number, y: number): boolean;
  /** The mouse over what is no button; true for `down` takes the drag. */
  onMouse?(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number, shift?: boolean): boolean;
  /** The right button went down here; true: its drag comes as `onMouse`'s. */
  onTurn?(x: number, y: number): boolean;
  /** A click of the right button (where the pane takes it as a drag, it says itself whether it was one). */
  onMenu?(x: number, y: number): void;
  /** The pointer over what `onMouse` takes, when not the usual one. */
  cursorAt?(x: number, y: number): string | null;
  onTheme?(): void;
  /** What its own window has round the pane's cells, when not the theme's background. */
  around?(): string | null;
  /** It fills a frame up to the band: so many px, or null without a frame. */
  onFill?(size: { w: number; h: number } | null): void;
  /** Cells that drag the pane as its title does. */
  gripAt?(x: number, y: number): boolean;
  /** False: a script's pane without hover buttons, or without the outline a borderless one gets. */
  readonly cross?: boolean;
  readonly outline?: boolean;
  /** Enter in a field leaves the keys there. */
  readonly keepsFocus?: boolean;
  /** A list of its own is open over it: Escape and a press beside its places close it. */
  readonly listOpen?: boolean;
  /** `here`: by a press on the pane itself. */
  closeList?(here?: boolean): void;
}

export interface TempSpec {
  rows: number;
  cols: number;
  at?: TempPaneAt;
  group?: { key: string; cols: number };
  onClose(): void;
  onPlace(): void;
}
interface Temp extends TempSpec {
  rect: Rect | null;
  on: boolean;
  seq: number;
}
interface TempGroup {
  cols: number;
  corner: TileCorner;
  tile: { w: number; h: number };
  origin: { x: number; y: number } | null;
  laid: { cols: number } | null;
}

type XYWH = [number, number, number, number];
/** A frame's sheet as it is to be, before it is painted: its id, where, and where its hood is (px from its left side; 0, 0: none). The window stretches the old one to it. */
type AwaitedFrame = [string, ...XYWH, number, number];
/** To the window: see app/src/scene.rs. */
export type CockpitWire =
  | ['layout', { game: XYWH; input: XYWH; boxes: { id: string; title: string; win: boolean; rect: XYWH; content: XYWH; bg: number | null; cuts?: Op[]; blur?: XYWH; frames?: AwaitedFrame[]; ops: Op[]; top: Op[] }[]; under: Op[]; over: Op[] }]
  | ['pane', string, Op[]]
  | ['fields', string, number, [number, number, number, number, string, string, number, number, number, string[], readonly [number, number] | null][]]
  | ['tip', string, number, number, string]
  | ['cursor', string]
  | ['copy', string, boolean]
  /** That pane's own window fills its screen, or goes back. */
  | ['fillOwn', string]
  | ['focus', string, number, boolean];

/** A pane shown in a window of its own. */
export interface Popped {
  cols: number;
  rows: number;
}

type Drag =
  | { kind: 'own'; id: PaneId; win: string; dx: number; dy: number }
  /** `click`: what the press is when it does not travel (the top row of a pane without a title). */
  | { kind: 'pane'; id: PaneId; dx: number; dy: number; from: Rect; moved: boolean; x: number; y: number; click?: () => void }
  | { kind: 'edge'; id: PaneId; edges: string; x: number; y: number; from: Rect }
  | { kind: 'dock'; b: Boundary; at: number };

/** px the mouse travels before a press on a title moves the pane (src/layout/cockpit.ts). */
const DRAG_THRESHOLD = 4;
const DIM = hex(UI_COLORS.body!);
const ACCENT = hex(UI_COLORS.accent!);
const xywh = (r: Rect): XYWH => [r.x, r.y, r.w, r.h];
const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
/** A pane of the app's own: docked `under` that pane where it is and the dock is high enough, else over the game's text. */
export type AppPlace = ScriptPanePlace & { under?: PaneId };
/** So many of the game's last lines are seen under a pane that is over the text for a while. */
const FREE_LINES = 6;
/** So many rows has a dock where one pane more still leaves room for the others. */
const DOCK_ROWS = 42;
/** And so many it asks for there. */
const DOCKED_ROWS = 9;

/** The guest's name among the panes. */
const GUEST = '#room' as PaneId;

/** What the guest should rather not cover, against the map's 1: hits and moves stand there. */
const MINDS: Partial<Record<PaneId, number>> = { character: 6, group: 2 };

const groupKey = (key: string): string => `group:${key}`;

export class Cockpit {
  private cols = 0;
  private rows = 0;
  private readonly panes = new Map<PaneId, Pane>();
  private readonly bare = new Set<PaneId>();
  /**
   * Panes of the app's own: a script pane to the shared settings (the web
   * client keeps its place), but off, and not in them, until it is first
   * turned on; then it gets this place.
   */
  readonly ofApp = new Map<PaneId, AppPlace>();
  private readonly temps = new Map<PaneId, Temp>();
  private readonly groups = new Map<string, TempGroup>();
  private seq = 0;
  private last: LayoutResult | null = null;
  private boxes: PaneBox[] = [];
  private patches: Patch[] = [];
  private sky = false;
  private layoutDirty = true;
  private readonly dirty = new Set<PaneId>();
  private readonly sizes = new Map<PaneId, string>();
  private readonly themes = new Map<PaneId, string>();
  private readonly scenes = new Map<PaneId, Scene>();
  private readonly sent = new Map<string, string>();
  private readonly listeners = new Set<() => void>();
  /** The client's window, and the cells of the panes' own ones that are open. */
  private view: CellPx & { W: number; H: number } = { w: 10, h: 18, dpr: 1, W: 0, H: 0 };
  private readonly ownCells = new Map<string, CellPx>();
  /** The panes' own windows: how big, logical px, and which has all of its screen. */
  private readonly ownPx = new Map<string, { w: number; h: number; full: boolean }>();
  private sheets = new Sheets();
  /** Where each pane's content was laid last. */
  /** Shift is down: a dragged pane floats wherever it is. */
  private shift = false;
  private readonly places = new Map<PaneId, string>();
  private readonly sets = new Parts();
  private drag: Drag | null = null;
  /** The layout while a drag shows where it leads. */
  private preview: LayoutModel | null = null;
  private dropAt: Rect | null = null;
  private hover: { win: string; x: number; y: number } | null = null;
  private tip = '';
  /** Of the button that was pressed last, while the mouse is on it. */
  private pressedTip = '';
  /** The pane that the tooltip is from (`say`). */
  private said: PaneId | null = null;
  private cursor = 'default';
  /** What a press would drag of the docks. */
  private edge: Drag | null = null;
  private fieldSeq = 0;
  private focus: (() => void) | null = null;
  /** Cells the menu bar has at the end of the input row, and what stands before it for a while. */
  private bar = { cells: 0, notice: 0 };

  constructor(
    private readonly settings: SettingsStore,
    /** Panes that live in a window of their own, open or not. */
    private readonly popped: Record<string, Popped>,
    private readonly savePopped: () => void,
    private readonly out: (w: CockpitWire) => void,
    private readonly focusGame: () => void,
    /** A docked pane's Dock button was pressed; its place in logical px. */
    private readonly onDock: (at: Rect) => void = () => {},
    /** The panes with a Gear, and its press. */
    private readonly gears: ReadonlySet<PaneId> = new Set(),
    private readonly onGear: (id: PaneId) => void = () => {},
    /** Of a played run: its panes stay in it, and nothing is remembered. */
    private readonly still = false,
  ) {
    settings.subscribe((now, was) => {
      // A pane whose own settings changed is drawn again. (The map looks after itself.)
      for (const id of ['character', 'group', 'comm', 'timers'] as const) if (this.panes.has(id) && JSON.stringify(now[id]) !== JSON.stringify(was[id])) this.dirty.add(id);
      this.relayout();
    });
  }

  // ----------------------------------------------------------------- panes

  add(pane: Pane, o: { bare?: boolean; temp?: TempSpec; app?: AppPlace } = {}): void {
    if (this.panes.has(pane.id)) throw new Error(`pane ${pane.id} is already shown`);
    this.panes.set(pane.id, pane);
    if (o.bare) this.bare.add(pane.id);
    if (o.app) this.ofApp.set(pane.id, o.app);
    if (o.temp) {
      const { group: g, at = 'center' } = o.temp;
      if (g && !this.groups.has(g.key)) {
        const saved = this.still ? null : tempPlace(groupKey(g.key));
        this.groups.set(g.key, {
          cols: Math.max(1, Math.floor(g.cols)),
          corner: tileCorner(at),
          tile: saved ? { w: saved.w, h: saved.h } : { w: o.temp.cols + FRAME_CELLS, h: o.temp.rows + FRAME_CELLS },
          origin: saved ? { x: saved.x, y: saved.y } : null,
          laid: null,
        });
      }
      this.temps.set(pane.id, { ...o.temp, rect: g || this.still ? null : tempPlace(pane.id), on: true, seq: ++this.seq });
    }
    this.relayout();
  }

  remove(id: PaneId): void {
    this.panes.delete(id);
    this.bare.delete(id);
    const t = this.temps.get(id);
    this.temps.delete(id);
    if (t?.group && ![...this.temps.values()].some((o) => o.group?.key === t.group!.key)) this.groups.delete(t.group.key);
    for (const m of [this.sizes, this.themes, this.scenes]) m.delete(id);
    this.sent.delete(id);
    this.sent.delete(`f:${id}`);
    if (this.drag && 'id' in this.drag && this.drag.id === id) this.endDrag();
    this.relayout();
  }

  temp(id: PaneId): Temp | undefined {
    return this.temps.get(id);
  }

  changed(id: PaneId): void {
    this.dirty.add(id);
  }

  /** Its pictures leave the window, and all of it is told again at the next `flush`. */
  hide(): void {
    this.mouse('', 'leave', 0, 0);
    this.away = true;
    this.sheets.only(() => false);
    this.sent.clear();
    this.ownCells.clear();
    for (const id of this.panes.keys()) this.dirty.add(id);
    this.relayout();
  }
  /** After `hide`. */
  show(): void {
    this.away = false;
  }
  private away = false;
  /**
   * The panes' own windows open with the game view, not over the start page
   * the app begins with. Once open they stay where the player has put them.
   */
  waitOwn(on: boolean): void {
    if (this.ownWait === on) return;
    this.ownWait = on;
    this.relayout();
  }
  private ownWait = false;
  /** Takes the place of `was`, whose pictures stay until these are painted. */
  follow(was: Cockpit): void {
    this.sheets = was.sheets;
    was.sheets = new Sheets();
  }

  onLayout(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  isOn(id: PaneId): boolean {
    const { panes } = this.settings.get();
    if (this.ofApp.has(id) && !(id in panes)) return false;
    return this.temps.get(id)?.on ?? paneSettingsOf(panes, id).on;
  }

  setOn(id: PaneId, on: boolean): void {
    const t = this.temps.get(id);
    const first = on ? this.ofApp.get(id) : undefined;
    if (first) this.firstPlace(id as ScriptPaneId, first);
    if (t) {
      if (t.on === on) return;
      t.on = on;
      t.onPlace();
      this.relayout();
    } else if (this.isOn(id) !== on) this.settings.update(togglePatch(this.settings.get().panes, id, on));
  }

  /** A pane that has no room in the layout stands over the game's text for a while, where the settings have it none the less. */
  private lifted: PaneId | null = null;
  get isLifted(): boolean {
    return this.lifted !== null;
  }
  /** Brings a pane that is on to be seen; false: there is no room for it at all. */
  bring(id: PaneId): boolean {
    this.layoutNow();
    if (this.size(id).cols > 0) return true;
    this.lifted = id;
    this.relayout();
    this.layoutNow();
    if (this.size(id).cols > 0) return true;
    this.lifted = null;
    return false;
  }
  lower(): void {
    if (this.lifted === null) return;
    this.lifted = null;
    this.relayout();
  }
  private liftedBox(r: LayoutResult): PaneBox[] {
    const id = this.lifted;
    const { game } = r;
    if (id === null || !this.panes.has(id) || !this.isOn(id) || id in this.popped || r.panes.some((b) => b.id === id)) return [];
    // Over the upper part only: the newest lines of the game are read all the while.
    const [w, h] = [Math.min(game.w, 90), Math.min(32, game.h - FREE_LINES, Math.max(12, Math.round(0.6 * game.h)))];
    if (w < 24 || h < 9) return [];
    const rect = { x: game.x + game.w - w, y: game.y, w, h };
    return [{ id, dock: 'float', track: 0, item: 0, part: null, index: 1000, rect, content: { x: rect.x + 1, y: rect.y + 1, w: w - 2, h: h - 2 }, framed: true }];
  }
  /** (It has no place of its own to be dragged from.) */
  private isUp(b: PaneBox): boolean {
    return b.id === this.lifted && b.index === 1000;
  }

  isOwn = (id: PaneId): boolean => id in this.popped;
  has = (id: string): id is PaneId => this.panes.has(id as PaneId);
  list = (): { id: PaneId; title: string; on: boolean; own: boolean }[] =>
    [...this.panes.values()].filter((p) => !this.temps.has(p.id)).map((p) => ({ id: p.id, title: p.title(), on: this.isOn(p.id), own: p.id in this.popped }));

  size(id: PaneId): { cols: number; rows: number } {
    const [cols = 0, rows = 0] = (this.sizes.get(id) ?? '0x0').split('x').map(Number);
    return { cols, rows };
  }

  dockOf(id: PaneId): DockId | 'float' {
    return findPane(this.settings.get().layout, id)?.dock ?? 'float';
  }

  /** The dock's look or the pane's own (ADR 0178). */
  docked(id: PaneId): boolean {
    return !this.temps.has(id) && !(id in this.popped) && this.dockOf(id) !== 'float';
  }

  theme(id: PaneId): PaneTheme {
    return paneTheme(this.settings.get(), id, this.docked(id));
  }

  states(): PaneState[] {
    const shown = new Set(this.boxes.map((b) => b.id));
    return [...PANE_IDS, ...[...this.panes.keys()].filter((id) => !isBuiltinPaneId(id) && !this.temps.has(id))].map((id) => ({
      id,
      on: this.panes.has(id) && this.isOn(id),
      shown: shown.has(id) || (id in this.popped && this.panes.has(id) && this.isOn(id)),
      dock: this.dockOf(id),
    }));
  }

  /** Gives a script pane its first place. */
  private firstPlace(id: ScriptPaneId, at: AppPlace): void {
    const s = this.settings.get();
    if ((findPane(s.layout, id) || findFloat(s.layout, id) >= 0) && id in s.panes) return;
    const next = at.under && this.isOn(at.under) && !(at.under in this.popped) ? findPane(s.layout, at.under) : null;
    if (next && isSideDock(next.dock) && this.rows >= DOCK_ROWS) {
      this.place(id, { ...at, dock: next.dock, rows: DOCKED_ROWS });
      // (In the track, also when the other is one of two beside each other there.)
      return this.settings.update({ layout: movePane(this.settings.get().layout, id, next.dock, { track: next.track }, next.item + 1) });
    }
    // At most half as wide as the game's text, and a third as high.
    const { w, h } = this.game;
    this.place(id, { ...at, cols: Math.min(at.cols, Math.max(24, Math.floor(w / 2))), rows: Math.min(at.rows, Math.max(6, Math.floor(h / 3))) });
  }

  place(id: ScriptPaneId, at: ScriptPanePlace): void {
    const s = this.settings.get();
    if ((findPane(s.layout, id) || findFloat(s.layout, id) >= 0) && id in s.panes) return;
    this.settings.update((d) => {
      d.layout = placeScriptPane(d.layout, id, at);
      d.panes[id] ??= { ...SCRIPT_PANE_DEFAULTS, border: at.border ?? true };
    });
  }

  want(id: PaneId, rows: number, cols: number | undefined, titled: boolean): boolean {
    const { layout } = this.settings.get();
    const at = findPane(layout, id);
    if (!at) return false;
    const m = wantPaneSize(layout, id, rows, cols, titled);
    if (m !== layout) this.settings.update({ layout: m });
    return isSideDock(at.dock) || aloneInTrack(layout, at) || cols !== undefined;
  }

  // -------------------------------------------------------- the other window

  /** Moves a pane to a window of its own, at the size it has. */
  popOut(id: PaneId): void {
    if (id in this.popped || this.temps.has(id)) return;
    const { cols, rows } = this.size(id);
    this.hover = null;
    this.setTip('', 0, 0, '');
    this.popped[id] = { cols: Math.max(cols, 20), rows: Math.max(rows, 5) };
    this.savePopped();
    this.relayout();
  }

  /** Back to its last place in the client: docked or floating. */
  popIn(id: PaneId): void {
    if (!(id in this.popped)) return;
    delete this.popped[id];
    this.hover = null;
    this.setTip('', 0, 0, '');
    this.savePopped();
    this.relayout();
  }

  // ---------------------------------------------------------------- layout

  resize(cols: number, rows: number, view = this.view): void {
    const same = JSON.stringify(view) === JSON.stringify(this.view);
    if (cols === this.cols && rows === this.rows && same) return;
    if (!same) for (const id of this.panes.keys()) this.dirty.add(id);
    this.view = view;
    this.cols = cols;
    this.rows = rows;
    this.relayout();
  }

  /** A pane's own window took a size. */
  resizeOwn(id: PaneId, cols: number, rows: number, cell: CellPx, px = { w: (cols + 1) * cell.w, h: rows * cell.h, full: false }): void {
    const p = this.popped[id];
    if (p && JSON.stringify(this.ownPx.get(id)) !== JSON.stringify(px)) {
      this.ownPx.set(id, px);
      this.dirty.add(id);
      this.relayout();
    }
    if (p && JSON.stringify(this.ownCells.get(id)) !== JSON.stringify(cell)) {
      if (!this.ownCells.has(id)) this.sheets.forget(`own/${id}`);
      this.ownCells.set(id, cell);
      this.dirty.add(id);
    }
    if (!p || (p.cols === cols && p.rows === rows && this.sizes.get(id) === `${cols}x${rows}`)) return;
    Object.assign(p, { cols, rows });
    // (A screen it fills is not the size it opens with.)
    if (!px.full) this.savePopped();
    this.relayout();
  }

  relayout(): void {
    this.layoutDirty = true;
  }

  get game(): Rect {
    return this.last?.game ?? { x: 0, y: 0, w: this.cols, h: Math.max(0, this.rows - 1) };
  }

  setBar(cells: number, notice: number): void {
    if (cells === this.bar.cells && notice === this.bar.notice) return;
    this.bar = { cells, notice };
    this.relayout();
  }
  /** A pane shown in the client and the game text, logical px: a Gear's popup stands between them. */
  gearPlace(id: PaneId): { pane: Rect; game: Rect; row: number } | null {
    const b = this.boxes.find((q) => q.id === id);
    const { w, h } = this.view;
    const px = (r: Rect): Rect => ({ x: r.x * w, y: r.y * h, w: r.w * w, h: r.h * h });
    return b ? { pane: px(b.rect), game: px(this.game), row: h } : null;
  }
  ownCell(id: PaneId): CellPx | undefined {
    return this.ownCells.get(id);
  }
  /** A pane's own window, logical px. */
  ownView(id: PaneId): { w: number; h: number; dpr: number } | null {
    const [p, c] = [this.popped[id], this.ownCells.get(id)];
    return p && c ? { w: (p.cols + 1) * c.w, h: p.rows * c.h, dpr: c.dpr } : null;
  }
  /** The Gear in a pane's own window, logical px. */
  ownGear(id: PaneId): Rect | null {
    const [p, c] = [this.popped[id], this.ownCells.get(id)];
    return p && c && this.isOn(id) ? { x: (p.cols + OWN_GEAR.x) * c.w, y: 0, w: OWN_GEAR.w * c.w, h: c.h } : null;
  }
  /** The input row in cells, and whether there is room for the bar's notice in it. */
  get inputRow(): (Rect & { notice: boolean }) | null {
    const r = this.last?.input;
    return r ? { ...r, notice: this.bar.notice > 0 && r.w - this.bar.cells - this.bar.notice >= 10 } : null;
  }

  /** After every layout, those of a drag too. */
  onLaid: (() => void) | null = null;

  /** Lays out now when something changed: the sizes scripts read are current. */
  layoutNow(): void {
    if (!this.layoutDirty || this.cols === 0 || this.away) return;
    this.layoutDirty = false;
    const s = this.settings.get();
    const layout = this.preview ?? s.layout;
    const panes = { ...s.panes };
    // A built-in pane this client does not have, or one in its own window, takes no room.
    for (const id of new Set<PaneId>([...PANE_IDS, ...(Object.keys(this.popped) as PaneId[])])) {
      if (!this.panes.has(id) || id in this.popped) panes[id as ScriptPaneId] = { ...paneSettingsOf(s.panes, id), on: false };
    }
    const r = allocate({ layout, panes, present: new Set(this.panes.keys()), cols: this.cols, rows: this.rows, barCells: this.bar.cells, bare: this.bare });
    this.last = r;
    this.boxes = r.tooSmall ? [] : [...r.panes, ...this.liftedBox(r), ...this.tempBoxes(r, layout)];
    const seen = new Set<PaneId>();
    for (const b of this.boxes) {
      seen.add(b.id);
      this.setSize(b.id, b.content.w, b.content.h);
      // (One that only moved has the same size and content, and its pictures must go along.)
      const place = `${b.content.x},${b.content.y},${b.docked?.inset ?? ''},${b.dock}`;
      if (this.places.get(b.id) !== place) this.dirty.add(b.id);
      this.places.set(b.id, place);
      const f = this.frameOf(b);
      const hole = f && holeOf(f);
      this.panes.get(b.id)!.onFill?.(hole && { w: hole.w, h: hole.h });
    }
    for (const [id, p] of Object.entries(this.popped) as [PaneId, Popped][]) {
      if (this.ownWait || !this.panes.has(id) || !this.isOn(id)) continue;
      seen.add(id);
      this.setSize(id, p.cols, p.rows);
      // (A map goes to the window's edges.)
      const px = this.ownPx.get(id);
      this.panes.get(id)!.onFill?.(px ? { w: px.w, h: px.h } : null);
    }
    for (const id of this.panes.keys()) {
      if (!seen.has(id)) {
        this.setSize(id, 0, 0);
        // (The window forgets what a pane that is not in the layout drew.)
        this.sent.delete(id);
      }
      const t = this.theme(id);
      const key = `${t.bg}|${t.fg}|${t.ansi.join()}`;
      if (this.themes.get(id) === key) continue;
      const first = !this.themes.has(id);
      this.themes.set(id, key);
      this.dirty.add(id);
      if (!first) this.panes.get(id)!.onTheme?.();
    }
    for (const id of [...this.ownCells.keys()]) if (!seen.has(id as PaneId) || !(id in this.popped)) this.ownCells.delete(id), this.ownPx.delete(id);
    this.docks(r, s);
    this.chrome();
    if (this.over) seen.add(GUEST);
    this.sheets.only((g) => g === 'dock' || seen.has(g.slice(g.indexOf('/') + 1) as PaneId));
    this.onLaid?.();
    this.over?.onLaid();
    if (!this.drag) for (const fn of [...this.listeners]) fn();
  }

  private setSize(id: PaneId, cols: number, rows: number): void {
    const key = `${cols}x${rows}`;
    if ((this.sizes.get(id) ?? '0x0') === key) return;
    this.sizes.set(id, key);
    this.dirty.add(id);
    this.panes.get(id)!.onSize?.(cols, rows);
  }

  private tempBoxes(r: LayoutResult, layout: LayoutModel): PaneBox[] {
    const tiled = this.tileGroups(r);
    let index = layout.floating.length;
    const out: PaneBox[] = [];
    for (const [id, t] of this.temps) {
      if (!t.on) continue;
      const d = this.drag;
      const w = t.cols + FRAME_CELLS;
      const h = t.rows + FRAME_CELLS;
      const own = d && 'id' in d && d.id === id ? this.dropAt : null;
      const rect = clampFloat(own ?? tiled.get(id) ?? t.rect ?? tempRect(r.game, w, h, t.at ?? 'center'), floatMin(id, true), r.cols, r.rows);
      out.push({ id, dock: 'float', track: 0, item: 0, part: null, index: index++, rect, content: { x: rect.x + 1, y: rect.y + 1, w: rect.w - 2, h: rect.h - 2 }, framed: true });
    }
    return out;
  }

  private members(key: string): [PaneId, Temp][] {
    return [...this.temps].filter(([, t]) => t.on && t.group?.key === key).sort((a, b) => a[1].seq - b[1].seq);
  }

  private tileGroups(r: LayoutResult): Map<PaneId, Rect> {
    const out = new Map<PaneId, Rect>();
    for (const [key, g] of this.groups) {
      const list = this.members(key);
      if (list.length === 0) continue;
      const lay = tileRects(r.game, list.length, { cols: g.cols, corner: g.corner, tile: g.tile, origin: g.origin });
      g.laid = { cols: lay.cols };
      list.forEach(([id], i) => out.set(id, lay.rects[i]!));
    }
    return out;
  }

  /** The docks' surface, edge and separators. */
  private docks(r: LayoutResult, s: Settings): void {
    const { view } = this;
    const d = drawDocks(r, s, view, view.W, view.H, this.sky);
    this.sheets.put('dock', 'dock/', d.sheets, 0, 0, view.dpr, -2000);
    this.patches = d.patches;
  }

  /** The docks' edge or separator under the pointer, or dragged. */
  private hotLine(): { on: string; line: HotLine } | null {
    const d = this.drag ?? this.edge;
    if (d?.kind !== 'dock') return null;
    const { line, dock } = d.b;
    if (!line) return { on: 'dock', line: { dock } };
    // Over every docked pane: with the last one's own chrome.
    const top = this.boxes.filter((b) => b.dock !== 'float').at(-1);
    const { w, h } = this.view;
    const px = { x: line.x * w - (line.w ? 0 : 1), y: line.y * h - (line.h ? 0 : 1), w: line.w * w || 2, h: line.h * h || 2 };
    return top ? { on: `top/${top.id}`, line: { line: px } } : null;
  }

  /** There is weather behind the panes, or no more. */
  setSky(on: boolean): void {
    if (on === this.sky) return;
    this.sky = on;
    this.relayout();
  }
  /** What the weather has to know of the layout, logical px (src/weather/geometry.ts `measureGeometry`); null: nothing is laid out. */
  inWeather(): { W: number; H: number; cell: CellPx; out: Rect; panes: PaneGeom[] } | null {
    const { view, last } = this;
    if (!last || last.tooSmall || this.cols === 0) return null;
    const s = this.settings.get();
    const px = (r: Rect): Rect => ({ x: r.x * view.w, y: r.y * view.h, w: r.w * view.w, h: r.h * view.h });
    const panes = docksInWeather(last, s, view, view.W, view.H);
    this.boxes.forEach((b, i) => {
      const box = px(b.rect);
      const f = this.frameOf(b);
      const float = b.dock === 'float';
      const at = f ? frameRect(box, true, { l: f.g.l, r: f.g.r, top: f.g.top, b: f.g.b }) : box;
      const plate = f?.plate ? plateOf(at, f.plate.x0, f.plate.x1, f.plate.y0, f.plate.y1, f.plate.r) : undefined;
      // (Its colour is the window's to paint: none for the weather.)
      panes.push({ ...at, box, id: b.id, border: f?.g.t ?? 0, label: this.panes.get(b.id)?.title() ?? '', floating: float, z: float ? i + 1 : 0, bg: null, clear: !paneLook(s, b.id, !float).glass, ...(plate ? { plate } : {}) });
    });
    return { W: view.W, H: view.H, cell: view, out: px(last.game), panes };
  }
  /** Counts what the panes have drawn: the same number, the same words. */
  drawn = 0;
  /** What is written in the panes and where the map is, for what lives on their edges: [left, top, right, bottom, …], logical px. */
  words(): number[] {
    const out: number[] = [];
    const { w, h } = this.view;
    for (const b of this.boxes) {
      const c = this.contentOf(b);
      const put = (x: number, y: number, x1: number, y1: number): void => void out.push(Math.round((c.x + x) * w), Math.round((c.y + y) * h), Math.round((c.x + x1) * w), Math.round((c.y + y1) * h));
      // (Its title, wherever that stands: the first row to the left.)
      out.push(Math.round(b.rect.x * w), Math.round(b.rect.y * h), Math.round((b.rect.x + (this.panes.get(b.id)?.title() ?? '').length + 4) * w), Math.round((b.rect.y + 1.2) * h));
      if (b.id === 'map') put(0, 0, c.w, c.h);
      for (const f of this.scenes.get(b.id)?.fields ?? []) put(f.x, f.y, f.x + f.w, f.y + 1);
      // The bars, the shields, the portrait: all that is painted, but not soft light or what lies under the whole pane.
      for (const { svg, at, scale } of this.scenes.get(b.id)?.sheets ?? []) {
        const [a, x, y] = [svg.area, c.x * w + (at?.x ?? 0), c.y * h + (at?.y ?? 0)];
        if (scale === undefined && !(a.w > c.w * w * 0.9 && a.h > c.h * h * 0.6)) out.push(Math.round(x + a.x), Math.round(y + a.y), Math.round(x + a.x + a.w), Math.round(y + a.y + a.h));
      }
      for (const o of this.scenes.get(b.id)?.ops ?? []) {
        if (o[0] === 't') o[3].trim() && put(o[1], o[2], o[1] + o[3].length, o[2] + 1);
        else if (o[0] === 'i') put(o[1], o[2], o[1] + (o[3] * h) / w, o[2] + o[3]);
        else if (o[0] === 'm') put(0, 0, c.w, c.h);
        else if (o[0] === 'r' && !(o[3] > c.w * 0.9 && o[4] > c.h * 0.6)) put(o[1], o[2], o[1] + o[3], o[2] + o[4]);
      }
    }
    return out;
  }
  /** Over the weather a glass float shows no pane and no dock under it, but the text (src/layout/float-holes.ts). */
  private cutsOf(b: PaneBox): Op[] {
    const r = this.last!;
    const lower = this.boxes.slice(0, this.boxes.indexOf(b)).filter((q) => q.dock === 'float').map((q) => q.rect);
    const cut: Rect[] = cutRects(b.rect, [r.game, r.input]);
    for (const q of lower) {
      const [x, y] = [Math.max(q.x, b.rect.x), Math.max(q.y, b.rect.y)];
      const over = { x, y, w: Math.min(q.x + q.w, b.rect.x + b.rect.w) - x, h: Math.min(q.y + q.h, b.rect.y + b.rect.h) - y };
      if (over.w > 0 && over.h > 0) cut.push(over);
    }
    return cut.map((q): Op => ['s', q.x, q.y, q.w, q.h]);
  }

  /** Title bars, frames and buttons, and the places to the window. */
  private chrome(): void {
    const r = this.last!;
    // The typed line ends where the bar begins.
    const typed = Math.max(1, r.input.w - this.bar.cells - (this.inputRow?.notice ? this.bar.notice : 0));
    const { view } = this;
    const settings = this.settings.get();
    const under = new Scene(view);
    for (const [x, y, w, h, c] of this.patches) {
      if (c === SKY) {
        under.ops.push(['s', x / view.w, y / view.h, w / view.w, h / view.h]);
        continue;
      }
      const [cr, cg, cb, a] = parseColor(c);
      under.rect(x / view.w, y / view.h, w / view.w, h / view.h, (Math.round(cr * 255) << 16) | (Math.round(cg * 255) << 8) | Math.round(cb * 255), a);
    }
    const boxes: (CockpitWire & ['layout', unknown])[1] = { game: xywh(r.game), input: xywh({ ...r.input, w: typed }), boxes: [], under: under.ops, over: [] };
    for (const b of this.boxes) {
      const top = new Scene();
      const { x, y, w, h } = b.rect;
      const pane = this.panes.get(b.id)!;
      const title = pane.title();
      const theme = this.theme(b.id);
      const docked = b.dock !== 'float';
      const look = paneLook(settings, b.id, docked);
      const border = paneBorder(look.color, settings.appearance.bg);
      const hot = this.hover?.win === '' && this.under('', this.hover.x, this.hover.y)?.id === b.id && !this.drag;
      const set = hot ? this.buttonsOf(b) : [];
      const frame = this.frameOf(b);
      const from = (set[0]?.x ?? w) * view.w;
      const cover = frame && set.length && from < hoodEnd(frame) - 1e-6 ? from : null;
      const area = { x: 0, y: 0, w: w * view.w, h: h * view.h };
      const metal: FrameInk = { metal: metalOf(border, theme.light), border, light: theme.light, clear: !look.glass, bg: theme.bg, sky: this.sky };
      const glass: SceneSheet[] = [];
      const iron: SceneSheet[] = [];
      if (frame) {
        const state = JSON.stringify([frame, metal, view]);
        glass.push(this.sets.get(`window/${b.id}`, state, () => windowSheet(holeOf(frame), true, metal, view)));
        iron.push(this.sets.get(`rim/${b.id}`, `${state}${cover}`, () => rimSheet(frame, metal, view, cover)));
      } else if (!docked && look.glass) glass.push(this.sets.get(`window/${b.id}`, JSON.stringify([area, metal, view]), () => windowSheet(area, false, metal, view)));
      // What fills its frame would hide the hood: there the iron is laid over it.
      const [glassIds, ironIds] = [glass.map((g) => [`pane/${b.id}/_window`, g] as const), iron.map((g) => [`${pane.onFill ? 'top' : 'pane'}/${b.id}/${pane.onFill ? '' : '_'}rim`, g] as const)];
      const frames = frame ? [...glassIds, ...ironIds].map(([id, g]): AwaitedFrame => {
        const r = sheetRect(g, x * view.w, y * view.h, view.dpr);
        const [h0, h1] = frame.plate ? [frame.plate.x0, frame.plate.x1].map((v) => frame.g.l + v - g.svg.area.x) as [number, number] : [0, 0];
        return [id, ...r, h0, h1];
      }) : [];
      const over = pane.onFill ? iron.splice(0) : [];
      this.sheets.put(`frame/${b.id}`, `pane/${b.id}/`, [...glass.map((g) => ({ ...g, key: '_window', scale: 1 })), ...iron.map((g) => ({ ...g, key: '_rim' }))], x * view.w, y * view.h, view.dpr, -1200);
      const heads: SceneSheet[] = b.docked?.head ? [headSheet({ title, w: w * view.w, hot, until: set.length ? from : null }, settings, view, this.sky)] : [];
      this.sheets.put(`head/${b.id}`, `pane/${b.id}/`, heads, x * view.w, y * view.h, view.dpr, -1100);
      // A borderless pane shows where it is under the pointer; not the map (ADR 0084).
      if (hot && !docked && !b.framed && b.id !== 'map' && pane.outline !== false) {
        const c = hex(paneOutline(settings.appearance.bg));
        const [ox, oy] = [1 / view.w, 1 / view.h];
        top.rect(x, y, w, oy, c);
        top.rect(x, y + h - oy, w, oy, c);
        top.rect(x, y, ox, h, c);
        top.rect(x + w - ox, y, ox, h, c);
      }
      const marks: SceneSheet[] = [];
      if (set.length) {
        const on = this.buttonAt(b, this.hover!.x, this.hover!.y)?.what ?? null;
        const { light } = theme;
        const ink: ButtonLook = {
          color: docked ? dockButtons(settings, theme.ramp.label) : b.framed ? framedInk(border, light, cover !== null) : theme.ramp.label,
          accent: accentOn(settings.appearance.bg),
          shadow: b.framed ? { y: 1, color: light ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.6)' } : { blur: 1, color: theme.bg },
          tint: border,
          light,
          settings: paneSettingsOf(settings.panes, b.id),
        };
        const row = buttonRow(view, frame, cover !== null);
        marks.push(this.sets.get(b.id, JSON.stringify([set, view, row, ink, on]), () => buttonSheet(set, view, row, ink, on)));
      }
      this.sheets.put(`top/${b.id}`, `top/${b.id}/`, [...over.map((m) => ({ ...m, key: 'rim' })), ...marks.map((m) => ({ ...m, key: 'set' }))], x * view.w, y * view.h, view.dpr, -500);
      const see = this.sky && !docked && look.glass;
      const hole = frame ? holeOf(frame) : area;
      boxes.boxes.push({ id: b.id, title: '', win: false, rect: xywh(b.rect), content: xywh(this.contentOf(b)), bg: docked || !look.glass || see ? null : hex(frame ? settings.appearance.bg : theme.bg), ...(see ? { cuts: this.cutsOf(b), blur: [x + hole.x / view.w, y + hole.y / view.h, hole.w / view.w, hole.h / view.h] } : {}), ...(frames.length ? { frames } : {}), ops: [], top: top.ops });
    }
    for (const [id, p] of Object.entries(this.popped) as [PaneId, Popped][]) {
      if (this.ownWait || !this.panes.has(id) || !this.isOn(id)) continue;
      const s = new Scene();
      const theme = this.theme(id);
      const bg = hex(theme.bg);
      const gear = this.gears.has(id);
      const c = this.ownCells.get(id);
      const marks: SceneSheet[] = [];
      if (gear && c && this.hover?.win === id) {
        const set: ButtonBox[] = [...(id === 'map' ? [{ what: 'full' as const, x: p.cols + OWN_FULL.x, w: OWN_FULL.w }] : []), { what: 'gear', x: p.cols + OWN_GEAR.x, w: OWN_GEAR.w }];
        const ink: ButtonLook = { color: theme.ramp.label, accent: accentOn(settings.appearance.bg), shadow: { blur: 1, color: theme.bg }, tint: theme.fg, light: theme.light, settings: paneSettingsOf(settings.panes, id), full: !!this.ownPx.get(id)?.full };
        marks.push({ key: '_gear', svg: buttonSheet(set, c, buttonRow(c, null, false), ink, this.gearAt(id, this.hover.x, this.hover.y) ? 'gear' : this.fullAt(id, this.hover.x, this.hover.y) ? 'full' : null) });
      }
      this.sheets.put(`gear/${id}`, `own/${id}/`, marks, 0, 0, c?.dpr ?? 1, 5);
      if (this.hover?.win === id) {
        const more = (gear ? OWN_GEAR.w : 0) + (id === 'map' ? OWN_FULL.w : 0);
        s.rect(p.cols - 1.5 - more, 0, 2.5 + more, 1, bg);
        s.text(p.cols - 0.5, 0, '↙', this.homeAt(id, this.hover.x, this.hover.y) ? ACCENT : DIM);
      }
      boxes.boxes.push({ id, title: this.panes.get(id)!.title(), win: true, rect: [0, 0, p.cols + 1, p.rows], content: xywh(this.ownContent(id)), bg: hex(this.panes.get(id)!.around?.() ?? theme.bg), ops: s.ops, top: [] });
    }
    if (this.dropAt && this.drag?.kind === 'pane' && !this.temps.has(this.drag.id)) {
      const d = this.dropAt;
      const o = new Scene();
      o.rect(d.x, d.y, d.w, 0.12, ACCENT);
      o.rect(d.x, d.y + d.h - 0.12, d.w, 0.12, ACCENT);
      o.rect(d.x, d.y, 0.25, d.h, ACCENT);
      o.rect(d.x + d.w - 0.25, d.y, 0.25, d.h, ACCENT);
      boxes.over = o.ops;
    }
    if (this.over) {
      const { x, y, w, h } = this.over.rect;
      const at: XYWH = [x / view.w, y / view.h, w / view.w, h / view.h];
      // (Its fields go where the painter has it.)
      boxes.boxes.push({ id: GUEST, title: '', win: false, rect: at, content: at, bg: null, frames: this.guestFrames(), ops: [], top: [] });
    }
    const line = this.hotLine();
    this.sheets.put('dock-hot', `${line?.on ?? 'dock'}/`, line ? hotSheets(line.line, r, settings, view, view.W, view.H, this.sky) : [], 0, 0, view.dpr, line?.on === 'dock' ? -1900 : -500);
    this.once('layout', ['layout', boxes]);
  }

  /** The frame of a floating pane. Its hood keeps left of the hover buttons where it can. */
  private frameOf(b: PaneBox): FrameShape | null {
    if (!b.framed) return null;
    const { view } = this;
    const cells = this.panes.get(b.id)?.cross === false ? 0 : hoverCells(this.temps.has(b.id) || this.still, this.gears.has(b.id));
    return frameShape({ x: b.rect.x * view.w, y: b.rect.y * view.h, w: b.rect.w * view.w, h: b.rect.h * view.h }, this.panes.get(b.id)!.title(), view, cells);
  }

  /** Where a pane's own picture is, in cells: a map goes up to the frame's band. */
  private contentOf(b: PaneBox): Rect {
    const f = this.panes.get(b.id)?.onFill ? this.frameOf(b) : null;
    if (!f) return { ...b.content, x: b.content.x + (b.docked?.inset ? 0.5 : 0) };
    const [{ x, y, w, h }, c] = [holeOf(f), this.view];
    return { x: b.rect.x + x / c.w, y: b.rect.y + y / c.h, w: w / c.w, h: h / c.h };
  }

  /** The same in its own window: a map goes to the edges, what is written keeps half a cell from them. */
  private ownContent(id: PaneId): Rect {
    const [px, c, p] = [this.ownPx.get(id), this.ownCells.get(id), this.popped[id]];
    if (px && c && this.panes.get(id)?.onFill) return { x: 0, y: 0, w: px.w / c.w, h: px.h / c.h };
    return { x: 0.5, y: 0, w: p?.cols ?? 0, h: p?.rows ?? 0 };
  }

  /** The button of a pane's own window that takes it back. */
  private homeAt(id: string, x: number, y: number): boolean {
    const p = this.popped[id];
    return !!p && y < 1 && x >= p.cols - 1.5;
  }

  private gearAt(id: string, x: number, y: number): boolean {
    const p = this.popped[id];
    return !!p && this.gears.has(id as PaneId) && y < 1 && x >= p.cols + OWN_GEAR.x && x < p.cols + OWN_GEAR.x + OWN_GEAR.w;
  }

  private fullAt(id: string, x: number, y: number): boolean {
    const p = this.popped[id];
    return !!p && id === 'map' && y < 1 && x >= p.cols + OWN_FULL.x && x < p.cols + OWN_FULL.x + OWN_FULL.w;
  }

  /** The hover buttons of a pane, none on a script's without a cross. */
  private buttonsOf(b: PaneBox): ButtonBox[] {
    if (this.panes.get(b.id)?.cross === false) return [];
    const frame = this.frameOf(b);
    return buttonBoxes(b.rect.w, { framed: b.framed, docked: b.dock !== 'float', temp: this.temps.has(b.id), gear: this.gears.has(b.id), keep: frame ? hoodKeep(frame, this.view) / this.view.w : 0, still: this.still });
  }
  private buttonAt(b: PaneBox, x: number, y: number): ButtonBox | undefined {
    return y >= b.rect.y && y < b.rect.y + 1 ? this.buttonsOf(b).find((q) => x >= b.rect.x + q.x && x < b.rect.x + q.x + q.w) : undefined;
  }
  private buttonTip(id: PaneId, what: ButtonId): string {
    if (what === 'close') return `${this.temps.has(id) ? 'Close' : 'Hide'} ${this.panes.get(id)!.title()}`;
    if (what === 'own') return 'Open in a window of its own';
    if (what === 'gear') return gearLabel(this.panes.get(id)!.title());
    if (what === 'full') return '';
    return what === 'dock' ? DOCK_LABEL : lookLabel(what, paneSettingsOf(this.settings.get().panes, id));
  }
  private press(b: PaneBox, q: ButtonBox): void {
    // Its tooltip has said its thing until the mouse has been away.
    this.pressedTip = this.tip;
    this.setTip('', 0, 0, '');
    if (q.what === 'close') this.close(b.id);
    else if (q.what === 'own') this.popOut(b.id);
    else if (q.what === 'gear') this.onGear(b.id);
    // ('full' is only in a pane's own window: `fullAt`.)
    else if (q.what === 'full') return;
    else if (q.what === 'dock') this.onDock({ x: (b.rect.x + q.x) * this.view.w, y: b.rect.y * this.view.h, w: q.w * this.view.w, h: this.view.h });
    else this.settings.update(lookPatch(this.settings.get().panes, b.id, q.what));
  }

  /** The cross: hides a pane (it comes back where it was); a script's temporary pane closes. */
  close(id: PaneId): void {
    const t = this.temps.get(id);
    if (t) t.onClose();
    else if (id === this.lifted) {
      this.panes.get(id)!.closeList?.();
      this.lower();
    }
    else this.setOn(id, false);
  }

  // ---------------------------------------------------------------- output

  private once(key: string, w: CockpitWire): void {
    const json = JSON.stringify(w);
    if (this.sent.get(key) === json) return;
    this.sent.set(key, json);
    this.out(w);
  }

  /** Lays out and draws what changed. */
  flush(): void {
    if (this.away) return;
    // A pane may change its size wish or another pane while it draws.
    for (let i = 0; i < 4 && (this.layoutDirty || this.dirty.size > 0); i++) {
      this.layoutNow();
      if (this.moved) this.chrome();
      this.moved = false;
      const now = [...this.dirty];
      this.dirty.clear();
      if (now.includes(GUEST)) this.drawGuest();
      for (const id of now) {
        const p = this.panes.get(id);
        const { cols, rows } = this.size(id);
        if (!p || cols === 0 || rows === 0) continue;
        const own = id in this.popped;
        const cell = own ? this.ownCells.get(id) : this.view;
        const box = this.boxes.find((b) => b.id === id);
        const at = this.hover && this.under(this.hover.win, this.hover.x, this.hover.y);
        const s = new Scene(cell ?? this.view, own ? 'own' : box?.dock === 'float' ? 'float' : 'dock', (at?.id === id && this.hotAt(at)?.name) || null, !!box?.framed, !!box && (box.framed || !!box.docked?.head), at?.id === id && !this.drag ? at : null);
        p.render(s, cols, rows, this.theme(id));
        this.scenes.set(id, s);
        this.drawn++;
        if (own) {
          // (Its window tells its cell when it has opened: then its sheets are drawn.)
          if (cell) this.sheets.put(`own/${id}`, `own/${id}/`, s.sheets, this.ownContent(id).x * cell.w, 0, cell.dpr, -1000);
        } else if (box) {
          const c = this.contentOf(box);
          this.sheets.put(`pane/${id}`, `pane/${id}/`, s.sheets, c.x * s.cell.w, c.y * s.cell.h, s.cell.dpr, -1000);
        }
        if (own && cell) this.sheets.put(`above/${id}`, `own/${id}/`, s.above, this.ownContent(id).x * cell.w, 0, cell.dpr, 8);
        else if (box) {
          const at = this.contentOf(box);
          this.sheets.put(`above/${id}`, `top/${id}/`, s.above, at.x * s.cell.w, at.y * s.cell.h, s.cell.dpr, -600);
        }
        this.glow(id, s);
        this.once(id, ['pane', id, s.ops]);
        this.tellFields(id, s);
      }
    }
    this.focus?.();
    this.focus = null;
  }

  // ----------------------------------------------------------------- guest

  /** What lies over all the panes for a while (a room's box, views/map-box.ts), in logical px of the client's window. */
  private over: Guest | null = null;
  /** It has come to another place: the window is to know. */
  private moved = false;
  guest(g: Guest | null): void {
    if (!g && !this.over) return;
    this.moved ||= JSON.stringify(g?.rect) !== JSON.stringify(this.over?.rect);
    this.over = g;
    this.dirty.add(GUEST);
  }
  private drawGuest(): void {
    const g = this.over;
    const { view } = this;
    if (!g) {
      this.sheets.put(`pane/${GUEST}`, '', [], 0, 0, 1, 0);
      this.scenes.delete(GUEST);
      this.sent.delete(GUEST);
      this.sent.delete(`f:${GUEST}`);
      return;
    }
    const at = this.hover && this.under(this.hover.win, this.hover.x, this.hover.y);
    const s = new Scene(view, 'float', (at?.id === GUEST && this.hotAt(at)?.name) || null);
    g.render(s);
    this.scenes.set(GUEST, s);
    this.sheets.put(`pane/${GUEST}`, `pane/${GUEST}/`, s.sheets, g.rect.x, g.rect.y, view.dpr, -1000);
    this.tellFields(GUEST, s);
  }
  /** Where the sheet that a guest's field lies on is to be (app/src/scene.rs `drift`). */
  private guestFrames(): AwaitedFrame[] {
    const { rect: r, anchor } = this.over!;
    const { dpr } = this.view;
    return [[`field:pane/${GUEST}/${anchor}`, Math.round(r.x * dpr) / dpr, Math.round(r.y * dpr) / dpr, 0, 0, 0, 0]];
  }
  private tellFields(id: PaneId, s: Scene): void {
    this.once(`f:${id}`, ['fields', id, this.fieldSeq, s.fields.map((f) => [f.id, f.x, f.y, f.w, f.value, f.placeholder, f.max, f.fg, f.bg, [...f.keys], f.ink ?? null])]);
  }
  /** Where that pane's content is, and how far something may go out over what is beside it: over the game's text and the panes, not the line one types in. */
  groundOf(id: PaneId): Ground | null {
    if (id in this.popped) {
      const [cell, px] = [this.ownCells.get(id), this.ownPx.get(id)];
      const all = px && { x: 0, y: 0, w: px.w, h: px.h };
      return cell && all ? { map: all, free: all, own: true, cell } : null;
    }
    const b = this.boxes.find((q) => q.id === id);
    if (!b || this.away) return null;
    const [c, { w, h, W, H }] = [this.contentOf(b), this.view];
    const map = { x: c.x * w, y: c.y * h, w: c.w * w, h: c.h * h };
    const line = this.last!.input.y * h;
    const px = (r: Rect): Rect => ({ x: r.x * w, y: r.y * h, w: r.w * w, h: r.h * h });
    const mind = [[px(this.game), 0.7] as const, ...this.boxes.filter((q) => q !== b).map((q) => [px(q.rect), MINDS[q.id] ?? 1] as const)];
    return { map, mind, free: { x: 0, y: 0, w: W, h: line >= map.y + map.h - h ? line : H }, own: false, cell: this.view };
  }
  /** All of the client's window but the line one types in, for a guest whose pane is not seen. */
  spare(): Ground | null {
    if (this.away || !this.last) return null;
    const { h, W } = this.view;
    const all = { x: 0, y: 0, w: W, h: this.last.input.y * h };
    return { map: all, free: all, own: false, cell: this.view };
  }
  /** Whether a press at a place is on the guest, or on that pane. */
  isAt(id: PaneId, win: string, x: number, y: number): boolean {
    const u = this.under(win, x, y);
    return u?.id === GUEST || u?.id === id;
  }

  // ----------------------------------------------------------------- mouse

  /** The pane under the pointer, and the place in its content. */
  private under(win: string, x: number, y: number): { id: PaneId; box: PaneBox | null; x: number; y: number } | null {
    if (win !== '') return this.has(win) ? { id: win, box: null, x: x - this.ownContent(win).x, y } : null;
    if (this.over) {
      const { rect: r } = this.over;
      const [px, py] = [x * this.view.w - r.x, y * this.view.h - r.y];
      if (px >= 0 && py >= 0 && px < r.w && py < r.h) return { id: GUEST, box: null, x: px / this.view.w, y: py / this.view.h };
    }
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i]!;
      if (!inside(b.rect, x, y)) continue;
      const c = this.contentOf(b);
      return { id: b.id, box: b, x: x - c.x, y: y - c.y };
    }
    return null;
  }

  private hotAt(u: { id: PaneId; x: number; y: number }): Hot | null {
    const hots = this.scenes.get(u.id)?.hots ?? [];
    for (let i = hots.length - 1; i >= 0; i--) if (inside(hots[i]!, u.x, u.y)) return hots[i]!;
    return null;
  }

  /** Marks the link under the pointer: a soft band behind it. */
  private glow(id: PaneId, s: Scene): void {
    if (!this.hover) return;
    const u = this.under(this.hover.win, this.hover.x, this.hover.y);
    const h = u?.id === id ? this.hotAt(u) : null;
    if (!h?.go || h.glow === 'none') return;
    if (h.glow === 'lighten') {
      // Its own colours a step lighter.
      for (const o of s.ops) {
        if (o[0] === 'm' || o[0] === 's') continue;
        const w = o[0] === 't' ? o[3].length : o[3];
        if (!inside(h, o[1], o[2]) || o[1] + w > h.x + h.w) continue;
        if (o[0] === 't') o[4] = mix(o[4], 0xffffff, 0.3);
        else o[5] = mix(o[5], 0xffffff, 0.2);
      }
    } else s.ops.unshift(['r', h.x, h.y, h.w, h.h, mix(hex(this.theme(id).bg), 0xffffff, 0.16)]);
  }

  private setCursor(c: string): void {
    if (c === this.cursor) return;
    this.cursor = c;
    this.out(['cursor', c]);
  }

  /** A pane's own words about what the mouse is on, in a tooltip. */
  say(id: PaneId, text: string): void {
    if (!this.hover) return;
    this.setTip(this.hover.win, this.hover.x, this.hover.y, text);
    this.said = text ? id : null;
  }

  private setTip(win: string, x: number, y: number, text: string): void {
    if (text === this.tip) return;
    this.tip = text;
    this.out(['tip', win, x, y, text]);
  }

  /** The boundary at a place, with its cursor. */
  private edgeAt(x: number, y: number): { drag: Drag; cursor: string } | null {
    const b = this.last && boundaryAt(this.last, x, y);
    return b && { cursor: b.axis === 'x' ? 'ew' : 'ns', drag: { kind: 'dock', b, at: b.axis === 'x' ? x : y } };
  }

  /** The edges of a floating pane at a place, or ''. */
  private edgesOf(b: PaneBox, x: number, y: number): string {
    if (b.dock !== 'float' || this.isUp(b)) return '';
    const { x: l, y: t, w, h } = b.rect;
    if (!b.framed) {
      // No frame to take: 3 px of each side, 6 in the corners (layout.css).
      const near = (px: number): string => {
        const [dx, dy] = [px / this.view.w, px / this.view.h];
        return `${y < t + dy ? 'n' : y >= t + h - dy ? 's' : ''}${x < l + dx ? 'w' : x >= l + w - dx ? 'e' : ''}`;
      };
      const corner = near(6);
      return corner.length === 2 ? corner : near(3);
    }
    const bottom = y >= t + h - 1;
    return `${bottom ? 's' : ''}${x < l + 1 ? 'w' : x >= l + w - 1 ? 'e' : ''}`;
  }

  /** A pane has a list open (src/panes/popup-menu.ts). */
  get listOpen(): boolean {
    return [...this.panes.values()].some((p) => p.listOpen);
  }
  /** Closes the panes' lists, but the one pressed in. */
  closeLists(at?: { win: string; x: number; y: number }): void {
    if (!this.listOpen) return;
    const u = at && this.under(at.win, at.x, at.y);
    for (const p of this.panes.values()) if (p.listOpen && !(u?.id === p.id && this.hotAt(u))) p.closeList?.(u?.id === p.id);
  }

  /** Mouse in cells of window `win` ('' the client, else a pane's own). True: a pane took it. */
  mouse(win: string, what: 'move' | 'down' | 'up' | 'leave', x: number, y: number, shift = false): void {
    this.shift = shift;
    if (what === 'leave') {
      if (this.drag) return;
      const was = this.hover && this.under(this.hover.win, this.hover.x, this.hover.y);
      this.hover = this.edge = null;
      if (was) this.panes.get(was.id)?.onMouse?.('leave', 0, 0);
      this.setTip(win, 0, 0, '');
      this.setCursor('default');
      if (was) this.dirty.add(was.id);
      this.chromeSoon();
      return;
    }
    if (this.drag?.kind === 'own') {
      const { id, dx, dy } = this.drag;
      this.hover = { win, x, y };
      if (what === 'up') {
        this.drag = null;
        this.setCursor('default');
      }
      this.panes.get(id)?.onMouse?.(what === 'up' ? 'up' : 'drag', x - dx, y - dy);
      return;
    }
    if (this.drag) {
      this.dragTo(x, y);
      if (what === 'up') this.drop(x, y);
      return;
    }
    const before = this.hover && this.under(this.hover.win, this.hover.x, this.hover.y);
    this.hover = { win, x, y };
    const u = this.under(win, x, y);
    if (win !== '' && this.homeAt(win, x, y)) {
      this.setCursor('pointer');
      this.setTip(win, x, y, 'Back into the client');
      this.chromeSoon();
      if (what === 'down') this.popIn(win as PaneId);
      return;
    }
    if (win !== '' && this.fullAt(win, x, y)) {
      this.setCursor('pointer');
      this.setTip(win, x, y, what === 'down' ? '' : this.ownPx.get(win)?.full ? `Leave the full screen (Esc or ${FULL_KEY})` : `Fill the screen (${FULL_KEY})`);
      this.chromeSoon();
      if (what === 'down') this.out(['fillOwn', win]);
      return;
    }
    if (win !== '' && this.gearAt(win, x, y)) {
      const id = win as PaneId;
      const tip = gearLabel(this.panes.get(id)!.title());
      if (what === 'down') this.pressedTip = tip;
      this.setCursor('pointer');
      this.setTip(win, x, y, tip === this.pressedTip ? '' : tip);
      this.chromeSoon();
      if (what === 'down') this.onGear(id);
      return;
    }
    if (before) this.dirty.add(before.id);
    if (u) this.dirty.add(u.id);
    if (before && before.id !== u?.id) this.panes.get(before.id)?.onMouse?.('leave', 0, 0);
    const hot = u && this.hotAt(u);
    const button = u?.box ? this.buttonAt(u.box, x, y) : undefined;
    const edges = u?.box && !button ? this.edgesOf(u.box, x, y) : '';
    const edge = win === '' && u?.id !== GUEST && u?.box?.dock !== 'float' && !button ? this.edgeAt(x, y) : null;
    this.edge = edge?.drag ?? null;
    const headed = !!u?.box && (u.box.framed || !!u.box.docked?.head);
    const title = headed && y < u!.box!.rect.y + 1;
    const grip = !!u && !hot && !!this.panes.get(u.id)?.gripAt?.(u.x, u.y);
    // Without a title the top row drags the pane, but its links and text get a press that does not travel.
    const soft = !!u?.box && !headed && !grip && !button && !edge && !edges && Math.floor(y) === u.box.content.y;
    const mine = u && !button && !hot && !edge && !edges && !title && !grip ? this.panes.get(u.id)?.onMouse : undefined;
    const arrows = edge ? edge.cursor : { '': '', n: 'ns', s: 'ns', w: 'ew', e: 'ew', nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw' }[edges];
    this.setCursor(button || (hot?.go && !edges) ? 'pointer' : arrows || (title || grip || soft ? 'grab' : ((mine && this.panes.get(u!.id)?.cursorAt?.(u!.x, u!.y)) ?? (u ? 'default' : inside(this.game, x, y) ? 'text' : 'default'))));
    const tip = button ? this.buttonTip(u!.id, button.what) : (hot?.tip ?? '');
    if (tip !== this.pressedTip) this.pressedTip = '';
    // (What a pane said of its own stays while the pointer is in it.)
    if (!mine || this.said !== u!.id) {
      const from = !button && hot?.tipAt !== undefined ? y - u!.y + hot.tipAt : y;
      this.setTip(win, x, from < 0 ? y : from, tip === this.pressedTip ? '' : tip);
      this.said = null;
    }
    this.chromeSoon();
    if (what !== 'down') return void mine?.call(this.panes.get(u!.id), 'move', u!.x, u!.y);
    if (u?.box?.dock === 'float' && !this.temps.has(u.id)) {
      const m = raisePane(this.settings.get().layout, u.id);
      if (m !== this.settings.get().layout) this.settings.update({ layout: m });
    }
    if (button) return this.press(u!.box!, button);
    if (edge) {
      this.drag = edge.drag;
      return;
    }
    if (!u) return;
    const move = (click?: () => void): void => {
      const { rect } = u.box!;
      this.drag = { kind: 'pane', id: u.id, dx: x - rect.x, dy: y - rect.y, from: rect, moved: false, x, y, ...(click ? { click } : {}) };
    };
    if (soft) {
      return move(() => {
        if (hot?.go) hot.go();
        else if (mine?.call(this.panes.get(u.id), 'down', u.x, u.y)) mine.call(this.panes.get(u.id), 'up', u.x, u.y);
      });
    }
    if (hot?.go && !edges) return hot.go();
    if (mine?.call(this.panes.get(u.id), 'down', u.x, u.y, shift)) {
      this.drag = { kind: 'own', id: u.id, win, dx: x - u.x, dy: y - u.y };
      this.setCursor(this.panes.get(u.id)?.cursorAt?.(u.x, u.y) ?? 'grabbing');
      return;
    }
    if (!u.box) return;
    if (edges) this.drag = { kind: 'edge', id: u.id, edges, x, y, from: u.box.rect };
    else if ((title || grip) && !this.isUp(u.box)) move();
  }

  /** The right button went down: a pane that can be turned has the drag from there (and says itself when it was a click); any other has a click. */
  right(win: string, x: number, y: number): void {
    const u = this.drag ? null : this.under(win, x, y);
    if (!u || (u.box && !inside(this.contentOf(u.box), x, y))) return;
    if (!this.panes.get(u.id)?.onTurn?.(u.x, u.y)) {
      this.panes.get(u.id)?.onMenu?.(u.x, u.y);
      return void this.dirty.add(u.id);
    }
    this.drag = { kind: 'own', id: u.id, win, dx: x - u.x, dy: y - u.y };
    this.setCursor('grabbing');
  }

  /** Buttons come and go with the pointer: only the chrome is made again. */
  private chromeSoon(): void {
    if (this.last && !this.layoutDirty) this.chrome();
  }

  wheel(win: string, x: number, y: number, dx: number, dy: number, shift = false): void {
    const u = this.under(win, x, y);
    if (u?.id === GUEST) return void (this.over!.onWheel(dy) && this.setTip(win, x, y, ''));
    // Sideways, or turned so by Shift, is a script's to know.
    if (u && isBuiltinPaneId(u.id)) {
      if (dy === 0) return;
      dx = 0;
    } else if (shift && dx === 0) [dx, dy] = [dy, 0];
    if (!u || !this.panes.get(u.id)?.onWheel?.(dx, dy, u.x, u.y)) return;
    this.dirty.add(u.id);
    // What the tooltip was about has moved away under the mouse.
    this.setTip(win, x, y, '');
  }

  private dragTo(x: number, y: number): void {
    const d = this.drag!;
    const { layout } = this.settings.get();
    switch (d.kind) {
      case 'own':
        return;
      case 'dock':
        this.preview = d.b.moved(layout, (d.b.axis === 'x' ? x : y) - d.at);
        break;
      case 'edge': {
        const rect = resizeRect(d.from, d.edges, x - d.x, y - d.y, this.least(d.id), this.cols, this.rows);
        this.dropAt = rect;
        if (!this.temps.has(d.id)) this.preview = setFloatRect(layout, d.id, rect);
        else this.moveTemp(d.id, rect, false);
        break;
      }
      case 'pane': {
        if (!d.moved && Math.hypot((x - d.x) * this.view.w, (y - d.y) * this.view.h) < DRAG_THRESHOLD) return;
        d.moved = true;
        this.setCursor('grabbing');
        const rect = { ...d.from, x: Math.round(x - d.dx), y: Math.round(y - d.dy) };
        if (this.temps.has(d.id)) this.moveTemp(d.id, rect, false);
        else {
          this.preview = this.dropped(d, x, y);
          const base = allocate({ layout: this.preview, panes: this.settings.get().panes, present: new Set(this.panes.keys()), cols: this.cols, rows: this.rows, barCells: this.bar.cells, bare: this.bare });
          this.dropAt = base.panes.find((b) => b.id === d.id)?.rect ?? null;
          this.preview = null;
        }
        break;
      }
    }
    this.relayout();
  }

  /** The smallest a floating pane can be. */
  private least(id: PaneId): { w: number; h: number } {
    return floatMin(id, this.temps.has(id) || paneSettingsOf(this.settings.get().panes, id).border);
  }

  private moveTemp(id: PaneId, rect: Rect, done: boolean): void {
    const t = this.temps.get(id)!;
    const r = clampFloat(rect, floatMin(id, true), this.cols, this.rows);
    if (t.group) {
      const g = this.groups.get(t.group.key)!;
      const i = this.members(t.group.key).findIndex(([k]) => k === id);
      g.origin = originFor(r, i, g.laid?.cols ?? g.cols, g.corner);
      g.tile = { w: r.w, h: r.h };
      this.dropAt = null;
      if (done && !this.still) saveTempPlace(groupKey(t.group.key), { ...g.origin, x: Math.max(0, g.origin.x), y: Math.max(0, g.origin.y), ...g.tile });
    } else {
      this.dropAt = t.rect = r;
      if (done && !this.still) saveTempPlace(id, r);
    }
    if (done) t.onPlace();
  }

  /** The layout after dropping `id` at a place, a floating one's corner at (left, top). */
  private dropped(d: Extract<Drag, { kind: 'pane' }>, x: number, y: number): LayoutModel {
    const { layout, panes } = this.settings.get();
    const { id, dx, dy } = d;
    return !this.last ? layout : dropPane(this.last, { layout, id, x, y, grab: { x: dx, y: dy }, float: this.shift, titled: !this.bare.has(id), cell: this.view, barCells: this.bar.cells, framed: paneSettingsOf(panes, id).border });
  }

  private drop(x: number, y: number): void {
    const d = this.drag!;
    if (d.kind === 'pane') {
      const rect = { ...d.from, x: Math.round(x - d.dx), y: Math.round(y - d.dy) };
      if (d.moved && this.temps.has(d.id)) this.moveTemp(d.id, rect, true);
      else if (d.moved) this.preview = this.dropped(d, x, y);
    } else if (d.kind === 'edge' && this.temps.has(d.id)) this.moveTemp(d.id, this.temps.get(d.id)!.group ? { ...resizeRect(d.from, d.edges, x - d.x, y - d.y, this.least(d.id), this.cols, this.rows) } : this.dropAt!, true);
    const next = this.preview;
    this.endDrag();
    if (d.kind === 'pane' && !d.moved) d.click?.();
    if (next && next !== this.settings.get().layout) this.settings.update({ layout: next });
  }

  private endDrag(): void {
    this.drag = null;
    this.preview = null;
    this.dropAt = null;
    this.setCursor('default');
    this.relayout();
  }

  // ---------------------------------------------------------------- fields

  /** What the player does in a text field. */
  field(pane: string, id: number, e: FieldEvent, seq: number, away = false): void {
    // The window takes our value only when it answers its latest word.
    this.fieldSeq = seq;
    if (pane === GUEST) {
      if (away) return this.over?.onAway(e.type === 'blur' ? e.text : '');
      if (e.type === 'cancel' || e.type === 'submit') this.focusGame();
      this.over?.onField(id, e);
      return void this.dirty.add(GUEST);
    }
    if (!this.has(pane)) return;
    if (away && this.panes.get(pane)!.onAway?.(id, e.type === 'blur' ? e.text : '')) return;
    if (e.type === 'cancel' || (e.type === 'submit' && !this.panes.get(pane)!.keepsFocus)) this.focusGame();
    this.panes.get(pane)!.onField?.(id, e);
    this.dirty.add(pane);
  }

  /** `pane` null: the guest's. */
  focusField(at: PaneId | null, id: number, select: boolean): void {
    const pane = at ?? GUEST;
    // Its place first: the window must know the field.
    this.dirty.add(pane);
    this.focus = () => this.out(['focus', pane, id, select]);
  }
}

function tempRect(g: Rect, w: number, h: number, at: TempPaneAt): Rect {
  const x = at.endsWith('left') ? g.x : at.endsWith('right') ? g.x + g.w - w : g.x + Math.floor((g.w - w) / 2);
  const y = at.startsWith('top') ? g.y : at.startsWith('bottom') ? g.y + g.h - h : g.y + Math.floor((g.h - h) / 2);
  return { x, y, w, h };
}
