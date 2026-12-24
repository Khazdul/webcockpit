// The panes' own settings, each in a popup beside its pane (src/chrome/
// popups/pane-settings.tsx): what the Gear among a pane's buttons opens.

import {
  AWAY_MODE_CHOICES, COMM_CHAT_WINDOW_CHOICES, CHARACTER_HEIGHT_CHOICES, CHARACTER_POLL_EVERY_CHOICES, CHARACTER_POLL_ON_ROWS, CHARACTER_STONE_ROWS, NPC_MODE_CHOICES,
  SPELL_STONES_CHOICES, SPELL_STONES_HELP, SPELL_STONES_LABEL, VITAL_COLOR_ROWS,
  TIMER_COLS_CHOICES, TIMER_GROUP_LAYOUT_CHOICES, TIMER_LAYOUT_CHOICES, TIMER_SIGNAL_CHOICES, TIMER_STYLE_CHOICES, TIMER_WARN_OPTIONS, colsLabel, patchTimerGroup, setTimers, warnAtOf,
  chatWindowOf, commChannelRows, setCharacter, setChatWindow, setCommChannel, setCommNpcs, setGroup, setVitalColor,
} from '../../../src/chrome/pane-options-model';
import type { PaneId } from '../../../src/layout/types';
import { autoColor } from '../../../src/panes/palette';
import { paneShade } from '../../../src/panes/shade';
import type { SettingsStore } from '../../../src/settings/store';
import { mix } from '../../../src/theme/color';
import { TIMER_GROUPS, TIMER_GROUP_LABELS } from '../../../src/timers/entry';
import type { CharacterPollEvery } from '../../../src/settings/types';
import type { Cockpit } from '../cockpit';
import type { MapFiles } from '../map-files';
import type { Bar } from './bar';
import { MAP_PAGES, mapperRows } from './mapper-rows';
import { COLOR_BUTTON, colorPicker } from './pickers';
import { type Option, Pen, Popup } from './popup';
import { type Rect, Svg } from './svg';
import type { Ui } from './ui';

export interface GearHost {
  store: SettingsStore;
  cockpit: Cockpit;
  files: MapFiles;
  look: {
    /** The character in the game. */
    name: string | null;
    /** Its look may be told to other players. */
    told: boolean;
    open(name: string): void;
  };
}
type Row = { help?: string; wrap?: boolean };

const segments = <T>(p: Pen, label: string, options: readonly Option<T>[], value: T, set: (v: T) => void, o: Row = {}): void =>
  p.line(label, p.segments(options), (x, m) => p.segmented(label, x, m, options, value, set), o);
const toggle = (p: Pen, label: string, on: boolean, set: (on: boolean) => void, o: Row = {}): void =>
  p.line(label, p.e(2), (x, m) => p.toggle(label, x, m, on, set), o);

function group(p: Pen, { store, cockpit }: GearHost): void {
  const s = store.get();
  const g = s.group;
  toggle(p, 'Show players', g.showPlayers, (showPlayers) => setGroup(store, { showPlayers }), { help: 'Allies, and players of other races in your group' });
  segments(p, 'NPC visibility', NPC_MODE_CHOICES, g.npcMode, (npcMode) => setGroup(store, { npcMode }));
  segments(p, 'Away members', AWAY_MODE_CHOICES, g.away, (away) => setGroup(store, { away }), { help: 'Players not in your room' });
  toggle(p, 'Fight card', g.fight, (fight) => setGroup(store, { fight }), { help: 'The tank against your opponent, on top while you fight' });
  toggle(p, 'Tokens', g.tokens, (tokens) => setGroup(store, { tokens }), { help: "Each member's look as a round picture; click one to change it" });
  p.sep();
  p.sub('Bar colours', 0.3);
  // Auto stands for the pane's own side, dark or light.
  const { light } = paneShade(s, 'group', cockpit.docked('group'));
  for (const r of VITAL_COLOR_ROWS) {
    p.line(r.label, p.e(COLOR_BUTTON), (x, m) => colorPicker(p, `vital-${r.key}`, x, m, g.colors[r.key], autoColor(r.key, light), (c) => setVitalColor(store, r.key, c)));
  }
}

function character(p: Pen, { store, look }: GearHost): void {
  const c = store.get().character;
  const wrap = true;
  const { name, told, open } = look;
  p.line('Look…', p.buttonWidth('Choose…'), (x, m) => p.button('look', x, m - p.e(0.845), 'Choose…', () => name && open(name), { off: name === null }), { wrap, help: name ? 'The picture of your character' : 'Once you are in the game' });
  toggle(p, 'Show my look to other MUME Cockpit players', c.shareLook, (shareLook) => setCharacter(store, { shareLook }), { wrap, help: told ? 'Race, sex and the look you chose' : 'This app sends nothing about your character' });
  segments(p, 'Height', CHARACTER_HEIGHT_CHOICES, c.height, (height) => setCharacter(store, { height }), { wrap, help: "Auto follows the pane's size" });
  toggle(p, 'Fetch Stats and Lore from the game', c.fetchInfo, (fetchInfo) => setCharacter(store, { fetchInfo }), { wrap, help: 'Also fetches your wimpy at login' });
  segments(p, 'Fetch every', CHARACTER_POLL_EVERY_CHOICES, String(c.pollEvery), (v) => setCharacter(store, { pollEvery: Number(v) as CharacterPollEvery }), { wrap, help: 'While the card shows' });
  p.sub('Fetch at once when', 0.3);
  for (const r of CHARACTER_POLL_ON_ROWS) toggle(p, r.label, c.pollOn[r.key], (on) => setCharacter(store, { pollOn: { ...c.pollOn, [r.key]: on } }), { wrap });
  p.sep();
  p.sub('Stones', 0.3);
  for (const r of CHARACTER_STONE_ROWS) toggle(p, r.label, c.stones[r.key], (on) => setCharacter(store, { stones: { ...c.stones, [r.key]: on } }), { wrap, ...(r.help ? { help: r.help } : {}) });
  segments(p, SPELL_STONES_LABEL, SPELL_STONES_CHOICES, c.stones.spells, (spells) => setCharacter(store, { stones: { ...c.stones, spells } }), { wrap, help: SPELL_STONES_HELP });
}

function comm(p: Pen, { store }: GearHost): void {
  const { e, sf, at } = p;
  const { comm: c } = store.get();
  const [x, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  p.sub('Public shows', 0);
  // The whole row turns a channel on and off.
  for (const r of commChannelRows(c.filters)) {
    p.row(r.name, () => setCommChannel(store, r.name, !r.on), (b) => {
      const d = e(0.69);
      p.s.box({ x, y: b.y + (b.h - d) / 2, w: d, h: d }, { r: 2, fill: [r.on ? r.color : sf.off] });
      p.text(x + 2 * d, b.y, b.h, r.label, r.on ? sf.fg : sf.faint);
      p.switch(right, b.y + b.h / 2, r.on);
    }, 1.92);
  }
  p.sep();
  const k = 0.846;
  const h = e(2.46);
  const f = p.text(at.x + e(1.077 * k), p.y, h, 'PUBLIC SHOWS ', sf.faint, { k, track: 0.06 });
  p.text(at.x + e(1.077 * k) + f, p.y, h, 'NPCs', sf.faint, { k, track: 0.06 });
  p.toggle('npcs', right, p.y + h / 2, c.npcs, (on) => setCommNpcs(store, on));
  p.y += h;
  p.sep();
  p.sub('Private chats', 0);
  p.y += e(0.38);
  p.text(x, p.y, e(1.23), 'Show chats active in the last', mix(sf.dim, sf.fg, 0.3), { max: right - x });
  p.y += e(1.23 + 0.46);
  p.segmented('window', right, p.y + e(1.69) / 2 + 1, COMM_CHAT_WINDOW_CHOICES, String(c.chatWindow), (v) => setChatWindow(store, chatWindowOf(v)), right - x);
  p.y += e(1.69) + 2 + e(0.31);
}

function timers(p: Pen, { store, cockpit }: GearHost): void {
  const { e, sf, at } = p;
  const s = store.get();
  const t = s.timers;
  const grid = t.layout === 'grid' || TIMER_GROUPS.some((g) => t.groups[g].layout === 'grid');
  p.sub('Look', 0.3);
  segments(p, 'Style', TIMER_STYLE_CHOICES, t.style, (style) => setTimers(store, { style }));
  segments(p, 'Layout', TIMER_LAYOUT_CHOICES, t.layout, (layout) => setTimers(store, { layout }), { help: 'Flow wraps by width; Grid lines up columns' });
  p.line('Grid columns', e(6.2), (x, m) => p.dropdown('Grid columns', x, m, TIMER_COLS_CHOICES.map((c) => ({ value: c, label: colsLabel(c) })), t.cols, (cols) => setTimers(store, { cols }), 6.2), { dim: !grid });
  toggle(p, 'Group headers', t.headers, (headers) => setTimers(store, { headers }));
  toggle(p, 'Time text', t.timeText, (timeText) => setTimers(store, { timeText }), { help: 'Off: bars and rings only' });
  p.sep();
  p.sub('Ending soon', 0.3);
  segments(p, 'Signal', TIMER_SIGNAL_CHOICES, t.signal, (signal) => setTimers(store, { signal }), { help: 'The timer keeps its colour' });
  segments(p, 'Warn at', TIMER_WARN_OPTIONS, String(t.warnAt), (v) => setTimers(store, { warnAt: warnAtOf(v) }));
  toggle(p, 'Soonest first', t.soonestFirst, (soonestFirst) => setTimers(store, { soonestFirst }));
  p.sep();
  // A column for each control, its heading over it.
  const [x, right, gap, k] = [at.x + e(1.077), at.x + at.w - e(1.077), e(0.77), 0.846];
  // (The layouts a little smaller, as the web's.)
  const small = new Pen(p.s, p.p, at, p.em * 0.92, sf, p.light);
  const wide = [e(2.9), e(COLOR_BUTTON), small.segments(TIMER_GROUP_LAYOUT_CHOICES)];
  const ends = wide.map((_, i) => right - wide.slice(i + 1).reduce((w, v) => w + v + gap, 0));
  const head = { k, track: 0.06 };
  p.text(x, p.y, e(1.23), 'GROUPS', sf.faint, head);
  ['SHOWN', 'COLOUR', 'LAYOUT'].forEach((h, i) => p.text(ends[i]! - wide[i]! / 2, p.y, e(1.23), h, sf.faint, { ...head, anchor: 'middle' }));
  p.y += e(1.23 + 0.31);
  const { light } = paneShade(s, 'timers', cockpit.docked('timers'));
  for (const g of TIMER_GROUPS) {
    const gs = t.groups[g];
    const m = p.y + e(1.846) / 2;
    p.text(x, p.y, e(1.846), TIMER_GROUP_LABELS[g], gs.enabled ? mix(sf.dim, sf.fg, 0.3) : sf.off, { max: ends[0]! - wide[0]! - gap - x });
    p.toggle(`${g}-on`, ends[0]! - (wide[0]! - e(2)) / 2, m, gs.enabled, (enabled) => patchTimerGroup(store, g, { enabled }));
    colorPicker(p, `${g}-colour`, ends[1]!, m, gs.color, autoColor(g, light), (color) => patchTimerGroup(store, g, { color }));
    small.segmented(`${g}-layout`, ends[2]!, m, TIMER_GROUP_LAYOUT_CHOICES, gs.layout, (layout) => patchTimerGroup(store, g, { layout }));
    p.controls.push(...small.controls.splice(0));
    p.hots.push(...small.hots.splice(0));
    p.y += e(1.846 + 0.31);
  }
}

interface Gear {
  title: string;
  wide: number;
  rows(p: Pen, h: GearHost): void;
}
const GEARS: Partial<Record<PaneId, Gear>> = {
  map: { title: 'Map', wide: 31, rows: (p, h) => mapperRows(p, h.store, h.cockpit, h.files) },
  comm: { title: 'Comm', wide: 21.5, rows: comm },
  group: { title: 'Group', wide: 25, rows: group },
  timers: { title: 'Spells', wide: 34, rows: timers },
  character: { title: 'Character', wide: 25, rows: character },
};
/** The panes with a Gear. */
export const GEAR_IDS: ReadonlySet<PaneId> = new Set(Object.keys(GEARS) as PaneId[]);

/** The bar has no part in a popup in a pane's own window. */
const NO_BAR: Pick<Bar, 'hots' | 'anchor'> = { hots: [], anchor: () => ({ left: 0, top: 0, right: 0 }) };

export class GearPopup extends Popup {
  readonly id = 'gear';
  protected override readonly headRule = false;
  protected override readonly title: string;
  protected readonly wide: number;
  private readonly gear: Gear;
  private readonly own: boolean;
  /** Without `bar` it is in the pane's own window. */
  constructor(ui: Ui, bar: Bar | null, readonly pane: PaneId, private readonly h: GearHost) {
    super(ui, bar ?? NO_BAR, h.store);
    this.own = !bar;
    this.gear = GEARS[pane]!;
    this.title = this.gear.title;
    this.wide = this.gear.wide;
  }
  /** Its pane is on the screen. */
  get stands(): boolean {
    return (this.own ? this.h.cockpit.ownGear(this.pane) : this.h.cockpit.gearPlace(this.pane)) !== null;
  }
  protected override get by(): Rect | null {
    return this.own ? this.h.cockpit.ownGear(this.pane) : null;
  }
  protected override beside() {
    if (this.own) return null;
    const at = this.h.cockpit.gearPlace(this.pane);
    const { padding } = this.store.get().appearance;
    const px = <R extends { x: number; y: number }>(r: R): R => ({ ...r, x: r.x + padding, y: r.y + padding });
    return at && { pane: px(at.pane), game: px(at.game), row: at.row };
  }
  protected body(p: Pen): void {
    p.y += p.e(0.615);
    this.gear.rows(p, this.h);
    p.y += p.e(0.46);
    if (this.pane === 'map') this.least = this.high(p);
  }
  /** As high as the highest of the map's pages, so that none moves it. */
  private high(p: Pen): number {
    const of = `${p.em}|${p.at.w}`;
    if (this.heights.of !== of) {
      const { store, cockpit, files } = this.h;
      const most = MAP_PAGES.map((only) => {
        const q = new Pen(new Svg(p.at), this, { ...p.at, y: 0 }, p.em, p.sf, p.light);
        mapperRows(q, store, cockpit, files, only);
        return q.y + p.e(0.615 + 0.46);
      });
      this.heights = { of, most: Math.max(...most) };
    }
    return this.heights.most;
  }
  private heights = { of: '', most: 0 };
}
