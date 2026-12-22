// "Look for <Name>" (src/looks/picker.tsx, mine.tsx): what a character looks
// like, chosen among the automatic drawing, the library and the player's own
// images. The numbers are picker.css'. The choice shows in the panes while
// it is made, and is kept by "Use this look".
//
// Otherwise than the web's: the grid and the shelf are one stop each for
// Tab, they scroll by whole rows, and the box keeps its height.

import { LOOK_IMAGES_MAX, LOOK_IMAGE_TARGET_BYTES } from '../../../shared/cloud/api';
import type { FullReason } from '../../../src/cloud/sync/types';
import { raceLine } from '../../../src/gmcp/race';
import type { GameState } from '../../../src/gmcp/state';
import { CROP_OUT, type CropState, ZOOM_MAX, cropPan, cropRect, cropStart, cropZoom, imageLabel } from '../../../src/looks/crop';
import { type LibFilter, RACE_CHIPS, filterLibrary, libraryCounts } from '../../../src/looks/filter';
import { FULL_WORDS, TOO_BIG_WORDS, UNDECODABLE_WORDS, blockedWords, refusedWords, removeWords } from '../../../src/looks/mine';
import type { PickerSubject } from '../../../src/looks/picker';
import { gameMember, gameSubject } from '../../../src/looks/picker-subject';
import { type Look, autoMember, autoSelf, resolveMember, resolveSelf } from '../../../src/looks/resolve';
import { SELF_COLOR, ringCss } from '../../../src/looks/ring';
import { AUTO, type LookRef, sameLook } from '../../../src/looks/types';
import type { SettingsStore } from '../../../src/settings/store';
import { type Face, type Looks, faceSig } from '../looks';
import { cutPicture, openPicture, pickPicture, shutPicture } from '../own-picture';
import { disc } from './group';
import { Dialog, type Drawn, PageParts, nothing } from './kit';
import { Field, LK, buttonRow } from './lantern';
import { completePath } from './profiles-page';
import { type BoxStyle, type Font, type Rect, Svg, baseline, display, fit, mono, width, wrap } from './svg';
import type { Hot, Page, Ui, View } from './ui';

/** picker.css `.wc-looks-vars` */
const C = { ink: '#e6e2d8', inkDim: '#a29d91', dim: '#8f8c84', faint: '#55534e', lamp: '#e9cf9f', hot: '#fbe7c2', msg: '#f0a58f' } as const;
const lamp = (a: number): string => `rgba(233,207,159,${a})`;
const SUB: Font = { ...mono(10, true), track: 0.1 };
const [TAB, SMALL, NOTE, CHIP, CHIP_N, TINY] = [mono(13, true), mono(12, true), mono(12), mono(11.5, true), mono(11.5), mono(10)];
const [CELL, GAP, VIEW, PREV] = [108, 6, 240, 172];
/** What the library's tab has besides its grid's rows and the chips: the search, the hint. */
const LIB_REST = 10 + 32 + 10 + 10 + 17;
const CHIP_ROW = 24 + 5;
type Chip = { id: string; label: string; n: number; on: boolean; x: number; y: number; w: number };

type Tab = 'auto' | 'lib' | 'mine';
const TABS: readonly { id: Tab; label: string }[] = [{ id: 'auto', label: 'Automatic' }, { id: 'lib', label: 'Library' }, { id: 'mine', label: 'My images' }];

export interface LookPickerHost {
  game: GameState;
  looks: Looks;
  store: SettingsStore;
  /** Goes to the page that logs in; false: a game is being played. */
  login(): boolean;
}
interface Cropping {
  label: string;
  st: CropState;
  /** The file's size, bytes; null: being worked out, -1: too big. */
  size: number | null;
  busy: boolean;
  msg: string | null;
}

const put = (s: Svg, x: number, y: number, h: number, text: string, f: Font, color: string, anchor: 'start' | 'middle' | 'end' = 'start'): void => void s.text(x, baseline(f, y, h), text, f, { color, anchor });
/** Lines of text; gives where they end. */
const para = (s: Svg, x: number, y: number, w: number, text: string, f: Font, color: string, line = Math.round(f.size * 1.4)): number => {
  for (const l of wrap(f, text, w)) put(s, x, y, line, l, f, color), (y += line);
  return y;
};
/** A picture's name in two lines, broken at spaces and after hyphens. */
export function labelLines(text: string, w: number): string[] {
  const lines = [''];
  for (const part of text.match(/[^\s-]+-?|-/g) ?? []) {
    const line = lines.at(-1)!;
    const next = line && !line.endsWith('-') ? `${line} ${part}` : line + part;
    if (line && width(TINY, next) > w) lines.push(part);
    else lines[lines.length - 1] = next;
  }
  return lines.length > 2 ? [fit(TINY, lines[0]!, w), fit(TINY, lines.slice(1).join(' ').replace(/- /g, '-'), w)] : lines.map((l) => fit(TINY, l, w));
}
const outline = (s: Svg, r: Rect, radius: number, d: number): void => void s.raw(`<rect x="${r.x - d}" y="${r.y - d}" width="${r.w + 2 * d}" height="${r.h + 2 * d}" rx="${radius + d}" fill="none" stroke="${C.lamp}" stroke-width="2"/>`);
const rim = (color: string, more: BoxStyle['shadow'] = []): BoxStyle['shadow'] => [{ spread: 1, color, inset: true }, ...more];
const square = (s: Svg, b: Rect, { art }: Face): void => {
  if (art && 'svg' in art) s.raw(`<g transform="translate(${b.x} ${b.y}) scale(${b.w / 200})">${art.svg}</g>`);
  else if (art) s.raw(`<image x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" preserveAspectRatio="xMidYMid slice" href="${art.image}"/>`);
};

/** What others get, in words (picker.tsx `shareNote`). */
export function shareNote(o: { told: boolean; on: boolean; sel: LookRef; label(id: string): string; refused: boolean; blocked: 'image' | 'owner' | null }): string {
  if (!o.told) return 'This app sends nothing about your character: others see what your web client has told.';
  if (!o.on) return 'Off: nothing about your character is sent. Others see the neutral figure.';
  if (o.refused) return 'Shared from another device or account: what others see is set there.';
  if (o.sel.src === 'own') return o.blocked ? blockedWords(o.blocked) : 'Others see this image as your token.';
  if (o.sel.src === 'lib') return `Others see the library token ${o.label(o.sel.id)}.`;
  return 'Others see the automatic drawing for your race and sex.';
}
/** Where a member's automatic look comes from (picker.tsx `sourceLine`). */
export function sourceLine(l: Look, label: (id: string) => string): string {
  if (l.from === 'shared') return l.kind === 'lib' ? `Shared by the player: the library token ${label(l.id)}` : 'Shared by the player';
  if (l.from === 'auto') return "Automatic from the player's race and sex";
  if (l.from === 'matched') return l.kind === 'lib' ? `Matched by name: the library token ${label(l.id)}` : 'Matched by name';
  if (l.from === 'icon') return 'No picture matches the name: the marker icon';
  return 'The player does not share a look: the neutral figure';
}

export class LookPicker implements Page {
  readonly overlay = true;
  private readonly base: LookRef;
  private sel: LookRef;
  private tab: Tab;
  private filter: LibFilter = { race: 'all', sex: null, kind: null, q: '' };
  private readonly search = new Field('search', false, 60);
  private list: ReturnType<typeof filterLibrary>;
  /** The place in the grid and the shelf, and their first rows shown. */
  private at = 0;
  private from = 0;
  private slot = 0;
  private slotFrom = 0;
  private grid = { cols: 6, rows: 3 };
  private shelf = { cols: 7, rows: 3 };
  private focus = 'tabs';
  /** The focus shows once a key was used. */
  private keyed = false;
  private note: string | null = null;
  private confirm: string | null = null;
  private crop: Cropping | null = null;
  private refused: ReadonlyMap<string, FullReason> = new Map();
  private sizing: ReturnType<typeof setTimeout> | undefined;
  private done = false;
  /** A dialog of its own is over it. */
  private asking = false;
  private readonly parts = new PageParts();
  private readonly pictures = new Map<string, string>();
  private readonly counts: ReturnType<typeof libraryCounts>;

  constructor(private readonly ui: Ui, private readonly h: LookPickerHost, private readonly who: { name: string; self: boolean; subject?: PickerSubject }) {
    const { store, library } = h.looks;
    this.base = this.sel = store.stored(who.name) ?? AUTO;
    this.tab = this.sel.src === 'lib' ? 'lib' : this.sel.src === 'own' ? 'mine' : 'auto';
    this.counts = libraryCounts(library.tokens);
    this.list = filterLibrary(library.tokens, this.filter);
    this.show();
  }

  // ------------------------------------------------------------- the choice

  /** The tab with the chosen picture in sight, and the keys at it. */
  private show(): void {
    const { sel } = this;
    const id = sel.src === 'auto' ? '' : sel.id;
    this.at = Math.max(0, this.list.findIndex((t) => t.id === id));
    this.slot = Math.max(0, this.images.findIndex((i) => i.id === id));
    this.from = this.slotFrom = 0;
    this.focus = this.tab === 'auto' ? 'auto' : this.tab === 'lib' ? 'grid' : this.h.looks.store.images?.enabled ? 'shelf' : 'login';
    this.readRefused();
  }
  private choose(sel: LookRef): void {
    this.sel = sel;
    this.confirm = null;
    this.h.looks.store.preview(this.who.name, sameLook(sel, this.base) ? null : sel);
  }
  private finish(keep: boolean): void {
    if (this.done) return;
    this.done = true;
    const { store } = this.h.looks;
    if (keep && !sameLook(this.sel, this.base)) store.choose(this.who.name, this.sel, this.who.self);
    else store.preview(this.who.name, null);
    this.shut();
    this.ui.pop(this);
  }
  /** Gone without a choice (the game view was left): the look is what it was. */
  hidden(): void {
    if (this.asking || this.done) return;
    this.done = true;
    this.h.looks.store.preview(this.who.name, null);
    this.shut();
  }
  shown(): void {
    this.asking = false;
  }
  close(): void {
    this.finish(false);
  }
  outside(): void {}
  private get images(): ReturnType<NonNullable<Looks['store']['images']>['list']> {
    return this.h.looks.store.images?.list() ?? [];
  }
  /** The images the account would not take. (Where none is written, that is no refusal.) */
  private readRefused(): void {
    if (this.h.looks.told) void this.h.looks.store.images?.refused().then((r) => ((this.refused = r), this.ui.changed()));
  }

  /** What the panes show for the selection, and without one. */
  private look(): { shown: Look; auto: Look; text: string; name: string; ring: string; vitals: { hp: number; mana: number | null; mv: number } } {
    const { h, who, sel } = this;
    const { store, library } = h.looks;
    const ownImages = store.ownIds();
    const label = (id: string): string => library.byId.get(id)?.label ?? id;
    if (who.self) {
      const v = who.subject ?? gameSubject(h.game)();
      const i = { race: v.race ?? null, subrace: v.subrace ?? null, sex: v.sex ?? ('male' as const), library, ownImages };
      const auto = autoSelf(i);
      const text = auto.kind === 'drawn' && auto.portrait === 'neutral' ? 'Your race is not known yet. It follows your race and sex once the game has said them.' : `Follows your race and sex (${raceLine(i.race, i.subrace) ?? 'unknown'}, ${i.sex})`;
      return { shown: resolveSelf({ ...i, choice: sel }), auto, text, name: v.name ?? who.name, ring: ringCss(SELF_COLOR), vitals: v.vitals ?? { hp: 1, mana: 1, mv: 1 } };
    }
    const m = gameMember(h.game, who.name);
    const dir = m?.npc ? null : store.dirFor(who.name);
    const i = { name: m?.name ?? who.name, npc: m?.npc === true, library, ownImages, dir, noShared: true };
    const auto = autoMember(i);
    return { shown: resolveMember({ ...i, choice: sel }), auto, text: dir?.image ? 'Shared by the player: an image of their own, shown as their token' : sourceLine(auto, label), name: who.name, ring: ringCss(0x8fb7ff), vitals: { hp: 1, mana: 1, mv: 1 } };
  }

  // -------------------------------------------------------------- own images

  private async add(): Promise<void> {
    if (this.images.length >= LOOK_IMAGES_MAX) return void (this.note = FULL_WORDS(LOOK_IMAGES_MAX));
    this.note = null;
    const path = await pickPicture();
    if (path === undefined) return this.askPath();
    if (path) await this.open(path);
  }
  /** A desktop without a file dialog. */
  private askPath(): void {
    if (this.done) return;
    this.asking = true;
    const go = async (): Promise<void> => {
      const why = await this.open(box.field!.text.trim());
      if (why) box.fail(why);
      else box.done();
    };
    const box = new Dialog(this.ui, {
      title: 'Add image', question: 'Which file is the picture in?', note: 'PNG, JPEG, WebP, GIF or BMP.',
      field: { value: '~/', hint: 'Tab completes the path.', max: 400, mono: true, tab: (t) => completePath(t, (d) => host.userList(d)) },
      buttons: [{ id: 'cancel', label: 'Cancel', press: () => box.done() }, { id: 'ok', label: 'Open', primary: true, enter: true, press: () => void go() }],
      cancel: () => box.done(),
    });
    this.ui.push(box);
  }
  /** null when the crop is open, else why not. */
  private async open(path: string): Promise<string | null> {
    const got = await openPicture(path);
    if (this.done) return shutPicture(), null;
    this.note = got ? null : UNDECODABLE_WORDS;
    if (got) {
      this.crop = { label: imageLabel(path.split('/').pop()!), st: cropStart(got.w, got.h, VIEW), size: null, busy: false, msg: null };
      this.focus = 'crop';
      this.size();
    }
    this.ui.changed();
    return this.note;
  }
  private shut(): void {
    clearTimeout(this.sizing);
    if (this.crop) shutPicture();
    this.crop = null;
  }
  private move(st: CropState): void {
    this.crop = { ...this.crop!, st, size: null };
    this.size();
  }
  /** The file's size at this crop, a moment after the last change. */
  private size(): void {
    clearTimeout(this.sizing);
    this.sizing = setTimeout(() => {
      const st = this.crop?.st;
      if (!st) return;
      void cutPicture(null, st, CROP_OUT, LOOK_IMAGE_TARGET_BYTES).then((b) => {
        if (this.crop?.st !== st) return;
        this.crop.size = typeof b === 'string' ? -1 : b.length;
        this.ui.changed();
      });
    }, 350);
  }
  private async save(): Promise<void> {
    const c = this.crop!;
    if (c.busy) return;
    [c.busy, c.msg] = [true, null];
    const b = await cutPicture(null, c.st, CROP_OUT, LOOK_IMAGE_TARGET_BYTES);
    if (this.done || !this.crop) return;
    try {
      if (typeof b === 'string') throw new Error(b === 'big' ? TOO_BIG_WORDS : 'This picture could not be saved.');
      const { id } = await this.h.looks.store.images!.add(b, c.label);
      this.shut();
      this.choose({ src: 'own', id });
      this.show();
    } catch (e) {
      this.crop = { ...this.crop!, busy: false, msg: e instanceof Error ? e.message : String(e) };
    }
    this.ui.changed();
  }

  // ----------------------------------------------------------- what is pressed

  private act(id: string): void {
    const { sel, filter: f } = this;
    const { store } = this.h.looks;
    const refilter = (n: Partial<LibFilter>): void => {
      this.filter = { ...f, ...n };
      this.list = filterLibrary(this.h.looks.library.tokens, this.filter);
      this.at = this.from = 0;
    };
    const [what, arg = ''] = id.split(/:(.*)/) as [string, string?];
    if (what === 'tab') return (this.shut(), (this.tab = arg as Tab), this.show(), void (this.focus = 'tabs'));
    if (what === 'race') return refilter({ race: arg as LibFilter['race'], kind: null });
    if (what === 'sex') return refilter({ sex: f.sex === arg ? null : (arg as 'male' | 'female'), kind: null });
    if (what === 'kind') return refilter({ kind: f.kind === arg ? null : (arg as 'mount' | 'mob'), sex: null });
    if (what === 'q') return refilter({ q: this.search.text });
    if (what === 'auto') return this.choose(AUTO);
    if (what === 'grid') {
      const t = this.list[this.at];
      return t && this.choose({ src: 'lib', id: t.id });
    }
    if (what === 'shelf') {
      const i = this.images[this.slot];
      this.note = null;
      return i ? this.choose({ src: 'own', id: i.id }) : void this.add().finally(() => this.ui.changed());
    }
    if (what === 'login') return void (this.h.login() || (this.note = 'Leave the game first, then log in from the start page.'));
    if (what === 'remove' && sel.src === 'own') return void ([this.confirm, this.note, this.focus] = [sel.id, null, 'keep']);
    if (what === 'keep') return void ([this.confirm, this.focus] = [null, 'shelf']);
    if (what === 'remove-yes') {
      const gone = this.confirm!;
      this.choose(AUTO);
      this.focus = 'shelf';
      return void store.removeImage(gone).then(() => this.ui.changed());
    }
    if (what === 'crop-back') return (this.shut(), void (this.focus = 'shelf'));
    if (what === 'crop-save') return void this.save();
    if (what === 'share') {
      const { character } = this.h.store.get();
      return this.h.store.update({ character: { shareLook: !character.shareLook } });
    }
    if (what === 'reset') return (this.act('tab:auto'), this.choose(AUTO));
    if (what === 'cancel') return this.finish(false);
    if (what === 'use') return this.finish(true);
  }

  /** What the keys go through, in order. */
  private stops(): string[] {
    const mine = (): string[] => {
      if (!this.h.looks.store.images?.enabled) return ['login'];
      if (this.crop) return ['crop', 'zoom', 'crop-back', 'crop-save'];
      return ['shelf', ...(this.confirm ? ['remove-yes', 'keep'] : this.chosen ? ['remove'] : [])];
    };
    const lib = (): string[] => [...RACE_CHIPS.map((r) => `race:${r.id}`), 'sex:male', 'sex:female', 'kind:mount', 'kind:mob', 'search', ...(this.list.length ? ['grid'] : [])];
    return ['tabs', ...(this.tab === 'auto' ? ['auto'] : this.tab === 'lib' ? lib() : mine()), ...(this.who.self ? ['share'] : ['reset']), 'cancel', 'use'];
  }
  private get chosen(): { id: string; label: string } | null {
    return this.sel.src === 'own' ? (this.h.looks.store.images?.get(this.sel.id) ?? null) : null;
  }

  key(name: string, text: string): void {
    this.ui.changed();
    this.keyed = true;
    const stops = this.stops();
    if (!stops.includes(this.focus)) this.focus = 'tabs';
    const { focus, crop } = this;
    const step = (by: number): void => void (this.focus = stops[(stops.indexOf(focus) + by + stops.length) % stops.length]!);
    if (name === 'Escape') return crop ? this.act('crop-back') : this.finish(false);
    if (name === 'Tab') return step(1);
    if (name === 'Shift+Tab') return step(-1);
    const enter = name === 'Enter' || name === 'NumpadEnter';
    if (focus === 'search') {
      if (name === 'ArrowDown' || enter) return void (this.list.length && (this.focus = 'grid'));
      const was = this.search.text;
      this.search.key(name, text);
      return was === this.search.text ? undefined : this.act('q');
    }
    const plain = name.replace('Shift+', '');
    const dx = plain === 'ArrowLeft' ? -1 : plain === 'ArrowRight' ? 1 : 0;
    const dy = plain === 'ArrowUp' ? -1 : plain === 'ArrowDown' ? 1 : 0;
    if (crop && (focus === 'crop' || focus === 'zoom')) {
      const zoom = text === '+' || text === '=' ? 1 : text === '-' || text === '_' ? -1 : focus === 'zoom' ? dx || -dy : 0;
      const by = name.startsWith('Shift+') ? 32 : 8;
      if (zoom) return this.move(cropZoom(crop.st, crop.st.zoom * 1.1 ** zoom));
      if (dx || dy) return this.move(cropPan(crop.st, dx * by, dy * by));
      return;
    }
    if (focus === 'tabs' && dx) return this.act(`tab:${TABS[(TABS.findIndex((t) => t.id === this.tab) + dx + TABS.length) % TABS.length]!.id}`);
    if (focus === 'grid' || focus === 'shelf') {
      const grid = focus === 'grid';
      const [n, at, g] = grid ? [this.list.length, this.at, this.grid] : [this.images.length + 1, this.slot, this.shelf];
      const page = { PageUp: -g.cols * g.rows, PageDown: g.cols * g.rows, Home: -n, End: n }[plain] ?? 0;
      const to = page ? Math.max(0, Math.min(n - 1, at + page)) : at + dx + dy * g.cols;
      if (dx || dy || page) {
        if (to >= 0 && to < n) grid ? (this.at = to) : (this.slot = to);
        return this.follow();
      }
      const it = grid ? this.list[at] : this.images[at];
      if (enter && it && this.sel.src !== 'auto' && this.sel.id === it.id) return this.finish(true);
    } else if (dx) return step(dx);
    if (enter || name === 'Space') this.act(focus);
  }
  /** What the keys are at comes into sight. */
  private follow(): void {
    const near = (from: number, at: number, g: { cols: number; rows: number }): number => Math.max(Math.floor(at / g.cols) - g.rows + 1, Math.min(from, Math.floor(at / g.cols)));
    this.from = near(this.from, this.at, this.grid);
    this.slotFrom = near(this.slotFrom, this.slot, this.shelf);
  }

  // ----------------------------------------------------------------- drawing

  private on = (id: string): boolean => this.keyed && this.focus === id;
  private readonly press = (id: string, focus = id, first: () => void = () => {}) => (): void => {
    this.keyed = false;
    this.focus = focus;
    first();
    this.act(id);
    this.ui.changed();
  };
  /** A picture in a sheet of its own, drawn from its own corner: it is not painted again where it only moves. */
  private picture(d: Drawn, id: string, key: string, r: Rect, make: (s: Svg) => void): void {
    let svg = this.pictures.get(key);
    if (!svg) {
      const s = new Svg({ x: 0, y: 0, w: r.w, h: r.h });
      make(s);
      if (this.pictures.size > 400) this.pictures.clear();
      this.pictures.set(key, (svg = s.toString()));
    }
    d.sheets.push({ id: `look-${id}`, z: 23, rect: r, svg });
  }

  draw(v: View): Drawn {
    const d = nothing();
    const { parts, ui, h, who } = this;
    const { store, library, told } = h.looks;
    const q = this.look();
    const w = Math.min(780, v.w - 32);
    const inner = w - 14 - 32;
    const prev = inner >= 560;
    const main = inner - (prev ? PREV + 16 : 0);
    const share = who.self ? shareNote({ told, on: h.store.get().character.shareLook, sel: this.sel, label: (id) => library.byId.get(id)?.label ?? id, refused: store.shareRefused(q.name), blocked: this.sel.src === 'own' ? store.shareBlocked(q.name, this.sel.id) : null }) : null;
    const stays = told ? null : 'Your choice is kept in this app only: it is not sent to your account or to other players.';
    const shareLines = share ? wrap(NOTE, share, inner - 48).length : 0;
    const stayLines = stays ? wrap(NOTE, stays, inner).length : 0;
    const under = (share ? 12 + 12 + 18 + shareLines * 17 : 0) + (stays ? 12 + stayLines * 17 : 0);
    const lib = this.chips(main).h + LIB_REST;
    const rest = 8 + 30 + 35 + 10 + lib + under + 18 + 34 + 12 + 8;
    const rows = Math.max(1, Math.min(3, Math.floor((v.h - 24 - rest + GAP) / (CELL + GAP))));
    const pane = lib + rows * (CELL + GAP) - GAP;
    const b = { x: Math.round((v.w - w) / 2), y: 0, w, h: rest + pane - lib };
    b.y = Math.round(Math.max(4, (v.h - b.h) / 2));
    d.sheets.push({ id: 'look-veil', z: 20, rect: { x: 0, y: 0, w: v.w, h: v.h }, res: 1 / 8, svg: new Svg({ x: 0, y: 0, w: v.w, h: v.h }).box({ x: 0, y: 0, w: v.w, h: v.h }, { fill: ['rgba(6,4,3,.55)'] }).toString() });
    parts.box(d, 'look-box', 21, b, `Look for ${q.name}`, v, 'rgba(16,12,10,.94)');
    const x = b.x + 7 + 16;
    const y = b.y + 8 + 30;
    const body = 35 + 10 + pane;
    if (prev) this.preview(d, { x, y, w: PREV, h: body }, q);
    const at = { x: x + inner - main, y: y + 45, w: main, h: pane };

    parts.put(d, ui, 'look-tabs', 22, { x: at.x - 4, y: y - 4, w: main + 8, h: 43 }, [this.tab, this.on('tabs')], (s, hots) => {
      const ws = TABS.map((t) => width(TAB, t.label) + 26);
      const all = { x: at.x, y, w: ws.reduce((a, c) => a + c, 0) + 6 + 6, h: 35 };
      s.box(all, { r: 8, fill: ['#0b0a08'], shadow: rim(lamp(0.18)) });
      let tx = all.x + 3;
      TABS.forEach((t, i) => {
        const r = { x: tx, y: y + 3, w: ws[i]!, h: 29 };
        const id = `tab:${t.id}`;
        const on = this.tab === t.id;
        if (on) s.box(r, { r: 6, fill: ['#1d1a14'], border: lamp(0.7) });
        if (on && this.on('tabs')) outline(s, r, 6, 1);
        put(s, r.x + r.w / 2, r.y, r.h, t.label, TAB, on ? C.hot : ui.hot === id ? C.ink : C.dim, 'middle');
        hots.push({ id, rect: r, press: this.press(id, 'tabs') });
        tx += r.w + 3;
      });
    });
    if (this.tab === 'auto') this.drawAuto(d, at, q);
    else if (this.tab === 'lib') this.drawLibrary(d, at, rows, q.ring);
    else if (!store.images?.enabled) this.drawLogin(d, at);
    else if (this.crop) this.drawCrop(d, at, this.crop);
    else this.drawShelf(d, at, q.name);

    const foot = { x: x - 4, y: y + body, w: inner + 8, h: b.y + b.h - 8 - y - body };
    const focus = this.keyed ? this.focus : '';
    parts.put(d, ui, 'look-foot', 22, foot, [share, stays, h.store.get().character.shareLook, focus], (s, hots) => {
      let fy = foot.y + 12;
      if (share) {
        s.box({ x, y: fy, w: inner, h: 1 }, { fill: [lamp(0.16)] });
        fy += 12;
        const on = h.store.get().character.shareLook;
        const r = { x, y: fy + 1, w: 38, h: 20 };
        s.box(r, { r: 10, fill: [on ? '#4d4230' : '#0b0a08'], shadow: rim('#5a5140') });
        s.box({ x: r.x + (on ? 21 : 3), y: r.y + 3, w: 14, h: 14 }, { r: 7, fill: [{ rx: 11, ry: 11, cx: 4.9, cy: 4.2, stops: on ? [[0, '#fff3d6'], [1, '#c9ab73']] : [[0, '#8a7f6c'], [1, '#4a4438']] }] });
        if (this.on('share')) outline(s, r, 10, 2);
        put(s, x + 48, fy, 18, 'Show my look to other MUME Cockpit players', TAB, C.ink);
        hots.push({ id: 'share', rect: { x, y: fy, w: Math.min(inner, 48 + width(TAB, 'Show my look to other MUME Cockpit players')), h: 22 }, press: this.press('share') });
        fy = para(s, x + 48, fy + 18, inner - 48, share, NOTE, C.dim, 17) + (stays ? 12 : 0);
      }
      if (stays) para(s, x, fy, inner, stays, NOTE, LK.soon, 17);
      const btn = (id: string, label: string, primary = false) => ({ id, label, primary, selected: this.on(id), press: this.press(id) });
      buttonRow(s, hots, x + inner / 2, foot.y + foot.h - 12 - 34, [...(who.self ? [] : [btn('reset', 'Reset to automatic')]), btn('cancel', 'Cancel'), btn('use', 'Use this look', true)], ui.hot);
    });
    return d;
  }

  private preview(d: Drawn, r: Rect, q: ReturnType<LookPicker['look']>): void {
    const { looks, store } = this.h;
    const big = looks.face(q.shown, q.auto, 'p', 'large');
    const small = looks.face(q.shown, q.auto, 't');
    const { tileset } = store.get().mapper;
    const { hp, mana, mv } = q.vitals;
    const pct = [hp, mana, mv].map((n) => (n === null ? null : Math.round(n * 100)));
    this.parts.put(d, this.ui, 'look-prev', 22, r, [faceSig(big), faceSig(small), q.name, q.ring, tileset, pct], (s) => {
      let y = r.y;
      const sub = (text: string): void => (put(s, r.x, y, 12, text.toUpperCase(), SUB, C.dim), void (y += 22));
      sub('Portrait');
      const f = { x: r.x + 11, y, w: 150, h: 150 };
      s.box(f, { r: 13, fill: [{ deg: 160, stops: [[0, '#62666e'], [0.42, '#2c2f35'], [1, '#17191c']] }], shadow: [{ spread: 1, color: '#000' }, { y: 1, color: 'rgba(255,255,255,.2)', inset: true }, { y: 2, blur: 6, color: 'rgba(0,0,0,.6)' }] });
      const i = { x: f.x + 3, y: f.y + 3, w: 144, h: 144 };
      const lib = big.look.kind === 'lib';
      const far = 144 * Math.hypot(0.5, lib ? 0.62 : 0.6);
      s.box(i, { r: 11, fill: [{ rx: far, ry: far, cx: 72, cy: 144 * (lib ? 0.38 : 0.4), stops: lib ? [[0, '#6f685b'], [0.78, '#2a2620']] : [[0, '#473f2f'], [0.72, '#14110c']] }], shadow: [{ spread: 1, color: '#000' }] });
      s.clip(i, () => square(s, i, big), 11);
      s.box(i, { r: 11, shadow: [{ blur: 14, color: 'rgba(0,0,0,.85)', inset: true }] });
      const pf = display(12, 0.14);
      const plate = fit(pf, q.name, 118);
      const pw = width(pf, plate) + 16;
      s.box({ x: f.x + 75 - pw / 2, y: f.y + 6, w: pw, h: 19 }, { r: 4, fill: ['rgba(10,12,16,.62)'], shadow: [{ spread: 1, color: lamp(0.25) }] });
      s.text(f.x + 75, baseline(pf, f.y + 8, 15), plate, pf, { color: C.hot, anchor: 'middle', shadow: [{ blur: 5, color: lamp(0.6) }] });
      y += 160;
      // (In a low window the last ones go.)
      if (y + 154 > r.y + r.h) return;
      sub('Token on the map');
      const m = { x: r.x + 20, y, w: 132, h: 132 };
      const ground = tileset.startsWith('shimrod') ? 'shimrod-summer' : tileset;
      s.box(m, { r: 4, fill: ['#2e3436'], shadow: [{ spread: 1, color: '#000' }] });
      s.clip(m, () => s.raw(`<image x="${m.x - 33}" y="${m.y - 33}" width="198" height="198" image-rendering="optimizeSpeed" href="map/tilesets/previews/${ground}.png"/>`), 4);
      disc(s, { x: m.x + 48.5, y: m.y + 48.5, w: 35, h: 35 }, q.ring, small, 2);
      y += 142;
      if (y + 56 > r.y + r.h) return;
      sub('In the Group pane');
      s.box({ x: r.x, y, w: r.w, h: 34 }, { r: 3, fill: ['#12161f'], shadow: [{ spread: 1, color: '#262a32', inset: true }] });
      disc(s, { x: r.x + 5, y: y + 4, w: 26, h: 26 }, q.ring, small, 2);
      put(s, r.x + 38, y + 6, 12, fit(SMALL, q.name, r.w - 46), SMALL, C.ink);
      const bars = ([[pct[0], '#2fa84f'], [pct[1], '#3d7eff'], [pct[2], '#c08a3e']] as const).filter((c) => c[0] !== null);
      const bw = (r.w - 44 - 3 * (bars.length - 1)) / bars.length;
      bars.forEach(([n, color], k) => {
        const at = { x: r.x + 38 + k * (bw + 3), y: y + 22, w: bw, h: 5 };
        s.box(at, { r: 1, fill: ['rgba(255,255,255,.1)'] });
        if (n) s.box({ ...at, w: (bw * n) / 100 }, { r: 1, fill: [color] });
      });
    });
  }

  private drawAuto(d: Drawn, r: Rect, q: ReturnType<LookPicker['look']>): void {
    const { auto } = q;
    const label = auto.kind === 'lib' ? (this.h.looks.library.byId.get(auto.id)?.label ?? auto.id) : auto.kind === 'drawn' ? (auto.portrait === 'neutral' ? 'Neutral figure' : 'Engraved drawing') : 'The marker icon';
    const face = this.h.looks.face(auto, auto, 'p', 'large');
    const on = this.sel.src === 'auto';
    this.parts.put(d, this.ui, 'look-auto', 22, { x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 4 }, [faceSig(face), label, q.text, on, this.on('auto')], (s, hots) => {
      const c = { ...r, h: 116 };
      s.box(c, { r: 8, fill: [lamp(on ? 0.09 : 0.05)], shadow: on ? [{ spread: 1.5, color: C.lamp, inset: true }] : rim(lamp(0.16)) });
      if (this.on('auto')) outline(s, c, 8, 2);
      const i = { x: c.x + 16, y: c.y + 16, w: 84, h: 84 };
      const far = 84 * Math.hypot(0.5, 0.6);
      s.box(i, { r: 9, fill: [{ rx: far, ry: far, cx: 42, cy: 34, stops: face.look.kind === 'lib' ? [[0, '#6f685b'], [0.78, '#2a2620']] : [[0, '#3a2222'], [0.72, '#120c0c']] }], shadow: [{ spread: 1, color: '#000' }, { spread: 3, color: '#3a3d44' }, { spread: 4, color: '#000' }] });
      s.clip(i, () => square(s, i, face), 9);
      const tx = i.x + 84 + 16;
      const tw = c.x + c.w - 12 - tx;
      const top = c.y + (c.h - 18 - wrap(NOTE, q.text, tw).length * 17) / 2;
      put(s, tx, top, 18, fit(TAB, label, tw), TAB, C.ink);
      para(s, tx, top + 18, tw, q.text, NOTE, C.dim);
      hots.push({ id: 'auto', rect: c, press: this.press('auto') });
      if (!this.who.self) para(s, r.x, c.y + c.h + 10, r.w, 'What you get without choosing anything. Pick from Library or My images to set your own look for this name. It is only shown to you.', NOTE, C.dim);
    });
  }

  /** The chips in rows at most `w` wide, the peoples' and the rest's. */
  private chips(w: number): { all: Chip[]; h: number } {
    const { filter: f, counts } = this;
    const all: Chip[] = [];
    let [x, y] = [0, 0];
    const add = (id: string, label: string, n: number, on: boolean): void => {
      const cw = id ? 16 + width(CHIP, label) + 5 + width(CHIP_N, String(n)) : 1;
      if (x > 0 && x + cw > w) [x, y] = [0, y + CHIP_ROW];
      all.push({ id, label, n, on, x: id ? x : x + 3, y, w: cw });
      x += cw + (id ? 5 : 11);
    };
    for (const c of RACE_CHIPS) add(`race:${c.id}`, c.label, counts[c.id], !f.kind && f.race === c.id);
    [x, y] = [0, y + CHIP_ROW + 1];
    add('sex:male', 'Male', counts.male, f.sex === 'male');
    add('sex:female', 'Female', counts.female, f.sex === 'female');
    add('', '', 0, false);
    add('kind:mount', 'Mounts', counts.mount, f.kind === 'mount');
    add('kind:mob', 'Mobs', counts.mob, f.kind === 'mob');
    return { all, h: y + 24 };
  }

  private drawLibrary(d: Drawn, r: Rect, rows: number, ring: string): void {
    const { filter: f, ui, list } = this;
    const { all, h } = this.chips(r.w);
    const top = r.y + h + 10;
    this.parts.put(d, ui, 'look-chips', 22, { x: r.x - 4, y: r.y - 4, w: r.w + 8, h: h + 8 }, [f.race, f.sex, f.kind, this.keyed && this.focus], (s, hots) => {
      for (const { id, label, n, on, ...at } of all) {
        const b = { x: r.x + at.x, y: r.y + at.y, w: at.w, h: 24 };
        if (!id) {
          s.box({ ...b, y: b.y + 4, h: 16 }, { fill: [lamp(0.2)] });
          continue;
        }
        s.box(b, { r: 12, fill: [on ? C.lamp : '#0f0e0b'], ...(on ? {} : { shadow: rim(lamp(0.18))! }) });
        if (this.on(id)) outline(s, b, 12, 1);
        put(s, b.x + 8, b.y, 24, label, CHIP, on ? '#1b160d' : ui.hot === id ? C.ink : C.inkDim);
        put(s, b.x + b.w - 8, b.y, 24, String(n), CHIP_N, on ? 'rgba(27,22,13,.65)' : C.faint, 'end');
        hots.push({ id, rect: b, press: this.press(id) });
      }
    });
    const { search } = this;
    const typing = this.focus === 'search';
    this.parts.put(d, ui, 'look-search', 22, { x: r.x - 4, y: top - 4, w: r.w + 8, h: 40 }, [search.text, search.caret, search.mark, typing], (s, hots) => {
      const b = { x: r.x, y: top, w: r.w, h: 32 };
      search.draw(s, hots, b, typing, () => ((this.focus = 'search'), (this.keyed = false), ui.changed()), mono(13));
      if (!search.text) put(s, b.x + 13, b.y, 32, 'Search the library', mono(13), C.faint);
    });
    // The grid: its marks and names in one sheet, every picture in its own.
    const g = { x: r.x, y: top + 42, w: r.w, h: rows * (CELL + GAP) - GAP };
    const cols = Math.max(1, Math.floor((g.w - 10 + GAP) / (82 + GAP)));
    this.grid = { cols, rows };
    const most = Math.max(0, Math.ceil(list.length / cols) - rows);
    this.from = Math.min(this.from, most);
    if (this.fresh !== this.tab) this.follow();
    this.fresh = this.tab;
    const cw = (g.w - 10 - GAP * (cols - 1)) / cols;
    const place = (i: number): Rect => ({ x: g.x + (i % cols) * (cw + GAP), y: g.y + (Math.floor(i / cols) - this.from) * (CELL + GAP), w: cw, h: CELL });
    const [first, last] = [this.from * cols, Math.min(list.length, (this.from + rows) * cols)];
    d.hots.push({ id: 'lib', rect: g, cursor: 'default', wheel: (n) => ((this.from = Math.max(0, Math.min(most, this.from + Math.sign(n)))), ui.changed()) });
    this.parts.put(d, ui, 'look-grid', 22, { x: g.x - 4, y: g.y - 4, w: g.w + 8, h: r.y + r.h - g.y + 4 }, [f, this.from, this.sel, this.on('grid') && this.at], (s, hots) => {
      if (!list.length) put(s, g.x + g.w / 2, g.y + 22, 18, 'Nothing in the library matches.', mono(13), C.dim, 'middle');
      for (let i = first; i < last; i++) {
        const t = list[i]!;
        const c = place(i);
        const on = this.sel.src === 'lib' && this.sel.id === t.id;
        const id = `it:${t.id}`;
        if (on || ui.hot === id) s.box(c, { r: 7, fill: [lamp(on ? 0.12 : 0.07)], ...(on ? { shadow: [{ spread: 1.5, color: C.lamp, inset: true }] } : {}) });
        if (this.on('grid') && i === this.at) outline(s, c, 7, 0);
        labelLines(t.label, cw).forEach((l, k) => put(s, c.x + cw / 2, c.y + 80 + k * 12, 12, l, TINY, on ? C.hot : C.inkDim, 'middle'));
        hots.push({ id, rect: c, press: this.press('grid', 'grid', () => (this.at = i)) });
      }
      this.bar(s, g, most, rows);
      put(s, r.x, r.y + r.h - 17, 17, `${this.h.looks.library.tokens.length} pictures in the community library, by Sunnyl75.`, NOTE, C.dim);
    });
    for (let i = first; i < last; i++) {
      const t = list[i]!;
      const c = place(i);
      const face = this.h.looks.face({ kind: 'lib', id: t.id, from: 'choice' }, { kind: 'icon', from: 'icon' }, 't');
      this.picture(d, `it-${i - first}`, `${t.id}|${ring}`, { x: Math.round(c.x + cw / 2 - 35), y: c.y + 6, w: 70, h: 70 }, (s) => disc(s, { x: 3, y: 3, w: 64, h: 64 }, ring, face, 2));
    }
  }
  /** The tab whose grid was last drawn: the first time the chosen one comes into sight. */
  private fresh: Tab | null = null;
  private bar(s: Svg, g: Rect, most: number, rows: number, from = this.from): void {
    if (!most) return;
    const h = Math.max(24, (g.h * rows) / (rows + most));
    s.box({ x: g.x + g.w - 5, y: g.y + ((g.h - h) * from) / most, w: 5, h }, { r: 2.5, fill: [lamp(0.3)] });
  }

  private small(s: Svg, hots: Hot[], x: number, y: number, id: string, label: string, go = false): number {
    const b = { x, y, w: width(SMALL, label) + (go ? 26 : 18), h: 26 };
    const hot = this.ui.hot === id;
    if (go) s.box(b, { r: 6, fill: [{ deg: 180, stops: [[0, hot ? '#ffe9ba' : '#f2dcae'], [1, hot ? '#dfb872' : '#d2ad6a']] }], shadow: [{ spread: 1, color: '#000' }, { y: 1, color: 'rgba(255,255,255,.5)', inset: true }] });
    else s.box(b, { r: 6, fill: [`rgba(255,255,255,${hot ? 0.08 : 0.03})`], shadow: rim(lamp(0.3))! });
    if (this.on(id)) outline(s, b, 6, 2);
    put(s, b.x + b.w / 2, y, 26, label, SMALL, go ? '#1b160d' : C.ink, 'middle');
    hots.push({ id, rect: b, press: this.press(id) });
    return b.w;
  }

  private drawLogin(d: Drawn, r: Rect): void {
    this.parts.put(d, this.ui, 'look-login', 22, r, [this.note, this.on('login')], (s, hots) => {
      const w = Math.min(380, r.w);
      const c = { x: r.x, y: r.y, w, h: 0 };
      const [x, tw] = [c.x + 12, w - 24];
      const texts = ['They are kept in your account, so they follow you to your other devices. The one you choose for your character is shown to other players as its token.', 'The library and the automatic drawings work without one.'];
      const f = mono(12.5);
      const n = (t: string): number => wrap(f, t, tw).length * 18;
      c.h = 12 + 20 + 18 + 8 + n(texts[0]!) + 8 + n(texts[1]!) + 10 + 26 + 12 + (this.note ? 8 + n(this.note) : 0);
      s.box(c, { r: 8, fill: ['rgba(0,0,0,.3)'], shadow: rim(lamp(0.14)) });
      put(s, x, c.y + 12, 12, 'YOUR OWN IMAGES', SUB, C.faint);
      put(s, x, c.y + 32, 18, 'Log in to use your own images.', mono(12.5, true), C.ink);
      let y = para(s, x, c.y + 58, tw, texts[0]!, f, C.inkDim, 18) + 8;
      y = para(s, x, y, tw, texts[1]!, f, C.inkDim, 18) + 10;
      this.small(s, hots, x, y, 'login', 'Log in');
      if (this.note) para(s, x, y + 34, tw, this.note, f, C.msg, 18);
    });
  }

  private drawShelf(d: Drawn, r: Rect, name: string): void {
    const { ui, sel, chosen, refused } = this;
    const { looks } = this.h;
    const { images } = this;
    const cols = Math.max(1, Math.floor((r.w - 10 + 8) / 70));
    const a = (r.w - 10 - 8 * (cols - 1)) / cols;
    const rows = Math.max(1, Math.min(3, Math.floor((r.h - 170 + 8) / (a + 8))));
    this.shelf = { cols, rows };
    const most = Math.max(0, Math.ceil(LOOK_IMAGES_MAX / cols) - rows);
    this.slotFrom = Math.min(this.slotFrom, most);
    if (this.fresh !== this.tab) this.follow();
    this.fresh = this.tab;
    const g = { x: r.x, y: r.y, w: r.w, h: rows * (a + 8) - 8 };
    const place = (i: number): Rect => ({ x: g.x + (i % cols) * (a + 8), y: g.y + (Math.floor(i / cols) - this.slotFrom) * (a + 8), w: a, h: a });
    const [first, last] = [this.slotFrom * cols, Math.min(LOOK_IMAGES_MAX, (this.slotFrom + rows) * cols)];
    const blocked = chosen && this.who.self ? looks.store.shareBlocked(name, chosen.id) : null;
    const bad = images.find((i) => refused.has(i.id));
    const words = this.note ?? (blocked && !this.confirm ? blockedWords(blocked) : bad ? refusedWords(bad.label, refused.get(bad.id)!) : null);
    d.hots.push({ id: 'shelf', rect: g, cursor: 'default', wheel: (n) => ((this.slotFrom = Math.max(0, Math.min(most, this.slotFrom + Math.sign(n)))), ui.changed()) });
    for (let i = first; i < Math.min(last, images.length); i++) {
      const c = place(i);
      const own: Look = { kind: 'own', id: images[i]!.id, from: 'choice' };
      const face = looks.face(own, { kind: 'icon', from: 'icon' }, 't');
      if (face.look.kind === 'own') this.picture(d, `own-${i - first}`, `${faceSig(face)}|${a}`, { x: c.x, y: c.y, w: a, h: a }, (s) => void s.clip({ x: 0, y: 0, w: a, h: a }, () => square(s, { x: 0, y: 0, w: a, h: a }, face), 9));
    }
    this.parts.put(d, ui, 'look-shelf', 24, { x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 4 }, [images.map((i) => `${i.id}${refused.has(i.id)}`), this.slotFrom, sel, this.confirm, words, this.keyed && this.focus, this.slot], (s, hots) => {
      for (let i = first; i < last; i++) {
        const c = place(i);
        const img = images[i];
        const id = `slot:${i}`;
        const go = this.press('shelf', 'shelf', () => (this.slot = i));
        if (img) {
          if (sel.src === 'own' && sel.id === img.id) outline(s, c, 9, 1);
          else s.raw(`<rect x="${c.x - 0.5}" y="${c.y - 0.5}" width="${a + 1}" height="${a + 1}" rx="9.5" fill="none" stroke="#000"/>`);
          if (refused.has(img.id)) s.box({ x: c.x + a - 12, y: c.y + 4, w: 8, h: 8 }, { r: 4, fill: ['#ff6b5a'], shadow: [{ spread: 1.5, color: '#000' }] });
          hots.push({ id, rect: c, press: go });
        } else if (i === images.length) {
          if (ui.hot === id) s.box(c, { r: 9, fill: [lamp(0.08)] });
          s.raw(`<rect x="${c.x + 0.5}" y="${c.y + 0.5}" width="${a - 1}" height="${a - 1}" rx="8.5" fill="none" stroke="${C.lamp}" stroke-opacity=".5" stroke-dasharray="3 3"/>`);
          s.drawing(c.x + a / 2 - 9, c.y + a / 2 - 18, 18, 24, '<path d="M12 5v14 M5 12h14"/>', C.lamp, 2);
          const f = mono(10, true);
          put(s, c.x + a / 2, c.y + a / 2 + 5, 12, 'Add image', f, C.lamp, 'middle');
          hots.push({ id, rect: c, press: go });
        } else s.box(c, { r: 9, fill: ['rgba(0,0,0,.25)'], shadow: rim(lamp(0.12)) });
        if (this.on('shelf') && i === this.slot) outline(s, c, 9, 3);
      }
      this.bar(s, g, most, rows, this.slotFrom);
      let y = g.y + g.h + 8;
      const n = `${images.length} of ${LOOK_IMAGES_MAX}`;
      put(s, r.x, y, 17, n, SMALL, C.ink);
      put(s, r.x + width(SMALL, `${n} `), y, 17, 'images', NOTE, C.dim);
      put(s, r.x + r.w - 10, y, 17, 'Private until chosen', NOTE, C.dim, 'end');
      y += 25;
      if (this.confirm) {
        y = para(s, r.x, y, r.w - 10, `Remove this image? ${removeWords(looks.store.usersOf(this.confirm))}`, NOTE, C.ink) + 6;
        const w = this.small(s, hots, r.x, y, 'remove-yes', 'Remove image');
        this.small(s, hots, r.x + w + 8, y, 'keep', 'Keep');
        y += 34;
      } else if (chosen) {
        const w = width(SMALL, 'Remove') + 18;
        put(s, r.x, y, 26, fit(NOTE, chosen.label || 'This image', r.w - w - 30), NOTE, C.inkDim);
        this.small(s, hots, r.x + r.w - 10 - w, y, 'remove', 'Remove');
        y += 34;
      }
      if (words) y = para(s, r.x, y, r.w - 10, words, NOTE, C.msg) + 8;
      y = para(s, r.x, y, r.w - 10, 'You are responsible for the images you add. The one you choose for your character is shown to other players as its token.', NOTE, C.dim) + 8;
      para(s, r.x, y, r.w - 10, `PNG, JPEG or WebP. Cropped to a square here in the app and saved as ${CROP_OUT} × ${CROP_OUT}.`, NOTE, C.dim);
    });
  }

  private drawCrop(d: Drawn, r: Rect, c: Cropping): void {
    const { ui } = this;
    const { st } = c;
    const w = Math.min(290, r.w);
    const x = r.x + (r.w - w) / 2;
    const note = c.msg ? wrap(NOTE, c.msg, w).length * 17 + 8 : 0;
    const side = Math.min(VIEW, r.h - 22 - 12 - 16 - 12 - 17 - 10 - 26 - 8 - note);
    const k = side / VIEW;
    const v = { x: Math.round(x + (w - side) / 2), y: r.y + 22, w: side, h: side };
    const i = cropRect(st, side);
    this.picture(d, 'crop', JSON.stringify([i, side]), v, (s) => {
      const [m, q] = [side / 2, side];
      s.box({ x: 0, y: 0, w: q, h: q }, { fill: ['#000'] });
      s.raw(`<image x="${i.dx}" y="${i.dy}" width="${i.dw}" height="${i.dh}" preserveAspectRatio="none" href="held:crop"/>`);
      s.raw(`<path fill="#000" fill-opacity=".5" fill-rule="evenodd" d="M0 0H${q}V${q}H0ZM0 ${m}a${m} ${m} 0 1 0 ${q} 0a${m} ${m} 0 1 0 ${-q} 0Z"/>`);
      s.raw(`<circle cx="${m}" cy="${m}" r="${m - 0.75}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.5" stroke-dasharray="4.5 4.5"/>`);
      s.raw(`<path fill="none" stroke="#fff" stroke-width="2" d="M4 15V4H15M${q - 15} 4H${q - 4}V15M${q - 4} ${q - 15}V${q - 4}H${q - 15}M15 ${q - 4}H4V${q - 15}"/>`);
    });
    d.hots.push({
      id: 'crop', rect: v, cursor: 'grab',
      press: (px, py) => ((this.drag = { x: px, y: py }), (this.focus = 'crop'), (this.keyed = false)),
      drag: (px, py) => {
        if (!this.crop || !this.drag) return;
        this.move(cropPan(this.crop.st, (px - this.drag.x) / k, (py - this.drag.y) / k));
        this.drag = { x: px, y: py };
        ui.changed();
      },
      wheel: (n, px, py) => (this.move(cropZoom(this.crop!.st, this.crop!.st.zoom * Math.exp(-n * 0.05), (px - v.x - side / 2) / k, (py - v.y - side / 2) / k)), ui.changed()),
    });
    const track = { x: x + 23, y: v.y + side + 12, w: w - 46, h: 16 };
    const set = (px: number): void => (this.move(cropZoom(this.crop!.st, 1 + (Math.max(0, Math.min(1, (px - track.x - 7) / (track.w - 14)))) * (ZOOM_MAX - 1))), ui.changed());
    this.parts.put(d, ui, 'look-crop-foot', 22, { x: r.x, y: r.y, w: r.w, h: r.h }, [st.zoom, c.size, c.busy, c.msg, this.keyed && this.focus, side], (s, hots) => {
      put(s, x, r.y, 12, 'CROP IMAGE', SUB, C.dim);
      s.raw(`<rect x="${v.x - 1.5}" y="${v.y - 1.5}" width="${side + 3}" height="${side + 3}" rx="4" fill="none" stroke="${this.on('crop') ? C.lamp : lamp(0.3)}" stroke-width="${this.on('crop') ? 3 : 1}"/>`);
      const glass = (gx: number, more: string): void => void s.drawing(gx, track.y + 0.5, 15, 24, `<path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13 M15.3 15.3L20 20 M8 10.5h5${more}"/>`, C.dim, 2);
      glass(x, '');
      glass(x + w - 15, ' M10.5 8v5');
      const at = (st.zoom - 1) / (ZOOM_MAX - 1);
      const knob = track.x + 7 + at * (track.w - 14);
      s.box({ x: track.x, y: track.y + 6, w: track.w, h: 4 }, { r: 2, fill: ['#3a352b'] });
      s.box({ x: track.x, y: track.y + 6, w: knob - track.x, h: 4 }, { r: 2, fill: [C.lamp] });
      s.box({ x: knob - 7, y: track.y + 1, w: 14, h: 14 }, { r: 7, fill: [C.lamp], shadow: [{ spread: 1, color: '#000' }] });
      if (this.on('zoom')) outline(s, track, 8, 1);
      hots.push({ id: 'zoom', rect: track, cursor: 'pointer', press: (px) => ((this.focus = 'zoom'), (this.keyed = false), set(px)), drag: (px) => set(px) });
      let y = track.y + 28;
      put(s, x, y, 17, 'Drag to move. The circle is the token.', mono(11), C.dim);
      y += 27;
      put(s, x, y, 26, `${CROP_OUT} × ${CROP_OUT} · ${c.size === null ? '…' : c.size < 0 ? 'too large' : `${Math.max(1, Math.round(c.size / 1024))} KB`}`, SMALL, C.ink);
      const wide = width(SMALL, 'Save image') + 26;
      this.small(s, hots, x + w - wide, y, 'crop-save', 'Save image', true);
      this.small(s, hots, x + w - wide - 8 - width(SMALL, 'Back') - 18, y, 'crop-back', 'Back');
      if (c.msg) para(s, x, y + 34, w, c.msg, NOTE, C.msg);
    });
  }
  private drag: { x: number; y: number } | null = null;
}
