// Game state hub (ADR 0016 "Package notes", P1): the character, group and
// clock models, fed from the bus, shared by the panes and the input-line
// clock strip. App builds one and hands it to the panes in the
// PaneContext (`ctx.game`).
//
//   bus gmcp        → char.apply, group.apply (Char.Vitals fight fields too),
//                     clock.syncSun (Event.Sun), clock.noteMoon (Event.Moon
//                     against the moon model; diagnostics only)
//   info poll       → `applyPoll`: `game.info` (info-model.ts) and the
//                     wimpy, reset with the character and on another name;
//                     the vitals into `char` (a newer Char.Vitals wins);
//                     the affects to `timers.reconcileAffects` (stage 77
//                     H9, ADR 0166 addendum 31)
//   shields record  → `game.info.applyShields` (ADR 0166 addendum 41): a
//                     `WebCockpit.Shields` GMCP record of a replayed log
//                     (the live App writes it when the four shields
//                     change); ignored on a live connection
//   sex             → `game.sex` (sex.ts; stage 104, ADR 0207): GMCP
//                     Char.StatusVars' `sex` sets it at once and wins:
//                     while GMCP has given the character's sex, nothing
//                     below changes it. One that comes before Char.Name (or
//                     names another character) waits for that Char.Name.
//                     The fallbacks, for old runlogs and a server without
//                     the field: the sex remembered per name
//                     (`wc.charSex.v1`, the same storage), loaded at
//                     Char.Name; a `You are a male|female <own race>.`
//                     line on the bus (a plain `info` the player typed);
//                     the character record's sex (`seedSex`, stage 84).
//                     Whatever sets it is remembered, but not in a replay.
//   typed reads     → `game.info` merged (info-typed.ts, ADR 0166 addendum
//                     18 point 96): the answer to the player's own `stat`,
//                     `info`/`inf` or `info <format>` (a live `cmd.sent`,
//                     then the lines on the bus); a read counts as a poll
//   system rules    → wimpy (`Wimpy set to: N`, `Wimpy removed.`) and the
//                     clock lines (`… of the Third Age.`, `The current time
//                     is …`), installed into the script engine's system
//                     store (never in the profile): `installRules(system)`
//   MSSP            → clock.syncMssp (`mssp(vars)`, from the Session)
//   group hues      → `game.groupTable` (src/map/group.ts, stage 80, ADR
//                     0171): MMapper's member table and golden-angle hues,
//                     fed every Group.* whether the map is shown or not; the
//                     map's tokens and the Group pane take their hues from it
//   conn.state      → a new connection (`connecting`) and a live
//                     `disconnected` reset char and group (Inv §2.1); after
//                     a replay ends the state stays until the next
//                     connection starts. The clock never resets.
//
//   timers          → `game.timers` (src/timers/hub.ts, ADR 0017): the
//                     trackers behind the Timers pane, attached with the
//                     rest; App installs their rules (`timers.installRules`);
//                     after a Group.* change the members go to
//                     `timers.noteGroup` (sanctuary on others, ADR 0122)
//   affects lists   → `group.noteSelfList` (`timers.onFlagList`, ADR 0166
//                     addendum 36): the player's own `stat` / `info` list
//                     clears a stale own `wound` / `poison` flag; then a
//                     `group` change as for a Group.* message. The poll's
//                     `%f` clears a flag only once a poll answer has
//                     listed its form (addendum 37)
//
// Listeners (`subscribe`) are told which part changed; panes mark
// themselves dirty and render in the next frame.
//
// Scripts rely on char and group being current when their GMCP handler
// runs (ADR 0090 §3): the scripts' GMCP cache hands every message to
// `take` before it stores it and tells the script host, so the order of
// the bus subscriptions does not matter. `take` applies a message once:
// the bus handler here skips the one the cache already handed over.
//
// The clock is saved to `localStorage` `wc.clock` after every sync (not per
// tick), global for all characters; last writer wins (Inv §2.5).

import type { Bus } from '../core/bus';
import { type BusEvents, gmcpKey } from '../core/types';
import { CharModel } from './char';
import { CLOCK_KEY, ClockModel, loadClockState } from './clock';
import { moonEventDelta } from './gametime';
import { GroupModel } from './group';
import { GroupTable, PLAYER_COLOR } from '../map/group';
import type { InfoAnswer, PollAnswer } from './info-answer';
import { InfoModel, SHIELDS_GMCP_KEY, parseShields } from './info-model';
import { type InfoRead, TypedInfoReader } from './info-typed';
import { raceKind } from './race';
import { GroupLeader } from './group-leader';
import { SEX_LINE_START, type Sex, SexMemory, parseGmcpSex, parseSexLine } from './sex';
import { TimersHub, type TimersHubOptions } from '../timers/hub';

export { CLOCK_KEY };

export type GamePart = 'char' | 'group' | 'clock' | 'timers' | 'info';

/** What `installRules` needs from a rule store (src/script/engine RuleStore). */
export interface SystemRules {
  define(
    kind: 'action',
    pattern: string,
    body: string,
    opts: { priority?: number; fn?: (m: { args: string[]; line: { text: string } | null }) => void },
  ): unknown;
}

export interface GameStateOptions {
  /** Wall clock in ms. */
  now?: () => number;
  /** Where the clock and the characters' sex are kept (null: memory only). */
  storage?: Storage | null;
  /** Timers hub options (database, scheduler, window, trackers); `now` is shared. */
  timers?: Omit<TimersHubOptions, 'now'>;
}

export class GameState {
  readonly char = new CharModel();
  readonly group = new GroupModel();
  /** The members' hues (MMapper's table, stage 80): the map and the Group pane share them. */
  readonly groupTable = new GroupTable(PLAYER_COLOR);
  /** Who leads the group, from MUME's text (GMCP has no leader; ADR 0174). */
  readonly leader = new GroupLeader();
  readonly clock: ClockModel;
  /** The info poll's last answer (Stats and Lore, stage 77). */
  readonly info = new InfoModel();
  /** Timers trackers and their persistence (ADR 0017). */
  readonly timers: TimersHub;
  /** The character's sex: from GMCP, remembered or read; null until known. */
  sex: Sex | null = null;
  /** Whose `sex` it is (lower case). */
  private sexOf: string | null = null;
  /** `sex` came from GMCP Char.StatusVars for this character: the fallbacks change nothing. */
  private sexFromGmcp = false;
  /**
   * A StatusVars sex that came with no Char.Name yet, or naming another
   * character than Char.Name's (`name`, lower case; null: none named): it
   * is taken at the next Char.Name, if that is its character.
   */
  private pendingSex: { sex: Sex; name: string | null } | null = null;
  private readonly sexMemory: SexMemory;
  /** The player's own `stat` and `info` answers. */
  private readonly typed: TypedInfoReader;
  /** The connection is a replay: what it shows is not remembered. */
  private replay = false;
  /** A poll answer has listed a wound / a poison line (this connection): the poll may clear that flag. */
  private pollListsWound = false;
  private pollListsPoison = false;
  private readonly now: () => number;
  private readonly storage: Storage | null;
  private readonly listeners = new Set<(part: GamePart) => void>();
  private readonly unsubs: Array<() => void> = [];
  /** The last bus message applied (`take`). */
  private taken: BusEvents['gmcp'] | null = null;

  constructor(opts: GameStateOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.storage = opts.storage ?? null;
    let saved: string | null = null;
    try {
      saved = this.storage?.getItem(CLOCK_KEY) ?? null;
    } catch {
      saved = null;
    }
    this.clock = new ClockModel(loadClockState(saved, this.now()));
    this.sexMemory = new SexMemory(this.storage);
    this.typed = new TypedInfoReader({ now: this.now, read: (r) => this.applyRead(r) });
    this.timers = new TimersHub({ ...opts.timers, now: this.now });
    this.timers.subscribe(() => this.emit('timers'));
    this.timers.onFlagList((l) => {
      // The poll's `%f` (ADR 0166 addendum 37): not measured that it lists
      // `… wound at …` and `poison …` as `stat` does, and a poll that did
      // not would clear a real wound each time it answers. So the poll may
      // clear a flag only once a poll answer has itself listed that form
      // (this connection); the player's own `stat` / `info` always may.
      if (l.poll) {
        if (l.wounds.length > 0) this.pollListsWound = true;
        if (l.poison) this.pollListsPoison = true;
      }
      const clear = l.poll ? { wound: this.pollListsWound, poison: this.pollListsPoison } : undefined;
      if (this.group.noteSelfList(l, clear)) {
        this.noteGroup();
        this.emit('group');
      }
    });
  }

  /** Follows the bus (GMCP, connection state). Returns this. */
  attach(bus: Bus): this {
    this.unsubs.push(
      bus.on('gmcp', (m) => this.take(m)),
      bus.on('text.line', (l) => {
        if (l.text.startsWith(SEX_LINE_START)) this.sexLine(l.text);
        this.typed.line(l);
        if (!l.prompt && this.leader.line(l.text)) this.emit('group');
      }),
      bus.on('cmd.sent', (c) => {
        if (!c.replay && !c.secret && !this.replay) this.typed.sent(c.text);
      }),
      bus.on('conn.state', (s) => {
        this.replay = s.replay === true;
        if (s.state === 'connecting') this.typed.reset();
        if (s.state === 'connecting' || (s.state === 'disconnected' && !s.replay)) this.resetCharacter();
      }),
    );
    this.timers.attach(bus);
    return this;
  }

  dispose(): void {
    for (const u of this.unsubs.splice(0)) u();
    this.timers.dispose();
    this.listeners.clear();
  }

  /** Calls `fn(part)` after each change. Returns the unsubscribe function. */
  subscribe(fn: (part: GamePart) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(part: GamePart): void {
    for (const fn of [...this.listeners]) fn(part);
  }

  /**
   * Bus message `m`, once: a second call with the same message (the
   * scripts' cache first, then this state's own bus handler) does nothing.
   */
  take(m: BusEvents['gmcp']): void {
    if (m === this.taken) return;
    this.taken = m;
    this.onGmcp(m.pkg, m.data, gmcpKey(m));
  }

  /** In a fight: an opponent, or the position says so. */
  fighting(): boolean {
    if (this.group.fight().opponent !== null) return true;
    const position = this.char.vitals.get('position');
    return typeof position === 'string' && position.toLowerCase() === 'fighting';
  }

  /** One GMCP message (also usable without a bus); `p` is `pkg` in lower case. */
  onGmcp(pkg: string, data: unknown, p = pkg.toLowerCase()): void {
    if (p.startsWith('char.')) {
      const name = p === 'char.name' ? this.char.name : null;
      const changed = this.char.apply(pkg, data);
      let infoGone = false;
      if (changed) {
        const other = name !== null && this.char.name?.toLowerCase() !== name.toLowerCase();
        infoGone = other && this.info.reset();
        if (other) this.typed.reset();
        if (p === 'char.name') this.loadSex();
      }
      // StatusVars' sex with the rest of the message: one 'char'.
      const sexChanged = p === 'char.statusvars' && this.statusSex(data);
      if (changed || sexChanged) this.emit('char');
      if (infoGone) this.emit('info');
      if (p === 'char.vitals' && this.group.apply(pkg, data)) this.emit('group');
    } else if (p.startsWith('group.') || p === 'room.info') {
      const hues = p !== 'room.info' && this.groupTable.apply(pkg, data);
      if (this.group.apply(pkg, data) || hues) {
        if (p !== 'room.info') {
          this.noteGroup();
          // No members: the group is gone, and its leader with it.
          if (this.group.list().length === 0 && this.group.unlabeled().length === 0) this.leader.forget();
        }
        this.emit('group');
      }
    } else if (p === SHIELDS_GMCP_KEY) {
      // A log's shields (ADR 0166 addendum 41): in a replay only.
      const shields = this.replay ? parseShields(data) : null;
      if (shields && this.info.applyShields(shields)) this.emit('info');
    } else if (p === 'event.sun') {
      const what = (data as { what?: unknown } | undefined)?.what;
      if (this.clock.syncSun(what, this.now())) this.clockSynced();
    } else if (p === 'event.moon') {
      const what = (data as { what?: unknown } | undefined)?.what;
      if (what !== 'rise' && what !== 'set') return;
      const g = Math.floor(this.now() / 1000) - this.clock.state.epoch;
      if (this.clock.noteMoon(what, moonEventDelta(g, what))) this.saveClock();
    }
  }

  /** The members to the timers (sanctuary on others, ADR 0122). */
  private noteGroup(): void {
    this.timers.noteGroup([...this.group.list(), ...this.group.unlabeled()]);
  }

  /** Character and group forget everything (new connection, live disconnect). */
  resetCharacter(): void {
    this.char.reset();
    this.group.reset();
    this.groupTable.clear();
    this.leader.forget();
    this.pollListsWound = this.pollListsPoison = false;
    const infoGone = this.info.reset();
    this.sex = this.sexOf = this.pendingSex = null;
    this.sexFromGmcp = false;
    this.noteGroup();
    this.emit('char');
    this.emit('group');
    if (infoGone) this.emit('info');
  }

  /**
   * The hidden poll's whole answer, received now. `mark`: the vitals' mark
   * when it was sent (`char.vitalsMark()`), null when none was taken.
   */
  applyPoll(answer: PollAnswer, mark: number | null): void {
    if (answer.login) this.info.applyLogin(answer.login, this.now());
    this.applyInfo(answer.info);
    if (this.char.applyPolled(answer.vitals, mark)) this.emit('char');
    if (answer.affects !== null) this.timers.reconcileAffects(answer.affects);
  }

  /** The hidden poll's fields, received now. */
  applyInfo(answer: InfoAnswer): void {
    this.info.apply(answer, this.now());
    if (answer.wimpy !== null) this.setWimpy(answer.wimpy);
    this.emit('info');
  }

  /** What the player's own `stat` or `info` showed, read now: it counts as a poll. */
  applyRead(read: InfoRead): void {
    this.info.merge(read, this.now());
    if (read.wimpy !== undefined) this.setWimpy(read.wimpy);
    this.emit('info');
  }

  /** The character's sex, from GMCP, a line or the record: remembered (not in a replay). */
  applySex(sex: Sex): void {
    if (this.setSex(sex)) this.emit('char');
  }

  /** `applySex` without telling: true when `sex` changed. */
  private setSex(sex: Sex): boolean {
    const name = this.char.name;
    if (name === null) return false;
    if (!this.replay) this.sexMemory.set(name, sex);
    this.sexOf = name.toLowerCase();
    if (this.sex === sex) return false;
    this.sex = sex;
    return true;
  }

  /**
   * The character record's sex (stage 84, ADR 0180 point 8): taken, and
   * remembered, when none is known for the character being played (a
   * server or log without GMCP's `sex`).
   */
  seedSex(name: string, sex: Sex): void {
    if (this.char.name?.toLowerCase() !== name.toLowerCase() || this.sex !== null || this.sexFromGmcp) return;
    this.applySex(sex);
  }

  /** A line that may be a plain `info`'s first: only with the character's own race. */
  sexLine(text: string): void {
    if (this.sexFromGmcp) return;
    const race = this.char.statusVars.get('race');
    const subrace = this.char.statusVars.get('subrace');
    const own = { race: typeof race === 'string' ? race : null, subrace: typeof subrace === 'string' ? subrace : null };
    if (own.race === null && own.subrace === null) return;
    let sex = parseSexLine(text, own);
    // A Beorning's `info` names the form it is in ("a male Bear.", stage 80):
    // the same character and sex whichever form GMCP last reported.
    if (sex === null && raceKind(own.race, own.subrace) === 'beorning') sex = parseSexLine(text, { race: 'Bear', subrace: 'Beorning' });
    if (sex !== null) this.applySex(sex);
  }

  /**
   * At Char.Name: another character's remembered sex, or null; then a
   * StatusVars sex that waited for this character. The caller tells.
   */
  private loadSex(): void {
    const name = this.char.name?.toLowerCase() ?? null;
    if (name !== this.sexOf) {
      this.sexOf = name;
      this.sexFromGmcp = false;
      this.sex = name === null ? null : this.sexMemory.get(name);
    }
    const pending = this.pendingSex;
    this.pendingSex = null;
    if (pending && name !== null && (pending.name === null || pending.name === name)) this.gmcpSex(pending.sex);
  }

  /**
   * Char.StatusVars' `sex` (ADR 0207). The character is Char.Name's: with
   * none yet, or when the message names another, it waits for Char.Name.
   * True when `sex` changed (the caller tells).
   */
  private statusSex(data: unknown): boolean {
    if (data === null || typeof data !== 'object' || !Object.hasOwn(data, 'sex')) return false;
    const fields = data as { sex?: unknown; name?: unknown };
    const sex = parseGmcpSex(fields.sex);
    if (sex === null) return false;
    const said = typeof fields.name === 'string' && fields.name.trim() !== '' ? fields.name.trim().toLowerCase() : null;
    const name = this.char.name?.toLowerCase() ?? null;
    if (name === null || (said !== null && said !== name)) {
      this.pendingSex = { sex, name: said };
      return false;
    }
    return this.gmcpSex(sex);
  }

  /** The current character's sex from GMCP: it wins over the fallbacks. True when it changed. */
  private gmcpSex(sex: Sex): boolean {
    // StatusVars come again with every change of level or race: no write each time.
    if (this.sexFromGmcp && this.sex === sex) return false;
    this.sexFromGmcp = true;
    return this.setSex(sex);
  }

  /** Wimpy from a text line or the poll. */
  setWimpy(n: number | null): void {
    if (this.char.setWimpy(n)) this.emit('char');
  }

  /** A `… of the Third Age.` line. */
  timeLine(text: string): void {
    if (this.clock.syncTimeLine(text, this.now())) this.clockSynced();
  }

  /** A `The current time is …` line. */
  roomClock(text: string): void {
    if (this.clock.syncRoomClock(text, this.now())) this.clockSynced();
  }

  /** An MSSP table from the server. */
  mssp(vars: ReadonlyMap<string, readonly string[]>): void {
    if (this.clock.syncMssp(vars, this.now())) this.clockSynced();
  }

  private clockSynced(): void {
    this.saveClock();
    this.emit('clock');
  }

  private saveClock(): void {
    try {
      this.storage?.setItem(CLOCK_KEY, JSON.stringify(this.clock.state));
    } catch {
      // Storage full or blocked: the clock still works for this page.
    }
  }

  /**
   * Installs the text rules into the script engine's system store (ADR
   * 0016 "Text-derived state"). Patterns are tt++ patterns on the clean
   * line.
   */
  installRules(system: SystemRules): void {
    const prio = 3;
    system.define('action', '^Wimpy set to: %1$', '', {
      priority: prio,
      fn: (m) => {
        const n = Number.parseInt(m.args[1] ?? '', 10);
        if (Number.isFinite(n)) this.setWimpy(n);
      },
    });
    system.define('action', '^Wimpy removed.$', '', { priority: prio, fn: () => this.setWimpy(0) });
    system.define('action', '^%1 of the Third Age.$', '', {
      priority: prio,
      fn: (m) => this.timeLine(m.line?.text ?? m.args[0] ?? ''),
    });
    system.define('action', '^The current time is %1.$', '', {
      priority: prio,
      fn: (m) => this.roomClock(m.line?.text ?? m.args[0] ?? ''),
    });
  }
}
