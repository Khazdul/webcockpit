// Patterns that may hang (ADR 0225). A regex match is one call that cannot
// be stopped, so a bad pattern freezes the page on a single line. For the
// patterns that may do so (src/script/engine/risky.ts), and only those:
//
// - the hang guard's mark (guard.ts) is up while the regex runs, with the
//   script's name, or `#action {pattern}` for a rule of the profile. At the
//   next load the script is turned off as for a call that hung (host.ts), and
//   the rule is left out for that page; both are told of;
// - one that took longer than `SLOW_MATCH_MS` is not tried again: its script
//   is turned off, its rule left out until the page is loaded again. The same
//   pattern stays out if the profile is loaded anew; a changed one is another.

import type { MatchWatch, Rule } from '../script/engine';
import type { HangGuard } from './guard';

/** As the host's SLOW_CALL_MS, for a Lua call. */
export const SLOW_MATCH_MS = 1000;
/** The longest pattern shown whole in a message. */
const SHOWN = 80;

export interface PatternGuardOptions {
  guard: HangGuard;
  /** Tells the player. */
  say: (text: string) => void;
  /** Turns the script `name` off. */
  stopScript: (name: string, reason: string) => void;
  /** ms (tests). */
  clock?: () => number;
}

export class PatternGuard implements MatchWatch {
  /** The profile's rules that are left out (`#action {pattern}`). */
  private readonly out = new Set<string>();
  private readonly o: PatternGuardOptions;
  private readonly clock: () => number;

  constructor(o: PatternGuardOptions) {
    this.o = o;
    this.clock = o.clock ?? (() => performance.now());
  }

  /** The rule an earlier page was matching when it went away is left out, and the player told. */
  start(): void {
    const left = this.o.guard.takeLeftover(true);
    if (left === null) return;
    this.out.add(left);
    this.o.say(`${shown(left)} is left out until the next start: the client closed while it was being matched, so it may hang. Check its pattern.`);
  }

  exec(rule: Rule, re: RegExp, text: string): RegExpExecArray | null {
    // (A script's rules are named `<script>#<number>`: host.ts.)
    const script = rule.store.name === 'scripts' ? rule.pattern.slice(0, rule.pattern.lastIndexOf('#')) : null;
    const name = script ?? `#${rule.kind} {${rule.pattern}}`;
    if (this.out.has(name)) return null;
    const before = this.o.guard.enter(name);
    const t0 = this.clock();
    const m = re.exec(text);
    const ms = this.clock() - t0;
    this.o.guard.leave(before);
    if (ms > SLOW_MATCH_MS) {
      const took = `${(ms / 1000).toFixed(1)} s`;
      if (script !== null) this.o.stopScript(script, `a pattern took ${took} on one line`);
      else {
        this.out.add(name);
        this.o.say(`${shown(name)} took ${took} on one line. It is left out until the next start. Check its pattern.`);
      }
    }
    return m;
  }
}

const shown = (rule: string): string => (rule.length > SHOWN ? `${rule.slice(0, SHOWN)}…` : rule);
