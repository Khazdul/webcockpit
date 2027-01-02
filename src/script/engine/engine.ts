// The tt++ script engine (spec §1.2 layers 5–6, §3; ADR 0015 "Engine
// contract", "Display pipeline and bus").
//
//   input(text)        a typed line: `;` split, `#` commands, aliases, send
//   runMacro(key)      a bound key
//   processLine(line)  actions on the original line, then the display copy
//                      (substitutes, gags, highlights) → `text.display`
//   processPartial     substitutes and highlights only → `text.displayPartial`
//   loadProfile(text)  atomic: builds a new user store, swaps when done
//
// Three stores: `system` (built-in code; never serialised), the user
// store (the profile) and `scripts` (rules of enabled Lua scripts, written
// only by src/scripts, ADR 0051). Actions of all stores fan out in
// priority order; the first matching alias wins. Everything runs
// synchronously: key → send has no await.
//
// Script line edits (ADR 0051): while a line runs its actions, a native
// handler may ask for `lineEdit()` and gag the line, replace its displayed
// text or highlight it; the display copy applies them. `echo` during a
// line is shown after that line.
//
// Guards: alias nesting depth (ALIAS_DEPTH), an alias never re-enters
// itself (its own name in its body is sent to the game), an action never
// fires on its own #showme output, #showme → action nesting (SHOW_DEPTH), and a per-entry command budget (BUDGET) against
// runaway #N repeats.

import type { Bus } from '../../core/bus';
import { type BusEvents, type Line, type StyleRun, type XmlSpan, isPrivateGmcp, nowUs } from '../../core/types';
import { type CommandEntry, resolveCommand, scriptCommandArgs } from '../commands';
import { checkBraces, parseProfile } from '../doc';
import { parseColored } from './color';
import { ExprError, evalCondition, evalMath } from './expr';
import { formatString } from './format';
import { GateCache } from './gate';
import { type CompiledPattern, argsFrom, compilePattern, globalRe, isOneLine, matchPattern, wholeArgs } from './pattern';
import { CLASS_OF, MESSAGE_CLASSES, type MessageClass, type Report, type ReportItem, type ReportStateRow, resolveMessageClass } from './report';
import type { Style } from './color';
import { keepLinks, overlay, splice, styleAt } from './runs';
import {
  DEFAULT_PRIORITY,
  DefineError,
  LIST_KINDS,
  type ListKind,
  type MatchContext,
  type Rule,
  RuleStore,
  type Timer,
  type TimerKind,
  ruleOrder,
} from './store';
import { type Scheduler, realScheduler } from './timers';
import { ArgReader, expandArgs, expandVars, finishText, splitCommands, splitWords } from './text';
import { scriptJson } from '../../remote/privacy';

/** Maximum alias nesting. */
export const ALIAS_DEPTH = 32;
/** Maximum #showme → action → #showme nesting. */
export const SHOW_DEPTH = 8;
/** Commands one entry (typed line, game line, key, timer) may run. */
export const BUDGET = 10000;
/** Maximum count for `#N command`. */
export const REPEAT_MAX = 100;

/**
 * The curated #event list (spec §3 "Should"). Arguments:
 * - `SESSION CONNECTED`: %0 = `mume`
 * - `SESSION DISCONNECTED`: %0 = `mume`, %1 = the reason
 * - `IAC SB GMCP <Package>`: %0 = the package as sent, %1 = the JSON text;
 *   matched case-insensitively
 * - `IAC SB GMCP`: every GMCP message, same arguments
 */
export const EVENT_NAMES: readonly string[] = ['SESSION CONNECTED', 'SESSION DISCONNECTED', 'IAC SB GMCP <Package>', 'IAC SB GMCP'];

export type LoadResult = { ok: true; warnings: string[] } | { ok: false; reason: string };

/** Runs the regexes that may take very long on one line (`CompiledPattern.risky`; ADR 0225). */
export interface MatchWatch {
  /** `re.exec(text)` for `rule`, or null without trying. */
  exec(rule: Rule, re: RegExp, text: string): RegExpExecArray | null;
}

export interface EngineOptions {
  /** Sends one command to the game (echo is the sender's business). */
  send: (text: string) => void;
  /** A `[SYSTEM]` message. */
  message: (text: string) => void;
  /** Client commands (`#connect`, `#help` …): name without `#`, argument text. */
  client?: (name: string, args: string) => void;
  /**
   * A variable of the user store was set by a script or command at run
   * time (not while loading). For the profile write-back.
   */
  onVariable?: (name: string, value: string) => void;
  /**
   * The player typed a definition or an `#un…` on the input line and the
   * engine accepted it (ADR 0038). Fires only for commands of the typed
   * line itself: never for commands run by an alias, action, macro, timer
   * or event body, and never while a profile loads. A typed variable set
   * fires this instead of `onVariable`.
   */
  onTyped?: (change: TypedChange) => void;
  /**
   * A confirmation or a listing to show (ADR 0039). Confirmations come only
   * for commands of the typed line itself, never while a profile loads, and
   * not for a class that `#message` switched off. Listing forms (`#alias`,
   * `#variable {x}`, `#message`) always report.
   */
  report?: (report: Report) => void;
  scheduler?: Scheduler;
  /** Wall clock in ms (for #format %t/%T/%U). */
  now?: () => number;
  /**
   * Literal gates on the rule lists (gate.ts; default on). Off only to
   * compare against the ungated loops in tests and benchmarks.
   */
  literalGates?: boolean;
  /**
   * `#script` and `#lua` in a form that acts on the script library
   * (commands.ts `scriptCommandArgs`), with their arguments, variables
   * expanded. Not called while a profile loads. Without it both stay inert.
   */
  scriptCommand?: (name: 'script' | 'lua', args: string[]) => void;
  /** Stands by while a risky pattern is matched. Without it they are matched as any other. */
  matchWatch?: MatchWatch;
}

/**
 * What native handlers asked for the line being processed (ADR 0051):
 * gag it, show other text, colour it, and lines to echo after it.
 */
export interface LineEdit {
  gag: boolean;
  /** Replacement display text (colour codes already parsed), or null. */
  replace: { text: string; runs: StyleRun[] } | null;
  /** Highlights on the final display text: all of it (`text` null) or each occurrence of `text`. */
  highlights: Array<{ style: Style; text: string | null }> | null;
  /** Lines to show after this one. */
  echoes: Line[] | null;
}

/** Listener for fired events (#event names), for the script host. */
export type EventTap = (name: string, args: readonly string[]) => void;

/** The kinds of definition a typed command can put in the profile (ADR 0038). */
export type PersistKind = ListKind | 'variable' | 'ticker';

/**
 * A typed command the engine accepted (ADR 0038).
 *
 * `define`: `args` are the arguments that reproduce what the engine now
 * holds when written as `#<kind> {arg} {arg}…` — rule patterns and bodies
 * raw as typed (outer braces removed), a variable's expanded name and
 * resulting value, a ticker's resolved seconds, and the priority as a
 * number when one was given. `key` is the rule store's key.
 *
 * `undefine`: the keys the engine removed (a `*` form may remove several).
 */
export type TypedChange =
  | { op: 'define'; kind: PersistKind; key: string; args: string[] }
  | { op: 'undefine'; kind: PersistKind; keys: string[] }
  /** A typed `#message` (ADR 0039): the classes it set, and every class that is now off. */
  | { op: 'message'; changed: MessageClass[]; off: MessageClass[] };

interface Ctx {
  /** Where definitions and variables go. */
  store: RuleStore;
  depth: number;
  /** A command typed by the user (not from a rule). */
  direct: boolean;
}

interface ParsedHash {
  entry: CommandEntry | null | 'ambiguous';
  word: string;
  rest: string;
  repeat: number;
}

const IF_NONE = 0;
const IF_TAKEN = 1;
const IF_OPEN = 2;

const LIST_KIND_BY_RULE: Partial<Record<string, ListKind>> = {
  action: 'action',
  alias: 'alias',
  highlight: 'highlight',
  substitute: 'substitute',
  gag: 'gag',
  macro: 'macro',
  event: 'event',
};

export class ScriptEngine {
  /** Built-in rules (trackers, stage 5). Never written to a profile. */
  readonly system: RuleStore;
  /** Rules of enabled Lua scripts (ADR 0051). Never written to a profile. */
  readonly scripts: RuleStore;
  private userStore: RuleStore;
  private eventTap: EventTap | null = null;
  /** True while a line (or a #showme line) runs its actions. */
  private lineOpen = false;
  /** The open line's edits, created on the first `lineEdit()`. */
  private edit: LineEdit | null = null;
  private readonly opts: EngineOptions;
  private readonly scheduler: Scheduler;
  private readonly now: () => number;
  private bus: Bus | null = null;
  private readonly unsubs: Array<() => void> = [];

  private readonly splitCache = new Map<string, string[]>();
  private readonly hashCache = new Map<string, ParsedHash>();
  private readonly anchoredCache = new WeakMap<CompiledPattern, RegExp>();
  private readonly globalCache = new WeakMap<CompiledPattern, RegExp>();
  private readonly mergedCache = new Map<ListKind, { sv: number; uv: number; xv: number; u: RuleStore; list: readonly Rule[] }>();
  /** Literal gates of the action, substitute, gag and highlight lists (gate.ts). */
  private readonly gates: GateCache;

  /** Set while loadProfile runs. */
  private loading: { warnings: string[]; line: number } | null = null;
  private budget = 0;
  private entryDepth = 0;
  private showDepth = 0;
  private showWarned = false;
  private readonly activeAliases = new Set<Rule>();
  /** Actions running now: their own #showme lines skip them. */
  private readonly activeActions = new Set<Rule>();
  /** Inert command hints already given since the last load. */
  private readonly hinted = new Set<string>();

  constructor(opts: EngineOptions) {
    this.opts = opts;
    this.gates = new GateCache(opts.literalGates !== false);
    this.scheduler = opts.scheduler ?? realScheduler;
    this.now = opts.now ?? Date.now;
    this.system = new RuleStore('system', this.scheduler, this.onTimer);
    this.scripts = new RuleStore('scripts', this.scheduler, this.onTimer);
    this.userStore = new RuleStore('user', this.scheduler, this.onTimer);
  }

  /** Sets the listener for every fired event (the script host); null removes it. */
  setEventTap(tap: EventTap | null): void {
    this.eventTap = tap;
  }

  /**
   * The edits of the line whose actions are running, or null when no line
   * is (a timer, a key). Native handlers write into it (ADR 0051).
   */
  lineEdit(): LineEdit | null {
    if (!this.lineOpen) return null;
    return (this.edit ??= { gag: false, replace: null, highlights: null, echoes: null });
  }

  /**
   * Shows a client line in the game output (a script's `echo`): no
   * actions, no display pipeline, not captured. During a line's actions it
   * is shown after that line.
   */
  echo(text: string, runs: StyleRun[] = []): void {
    const line: Line = { text, runs, tags: [], prompt: false, raw: text, ts: nowUs() };
    const e = this.lineEdit();
    if (e) (e.echoes ??= []).push(line);
    else this.bus?.emit('text.display', { line, source: line, local: true });
  }

  /** The profile's store (replaced by loadProfile). */
  get user(): RuleStore {
    return this.userStore;
  }

  // ------------------------------------------------------------------- bus

  /**
   * Subscribes to the bus: game lines and partials go through the display
   * pipeline (`text.display`, `text.displayPartial`), GMCP and connection
   * changes fire #event rules.
   */
  attach(bus: Bus): void {
    this.bus = bus;
    this.unsubs.push(
      bus.on('text.line', (l) => this.processLine(l)),
      bus.on('text.partial', (l) => this.processPartial(l)),
      bus.on('gmcp.raw', (m) => this.onGmcp(m)),
      bus.on('conn.state', (s) => this.onConn(s)),
    );
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs.length = 0;
    this.userStore.dispose();
    this.system.dispose();
    this.scripts.dispose();
  }

  private onGmcp(m: BusEvents['gmcp.raw']): void {
    if (!this.system.hasEvents && !this.userStore.hasEvents && !this.eventTap) return;
    // WebCockpit's own records in a replayed log are not MUME's GMCP (ADR 0166 addendum 41).
    if (isPrivateGmcp(m.pkg.toLowerCase())) return;
    // A remote edit's or view's text is not the profile's (ADR 0208 §10).
    const args = [m.pkg, scriptJson(m.pkg.toLowerCase(), m.json)];
    this.fireEvent('IAC SB GMCP ' + m.pkg, args);
    this.fireEvent('IAC SB GMCP', args);
  }

  private onConn(s: BusEvents['conn.state']): void {
    if (!this.system.hasEvents && !this.userStore.hasEvents && !this.eventTap) return;
    if (s.state === 'login' && s.prev === 'connecting') this.fireEvent('SESSION CONNECTED', ['mume']);
    else if (s.state === 'disconnected' && s.prev !== 'disconnected' && s.prev !== 'idle') {
      this.fireEvent('SESSION DISCONNECTED', ['mume', s.reason ?? '']);
    }
  }

  /** Fires the #event rules for `name` (case-insensitive) with `args` as %0, %1 …. */
  fireEvent(name: string, args: readonly string[]): void {
    const key = name.trim().toUpperCase().replace(/\s+/g, ' ');
    for (const store of [this.system, this.userStore]) {
      const r = store.event(key);
      if (!r) continue;
      this.entry(() => this.fire(r, [...args], null));
    }
    const tap = this.eventTap;
    if (tap) this.entry(() => tap(key, args));
  }

  // ------------------------------------------------------------------ load

  /**
   * Loads a profile: executes its top-level commands in order into a new
   * user store and swaps it in when done (the old store's timers stop).
   * Commands that would send to the game or run client commands are not
   * run while loading. Unbalanced braces refuse the whole text.
   * `keepVars` (a live apply from the editor, ADR 0105): the variables of
   * the old store that the new text does not set are carried over, so a
   * value a rule set for the session survives an edit.
   */
  loadProfile(text: string, opts: { keepVars?: boolean } = {}): LoadResult {
    const braces = checkBraces(text);
    if (!braces.ok) {
      const line = text.slice(0, braces.index).split('\n').length;
      return {
        ok: false,
        reason:
          braces.kind === 'unclosed'
            ? `Unbalanced braces: the { on line ${line} is never closed.`
            : `Unbalanced braces: the } on line ${line} has no {.`,
      };
    }
    const fresh = new RuleStore('user', this.scheduler, this.onTimer);
    const old = this.userStore;
    const state = { warnings: [] as string[], line: 1 };
    this.userStore = fresh;
    this.loading = state;
    this.hinted.clear();
    try {
      const doc = parseProfile(text);
      const ctx: Ctx = { store: fresh, depth: 0, direct: false };
      for (const node of doc.nodes) {
        const lines = countLines(node.text);
        if (node.type !== 'blank') {
          if (node.type === 'passthrough' && node.reason === 'text') {
            if (node.text.trim() !== '') this.warn(`text outside a command is ignored: ${clip(node.text.trim())}`);
          } else {
            this.budget = 0;
            this.execList(node.text, ctx);
          }
        }
        state.line += lines;
      }
    } catch (err) {
      this.userStore = old;
      this.loading = null;
      fresh.dispose();
      return { ok: false, reason: `Profile failed to load: ${err instanceof Error ? err.message : String(err)}` };
    }
    this.loading = null;
    this.hinted.clear();
    if (opts.keepVars) for (const [k, v] of old.vars) if (!fresh.vars.has(k)) fresh.vars.set(k, v);
    old.dispose();
    return { ok: true, warnings: state.warnings };
  }

  // ----------------------------------------------------------------- input

  /** A typed line (Enter). An empty line sends a bare newline. */
  input(text: string): void {
    if (text === '') {
      this.opts.send('');
      return;
    }
    this.entry(() => this.execList(text, { store: this.userStore, depth: 0, direct: true }));
  }

  /** Runs the macro bound to a canonical key name. False when none is bound. */
  runMacro(key: string): boolean {
    const r = this.userStore.macro(key) ?? this.scripts.macro(key) ?? this.system.macro(key);
    if (!r) return false;
    this.entry(() => this.fire(r, null, null));
    return true;
  }

  hasMacro(key: string): boolean {
    return this.userStore.macro(key) !== undefined || this.scripts.macro(key) !== undefined || this.system.macro(key) !== undefined;
  }

  /** The player's own macro on this key (their profile's), not a script's. */
  hasOwnMacro(key: string): boolean {
    return this.userStore.macro(key) !== undefined;
  }

  /** Runs `text` as a command list in the user store context (like a rule body). */
  run(text: string): void {
    this.entry(() => this.execList(text, { store: this.userStore, depth: 0, direct: false }));
  }

  /** Shows `text` (colour codes allowed) through the display pipeline, as #showme does. */
  showme(text: string): void {
    this.entry(() => this.show(text));
  }

  getVariable(name: string): string | undefined {
    return this.userStore.getVar(name) ?? this.system.getVar(name);
  }

  /**
   * Sets a user variable: as `#variable` typed by the user would (`typed`,
   * the default: a typed definition goes into the profile, ADR 0038), or as
   * a rule body would (`typed` false: only a declared variable is written
   * back, Lua's `setVariable`).
   */
  setVariable(name: string, value: string, typed = true): void {
    this.setVar({ store: this.userStore, depth: 0, direct: typed }, name, value, true);
  }

  private entry(fn: () => void): void {
    if (this.entryDepth === 0) this.budget = 0;
    this.entryDepth++;
    try {
      fn();
    } catch (err) {
      this.opts.message(`Script error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.entryDepth--;
    }
  }

  // ------------------------------------------------------------- execution

  private split(text: string): string[] {
    let parts = this.splitCache.get(text);
    if (!parts) {
      parts = splitCommands(text);
      if (this.splitCache.size > 1000) this.splitCache.clear();
      this.splitCache.set(text, parts);
    }
    return parts;
  }

  /** Runs a command list; returns the #if chain state at its end. */
  private execList(text: string, ctx: Ctx, ifStart = IF_NONE): number {
    const cmds = this.split(text);
    let ifState = ifStart;
    for (let i = 0; i < cmds.length; i++) {
      if (++this.budget > BUDGET) {
        if (this.budget === BUDGET + 1) this.warn(`Too many commands in one go (${BUDGET}); stopped.`);
        return IF_NONE;
      }
      const cmd = cmds[i]!;
      if (cmd.charCodeAt(0) === 0x23 /* # */) ifState = this.execHash(cmd, ctx, ifState);
      else this.execText(cmd, ctx);
    }
    return ifState;
  }

  private lookup(ctx: Ctx): (name: string) => string | undefined {
    const first = ctx.store;
    const second = first === this.system ? this.userStore : this.system;
    return (name) => first.getVar(name) ?? second.getVar(name);
  }

  private vars(text: string, ctx: Ctx): string {
    if (text.indexOf('$') < 0 && text.indexOf('&') < 0) return text;
    return expandVars(text, this.lookup(ctx));
  }

  /** A command for the game (or an alias). */
  private execText(cmd: string, ctx: Ctx): void {
    const line = this.vars(cmd, ctx);
    let sp = 0;
    while (sp < line.length && !isSpace(line.charCodeAt(sp))) sp++;
    const word = line.slice(0, sp);
    const hit = this.findAlias(line, word);
    if (!hit) {
      // Trimmed: a variable that expands to nothing at the end
      // (`close $door`) must not leave a trailing space.
      this.send(finishText(line.trim()));
      return;
    }
    const { rule, args, plainRest } = hit;
    if (ctx.depth >= ALIAS_DEPTH) {
      this.warn(`Alias nesting deeper than ${ALIAS_DEPTH} at {${clip(line)}}; stopped.`);
      return;
    }
    if (rule.fn) {
      // A native alias (a Lua script's) consumes the command unless it
      // returns false; then the next alias may take it, or it is sent.
      this.activeAliases.add(rule);
      try {
        if (rule.fn({ args, line: null, input: line }) !== false) return;
        this.execText(cmd, ctx);
      } finally {
        this.activeAliases.delete(rule);
      }
      return;
    }
    let body = expandArgs(rule.body, args);
    if (plainRest !== null && body === rule.body && plainRest !== '') body = body.trimEnd() + ' ' + plainRest;
    this.activeAliases.add(rule);
    try {
      this.execList(body, { store: rule.store, depth: ctx.depth + 1, direct: false });
    } finally {
      this.activeAliases.delete(rule);
    }
  }

  private send(text: string): void {
    if (this.loading) {
      this.warn(`not sent while loading: ${clip(text)}`);
      return;
    }
    this.opts.send(text);
  }

  /** The alias for a command line, with its arguments. */
  private findAlias(line: string, word: string): { rule: Rule; args: string[]; plainRest: string | null } | null {
    let best: Rule | null = null;
    let bestArgs: string[] | null = null;
    let plainRest: string | null = null;
    for (const store of [this.system, this.userStore, this.scripts]) {
      const p = store.plainAlias(word);
      if (p && !this.activeAliases.has(p) && (!best || ruleOrder(p, best) < 0)) {
        best = p;
        bestArgs = null;
      }
    }
    if (best) {
      plainRest = line.slice(word.length).trim();
      bestArgs = [plainRest, ...splitWords(plainRest)];
    }
    for (const store of [this.system, this.userStore, this.scripts]) {
      const list = store.patternAliases();
      for (let i = 0; i < list.length; i++) {
        const r = list[i]!;
        if (best && ruleOrder(r, best) >= 0) break;
        if (this.activeAliases.has(r)) continue;
        const m = this.matchAlias(r, line);
        if (!m) continue;
        best = r;
        bestArgs = m.args;
        plainRest = m.plainRest;
        break;
      }
    }
    return best ? { rule: best, args: bestArgs!, plainRest } : null;
  }

  private matchAlias(r: Rule, line: string): { args: string[]; plainRest: string | null } | null {
    const c = this.compiledFor(r, r.store);
    if (!c) return null;
    if (c.plain) {
      // A plain name with spaces: the name, then a space or the end.
      const name = r.pattern;
      if (!line.startsWith(name)) return null;
      if (line.length > name.length && !isSpace(line.charCodeAt(name.length))) return null;
      const rest = line.slice(name.length).trim();
      return { args: [rest, ...splitWords(rest)], plainRest: rest };
    }
    let re = this.anchoredCache.get(c);
    if (!re) {
      re = c.anchored ? c.re : new RegExp('^(?:' + c.re.source + ')', c.re.flags);
      this.anchoredCache.set(c, re);
    }
    const m = this.exec(r, c, re, line);
    if (!m) return null;
    return { args: argsFrom(c, m), plainRest: null };
  }

  /** The compiled pattern of a rule (compiling `$var` patterns now). */
  private compiledFor(r: Rule, store: RuleStore): CompiledPattern | null {
    if (r.compiled) return r.compiled;
    if (!r.dynamic) return null;
    const ctx: Ctx = { store, depth: 0, direct: false };
    try {
      return compilePattern(this.vars(r.pattern, ctx));
    } catch {
      return null;
    }
  }

  /** Runs a rule's body (or native handler) with arguments. */
  private fire(r: Rule, args: string[] | null, line: Line | null): void {
    if (r.fn) {
      const ctx: MatchContext = { args: args ?? [], line };
      r.fn(ctx);
      return;
    }
    const body = args ? expandArgs(r.body, args) : r.body;
    this.execList(body, { store: r.store, depth: 0, direct: false });
  }

  // ------------------------------------------------------------ # commands

  private parseHash(cmd: string): ParsedHash {
    let p = this.hashCache.get(cmd);
    if (p) return p;
    let i = 1;
    while (i < cmd.length && !isSpace(cmd.charCodeAt(i)) && cmd.charCodeAt(i) !== 0x7b) i++;
    const word = cmd.slice(1, i);
    const rest = cmd.slice(i);
    if (/^\d+$/.test(word)) p = { entry: null, word, rest, repeat: Number(word) };
    else p = { entry: resolveCommand(word), word, rest, repeat: 0 };
    if (this.hashCache.size > 2000) this.hashCache.clear();
    this.hashCache.set(cmd, p);
    return p;
  }

  private execHash(cmd: string, ctx: Ctx, ifState: number): number {
    const p = this.parseHash(cmd);
    if (p.repeat > 0 || p.word === '0') {
      const n = Math.min(p.repeat, REPEAT_MAX);
      const body = new ArgReader(p.rest).next('all');
      for (let k = 0; k < n; k++) this.execList(body, ctx);
      return IF_NONE;
    }
    const e = p.entry;
    if (e === null) {
      this.warn(`Unknown command: #${p.word}`);
      return IF_NONE;
    }
    if (e === 'ambiguous') {
      this.warn(`Ambiguous command: #${p.word}`);
      return IF_NONE;
    }
    if (e.inert) {
      if (this.opts.scriptCommand && (e.name === 'script' || e.name === 'lua')) {
        const args = scriptCommandArgs(e.name, this.vars(p.rest, ctx));
        if (args) {
          if (this.loading) this.warn(`#${e.name} is not run while loading`);
          else this.opts.scriptCommand(e.name, args.map(finishText));
          return ifState;
        }
      }
      this.hint(e, ctx);
      return ifState;
    }
    const r = new ArgReader(p.rest);
    switch (e.kind) {
      case 'define':
        this.define(e, r, ctx);
        return ifState;
      case 'undefine':
        this.undefine(e, r, ctx);
        return ifState;
      case 'control':
        return this.control(e.name, r, ctx, ifState);
      case 'client':
        if (this.loading) {
          this.warn(`#${e.name} is not run while loading`);
          return ifState;
        }
        this.opts.client?.(e.name, this.vars(p.rest.trim(), ctx));
        return ifState;
      default:
        this.command(e.name, r, ctx);
        return ifState;
    }
  }

  private hint(e: CommandEntry, ctx: Ctx): void {
    if (!ctx.direct && this.hinted.has(e.name)) return;
    this.hinted.add(e.name);
    this.warn(`#${e.name}: ${e.hint ?? 'does nothing in WebCockpit.'}`);
  }

  private warn(text: string): void {
    if (this.loading) this.loading.warnings.push(`line ${this.loading.line}: ${text}`);
    else this.opts.message(text);
  }

  private priority(arg: string, ctx: Ctx): number | undefined {
    const t = this.vars(arg, ctx).trim();
    if (t === '') return undefined;
    const n = Number(t);
    if (Number.isFinite(n)) return n;
    this.warn(`Bad priority {${t}}; using 5.`);
    return undefined;
  }

  private define(e: CommandEntry, r: ArgReader, ctx: Ctx): void {
    const rule = e.rule!;
    const store = ctx.store;
    try {
      switch (rule) {
        case 'variable': {
          const name = this.vars(r.next('one'), ctx);
          if (name === '') {
            this.listVars(store);
            return;
          }
          if (r.done) {
            const v = this.lookup(ctx)(name);
            if (v === undefined) this.state({ word: 'variable', key: name, state: 'not found' });
            else this.opts.report?.({ type: 'list', items: [{ kind: 'variable', key: name, body: v }] });
            return;
          }
          this.setVar(ctx, name, this.vars(r.next('all'), ctx));
          return;
        }
        case 'ticker': {
          const name = r.next('one');
          const body = r.next('all');
          const secs = this.seconds(r.next('one'), ctx);
          if (name === '' || secs === null) {
            if (name === '') this.listTimers(store, 'ticker');
            else this.warn(`#ticker {${name}} needs a time in seconds.`);
            return;
          }
          store.addTimer('ticker', name, body, secs);
          this.typed(ctx, { op: 'define', kind: 'ticker', key: name, args: [name, body, String(secs)] });
          this.confirm(ctx, 'tickers', { type: 'set', item: { kind: 'ticker', key: name, body, seconds: secs } });
          return;
        }
        case 'delay': {
          const a = r.next('one');
          const b = r.next('all');
          const c = r.next('one');
          if (a === '') {
            this.listTimers(store, 'delay');
            return;
          }
          const named = c !== '';
          const secs = this.seconds(named ? c : a, ctx);
          if (secs === null) {
            this.warn(`#delay needs a time in seconds.`);
            return;
          }
          store.addTimer('delay', named ? a : null, b, secs);
          this.confirm(ctx, 'delays', { type: 'set', item: { kind: 'delay', key: named ? a : '', body: b, seconds: secs } });
          return;
        }
        default: {
          const kind = LIST_KIND_BY_RULE[rule]!;
          const pattern = r.next('one');
          if (pattern === '' || (kind !== 'gag' && r.done)) {
            this.listRules(store, kind, pattern);
            return;
          }
          const body = kind === 'gag' ? '' : r.next('all');
          const pri = kind === 'macro' || kind === 'event' || kind === 'gag' ? undefined : this.priority(r.next('one'), ctx);
          const made = store.define(kind, pattern, body, pri === undefined ? {} : { priority: pri });
          if (ctx.direct) {
            const args = kind === 'gag' ? [pattern] : [pattern, body];
            if (pri !== undefined) args.push(String(pri));
            this.typed(ctx, { op: 'define', kind, key: made.pattern, args });
            this.confirm(ctx, CLASS_OF[kind], { type: 'set', item: ruleItem(made) });
          }
        }
      }
    } catch (err) {
      if (err instanceof DefineError) this.warn(`#${e.name}: ${err.message}`);
      else throw err;
    }
  }

  private seconds(arg: string, ctx: Ctx): number | null {
    const t = this.vars(arg, ctx).trim();
    if (t === '') return null;
    let n = Number(t);
    if (!Number.isFinite(n)) {
      try {
        n = Number(evalMath(t));
      } catch {
        return null;
      }
    }
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  private undefine(e: CommandEntry, r: ArgReader, ctx: Ctx): void {
    const rule = e.rule!;
    const store = ctx.store;
    const arg = r.next('one');
    if (arg === '') {
      this.warn(`#${e.name} needs an argument.`);
      return;
    }
    let keys: string[];
    let asked = arg;
    if (rule === 'variable') keys = store.deleteVars((asked = this.vars(arg, ctx)));
    else if (rule === 'delay' || rule === 'ticker') keys = store.removeTimers(rule, arg);
    else keys = store.removeKeys(LIST_KIND_BY_RULE[rule]!, arg);
    if (rule !== 'delay') this.typedRemoval(ctx, rule, keys);
    if (!ctx.direct) return;
    // One row per removed key; a `*` form that removed many gets one row.
    let rows: ReportStateRow[];
    if (keys.length === 0) rows = [{ word: rule, key: asked, state: 'not found' }];
    else if (keys.length > REMOVED_ROWS) rows = [{ word: rule, key: asked, state: 'removed', count: keys.length }];
    else rows = keys.map((key) => ({ word: rule, key, state: 'removed' }));
    this.confirm(ctx, CLASS_OF[rule], { type: 'state', rows });
  }

  /** Shows a confirmation for a typed command, unless its class is off. */
  private confirm(ctx: Ctx, cls: MessageClass, report: Report): void {
    if (!ctx.direct || this.loading || ctx.store !== this.userStore || !this.opts.report) return;
    if (ctx.store.messagesOff.has(cls)) return;
    this.opts.report(report);
  }

  /** A one-row answer that is always shown (a listing that found nothing, `#message`). */
  private state(row: ReportStateRow): void {
    this.opts.report?.({ type: 'state', rows: [row] });
  }

  private setVar(ctx: Ctx, name: string, value: string, quiet = false): void {
    ctx.store.setVar(name, value);
    if (ctx.store !== this.userStore || this.loading) return;
    if (ctx.direct && this.opts.onTyped) this.opts.onTyped({ op: 'define', kind: 'variable', key: name, args: [name, value] });
    else this.opts.onVariable?.(name, value);
    if (!quiet) this.confirm(ctx, 'variables', { type: 'set', item: { kind: 'variable', key: name, body: value } });
  }

  /** Reports a typed, accepted command (see `EngineOptions.onTyped`). */
  private typed(ctx: Ctx, change: TypedChange): void {
    if (ctx.direct && ctx.store === this.userStore && !this.loading) this.opts.onTyped?.(change);
  }

  private typedRemoval(ctx: Ctx, kind: PersistKind, keys: string[]): void {
    if (keys.length > 0) this.typed(ctx, { op: 'undefine', kind, keys });
  }

  /**
   * #if / #elseif / #else. The chain state lives in the command list, so
   * `#if {…} {…};#else {…}` works. Text after the branches that is not a
   * braced else-argument (`#if {…} {…} #else {…}` without `;`, as tt++
   * accepts) continues the chain.
   */
  private control(name: string, r: ArgReader, ctx: Ctx, ifState: number): number {
    if (name === 'else') {
      if (ifState === IF_OPEN) this.execList(r.next('all'), ctx);
      return IF_NONE;
    }
    const cond = r.next('one');
    const then = r.next('one');
    let other: string | null = null;
    let rest = '';
    if (!r.done) {
      if (name === 'if' && r.nextIsBraced) other = r.next('one');
      rest = r.rest();
    }
    let state: number;
    if (name === 'elseif' && ifState !== IF_OPEN) {
      state = ifState === IF_TAKEN ? IF_TAKEN : IF_NONE;
    } else {
      let ok: boolean;
      try {
        ok = evalCondition(this.vars(cond, ctx));
      } catch (err) {
        this.warn(`#${name} {${clip(cond)}}: ${err instanceof ExprError ? err.message : String(err)}`);
        return IF_NONE;
      }
      if (ok) {
        this.execList(then, ctx);
        state = IF_TAKEN;
      } else if (other !== null) {
        this.execList(other, ctx);
        state = IF_TAKEN;
      } else state = IF_OPEN;
    }
    return rest ? this.execList(rest, ctx, state) : state;
  }

  private command(name: string, r: ArgReader, ctx: Ctx): void {
    switch (name) {
      case 'nop':
        return;
      case 'showme':
        this.show(r.next('all'), ctx);
        return;
      case 'math': {
        const v = this.vars(r.next('one'), ctx);
        const expr = this.vars(r.next('all'), ctx);
        if (v === '') {
          this.warn('#math needs {variable} {expression}.');
          return;
        }
        try {
          this.setVar(ctx, v, evalMath(expr));
        } catch (err) {
          this.warn(`#math {${v}}: ${err instanceof Error ? err.message : String(err)}`);
        }
        return;
      }
      case 'format': {
        const v = this.vars(r.next('one'), ctx);
        const fmt = this.vars(r.next('one'), ctx);
        const args: string[] = [];
        while (!r.done) args.push(this.vars(r.next('one'), ctx));
        if (v === '') {
          this.warn('#format needs {variable} {format} {arguments}.');
          return;
        }
        this.setVar(ctx, v, formatString(fmt, args, this.now()));
        return;
      }
      case 'class': {
        const cls = r.next('one');
        const op = r.next('one').toLowerCase();
        if (cls === '') {
          this.warn('#class needs {name} {open|close|kill}.');
          return;
        }
        if (op === 'open') {
          ctx.store.openClass = cls;
          this.confirm(ctx, 'classes', { type: 'state', rows: [{ word: 'class', key: cls, state: 'opened' }] });
        } else if (op === 'close') {
          const open = ctx.store.openClass === cls;
          if (open) ctx.store.openClass = null;
          this.confirm(ctx, 'classes', { type: 'state', rows: [{ word: 'class', key: cls, state: open ? 'closed' : 'not open' }] });
        } else if (op === 'kill' || op === 'clear') {
          // A typed kill reports what it removed, kind by kind (ADR 0038).
          const gone = ctx.direct ? ctx.store.classMembers(cls) : null;
          const known = ctx.store.openClass === cls;
          const n = ctx.store.killClass(cls);
          this.confirm(ctx, 'classes', {
            type: 'state',
            rows: [n > 0 ? { word: 'class', key: cls, state: 'removed', count: n } : { word: 'class', key: cls, state: known ? 'removed' : 'not found' }],
          });
          if (gone) {
            for (const kind of LIST_KINDS) {
              this.typedRemoval(ctx, kind, gone.rules.filter((x) => x.kind === kind).map((x) => x.pattern));
            }
            this.typedRemoval(ctx, 'variable', gone.vars);
            this.typedRemoval(ctx, 'ticker', gone.timers.filter((t) => t.kind === 'ticker').map((t) => t.name));
          }
        }
        else this.warn(`#class {${cls}} {${op}}: only open, close and kill are supported.`);
        return;
      }
      case 'message':
        this.messageCommand(r, ctx);
        return;
      default:
        this.warn(`#${name} is not supported.`);
    }
  }

  /**
   * `#message`, `#message {class}`, `#message {class} {on|off}` (ADR 0039).
   * The state belongs to the store, so it follows a profile load.
   */
  private messageCommand(r: ArgReader, ctx: Ctx): void {
    const word = this.vars(r.next('one'), ctx).trim();
    const arg = this.vars(r.next('one'), ctx).trim().toLowerCase();
    const off = ctx.store.messagesOff;
    if (word === '') {
      this.opts.report?.({ type: 'state', rows: MESSAGE_CLASSES.map((c) => ({ word: 'message', key: c, state: off.has(c) ? 'off' : 'on' })) });
      return;
    }
    const cls = resolveMessageClass(word);
    if (cls === null) {
      if (this.loading) this.warn(`#message: unknown class {${clip(word)}}.`);
      else this.state({ word: 'message', key: word, state: 'not found' });
      return;
    }
    if (arg !== '' && arg !== 'on' && arg !== 'off') {
      this.warn(`#message {${cls}} {${clip(arg)}}: use on or off.`);
      return;
    }
    const changed: MessageClass[] = cls === 'all' ? [...MESSAGE_CLASSES] : [cls];
    // No state: toggle. `all` goes on when anything is off, else off.
    const on = arg === '' ? (cls === 'all' ? off.size > 0 : off.has(cls)) : arg === 'on';
    for (const c of changed) {
      if (on) off.delete(c);
      else off.add(c);
    }
    if (!ctx.direct || this.loading || ctx.store !== this.userStore) return;
    // Shown whatever is off: it is the answer to the command itself.
    this.state({ word: 'message', key: cls, state: on ? 'on' : 'off' });
    this.typed(ctx, { op: 'message', changed, off: MESSAGE_CLASSES.filter((c) => off.has(c)) });
  }

  // --------------------------------------------------------------- listing

  private listRules(store: RuleStore, kind: ListKind, filter: string): void {
    const re = filter ? globOrExact(filter) : null;
    const rows = store.rules(kind).filter((r) => !re || re(r.pattern));
    if (rows.length === 0) this.state({ word: kind, key: filter || null, state: filter ? 'not found' : 'none' });
    else this.opts.report?.({ type: 'list', items: rows.map(ruleItem) });
  }

  private listVars(store: RuleStore): void {
    if (store.vars.size === 0) this.state({ word: 'variable', key: null, state: 'none' });
    else this.opts.report?.({ type: 'list', items: [...store.vars].map(([key, body]) => ({ kind: 'variable', key, body })) });
  }

  private listTimers(store: RuleStore, kind: TimerKind): void {
    const list = store.timerList(kind);
    if (list.length === 0) this.state({ word: kind, key: null, state: 'none' });
    else {
      this.opts.report?.({
        type: 'list',
        items: list.map((t) => ({ kind, key: kind === 'delay' && t.unnamed ? '' : t.name, body: t.body, seconds: t.seconds })),
      });
    }
  }

  // ---------------------------------------------------------------- timers

  private readonly onTimer = (t: Timer, store: RuleStore): void => {
    if (store !== this.userStore && store !== this.system && store !== this.scripts) return;
    this.entry(() => {
      if (t.fn) t.fn();
      else this.execList(t.body, { store, depth: 0, direct: false });
    });
  };

  // --------------------------------------------------------------- display

  /** Sorted rules of a kind from all stores (cached until one changes). */
  private merged(kind: ListKind): readonly Rule[] {
    const sys = this.system;
    const usr = this.userStore;
    const scr = this.scripts;
    const sl = sys.rules(kind);
    const ul = usr.rules(kind);
    const xl = scr.rules(kind);
    if (xl.length === 0) {
      if (sl.length === 0) return ul;
      if (ul.length === 0) return sl;
    } else if (sl.length === 0 && ul.length === 0) return xl;
    const c = this.mergedCache.get(kind);
    if (c && c.sv === sys.version && c.uv === usr.version && c.xv === scr.version && c.u === usr) return c.list;
    const list = [...sl, ...ul, ...xl].sort(ruleOrder);
    this.mergedCache.set(kind, { sv: sys.version, uv: usr.version, xv: scr.version, u: usr, list });
    return list;
  }

  private matchRule(r: Rule, text: string): { args: string[]; index: number; end: number } | null {
    const c = r.compiled ?? this.compiledFor(r, r.store);
    return c ? this.match(r, c, text) : null;
  }

  private match(r: Rule, c: CompiledPattern, text: string): ReturnType<typeof matchPattern> {
    const w = this.opts.matchWatch;
    return c.risky && w ? matchPattern(c, text, (re, s) => w.exec(r, re, s)) : matchPattern(c, text);
  }

  private exec(r: Rule, c: CompiledPattern, re: RegExp, text: string): RegExpExecArray | null {
    const w = this.opts.matchWatch;
    return c.risky && w ? w.exec(r, re, text) : re.exec(text);
  }

  /** Runs the actions for a received line, then emits its display copy. */
  processLine(line: Line): void {
    const actions = this.merged('action');
    let edit: LineEdit | null = null;
    if (actions.length > 0) {
      const outerOpen = this.lineOpen;
      const outerEdit = this.edit;
      this.lineOpen = true;
      this.edit = null;
      try {
        this.entry(() => this.runActions(actions, line));
      } finally {
        edit = this.edit as LineEdit | null; // set by handlers meanwhile
        this.lineOpen = outerOpen;
        this.edit = outerEdit;
      }
    }
    const shown = this.displayCopy(line, false, edit);
    if (shown) this.bus?.emit('text.display', { line: shown, source: line });
    // A gagged line still supersedes the partial it completes.
    else this.bus?.emit('text.displayPartial', { line: EMPTY_LINE, source: line });
    if (edit?.echoes) this.emitEchoes(edit.echoes);
  }

  private emitEchoes(lines: readonly Line[]): void {
    for (const l of lines) this.bus?.emit('text.display', { line: l, source: l, local: true });
  }

  /** The partial line with substitutes and highlights (no actions, no gags). */
  processPartial(line: Line): void {
    const shown = line.text === '' ? line : (this.displayCopy(line, true) ?? line);
    this.bus?.emit('text.displayPartial', { line: shown, source: line });
  }

  private runActions(actions: readonly Rule[], line: Line): void {
    const text = line.text;
    const n = actions.length;
    // Without a jump table every rule is tried (gate.ts).
    const next = this.gates.skipTable(actions, text);
    let oneLine: boolean | undefined;
    for (let i = next ? next[0]! : 0; i < n; i = next ? next[i + 1]! : i + 1) {
      const r = actions[i]!;
      const c = r.compiled;
      if (r.fn && c?.whole && (oneLine ??= isOneLine(text))) {
        // A native catch-all (system rules): called directly.
        r.fn({ args: wholeArgs(c, text), line });
        continue;
      }
      if (this.activeActions.has(r)) continue;
      const m = this.matchRule(r, text);
      if (!m) continue;
      this.activeActions.add(r);
      try {
        this.fire(r, m.args, line);
      } finally {
        this.activeActions.delete(r);
      }
    }
  }

  /** #showme: parse colour codes, run actions (guarded), display. */
  private show(raw: string, ctx?: Ctx): void {
    const text = finishText(ctx ? this.vars(raw, ctx) : raw);
    const c = parseColored(text);
    const line: Line = { text: c.text, runs: c.runs, tags: [], prompt: false, raw: c.text, ts: nowUs() };
    const actions = this.merged('action');
    let edit: LineEdit | null = null;
    if (actions.length > 0) {
      if (this.showDepth < SHOW_DEPTH) {
        this.showDepth++;
        const outerOpen = this.lineOpen;
        const outerEdit = this.edit;
        this.lineOpen = true;
        this.edit = null;
        try {
          this.runActions(actions, line);
        } finally {
          edit = this.edit as LineEdit | null; // set by handlers meanwhile
          this.lineOpen = outerOpen;
          this.edit = outerEdit;
          this.showDepth--;
        }
      } else if (!this.showWarned) {
        this.showWarned = true;
        this.opts.message(`#showme → action loop deeper than ${SHOW_DEPTH}; actions skipped.`);
      }
    }
    if (this.showDepth === 0) this.showWarned = false;
    const shown = this.displayCopy(line, false, edit);
    if (shown) this.bus?.emit('text.display', { line: shown, source: line, local: true });
    if (edit?.echoes) this.emitEchoes(edit.echoes);
  }

  /**
   * The display copy of a line: substitutes, then gags (unless `partial`),
   * then highlights, on the substituted text. Returns `line` itself when
   * nothing applies and null when the line is gagged.
   *
   * Script edits (`edit`): a gag drops the line at once; a replacement is
   * the text the profile's substitutes, gags and highlights then work on;
   * script highlights apply last.
   */
  displayCopy(line: Line, partial: boolean, edit: LineEdit | null = null): Line | null {
    if (edit === null) return this.profileCopy(line, partial);
    if (edit.gag) return null;
    const base = edit.replace ? { ...line, text: edit.replace.text, runs: edit.replace.runs, tags: [] } : line;
    const out = this.profileCopy(base, partial);
    if (!out || !edit.highlights) return out;
    let runs = out.runs;
    const text = out.text;
    for (const h of edit.highlights) {
      if (h.text === null) {
        if (text.length > 0) runs = overlay(runs, text.length, 0, text.length, h.style);
        continue;
      }
      if (h.text === '') continue;
      for (let i = text.indexOf(h.text); i >= 0; i = text.indexOf(h.text, i + h.text.length)) {
        runs = overlay(runs, text.length, i, i + h.text.length, h.style);
      }
    }
    return runs === out.runs ? out : { ...out, runs };
  }

  private profileCopy(line: Line, partial: boolean): Line | null {
    const subs = this.merged('substitute');
    const gags = partial ? EMPTY : this.merged('gag');
    const his = this.merged('highlight');
    if (subs.length === 0 && gags.length === 0 && his.length === 0) return line;
    let text = line.text;
    let runs: StyleRun[] = line.runs;
    let changed = false;
    let substituted = false;
    // A substituted line keeps only the links it leaves whole (ADR 0187).
    let tags: XmlSpan[] = line.tags;
    // Each substitute sees the text as the ones before it left it, so the
    // jump table is dropped as soon as the text changes.
    const subGate = this.gates.gate(subs);
    let next = subGate && !subGate.re.test(text) ? subGate.next : null;
    for (let i = next ? next[0]! : 0; i < subs.length; i = next ? next[i + 1]! : i + 1) {
      const r = subs[i]!;
      const c = r.compiled ?? this.compiledFor(r, r.store);
      if (!c || (c.literal && text.indexOf(c.literal) < 0)) continue;
      const re = this.globalFor(c);
      re.lastIndex = 0;
      let guard = 0;
      let m: RegExpExecArray | null;
      while ((m = this.exec(r, c, re, text)) !== null && guard++ < 100) {
        const args = argsFrom(c, m);
        const ctx: Ctx = { store: r.store, depth: 0, direct: false };
        const rep = finishText(this.vars(expandArgs(r.body, args), ctx));
        const col = parseColored(rep, styleAt(runs, m.index));
        const start = m.index;
        const out = splice(text, runs, start, start + m[0].length, col.text, col.runs);
        if (tags.length > 0) tags = keepLinks(tags, start, start + m[0].length, col.text.length - m[0].length);
        text = out.text;
        runs = out.runs;
        changed = substituted = true;
        next = null;
        if (c.anchored) break;
        re.lastIndex = start + col.text.length + (m[0].length === 0 ? 1 : 0);
        if (re.lastIndex > text.length) break;
      }
    }
    // Gags and highlights test the substituted text.
    next = this.gates.skipTable(gags, text);
    for (let i = next ? next[0]! : 0; i < gags.length; i = next ? next[i + 1]! : i + 1) {
      const c = gags[i]!.compiled ?? this.compiledFor(gags[i]!, gags[i]!.store);
      if (c && this.match(gags[i]!, c, text)) return null;
    }
    next = this.gates.skipTable(his, text);
    for (let i = next ? next[0]! : 0; i < his.length; i = next ? next[i + 1]! : i + 1) {
      const r = his[i]!;
      const c = r.compiled ?? this.compiledFor(r, r.store);
      if (!c || (c.literal && text.indexOf(c.literal) < 0)) continue;
      const re = this.globalFor(c);
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = this.exec(r, c, re, text)) !== null && guard++ < 100) {
        if (m[0].length === 0) {
          re.lastIndex++;
          continue;
        }
        runs = overlay(runs, text.length, m.index, m.index + m[0].length, r.style!);
        changed = true;
        if (c.anchored) break;
      }
    }
    if (!changed) return line;
    return { ...line, text, runs, tags: substituted && tags === line.tags ? [] : tags };
  }

  private globalFor(c: CompiledPattern): RegExp {
    let re = this.globalCache.get(c);
    if (!re) {
      re = globalRe(c);
      this.globalCache.set(c, re);
    }
    return re;
  }
}

/** A `*` removal lists each key up to this many; beyond it, one row with the count. */
export const REMOVED_ROWS = 5;

/** A rule as a report item: the priority only when it is not the default. */
function ruleItem(r: Rule): ReportItem {
  const item: ReportItem = { kind: r.kind, key: r.pattern };
  if (r.kind !== 'gag') item.body = r.body;
  if (r.priority !== DEFAULT_PRIORITY && r.kind !== 'macro' && r.kind !== 'event' && r.kind !== 'gag') item.priority = r.priority;
  if (r.style) item.style = r.style;
  return item;
}

const EMPTY: readonly Rule[] = [];
const EMPTY_LINE: Line = Object.freeze({ text: '', runs: [], tags: [], prompt: false, raw: '', ts: 0 }) as Line;

function isSpace(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function countLines(s: string): number {
  let n = 0;
  for (let i = s.indexOf('\n'); i >= 0; i = s.indexOf('\n', i + 1)) n++;
  return n;
}

function clip(s: string, n = 40): string {
  const one = s.replace(/\s+/g, ' ');
  return one.length > n ? one.slice(0, n - 1) + '…' : one;
}

function globOrExact(filter: string): (s: string) => boolean {
  if (!filter.includes('*')) return (s) => s === filter;
  const re = new RegExp('^' + filter.split('*').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return (s) => re.test(s);
}
