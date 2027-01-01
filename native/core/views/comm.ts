// The Comm pane as the web's (src/panes/comm.ts): the chat column, the open
// view's messages, the search and the reply line, as sheets. The model and
// the archive are the web client's (src/gmcp/comm-chats.ts, comm-archive.ts).
// A message is laid out and drawn once; new talk moves the ones above it.

import type { Bus } from '../../../src/core/bus';
import { gmcpKey } from '../../../src/core/types';
import { ACTION_CHANNELS, type CommMessage, DEFAULT_CAPTIONS, channelLabel, cleanName, formatComm, parseAnsi, parseChannelText, publicShows, stripAnsi } from '../../../src/gmcp/comm';
import { CommArchive } from '../../../src/gmcp/comm-archive';
import { type Chat, type ChatEntry, CommChats, type GroupItem } from '../../../src/gmcp/comm-chats';
import { SELF_COLOR, ringCss } from '../../../src/looks/ring';
import { CommLooks, commSlot, selfKey } from '../../../src/panes/comm-looks';
import { type ColumnLayout, SEP_GAP_MS, ago, agoText, bubbleText, channelInk, channelWord, clock, columnLayout, personInk, snippet, spineSnap, splitHits } from '../../../src/panes/comm-view';
import { type PaneTheme, paneColor } from '../../../src/panes/pane-theme';
import type { FieldEvent } from '../../../src/panes/script-pane';
import { type ClusterMember, clusterPick } from '../../../src/panes/token-model';
import { COMM_LIST_WIDTH_MAX, COMM_LIST_WIDTH_MIN, paneLook } from '../../../src/settings/types';
import { mix, paneBorder, paneContentBg, paneEffectiveBg } from '../../../src/theme/color';
import type { Pane } from '../cockpit';
import { type Scene, hex } from '../scene';
import { type Looks, faceSig } from '../looks';
import { Parts } from '../sheets';
import * as ui from '../ui/comm';
import { mixSrgb, paneInk } from '../ui/pane';
import type { Rect, Svg } from '../ui/svg';
import type { PaneEnv } from './builtin';

/** As the web's pane. */
const COMM_HISTORY_MAX = 1000;
const COMPACT_ROWS = 14;
const EDGE_SHADE = 0.06;
const SEARCH_LIMIT = 200;
const SPINE_CLICK_PX = 4;
const PUBLIC = 'public';
const GROUP = 'group';
const REPLY = 1;
const SEARCH = 2;
/** Hack's advance, em. */
const ADVANCE = 0.60205;
/** A member the hue table does not know. */
const NO_HUE = 0x8c8c8c;
/** One word, not an enemy's `*Name*`: a tell reaches it. */
const tellable = (name: string): boolean => /^[^\s*]+$/.test(name);
const initialOf = (name: string): string => name.replace(/^\*/, '').charAt(0).toUpperCase();
const inkRing = (ink: string): string => mixSrgb(ink, 0.75, 'rgb(140,140,140)');
const inBox = (b: Rect, x: number, y: number): boolean => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

type Item = ChatEntry | GroupItem;
const entryOf = (it: Item): ChatEntry | null => ('msg' in it ? it : it.kind === 'msg' ? it.entry : null);
const timeOf = (it: Item): number => ('msg' in it ? it.msg.ts : it.kind === 'msg' ? it.entry.msg.ts : it.note.ts);
const nameOf = (it: Item): string => ('msg' in it ? `${it.seq}` : it.kind === 'msg' ? `${it.entry.seq}` : `n${it.note.seq}`);

export interface CommEnv extends PaneEnv {
  /** What the pointer is on, in words. */
  tip(text: string): void;
  copy(text: string): void;
  /** Gives a field of this pane the keys. */
  focus(field: number): void;
}
/** A block where it stands in the pane, px. */
interface Laid {
  id: string;
  b: ui.Block;
  y: number;
}
/** A place in the marked text: which block, before which character. */
interface Mark {
  id: string;
  at: number;
}
/** How things are drawn this time. */
interface Pass {
  s: Scene;
  k: ui.CommInk;
  t: PaneTheme;
  light: boolean;
  /** Ground the inks are fitted against. */
  bg: string;
  now: number;
  /** All of the colours and sizes. */
  stamp: string;
}

export class CommView implements Pane {
  readonly id = 'comm';
  readonly keepsFocus = true;
  private readonly chats = new CommChats();
  private history: CommMessage[] = [];
  private character = '';
  private seed = 0;
  private waiting: CommMessage[] | null = null;
  private rosterSeen = false;
  private roster: string[] = [];
  private rosterKey: string | null = null;
  private readonly archive: Promise<CommArchive | null>;
  private reply = '';

  private readonly parts = new Parts();
  /** Blocks as laid out, by what they show; `state` is all else they follow from. */
  private blocks = new WeakMap<object, { state: string; b: ui.Block }>();
  /** px scrolled up from the newest, and the newest there was. */
  private up = 0;
  private newest: Item | undefined;
  private colUp = 0;
  private readonly most = { up: 0, col: 0, hits: 0 };
  private publicList: { key: string; list: ChatEntry[] } = { key: '', list: [] };
  /** The search's words, or null when it is closed; its hits and how far down they are scrolled. */
  private query: string | null = null;
  private found: { key: string; list: { id: string; make: (p: Pass, x: number, w: number) => ui.Block; go?: string }[] } = { key: '', list: [] };
  private hitTop = 0;
  /** The last picture's places, for the mouse. */
  private laid: Laid[] = [];
  private at = { column: 0, spine: 0, width: 0, cw: 10, ch: 18, thread: { x: 0, y: 0, w: 0, h: 0 } as Rect, card: null as Rect | null };
  private spineDrag: { x: number; from: number; to: ColumnLayout | null } | null = null;
  private marked: { a: Mark; b: Mark } | null = null;
  private marking = false;
  private click = { t: 0, n: 0, x: 0, y: 0 };
  /** Whose token is shown, by name (the web pane's own rules). */
  private readonly known: CommLooks;
  private lookKey = '';

  constructor(
    private readonly env: CommEnv,
    private readonly looks: Looks,
    bus: Bus,
    openDb: () => Promise<IDBDatabase>,
  ) {
    this.known = new CommLooks({ looks: looks.store, library: () => looks.library, self: () => this.me() });
    looks.subscribe(() => {
      this.known.reset();
      env.changed(this);
    });
    this.archive = CommArchive.open(openDb).catch(() => null);
    this.chats.setPublicFilter((m) => publicShows(env.settings.get().comm, m));
    this.chats.setOpen(PUBLIC);
    bus.on('gmcp', (m) => this.onGmcp(gmcpKey(m), m.data));
    bus.on('conn.state', ({ state }) => {
      if (state !== 'disconnected') return;
      this.chats.forgetRoster();
      this.rosterSeen = false;
      this.rosterKey = null;
      this.roster = [];
    });
    env.game.subscribe((part) => {
      if (part === 'group') {
        this.syncRoster();
        const key = this.clusterKey();
        if (key !== this.clusterWas) this.env.changed(this);
        this.clusterWas = key;
      } else if (part === 'char' || part === 'info') {
        const key = selfKey(this.me());
        if (key === this.lookKey) return;
        this.lookKey = key;
        this.known.reset();
        this.env.changed(this);
      }
    });
  }

  title = (): string => 'Comm';

  // ---------------------------------------------------------------- data

  private onGmcp(key: string, data: unknown): void {
    if (key === 'comm.channel.text') {
      const t = parseChannelText(data);
      if (t) this.add({ ...t, ts: this.env.now() });
    } else if (key === 'char.name') {
      const n = (data as { name?: unknown } | undefined)?.name;
      if (typeof n === 'string' && n) void this.onCharacter(n);
    } else if (/^group\.(set|add|remove|update)$/.test(key)) {
      this.rosterSeen = true;
      this.syncRoster();
    }
  }

  private add(m: CommMessage): void {
    this.history.push(m);
    if (this.history.length > COMM_HISTORY_MAX) this.history.shift();
    this.chats.add(m);
    if (this.waiting) this.waiting.push(m);
    else if (this.character) void this.write(m);
    this.env.changed(this);
  }

  private async write(m: CommMessage): Promise<void> {
    await (await this.archive)?.append({ character: this.character, ...m }).catch(() => undefined);
  }

  private async onCharacter(name: string): Promise<void> {
    const token = ++this.seed;
    if (name !== this.character) this.history = [];
    this.character = name;
    this.rebuild(0);
    this.waiting = [];
    const a = await this.archive;
    const old = await a?.loadRecent(name, COMM_HISTORY_MAX).catch(() => null);
    void a?.prune().catch(() => 0);
    if (token !== this.seed) return;
    const live = this.waiting;
    this.waiting = null;
    if (old) {
      this.history = [...old.map(({ ts, channel, talker, talkerType, destination, text }) => ({ ts, channel, talker, talkerType, destination, text }) as CommMessage), ...live].slice(-COMM_HISTORY_MAX);
      this.rebuild(this.history.length - live.length);
    }
    for (const m of live) void this.write(m);
    this.env.changed(this);
  }

  /** The model again from the history; the first `quiet` messages are from the archive. */
  private rebuild(quiet: number): void {
    const { chats } = this;
    const open = chats.open;
    const unread = chats.unreadSnapshot();
    chats.reset();
    chats.setSelf(this.character);
    this.history.slice(0, quiet).forEach((m) => chats.add(m, true, true));
    if (this.rosterSeen) chats.setRoster(this.roster, this.env.now());
    this.history.slice(quiet).forEach((m) => chats.add(m));
    chats.setOpen(open === GROUP || (open && chats.chat(open)) ? open : PUBLIC);
    chats.restoreUnread(unread);
  }

  private syncRoster(): void {
    if (!this.rosterSeen) return;
    const names = this.env.game.group
      .list()
      .filter((m) => m.type !== 'npc' && m.name.trim() !== '')
      .map((m) => m.name);
    const key = names.map((n) => n.toLowerCase()).sort().join('\n');
    if (key === this.rosterKey) return;
    this.rosterKey = key;
    this.roster = names;
    this.chats.setRoster(names, this.env.now());
    this.env.changed(this);
  }

  // ---------------------------------------------------------------- looks

  private clusterWas = '';
  private me(): { name: string | null; race: string | null; subrace: string | null; sex: import('../../../src/gmcp/sex').Sex | null } {
    const { char, sex } = this.env.game;
    const word = (key: string): string | null => {
      const v = char.statusVars.get(key);
      return typeof v === 'string' ? v : null;
    };
    return { name: char.name, race: word('race'), subrace: word('subrace'), sex };
  }

  /** A character's token; null: nobody knows its look (`all`: the silhouette then). */
  private tokenOf(slot: string, ring: string, all = false): ui.Token | null {
    const r = this.known.resolve(slot);
    if (!r || (!r.known && !all)) return null;
    const face = this.looks.face(r.look, r.alt, 't');
    return { key: `${faceSig(face)}|${ring}`, face, ring };
  }
  /** What the Group's tokens follow from: not the vitals. */
  private clusterKey(): string {
    const { game } = this.env;
    return `${game.leader.leader}|${game.group.list().map((m) => `${m.name}${m.type}${game.groupTable.colorOf(m.id)}`).join()}`;
  }
  /** You and the group's players, the leader whole. */
  private cluster(): ui.Cluster | null {
    if (!this.chats.hasGroup) return null;
    const { game } = this.env;
    const list: ClusterMember<ui.Token>[] = [];
    let known = false;
    const add = (name: string, self: boolean, ring: string): void => {
      const slot = commSlot(name, false, self);
      const face = this.tokenOf(slot, ring, true);
      if (!face) return;
      known ||= this.known.face(slot) !== null;
      list.push({ name, self, face });
    };
    add(game.char.name ?? '', true, ringCss(SELF_COLOR));
    for (const m of game.group.list()) if (m.type !== 'npc' && m.name.trim()) add(m.name, m.type === 'you', ringCss(game.groupTable.colorOf(m.id) ?? NO_HUE));
    if (!known) return null;
    const { leader } = game;
    const pick = clusterPick(list, leader.leader === null ? null : leader.is('self', game.char.name) ? 'self' : leader.leader);
    return pick && { key: `${[pick.lead, ...pick.small].map((f) => f.key).join()}+${pick.more}`, ...pick };
  }

  // --------------------------------------------------------------- mouse, keys

  private openView(key: string): void {
    if (this.chats.open !== key) {
      this.chats.setOpen(key);
      this.reply = '';
    }
    this.up = 0;
    this.newest = undefined;
    this.marked = null;
    this.closeSearch();
    this.env.changed(this);
  }
  private openSearch(): void {
    if (this.query === null) {
      this.query = '';
      this.hitTop = 0;
      this.env.changed(this);
    }
    this.env.focus(SEARCH);
  }
  private closeSearch(): void {
    this.query = null;
    this.hitTop = 0;
    this.marked = null;
    this.env.changed(this);
  }
  private setColumn(l: ColumnLayout): void {
    const w = Math.max(COMM_LIST_WIDTH_MIN, Math.min(COMM_LIST_WIDTH_MAX, Math.round(l.width)));
    this.env.settings.update({ comm: l.mode === 'folded' ? { folded: true } : { folded: false, listWidth: w } });
  }

  onWheel(_dx: number, dy: number, x: number, _y: number): boolean {
    const by = dy * this.at.ch;
    const slide = (v: number, most: number): number => Math.max(0, Math.min(most, v));
    const was = `${this.up}|${this.colUp}|${this.hitTop}`;
    if (x * this.at.cw < this.at.column) this.colUp = slide(this.colUp - by, this.most.col);
    else if (this.query?.trim()) this.hitTop = slide(this.hitTop + by, this.most.hits);
    // (What is above may not have been measured yet: the picture stops it.)
    else this.up = Math.max(0, this.up - by);
    const moved = was !== `${this.up}|${this.colUp}|${this.hitTop}`;
    // (Another line is under the pointer now.)
    if (moved) this.env.tip('');
    return moved;
  }

  private onSpine(px: number): boolean {
    return this.at.width > 0 && px >= this.at.spine - 3 && px < this.at.spine + 10;
  }
  cursorAt(x: number, y: number): string | null {
    const [px, py] = [x * this.at.cw, y * this.at.ch];
    if (this.spineDrag || this.onSpine(px)) return 'ew';
    return this.marking || (this.at.card && inBox(this.at.card, px, py)) || (inBox(this.at.thread, px, py) && this.block(px, py)) ? 'text' : null;
  }
  private block(px: number, py: number): Laid | undefined {
    return this.laid.find((l) => inBox({ ...l.b.box, y: l.y + l.b.box.y }, px, py));
  }

  onMouse(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number): boolean {
    const [px, py] = [x * this.at.cw, y * this.at.ch];
    switch (what) {
      case 'leave':
        return false;
      case 'move':
        this.env.tip(inBox(this.at.thread, px, py) ? (this.block(px, py)?.b.tip ?? '') : '');
        return false;
      case 'down': {
        if (this.onSpine(px)) {
          this.spineDrag = { x: px, from: this.at.spine, to: null };
          return true;
        }
        this.marked = null;
        this.env.changed(this);
        // All of the card is the reply line's, not only its row of letters.
        if (this.at.card && inBox(this.at.card, px, py)) this.env.focus(REPLY);
        const m = inBox(this.at.thread, px, py) ? this.markAt(px, py) : null;
        if (!m) return false;
        const now = this.env.now();
        const again = now - this.click.t < 400 && Math.abs(px - this.click.x) + Math.abs(py - this.click.y) < 4;
        this.click = { t: now, n: again ? this.click.n + 1 : 1, x: px, y: py };
        this.marked = this.click.n === 1 ? { a: m, b: m } : this.whole(m, this.click.n % 2 === 0);
        this.marking = true;
        return true;
      }
      case 'drag':
      case 'up':
        if (this.spineDrag) {
          const d = this.spineDrag;
          if (d.to || Math.abs(px - d.x) >= SPINE_CLICK_PX) {
            this.query = null;
            d.to = spineSnap(d.from + px - d.x, this.at.width, this.at.ch);
          }
          if (what === 'up') {
            this.spineDrag = null;
            this.setColumn(d.to ?? { mode: 'folded', width: 0 });
          }
        } else if (this.marking && this.marked) {
          const { thread } = this.at;
          if (what === 'drag' && this.click.n === 1) {
            // Past an end the text moves on.
            const over = py < thread.y ? -1 : py >= thread.y + thread.h ? 1 : 0;
            if (over) this.onWheel(0, over, (thread.x + 1) / this.at.cw, 0);
            const b = this.markAt(px, Math.max(thread.y, Math.min(thread.y + thread.h - 1, py)));
            if (b) this.marked = { a: this.marked.a, b };
          }
          if (what === 'up') {
            this.marking = false;
            const text = this.markedText();
            if (text) this.env.copy(text);
            else this.marked = null;
          }
        }
        this.env.changed(this);
        return true;
    }
  }

  // ------------------------------------------------------------- marked text

  /** The place in the text nearest to a point. */
  private markAt(px: number, py: number): Mark | null {
    let best: Laid | null = null;
    for (const l of this.laid) if (l.b.text && (!best || l.y <= py)) best = l;
    if (!best) return null;
    const { flow, x, y } = best.b.text!;
    const n = Math.floor((py - best.y - y) / (1.3 * flow.size));
    if (n < 0) return { id: best.id, at: 0 };
    if (n >= flow.lines.length) return { id: best.id, at: flow.chars.length };
    const l = flow.lines[n]!;
    let i = l.from;
    while (i < l.to && px >= x + (l.xs[i - l.from]! + l.xs[i - l.from + 1]!) / 2) i++;
    return { id: best.id, at: i };
  }
  /** The word at a place, or all of its message. */
  private whole(m: Mark, word: boolean): { a: Mark; b: Mark } {
    const chars = this.laid.find((l) => l.id === m.id)?.b.text?.flow.chars ?? [];
    let [a, b] = [0, chars.length];
    if (word) {
      const of = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}_]/u.test(c);
      [a, b] = [Math.min(m.at, chars.length), Math.min(m.at, chars.length)];
      while (of(chars[a - 1])) a--;
      while (of(chars[b])) b++;
      if (a === b && b < chars.length) b++;
    }
    return { a: { id: m.id, at: a }, b: { id: m.id, at: b } };
  }
  /** All that can be scrolled to, for a mark that goes on out of sight: the names in order, and each one's block. */
  private all: { ids: () => string[]; block: (i: number) => ui.Block } = { ids: () => [], block: () => ui.NOTHING };
  /** The marked part of each block that has one, in order; `seen`: only of those in view. */
  private parted(seen: boolean): { id: string; b: ui.Block; from: number; to: number }[] {
    if (!this.marked) return [];
    let { a, b } = this.marked;
    const ids = this.all.ids();
    let [i, j] = [ids.indexOf(a.id), ids.indexOf(b.id)];
    if (i < 0 || j < 0) return [];
    if (i > j || (i === j && a.at > b.at)) [a, b, i, j] = [b, a, j, i];
    const out: { id: string; b: ui.Block; from: number; to: number }[] = [];
    const add = (id: string, block: ui.Block): void => {
      const [from, to] = [id === a.id ? a.at : 0, id === b.id ? b.at : (block.text?.flow.chars.length ?? 0)];
      if (to > from) out.push({ id, b: block, from, to });
    };
    if (seen) for (const l of this.laid) {
      const n = ids.indexOf(l.id);
      if (n >= i && n <= j) add(l.id, l.b);
    }
    else for (let n = i; n <= j; n++) add(ids[n]!, this.all.block(n));
    return out;
  }
  private markedText(): string {
    return this.parted(false).map((l) => l.b.text!.flow.chars.slice(l.from, l.to).join('')).join('\n');
  }

  // ----------------------------------------------------------------- fields

  private replyTo(): string | null {
    const open = this.chats.open;
    if (open === GROUP) return 'group';
    const name = open === null || open === PUBLIC ? null : this.chats.chat(open)?.name;
    return name && tellable(name) ? name : null;
  }

  onField(id: number, e: FieldEvent): void {
    if (id === SEARCH) {
      if (e.type === 'cancel' || (e.type === 'blur' && !e.text.trim())) this.closeSearch();
      else if (e.type === 'change' && this.query !== null) {
        this.query = e.text;
        this.hitTop = 0;
        this.marked = null;
      }
      return;
    }
    if (e.type === 'change') this.reply = e.text;
    if (e.type !== 'submit') return;
    const text = e.text.trim();
    const to = this.replyTo();
    if (!text || !to || !this.env.playing()) return;
    if (!this.env.canCommand()) return this.env.tip('MUME waits for an answer of its own: not sent.');
    this.reply = '';
    this.env.send(`tell ${to} ${text}`);
  }

  // ------------------------------------------------------------ the messages

  private ink(p: Pass, name: string): string {
    return personInk(this.chats.colorOf(name), p.light, p.bg, p.k.self);
  }
  /** `text` with its own colours over `color`. */
  private styled(p: Pass, text: string, color: string): ui.Run[] {
    const { text: plain, runs } = parseAnsi(text);
    const out: ui.Run[] = [];
    const bright = this.env.settings.get().appearance.boldBright;
    const css = (c: number): string => paneColor(c, p.t.ansi, p.t.ramp);
    let at = 0;
    for (const r of runs) {
      if (r.start > at) out.push({ text: plain.slice(at, r.start), color });
      if (r.end > r.start) {
        const fg = r.fg === undefined ? color : css(r.bold && bright && r.fg < 8 ? r.fg + 8 : r.fg);
        out.push({ text: plain.slice(r.start, r.end), color: fg, bold: !!r.bold, italic: !!r.italic, under: !!r.underline, ...(r.bg === undefined ? {} : { bg: css(r.bg) }) });
      }
      at = r.end;
    }
    if (at < plain.length) out.push({ text: plain.slice(at), color });
    return out;
  }
  /** A whole message: the names in their colours, the verb in the channel's. */
  private sentence(p: Pass, m: CommMessage, text: string): ui.Run[] {
    return formatComm(m).flatMap((g) => {
      if (g.role === 'verb') return this.styled(p, g.text, channelInk(m.channel, p.light, p.bg));
      if (g.role === 'talkerYou') return [{ text: g.text, color: p.k.self }];
      if (g.role === 'talkerOther') return [{ text: g.text, color: this.ink(p, g.text.trim()) }];
      return this.styled(p, g.text, text);
    });
  }
  private messageOf(p: Pass, it: Item, prev: Item | undefined, view: string): ui.Message {
    const ts = timeOf(it);
    const far = !prev || ts - timeOf(prev) > SEP_GAP_MS;
    const d = new Date(ts);
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    const base = { sep: far ? `${p.now - ts > 24 * 3600_000 ? `${d.getDate()} ${month} ` : ''}${clock(ts)}` : null, first: !prev, mine: false, cont: false, whisper: false, meta: ['', ''] as const, tip: '' };
    const e = entryOf(it);
    if (!e) {
      const { name, kind } = (it as Extract<GroupItem, { kind: 'note' }>).note;
      const ink = this.ink(p, name);
      return { ...base, kind: 'note', ink, face: this.tokenOf(commSlot(name, false, false), inkRing(ink)), runs: [{ text: name, color: ink, bold: true }, { text: ` ${kind} the group`, color: p.k.dim }] };
    }
    const m = e.msg;
    const act = ACTION_CHANNELS.has(m.channel);
    const you = e.mine || m.talker.trim().toLowerCase() === 'you';
    const ink = you ? p.k.self : this.ink(p, m.talker);
    const face = you || m.talker.trim() ? this.tokenOf(commSlot(cleanName(m.talker), m.talkerType === 'npc', you), inkRing(ink)) : null;
    const all = { ...base, mine: e.mine, ink, face };
    if (view === PUBLIC || view === GROUP || act) {
      return { ...all, kind: view === PUBLIC || view === GROUP ? 'line' : 'act', runs: this.sentence(p, m, act && view !== PUBLIC && view !== GROUP ? mixSrgb(p.k.c.ink, 0.72, p.k.dim) : p.k.c.ink), tip: `${channelLabel({ name: m.channel, caption: DEFAULT_CAPTIONS[m.channel] ?? '' })} · ${clock(ts)}` };
    }
    const before = prev && entryOf(prev);
    return {
      ...all,
      kind: 'bubble',
      runs: this.styled(p, bubbleText(m).text, e.mine ? p.k.c.ink : p.k.hot),
      cont: !!before && !ACTION_CHANNELS.has(before.msg.channel) && before.mine === e.mine && ts - before.msg.ts <= SEP_GAP_MS,
      whisper: m.channel === 'whispers',
      meta: [channelWord(m.channel), clock(ts)],
    };
  }

  private viewItems(view: string): readonly Item[] {
    if (view === GROUP) return this.chats.groupView;
    if (view !== PUBLIC) return this.chats.chat(view)?.entries ?? [];
    const { comm } = this.env.settings.get();
    const all = this.chats.publicEntries;
    const key = `${all.length}|${all[0]?.seq}|${all.at(-1)?.seq}|${comm.npcs}|${JSON.stringify(comm.filters)}`;
    if (key !== this.publicList.key) this.publicList = { key, list: all.filter((e) => publicShows(comm, e.msg)) };
    return this.publicList.list;
  }

  /** `items` from the newest up, in `box`, as far as it shows. */
  private thread(p: Pass, items: readonly Item[], view: string, x: number, w: number, box: Rect, padTop: number): Laid[] {
    const padEnd = 0.3 * p.k.em;
    const at = (i: number): { id: string; b: ui.Block; state: string } => {
      const it = items[i]!;
      const prev = items[i - 1];
      const id = `m${nameOf(it)}`;
      const e = entryOf(it);
      const slot = e ? commSlot(cleanName(e.msg.talker), e.msg.talkerType === 'npc', e.mine) : commSlot((it as Extract<GroupItem, { kind: 'note' }>).note.name, false, false);
      const state = `${p.stamp}|${view}|${x}|${w}|${prev && nameOf(prev)}|${this.tokenOf(slot, '')?.key ?? ''}|${p.now - timeOf(it) > 24 * 3600_000}`;
      const had = this.blocks.get(it);
      if (had?.state === state) return { id, ...had };
      const b = ui.message(p.k, this.messageOf(p, it, prev, view), x, w);
      this.blocks.set(it, { state, b });
      return { id, b, state };
    };
    // Scrolled back: what came since pushes nothing.
    if (this.up > 0 && this.newest) {
      const from = items.lastIndexOf(this.newest);
      if (from >= 0) for (let i = from + 1; i < items.length; i++) this.up += at(i).b.h;
    }
    this.newest = items.at(-1);
    this.all = { ids: () => items.map((it) => `m${nameOf(it)}`), block: (i) => at(i).b };
    const foot = box.y + box.h - padEnd;
    for (;;) {
      const out: Laid[] = [];
      let y = foot + this.up;
      let i = items.length - 1;
      for (; i >= 0 && y > box.y; i--) {
        const { id, b } = at(i);
        y -= b.h;
        const top = Math.round(y);
        if (top < box.y + box.h) out.unshift({ id, b, y: top });
      }
      // The oldest does not come further down than the top.
      const spare = i < 0 ? y - padTop - box.y : 0;
      if (spare > 0 && this.up > 0) {
        this.up = Math.max(0, this.up - spare);
        continue;
      }
      return out;
    }
  }

  private hits(q: string): CommView['found']['list'] {
    const key = `${q}|${this.chats.publicEntries.at(-1)?.seq}|${this.history.length}`;
    if (key === this.found.key) return this.found.list;
    const { people, messages } = this.chats.search(q, SEARCH_LIMIT);
    const lit = (r: Pass, text: string, color: string): ui.Run[] => splitHits(text, q).map((part, i) => ({ text: part, color, ...(i % 2 ? { bg: mixSrgb(r.k.badge, 0.38, 'transparent') } : {}) })).filter((r) => r.text);
    const head = (id: string, text: string): CommView['found']['list'][number] => ({ id, make: (r, x, w) => ui.heading(r.k, text, x, w) });
    const list: CommView['found']['list'] = [];
    if (people.length) list.push(head('h-people', 'People'));
    for (const c of people) {
      list.push({ id: `p-${c.key}`, go: c.key, make: (r, x, w) => {
        const ink = personInk(c.color, r.light, r.bg, r.k.self);
        return ui.person(r.k, { name: lit(r, c.name, ink), ink, initial: initialOf(c.name), ago: agoText(c.lastNear, r.now) }, x, w);
      } });
    }
    list.push(head('h-messages', messages.length ? `Messages · ${messages.length}${messages.length >= SEARCH_LIMIT ? '+' : ''}` : 'Messages'));
    if (!messages.length) list.push({ id: 'h-none', make: (r, x, w) => ui.none(r.k, 'No messages match.', x, w) });
    for (const e of [...messages].reverse()) {
      const m = e.msg;
      list.push({ id: `s${e.seq}`, make: (r, x, w) => ui.hit(r.k, { head: `${channelLabel({ name: m.channel, caption: DEFAULT_CAPTIONS[m.channel] ?? '' })} · ${clock(m.ts)}`, runs: lit(r, formatComm(m).map((g) => stripAnsi(g.text)).join(''), r.k.c.ink), ink: channelInk(m.channel, r.light, r.bg) }, x, w) });
    }
    this.found = { key, list };
    return list;
  }

  // -------------------------------------------------------------- drawing

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const st = this.env.settings.get();
    const { comm } = st;
    const { w: cw, h: ch, dpr } = s.cell;
    const [W, H] = [cols * cw, rows * ch];
    const look = paneLook(st, this.id, s.place === 'dock');
    const em = cw / ADVANCE;
    const k = ui.commInk(paneInk(st, t, look), paneBorder(look.color, st.appearance.bg), paneEffectiveBg(look.color, st.appearance.bg), s.cell, em);
    const bg = mix(paneContentBg(look.color, st.appearance.bg, look.glass), '#000000', EDGE_SHADE);
    const stamp = `${cw}|${ch}|${dpr}|${t.light}|${bg}|${k.back}|${k.self}|${k.dim}|${k.c.ink}|${st.appearance.boldBright}|${t.ansi.join()}`;
    const p: Pass = { s, k, t, light: t.light, bg, now: this.env.now(), stamp };
    const { chats } = this;
    if (chats.open === null || (chats.open !== PUBLIC && chats.open !== GROUP && !chats.chat(chats.open))) chats.setOpen(PUBLIC);
    const open = chats.open!;
    const put = (key: string, state: string, to: ui.Corner, make: (p: ui.Corner) => Svg, cut?: Rect): void => {
      const at = { x: Math.floor(to.x), y: Math.floor(to.y) };
      const part = { x: to.x - at.x, y: to.y - at.y };
      s.sheets.push({ ...this.parts.get(key, `${state}|${part.x.toFixed(2)}|${part.y.toFixed(2)}|${stamp}`, () => make(part)), at, ...(cut ? { cut } : {}) });
    };

    const l = this.spineDrag?.to ?? columnLayout(W, comm.listWidth, comm.folded, ch);
    const column = l.mode === 'folded' ? 0 : l.width;
    this.at = { column, spine: column, width: column > 0 ? W : 0, cw, ch, thread: { x: 0, y: 0, w: 0, h: 0 }, card: null };
    if (column > 0) this.column(p, put, l, H, rows < COMPACT_ROWS);

    // The thread's side: a row of its own for the top bar when folded or searching.
    const main = column > 0 ? column + 7 : 0;
    const [x0, x1] = [main + 0.15 * em, W - 0.25 * em];
    const room = Math.max(0, x1 - x0);
    const head = s.titled ? 0 : ch;
    const barTop = s.titled ? 0.2 * em : ch + 0.1 * em;
    const folded = column === 0;
    const q = this.query?.trim().toLowerCase() ?? '';
    const own = folded || q !== '';
    const to = this.replyTo();
    const cardH = ui.replyHeight(k);
    let foot = H - 0.25 * em;
    if (to) {
      const y = foot - cardH;
      const ink = open === GROUP ? k.self : this.ink(p, to);
      this.at.card = { x: x0, y, w: room, h: cardH };
      put('reply', `${room}|${ink}`, { x: x0, y }, (c) => ui.reply(k, c, room, ink));
      s.fields.push({
        id: REPLY, x: (x0 + 2 + 0.5 * em) / cw, y: ui.fieldTop(k, y + 0.15 * em) / ch, w: Math.max(1, (room - 2 - em) / cw), value: this.reply,
        placeholder: open === GROUP ? 'Tell the group…' : `Reply to ${to}…`, max: 500, fg: hex(k.hot), bg: 0xff000000, keys: [], ink: [hex(mixSrgb(k.dim, 0.72, k.float)), hex(k.self)],
      });
      foot = y - 0.3 * em;
    }
    const top = own ? 2.1 * em + head : 0;
    const box: Rect = { x: x0, y: top, w: room, h: Math.max(0, foot - top) };
    const [bx, bw] = [x0 + 0.1 * em, Math.max(4 * cw, room - 0.2 * em)];
    const padTop = own ? 0.1 * em : 2.1 * em + head;
    const go = new Map<string, string>();
    if (q) this.laid = this.results(p, q, bx, bw, box, padTop, go);
    else this.laid = this.thread(p, this.viewItems(open), open, bx, bw, box, padTop);

    // Talk below the view, counted.
    let more = 0;
    let pill: { w: number; h: number; gap: number } | null = null;
    if (!q && this.up > 2) {
      const items = this.viewItems(open);
      pill = ui.moreSize(k, '↓ 0 new');
      box.h = Math.max(0, box.h - pill.h - pill.gap);
      const seen = this.laid.filter((b) => b.y + b.b.h <= box.y + box.h + 1).at(-1);
      const last = seen ? items.findIndex((it) => `m${nameOf(it)}` === seen.id) : -1;
      more = items.length - 1 - last;
    }
    this.at.thread = box;
    const ptr = s.over === null && s.pointer ? { x: s.pointer.x * cw, y: s.pointer.y * ch } : null;
    for (const { id, b, y } of this.laid) {
      const target = go.get(id);
      const over = b.lights && (target !== undefined ? s.over === id : ptr !== null && !this.marking && inBox(box, ptr.x, ptr.y) && inBox({ ...b.box, y: y + b.box.y }, ptr.x, ptr.y));
      // (A block is made anew when anything in it changes.)
      put(id, `${this.nth(b)}|${over}`, { x: 0, y }, () => b.draw(over), box);
      if (target === undefined) continue;
      const [a, z] = [Math.max(box.y, y + b.box.y), Math.min(box.y + box.h, y + b.box.y + b.box.h)];
      if (z > a) s.spot(b.box.x, a, b.box.w, z - a, id, '', () => this.openView(target));
    }
    this.marks(s, k, box);
    if (pill) {
      const text = `↓ ${more} new`;
      const size = ui.moreSize(k, text);
      const at = { x: x0 + (room - size.w) / 2, y: foot - size.h };
      put('more', text, at, (c) => ui.more(k, c, text));
      s.spot(at.x, at.y, size.w, size.h, 'more', '', () => {
        this.up = 0;
        this.env.changed(this);
      });
    }
    this.topBar(p, put, open, folded, x0, barTop, room);
    this.parts.sweep();
    this.env.wake(this, p.now + 30_000);
  }

  private count = 0;
  private readonly numbers = new WeakMap<object, number>();
  private nth(b: object): number {
    let n = this.numbers.get(b);
    if (n === undefined) this.numbers.set(b, (n = ++this.count));
    return n;
  }

  /** The marked text's ground, over the letters: nothing is painted again for it. */
  private marks(s: Scene, k: ui.CommInk, box: Rect): void {
    for (const { id, b, from, to } of this.parted(true)) {
      const y0 = this.laid.find((l) => l.id === id)!.y;
      const { flow, x, y } = b.text!;
      const lh = 1.3 * flow.size;
      flow.lines.forEach((l, n) => {
        const [i, j] = [Math.max(from, l.from), Math.min(to, l.to)];
        if (j <= i) return;
        const [a, z] = [Math.max(box.y, y0 + y + n * lh), Math.min(box.y + box.h, y0 + y + (n + 1) * lh)];
        const left = x + l.xs[i - l.from]!;
        if (z > a) s.rect(left / k.cw, a / k.ch, (x + l.xs[j - l.from]! - left) / k.cw, (z - a) / k.ch, 0x4a80c8, k.c.light ? 0.3 : 0.45);
      });
    }
  }

  private results(p: Pass, q: string, x: number, w: number, box: Rect, padTop: number, go: Map<string, string>): Laid[] {
    const gap = ui.hitGap(p.k);
    const list = this.hits(q).map((h) => {
      const state = `${p.stamp}|${x}|${w}|${h.go ? agoText(this.chats.chat(h.go)?.lastNear ?? 0, p.now) : ''}`;
      const had = this.blocks.get(h);
      const b = had?.state === state ? had.b : h.make(p, x, w);
      if (had?.b !== b) this.blocks.set(h, { state, b });
      if (h.go) go.set(h.id, h.go);
      return { id: h.id, b };
    });
    this.all = { ids: () => list.map((h) => h.id), block: (i) => list[i]!.b };
    const total = list.reduce((a, h) => a + h.b.h + gap, -gap) + padTop + 0.3 * p.k.em;
    this.most.hits = Math.max(0, Math.ceil(total - box.h));
    this.hitTop = Math.min(this.hitTop, this.most.hits);
    let y = box.y + padTop - this.hitTop;
    const out: Laid[] = [];
    for (const h of list) {
      if (y + h.b.h > box.y && y < box.y + box.h) out.push({ ...h, y: Math.round(y) });
      y += h.b.h + gap;
    }
    return out;
  }

  /** The search; folded, the button for the chats and the open one's name too. */
  private topBar(p: Pass, put: Put, open: string, folded: boolean, x0: number, y: number, room: number): void {
    const { s, k } = p;
    const { em } = k;
    const { chats } = this;
    const d = 1.7 * em;
    const gap = 0.35 * em;
    let x = x0;
    const searching = this.query !== null;
    if (folded) {
      const others = (open !== PUBLIC && chats.publicUnread > 0) || (open !== GROUP && chats.groupUnread > 0) || chats.unreadTotal > 0;
      const show = (): void => this.env.settings.update({ comm: { folded: false } });
      put('unfold', `${others}|${s.over === 'unfold'}`, { x, y }, (c) => ui.unfold(k, c, s.over === 'unfold', others));
      s.spot(x, y, d, d, 'unfold', '', show);
      x += d + gap;
      if (!searching) {
        const e = this.markOf(p, open);
        const w = ui.chipWidth(k, e.name, room * 0.6);
        put('chip', `${e.name}|${e.ink}|${e.tokens?.key}|${w}`, { x, y }, (c) => ui.chip(k, c, e, w));
        s.spot(x, y, w, d, 'chip', '', show);
      }
    }
    if (this.env.still) return;
    const w = searching ? Math.max(2 * d, x0 + room - x) : d;
    const at = x0 + room - w;
    const over = s.over === 'find' || s.over === 'unfind' ? s.over : null;
    put('search', `${w}|${searching}|${over}`, { x: at, y }, (c) => ui.search(k, c, w, searching, over));
    s.spot(at, y, d, d, 'find', '', () => this.openSearch());
    if (!searching) return;
    s.spot(at + w - d, y, d, d, 'unfind', '', () => this.closeSearch());
    s.fields.push({ id: SEARCH, x: (at + d) / k.cw, y: ui.fieldTop(k, y + (d - 1.3 * em) / 2) / k.ch, w: Math.max(1, (w - 2 * d) / k.cw), value: this.query!, placeholder: 'Search names and messages', max: 200, fg: hex(k.hot), bg: 0xff000000, keys: [], ink: [hex(k.dim), hex(k.self)] });
  }

  /** The mark of a view: its name, colour, letter, icon and tokens. */
  private markOf(p: Pass, view: string): Pick<ui.Entry, 'name' | 'ink' | 'initial' | 'icon' | 'tokens'> {
    // (Folded, the Group's own icon and not its tokens.)
    if (view === PUBLIC || view === GROUP) return { name: view === PUBLIC ? 'Public' : 'Group', ink: p.k.self, initial: '', icon: view === PUBLIC ? 'town' : 'people', tokens: null };
    const c = this.chats.chat(view)!;
    const ink = personInk(c.color, p.light, p.bg, p.k.self);
    const face = this.tokenOf(commSlot(c.name, false, false), inkRing(ink));
    return { name: c.name, ink, initial: initialOf(c.name), icon: null, tokens: face && { key: face.key, lead: face, small: [], more: 0 } };
  }

  /** Public, Group and the private chats, and the spine beside them. */
  private column(p: Pass, put: Put, l: ColumnLayout, H: number, compact: boolean): void {
    const { s, k, now } = p;
    const { em } = k;
    const { chats } = this;
    const { open } = chats;
    const { comm } = this.env.settings.get();
    const o: ui.ColumnForm = { list: l.mode === 'list', compact };
    const x = 0.15 * em;
    const w = l.width - x;
    const h = ui.entryHeight(k, o);
    const show = (key: string, e: ui.Entry, y: number, tip: string, list: Rect | null, fade: Omit<ui.Fade, 'y'> | null): void => {
      const name = `e-${key}`;
      const over = s.over === name;
      // Only where its end is faded does its place matter.
      const edge = 2.2 * em;
      const f = list && fade && ((fade.up && y < list.y + edge) || (fade.down && y + h > list.y + list.h - edge)) ? { ...fade, y: list.y - y } : null;
      const state = `${o.list}${compact}${w}|${e.name}|${e.ink}|${e.tokens?.key}|${o.list ? `${e.age}|${e.snip}` : ''}|${e.badge}|${e.selected}|${e.dim}|${over}|${f && JSON.stringify(f)}`;
      put(name, state, { x, y }, (c) => ui.entry(k, c, e, o, w, over, f), list ?? undefined);
      const [a, z] = list ? [Math.max(list.y, y), Math.min(list.y + list.h, y + h)] : [y, y + h];
      if (z > a) s.spot(x, a, w - 3, z - a, name, o.list ? '' : tip, () => this.openView(key));
    };
    const said = (e: ChatEntry | undefined): string => (e ? snippet(e.msg, e.mine, true) : '');
    const publics = this.viewItems(PUBLIC) as readonly ChatEntry[];
    const lastPublic = publics.at(-1);
    let lastGroup: ChatEntry | undefined;
    for (let i = chats.groupView.length - 1; i >= 0 && !lastGroup; i--) lastGroup = entryOf(chats.groupView[i]!) ?? undefined;
    const roster = [...chats.rosterKeys].map((key) => chats.chat(key)?.name ?? cleanName(key)).join(', ');
    const number = (n: number): string | null => (n > 0 ? (n > 99 ? '99+' : `${n}`) : null);
    let y = 0.2 * em;
    show(PUBLIC, { ...this.markOf(p, PUBLIC), age: lastPublic ? ago(lastPublic.msg.ts, now) : '', snip: said(lastPublic), badge: number(chats.publicUnread), selected: open === PUBLIC, dim: false }, y, 'Public channels', null, null);
    y += h + 2;
    const grouped = chats.hasGroup;
    show(GROUP, {
      ...this.markOf(p, GROUP), tokens: this.cluster(), age: grouped && lastGroup ? ago(lastGroup.msg.ts, now) : '', snip: !grouped ? 'Not in a group' : lastGroup ? said(lastGroup) : roster,
      badge: chats.groupUnread > 0 && open !== GROUP ? '' : null, selected: open === GROUP, dim: !grouped,
    }, y, grouped ? `Group: ${roster}` : 'Not in a group', null, null);
    y += h;
    const air = (compact ? 0.25 : 0.45) * em;
    put('gap', `${w}`, { x, y: y + air }, (c) => ui.gapLine(k, c, w));
    y += 2 * air + 1;

    const list: Chat[] = chats.chats(comm.chatWindow, now);
    const box: Rect = { x: 0, y, w: l.width, h: Math.max(0, H - 0.2 * em - y) };
    const total = list.length * (h + 2) - 2 + 0.45 * em;
    this.most.col = Math.max(0, Math.ceil(total - box.h));
    this.colUp = Math.min(this.colUp, this.most.col);
    const top = this.most.col ? box.y + box.h - total + this.colUp : box.y;
    // Six tenths of an entry in view and it counts as seen.
    const away = list.map((_, i) => {
      const at = top + i * (h + 2);
      return Math.min(at + h, box.y + box.h) - Math.max(at, box.y) >= 0.6 * h ? 0 : at < box.y ? -1 : 1;
    });
    const fade = { h: box.h, up: away.includes(-1), down: away.includes(1) };
    list.forEach((c, i) => {
      const at = top + i * (h + 2);
      if (at + h <= box.y || at >= box.y + box.h) return;
      const last = c.entries.at(-1);
      show(c.key, { ...this.markOf(p, c.key), age: ago(c.lastNear, now), snip: last ? snippet(last.msg, last.mine) : '', badge: number(c.unread), selected: open === c.key, dim: false }, at, `${c.name} · ${agoText(c.lastNear, now)}`, box, fade);
    });
    for (const [up, on] of [[true, fade.up], [false, fade.down]] as const) {
      if (!on) continue;
      const dot = list.some((c, i) => away[i] === (up ? -1 : 1) && c.unread > 0);
      put(up ? 'up' : 'down', `${dot}`, { x: x + (w - 1.5 * em) / 2, y: up ? box.y : box.y + box.h - em }, () => ui.chevron(k, up, dot));
    }

    // The spine shows under the pointer and while it is dragged.
    const px = s.pointer && s.over === null ? s.pointer.x * k.cw : null;
    if (!this.spineDrag && (px === null || !this.onSpine(px))) return;
    const near = this.spineDrag !== null || Math.abs(s.pointer!.y * k.ch - H / 2) <= 0.8 * em;
    put('spine', `${H}|${near}`, { x: l.width, y: 0 }, () => ui.spine(k, H, near));
  }
}
type Put = (key: string, state: string, at: ui.Corner, make: (p: ui.Corner) => Svg, cut?: Rect) => void;
