// What the desktop is asked to tell the player while no window of the app
// has the keys (notes/lab/notices.md). Two parts, with no page and no clock
// of their own: `NoticeWatch` hears what happens and says what is worth a
// word, `NoticeBoard` makes few notices of many words. The window sends them
// (app/src/notices.rs). Nothing here runs before the game's text is out.
//
// Five kinds (core/lab.ts):
//   comm       tells, whispers and questions to you, an emote or a social at
//              you, your name in any channel; never your own words
//   character  attacked, under a third of your HP, stunned, poisoned, dead, a level, an achievement
//   group      somebody at a quarter or less, joined, left, died
//   timers     what the Timers pane signals as ending soon, and what ended
//   client     the connection, a text from the game, scripts, a new version

import type { Bus } from '../../src/core/bus';
import { type UiMessage, gmcpKey } from '../../src/core/types';
import { type CommText, actionAtYou, cleanName, isGroupTell, messageBody, parseChannelText, stripAnsi, toYou } from '../../src/gmcp/comm';
import { vitalPct } from '../../src/gmcp/group';
import { vitalTone } from '../../src/gmcp/vital-tone';
import type { GameState } from '../../src/gmcp/state';
import { REASON_USER_DISCONNECT, REASON_USER_RECONNECT } from '../../src/net/session';
import { type RunEvent, splitPcName } from '../../src/runs/events';
import type { TimersSettings } from '../../src/settings/types';
import { type TimerGroup, TIMER_GROUPS, exactText, isTimed, remainingMs } from '../../src/timers/entry';
import type { NoticeKind } from './lab';

export type NoticeWire =
  /** key, title, body, whether it hurries, how many things the player has not seen. */
  ['notice', string, string, string, boolean, number] | ['unnotice', string]; // that key's; '': all

export interface Told {
  kind: NoticeKind;
  /** What it is about: one notice stands for each. */
  key: string;
  title: string;
  body: string;
  /** The title of several, and then every body is a line of its own. Without: the last word stands. */
  many?: (n: number) => string;
  urgent?: boolean;
}

/** So long a word waits for more of its kind. */
export const GATHER_MS = 400;
/** And so long when its notice stands already: it does not flicker. */
export const AGAIN_MS = 1500;
/** The same words about the same thing are not said again for so long. */
export const SAME_MS = 60_000;
/** Notices of one kind at a time; the rest share one. */
const MOST = 3;
const LINES = 3;
const WIDE = 220;

interface Standing {
  last: Told;
  bodies: string[];
  n: number;
  /** Shown to the player. */
  shown: boolean;
  timer: unknown;
}

const cut = (s: string): string => (s.length > WIDE ? `${s.slice(0, WIDE - 1).trimEnd()}…` : s);

export class NoticeBoard {
  private readonly on = new Map<string, Standing>();
  private readonly said = new Map<string, number>();
  private gone = false;

  constructor(
    private readonly h: {
      out(w: NoticeWire): void;
      now(): number;
      later(fn: () => void, ms: number): unknown;
      cancel(timer: unknown): void;
    },
  ) {}

  /** No window of the app has the keys. */
  get away(): boolean {
    return this.gone;
  }
  /** The app got the keys, or lost them. */
  keys(has: boolean): void {
    if (this.gone === !has) return;
    this.gone = !has;
    if (!has) return;
    const any = [...this.on.values()].some((s) => s.shown);
    for (const s of this.on.values()) this.h.cancel(s.timer);
    this.on.clear();
    this.said.clear();
    if (any) this.h.out(['unnotice', '']);
  }
  tell(t: Told): void {
    if (!this.gone) return;
    const now = this.h.now();
    const same = `${t.key}\n${t.title}\n${t.body}`;
    if (now - (this.said.get(same) ?? -Infinity) < SAME_MS) return;
    for (const [k, at] of this.said) if (now - at >= SAME_MS) this.said.delete(k);
    this.said.set(same, now);
    let key = t.key;
    // (Six people who talk at once are not six notices. One that hurries has its own.)
    if (!this.on.has(key) && t.many && [...this.on].filter(([k, s]) => s.last.kind === t.kind && !k.endsWith(':more')).length >= MOST) {
      key = `${t.kind}:more`;
      t = { ...t, body: t.body ? `${t.title}: ${t.body}` : t.title, title: t.title, many: (n) => `${n} more` };
    }
    const s = this.on.get(key) ?? { last: t, bodies: [], n: 0, shown: false, timer: null };
    s.last = t;
    s.n++;
    s.bodies = t.many ? [...s.bodies, cut(t.body)].filter(Boolean).slice(-LINES) : [cut(t.body)];
    this.on.set(key, s);
    s.timer ??= this.h.later(() => this.show(key), t.urgent ? 0 : s.shown ? AGAIN_MS : GATHER_MS);
  }
  /** It is no more so. */
  drop(key: string): void {
    const s = this.on.get(key);
    if (!s) return;
    this.h.cancel(s.timer);
    this.on.delete(key);
    if (s.shown) this.h.out(['unnotice', key]);
  }
  private show(key: string): void {
    const s = this.on.get(key);
    if (!s) return;
    s.timer = null;
    s.shown = true;
    const { last } = s;
    const n = [...this.on.values()].reduce((a, q) => a + (q.shown ? q.n : 0), 0);
    this.h.out(['notice', key, s.n > 1 && last.many ? last.many(s.n) : last.title, s.bodies.join('\n'), !!last.urgent, n]);
  }
}

// ------------------------------------------------------------------ words

/** Your name as a word of its own. */
export function names(text: string, self: string): boolean {
  if (self.length < 2) return false;
  return text.toLowerCase().split(/[^\p{L}]+/u).includes(self.toLowerCase());
}

const HOW: Readonly<Record<string, string>> = { tells: 'tells you', whispers: 'whispers to you', questions: 'asks you' };
const SAYS: Readonly<Record<string, string>> = { tells: 'tells the group', says: 'says', tales: 'narrates', yells: 'yells', prayers: 'prays', songs: 'sings', questions: 'asks', whispers: 'whispers' };

/** What a message is to the player, or null: it is not to them. `self`: the character's name. */
export function said(m: CommText, self: string): Told | null {
  const talker = m.talker.trim().toLowerCase();
  if (!talker || talker === 'you' || (self && talker === self.toLowerCase())) return null;
  const who = cleanName(m.talker);
  const one = (title: string, body: string): Told => ({ kind: 'comm', key: `comm:${who.toLowerCase()}`, title, body, many: (n) => `${n} from ${who}` });
  if (m.channel === 'emotes' || m.channel === 'socials') return actionAtYou(m, self.toLowerCase()) ? one(who, stripAnsi(m.text).trim()) : null;
  const body = stripAnsi(messageBody(m)).trim();
  const plain = stripAnsi(m.text);
  const to = plain.slice(0, Math.max(0, plain.indexOf("'")));
  const tell = m.channel === 'tells' && !isGroupTell(m);
  if (tell || toYou(m) || (to && names(to, 'you'))) return { ...one(`${who} ${HOW[m.channel] ?? `${SAYS[m.channel] ?? 'says'} to you`}`, body), ...(tell ? { many: (n) => `${n} tells from ${who}` } : {}) };
  return names(body, self) ? one(`${who} ${SAYS[m.channel] ?? 'says'}`, body) : null;
}

// -------------------------------------------------------------- the watch

/** Under this share of the HP the character is badly hurt, and over the other no more. */
const HURT = 1 / 3;
const WELL = 0.5;
const DOWN = new Set(['stunned', 'incapacitated', 'dying', 'mortally wounded']);
/** What the trackers say of a timer that ended by itself (src/timers/tracker.ts). */
const ENDS = /^ (down|decayed|faded|expired)\b/;
const ENDED: Readonly<Record<string, TimerGroup>> = { SPELL: 'spell', BUFF: 'buff', DEBUFF: 'debuff', HERB: 'herb', STORE: 'stored', BLIND: 'blind', CHARM: 'charm' };

export interface WatchHost {
  bus: Bus;
  game: GameState;
  runs: { subscribe(fn: (e: RunEvent) => void): unknown };
  board: NoticeBoard;
  on(): { on: boolean; kinds: Record<NoticeKind, boolean> };
  timers(): TimersSettings;
  /** Of a newer version, or null (core/update.ts `tip`). */
  version(): string | null;
  now(): number;
  later(fn: () => void, ms: number): unknown;
  cancel(timer: unknown): void;
}
const list = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}` : (names[0] ?? ''));
const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export class NoticeWatch {
  /** What came since the last look: worked out after the text is out. */
  private news: (() => void)[] = [];
  private stale = true;
  private hurt = false;
  private foe: string | null = null;
  private down = '';
  private poison = false;
  private mates: Map<number, { name: string; type: string; low: boolean }> | null = null;
  private readonly dead = new Map<string, number>();
  private left: { names: string[]; timer: unknown } | null = null;
  private readonly warned = new Map<string, number>();
  private wake: unknown = null;
  private version = '';
  private playing = false;
  /** The character's, also when a lost connection has cleared the game's. */
  private name = '';

  constructor(private readonly h: WatchHost) {
    const { bus, game } = h;
    const later = (fn: () => void): void => void this.news.push(fn);
    bus.on('gmcp', (m) => {
      const key = gmcpKey(m);
      if (key === 'comm.channel.text') h.board.away && later(() => this.comm(m.data));
      else if (key === 'mume.client.edit' || key === 'mume.client.view') h.board.away && later(() => this.letter(m.data, key.endsWith('edit')));
    });
    bus.on('ui.message', (m) => h.board.away && later(() => this.message(m)));
    h.runs.subscribe((e) => h.board.away && later(() => this.run(e)));
    game.subscribe((part) => (this.stale ||= part !== 'clock'));
    bus.on('link.rtt', ({ suspect }) => {
      if (!suspect) h.board.drop('client:slow');
      else if (this.playing) this.say({ kind: 'client', key: 'client:slow', title: 'MUME does not answer', body: 'The link may be lost.' });
    });
    bus.on('conn.state', ({ state, prev, reason, replay }) => {
      if (replay) return;
      this.playing = state === 'playing';
      if (state === 'connecting') (this.forget(), (this.name = ''));
      if (state !== 'disconnected' || (prev !== 'playing' && prev !== 'login')) return;
      this.forget();
      h.board.drop('client:slow');
      if (reason === REASON_USER_DISCONNECT || reason === REASON_USER_RECONNECT) return;
      const bye = /^Core\.Goodbye(?:: (.*))?$/.exec(reason ?? '');
      if (bye) return this.say({ kind: 'client', key: 'client:link', title: `${this.self || 'You'} left the game`, body: stripAnsi(bye[1] ?? '') });
      this.say({ kind: 'client', key: 'client:link', title: 'The connection is lost', body: prev === 'playing' ? `${this.self || 'Your character'} may still stand in the game.` : 'You were not in the game yet.', urgent: prev === 'playing' });
    });
  }
  private get self(): string {
    return (this.name = this.h.game.char.view().name ?? this.name);
  }
  private forget(): void {
    [this.hurt, this.foe, this.down, this.poison, this.mates] = [false, null, '', false, null];
    this.stale = true;
    if (this.left) this.h.cancel(this.left.timer);
    this.left = null;
    this.warned.clear();
  }
  private wants(kind: NoticeKind): boolean {
    const n = this.h.on();
    return n.on && n.kinds[kind];
  }
  private say(t: Told): void {
    if (this.wants(t.kind)) this.h.board.tell(t);
  }

  /** The window lost the keys, or has them again. */
  keys(has: boolean): void {
    this.look(); // (what has come so far, they have seen)
    this.h.board.keys(has);
    this.timers();
  }

  /** After the text: what has changed since the last time. */
  look(): void {
    const news = this.news;
    if (news.length) {
      this.news = [];
      for (const f of news) f();
    }
    const v = this.h.version();
    if ((v ?? '') !== this.version) {
      this.version = v ?? '';
      if (v) this.say({ kind: 'client', key: 'client:version', title: 'A new version of MUME Cockpit', body: `${v.replace(/ (is|:).*/, '')} is here.` });
    }
    if (!this.stale) return;
    this.stale = false;
    if (!this.playing) return;
    this.character();
    this.group();
    if (this.h.board.away) this.timers();
  }

  private comm(data: unknown): void {
    const m = parseChannelText(data);
    const t = m && said(m, this.self);
    if (t) this.say(t);
  }
  private letter(data: unknown, edit: boolean): void {
    const title = (data as { title?: unknown } | undefined)?.title;
    this.say({ kind: 'client', key: 'client:text', title: edit ? 'The game waits for a text' : 'A text to read', body: typeof title === 'string' ? stripAnsi(title) : '', many: (n) => `${n} texts from the game` });
  }
  private message(m: UiMessage): void {
    const text = m.parts.map((p) => (typeof p === 'string' ? p : p.value)).join('');
    if (m.kind === 'event' && m.name && m.name !== 'ACHIEVEMENT') return this.say({ kind: 'client', key: `client:${m.name.toLowerCase()}`, title: up(m.name.toLowerCase()), body: text, many: (n) => `${up(m.name!.toLowerCase())}: ${n} messages` });
    // (That it could not connect is the connection's own word.)
    if (m.kind === 'warn' || m.kind === 'error') return this.say({ kind: 'client', key: 'client:trouble', title: m.kind === 'warn' ? 'Worth a look' : 'Something went wrong', body: text });
    if (m.kind !== 'state') return;
    const [name, tail] = m.parts;
    const g = ENDED[m.tag ?? ''];
    if (!g || typeof name !== 'object' || typeof tail !== 'string' || !ENDS.test(tail) || !this.shows(g)) return;
    // The one that was about to end has.
    for (const key of [...this.warned.keys()]) if (key.toLowerCase().endsWith(`\n${name.value.toLowerCase()}`)) this.h.board.drop(`timers:${key}`);
    this.say({ kind: 'timers', key: 'timers:ended', title: g === 'blind' ? `${up(name.value)} sees again` : `${up(name.value)} has ended`, body: '', many: (n) => `${n} timers have ended` });
  }
  private run(e: RunEvent): void {
    const who = this.self || 'Your character';
    if (e.type === 'char_death') {
      this.h.board.drop('character:fight');
      this.say({ kind: 'character', key: 'character:dead', title: 'You are dead', body: `${who} has died.`, urgent: true });
    } else if (e.type === 'level_up') this.say({ kind: 'character', key: 'character:level', title: `Level ${e.level}`, body: `${who} has gained a level.` });
    else if (e.type === 'achievement') this.say({ kind: 'character', key: 'character:achievement', title: 'An achievement', body: e.name, many: (n) => `${n} achievements` });
    else if (e.type === 'kill' || e.type === 'pkill') {
      const name = splitPcName(e.type === 'kill' ? e.mobName : e.name).name;
      if (![...(this.mates?.values() ?? [])].some((m) => m.type === 'ally' && m.name === name) && !this.left?.names.includes(name)) return;
      this.dead.set(name, this.h.now());
      if (this.left) this.left.names = this.left.names.filter((n) => n !== name);
      this.h.board.drop(`group:hurt:${name}`);
      this.say({ kind: 'group', key: 'group:dead', title: `${name} is dead`, body: 'Of your group.', urgent: true });
    }
  }

  private character(): void {
    const v = this.h.game.char.view();
    this.name = v.name ?? this.name;
    const { value, max, word, exact } = v.vitals.hp;
    const pct = vitalPct('hp', exact ? { value, max, word: null } : { value: null, max: null, word }).pct;
    const hits = exact && value !== null && max !== null ? `${value} of ${max} HP` : word ? `HP: ${word}` : '';
    const fight = (title: string, body: string): void => this.say({ kind: 'character', key: 'character:fight', title, body, urgent: true });
    const foe = this.h.game.group.fight().opponent;
    const by = foe ? up(foe) : '';
    if (pct !== null) {
      if (!this.hurt && pct <= HURT) fight('You are badly hurt', [hits, foe && `${hits ? foe : by} fights you`].filter(Boolean).join(', '));
      this.hurt = this.hurt ? pct < WELL : pct <= HURT;
    }
    if (foe && !this.foe && !this.hurt) fight(`${by} attacks you`, hits);
    this.foe = foe;
    const down = v.position && DOWN.has(v.position.toLowerCase()) ? v.position.toLowerCase() : '';
    if (down && !this.down) fight(`You are ${down}`, hits);
    this.down = down;
    const poison = this.h.game.group.selfFlags.poison;
    if (poison && !this.poison) this.say({ kind: 'character', key: 'character:poison', title: 'You are poisoned', body: hits, urgent: true });
    else if (!poison && this.poison) this.h.board.drop('character:poison');
    this.poison = poison;
  }

  private group(): void {
    const now = new Map(this.h.game.group.list().map((m) => [m.id, m]));
    const was = this.mates;
    const next = new Map<number, { name: string; type: string; low: boolean }>();
    const came: string[] = [];
    for (const m of now.values()) {
      const name = m.type === 'npc' ? (m.label ?? '') : splitPcName(m.name).name;
      const old = was?.get(m.id);
      const pct = vitalPct('hp', m.hp).pct;
      const tone = vitalTone(pct);
      const low = tone === 'critical' || (tone === 'low' && !!old?.low);
      if (low && !old?.low && old && name) {
        this.say({ kind: 'group', key: `group:hurt:${name}`, title: `${name} is badly hurt`, body: m.hp.value !== null && m.hp.max !== null ? `${m.hp.value} of ${m.hp.max} HP` : (m.hp.word ?? ''), urgent: true });
      } else if (!low && old?.low) this.h.board.drop(`group:hurt:${name}`);
      if (was && !old && m.type === 'ally') came.push(name);
      next.set(m.id, { name, type: m.type, low });
    }
    this.mates = next;
    if (!was) return;
    if (came.length) this.say({ kind: 'group', key: 'group:came', title: `${list(came)} joined the group`, body: '' });
    const at = this.h.now();
    const went = [...was].filter(([id, m]) => !next.has(id) && m.type === 'ally' && at - (this.dead.get(m.name) ?? -Infinity) > 10_000).map(([, m]) => m.name);
    if (!went.length) return;
    // (One who died is known as dead half a second after they are gone from the list.)
    this.left ??= { names: [], timer: this.h.later(() => this.gone(), 1200) };
    this.left.names.push(...went);
  }
  private gone(): void {
    const names = this.left?.names ?? [];
    this.left = null;
    if (names.length) this.say({ kind: 'group', key: 'group:left', title: `${list(names)} left the group`, body: '' });
  }

  /** A group turned off in Timers is not told of; but the Character card has buffs, debuffs and herblores, whatever Timers shows. */
  private shows(g: TimerGroup): boolean {
    return g === 'buff' || g === 'debuff' || g === 'herb' || this.h.timers().groups[g].enabled;
  }
  /** What ends within the pane's own warning time, once each; and when to look again. */
  private timers(): void {
    if (this.wake !== null) this.h.cancel(this.wake);
    this.wake = null;
    const s = this.h.timers();
    if (!this.h.board.away || s.signal === 'none' || !this.wants('timers')) return;
    const now = this.h.now();
    const { cells } = this.h.game.timers.view(now);
    let next = Infinity;
    const seen = new Set<string>();
    for (const g of TIMER_GROUPS) {
      if (g === 'charm' || !this.shows(g)) continue;
      for (const c of cells[g]) {
        if (!isTimed(c)) continue;
        const key = `${c.id}\n${c.name}`;
        seen.add(key);
        const left = remainingMs(c, now)!;
        const warn = left - s.warnAt * 1000;
        if (warn > 0) {
          next = Math.min(next, warn);
          this.warned.delete(key);
          continue;
        }
        if (this.warned.has(key) || left <= 0) continue;
        this.warned.set(key, c.expiresAt!);
        const of = g === 'blind' ? `${up(c.name)} soon sees again` : `${up(c.name)}${c.target ? ` on ${c.target}` : ''} is about to end`;
        this.say({ kind: 'timers', key: `timers:${key}`, title: of, body: `${exactText(left / 1000)} left` });
      }
    }
    for (const k of this.warned.keys()) if (!seen.has(k)) this.warned.delete(k);
    if (next < Infinity) this.wake = this.h.later(() => this.timers(), next + 50);
  }

  /** `#notice test`: one of each kind that is on, a few seconds from now, so that there is time to go somewhere else. */
  test(): void {
    const all: Told[] = [
      { kind: 'comm', key: 'comm:borin', title: 'Borin tells you', body: 'on my way', many: (n) => `${n} tells from Borin` },
      { kind: 'comm', key: 'comm:borin', title: 'Borin tells you', body: 'wait at the bridge', many: (n) => `${n} tells from Borin` },
      { kind: 'character', key: 'character:fight', title: 'You are badly hurt', body: '41 of 270 HP, a cave troll fights you', urgent: true },
      { kind: 'group', key: 'group:came', title: 'Borin joined the group', body: '' },
      { kind: 'timers', key: 'timers:test', title: 'Shield is about to end', body: '30s left' },
      { kind: 'client', key: 'client:text', title: 'A text to read', body: 'A letter from Thrain' },
    ];
    for (const t of all) this.say(t);
  }
}
