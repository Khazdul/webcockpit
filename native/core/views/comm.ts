// Comm: Public, Group and the private chats, with a reply line. The model
// and the archive are the web client's (src/gmcp/comm-chats.ts,
// comm-archive.ts); the flow of data mirrors src/panes/comm.ts.

import { type StyleRun, gmcpKey } from '../../../src/core/types';
import type { Bus } from '../../../src/core/bus';
import { type CommMessage, formatComm, parseAnsi, parseChannelText, publicShows } from '../../../src/gmcp/comm';
import { CommArchive } from '../../../src/gmcp/comm-archive';
import { type ChatEntry, CommChats, type GroupItem } from '../../../src/gmcp/comm-chats';
import { SEP_GAP_MS, ago, channelInk, clock, personInk } from '../../../src/panes/comm-view';
import { type PaneTheme, paneColor } from '../../../src/panes/pane-theme';
import type { FieldEvent } from '../../../src/panes/script-pane';
import type { Pane } from '../cockpit';
import { BOLD, type Scene, fit, hex } from '../scene';
import type { PaneEnv } from './builtin';

/** As the web's pane (src/panes/comm.ts). */
const COMM_HISTORY_MAX = 1000;
const PUBLIC = 'public';
const GROUP = 'group';
const SELF = '#ffd38a';
/** One word, not an enemy's `*Name*`: a tell reaches it. */
const tellable = (name: string): boolean => /^[^\s*]+$/.test(name);

type Bit = { text: string; color: number; bold: boolean };
type Row = Bit[];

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
  /** Rows scrolled up from the newest. */
  private up = 0;
  private room = 0;
  private total = 0;

  constructor(
    private readonly env: PaneEnv,
    bus: Bus,
    openDb: () => Promise<IDBDatabase>,
  ) {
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
    env.game.subscribe((part) => part === 'group' && this.syncRoster());
  }

  title = (): string => 'Comm';

  // ---------------------------------------------------------------- data

  private onGmcp(key: string, data: unknown): void {
    if (key === 'comm.channel.text') {
      const t = parseChannelText(data);
      if (t) this.add({ ...t, ts: Date.now() });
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
    if (this.rosterSeen) chats.setRoster(this.roster, Date.now());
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
    this.chats.setRoster(names, Date.now());
    this.env.changed(this);
  }

  // --------------------------------------------------------------- mouse, keys

  private openView(key: string): void {
    this.chats.setOpen(key);
    this.up = 0;
    this.reply = '';
    this.env.changed(this);
  }

  onWheel(_dx: number, dy: number): boolean {
    const to = Math.max(0, Math.min(this.total - this.room, this.up - dy));
    if (to === this.up) return false;
    this.up = to;
    return true;
  }

  private replyTo(): string | null {
    const open = this.chats.open;
    if (open === GROUP) return 'group';
    const name = open === null || open === PUBLIC ? null : this.chats.chat(open)?.name;
    return name && tellable(name) ? name : null;
  }

  onField(_id: number, e: FieldEvent): void {
    if (e.type === 'change') this.reply = e.text;
    if (e.type !== 'submit') return;
    const text = e.text.trim();
    const to = this.replyTo();
    if (!text || !to || !this.env.playing()) return;
    this.reply = '';
    this.env.send(`tell ${to} ${text}`);
  }

  // -------------------------------------------------------------- drawing

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const comm = this.env.settings.get().comm;
    const now = Date.now();
    const label = hex(t.ramp.label);
    const text = hex(t.ramp.vtext);
    const self = t.light ? text : hex(SELF);
    const { chats } = this;
    const open = chats.open ?? PUBLIC;
    const ink = (name: string): number => {
      const css = personInk(chats.colorOf(name), t.light, t.bg, '');
      return css ? hex(css) : self;
    };

    // Who to read: a column where there is room, else a row.
    const people = chats.chats(comm.chatWindow, now);
    const views = [
      { key: PUBLIC, name: 'Public', unread: chats.publicUnread, color: text, at: 0 },
      ...(chats.hasGroup || chats.groupView.length > 0 || open === GROUP ? [{ key: GROUP, name: 'Group', unread: chats.groupUnread, color: text, at: 0 }] : []),
      ...people.reverse().map((c) => ({ key: c.key, name: c.name, unread: c.unread, color: ink(c.name), at: c.lastNear })),
    ];
    const wide = cols >= 40 && rows >= 4;
    const col = wide ? Math.min(16, Math.floor(cols * 0.3)) : 0;
    let x = 0;
    views.forEach((v, i) => {
      const count = v.unread > 0 ? ` ${v.unread}` : '';
      const w = wide ? col : v.name.length + count.length + 2;
      const [vx, vy] = wide ? [0, i] : [x, 0];
      x += w;
      if (vy >= rows || vx + w > cols) return;
      if (v.key === open) s.rect(vx, vy, w, 1, hex(t.ramp.track));
      const age = wide && v.at ? ago(v.at, now) : '';
      s.text(vx + 1, vy, fit(v.name, w - 1 - Math.max(count.length, age ? age.length + 1 : 0)), v.color, v.key === open || v.unread ? BOLD : 0);
      if (count) s.right(vx + w - (wide ? 0.5 : 1), vy, count, 0xd4a04e, BOLD);
      else if (age) s.right(vx + w - 0.5, vy, age, label);
      s.hot({ x: vx, y: vy, w, h: 1, go: () => this.openView(v.key) });
    });
    if (wide) s.rect(col + 0.45, 0, 0.08, rows, hex(t.ramp.track));

    const left = wide ? col + 1 : 0;
    const top = wide ? 0 : 1;
    const to = this.replyTo();
    const bottom = rows - (to ? 1 : 0);
    if (to) {
      const placeholder = open === GROUP ? 'Tell the group…' : `Reply to ${to}…`;
      s.fields.push({ id: 1, x: left, y: rows - 1, w: cols - left, value: this.reply, placeholder, max: 500, fg: text, bg: hex(t.ramp.track), keys: [] });
    }

    // The talk, from the newest up, as far as it shows.
    const width = cols - left;
    this.room = bottom - top;
    const items: (ChatEntry | GroupItem)[] =
      open === PUBLIC ? chats.publicEntries.filter((e) => publicShows(comm, e.msg)) : open === GROUP ? [...chats.groupView] : [...(chats.chat(open)?.entries ?? [])];
    const when = (it: ChatEntry | GroupItem): number => ('msg' in it ? it.msg.ts : it.kind === 'msg' ? it.entry.msg.ts : it.note.ts);
    const drawn: Row[] = [];
    let i = items.length - 1;
    for (; i >= 0 && drawn.length < this.room + this.up; i--) {
      const it = items[i]!;
      const block: Row[] = [];
      const prev = items[i - 1];
      if (!prev || when(it) - when(prev) > SEP_GAP_MS) block.push([{ text: `── ${clock(when(it))} `, color: hex(t.ramp.mid), bold: false }]);
      if (!('msg' in it) && it.kind === 'note') block.push([{ text: `${it.note.name} ${it.note.kind} the group`, color: label, bold: false }]);
      else {
        const m = 'msg' in it ? it.msg : (it as { entry: ChatEntry }).entry.msg;
        const verb = hex(channelInk(m.channel, t.light, t.bg));
        const bits: Bit[] = [];
        for (const g of formatComm(m)) {
          const p = parseAnsi(g.text);
          const base = g.role === 'verb' ? verb : g.role === 'talkerYou' ? self : g.role === 'talkerOther' ? ink(p.text.trim()) : text;
          bits.push(...styled(p.text.replace(/\n/g, ' '), p.runs, base, g.role === 'talkerOther' || g.role === 'talkerYou', t));
        }
        block.push(...wrapBits(bits, width));
      }
      drawn.unshift(...block);
    }
    // Rows not laid out count as one each: enough to go on scrolling.
    this.total = drawn.length + i + 1;
    const end = drawn.length - Math.min(this.up, Math.max(0, drawn.length - this.room));
    const seen = drawn.slice(Math.max(0, end - this.room), end);
    seen.forEach((row, n) => {
      let rx = left;
      for (const b of row) rx = s.text(rx, bottom - seen.length + n, b.text, b.color, b.bold ? BOLD : 0);
    });
    if (this.up > 0) s.right(cols, bottom - 1, ` ↓ ${this.up} below`, 0xd4a04e);
    this.env.wake(this, now + 30_000);
  }
}

function styled(text: string, runs: readonly StyleRun[], base: number, bold: boolean, t: PaneTheme): Bit[] {
  const out: Bit[] = [];
  let at = 0;
  for (const r of [...runs, { start: text.length, end: text.length } as StyleRun]) {
    if (r.start > at) out.push({ text: text.slice(at, r.start), color: base, bold });
    if (r.end > r.start) out.push({ text: text.slice(r.start, r.end), color: r.fg === undefined ? base : hex(paneColor(r.fg, t.ansi, t.ramp)), bold: bold || !!r.bold });
    at = r.end;
  }
  return out;
}

/** Words onto rows of `w` cells, two cells in after the first. */
function wrapBits(bits: readonly Bit[], w: number): Row[] {
  const rows: Row[] = [[]];
  let x = 0;
  const put = (b: Bit, text: string): void => {
    rows[rows.length - 1]!.push({ ...b, text });
    x += text.length;
  };
  for (const b of bits) {
    for (let word of b.text.match(/ +|[^ ]+/g) ?? []) {
      if (x + word.length > w) {
        if (word[0] === ' ') continue;
        if (x > 2) {
          rows.push([{ ...b, text: '  ' }]);
          x = 2;
        }
        for (; word.length > w - x && w > 4; word = word.slice(w - 2)) {
          put(b, word.slice(0, w - x));
          rows.push([{ ...b, text: '  ' }]);
          x = 2;
        }
      }
      put(b, word);
    }
  }
  return rows;
}
