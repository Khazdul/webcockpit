// What the scripts can read of the game (`gmcp`, `state`: src/scripts/host.ts)
// is copied into Lua only when a script is about to run, or once the game is
// quiet for a moment: its text does not wait for it. No script can tell the
// difference.

import type { GameState } from '../../src/gmcp/state';
import type { LuaRuntime } from '../../src/lua';

/** So long after the first change it is copied, ms: a script that then runs has little to wait for. */
const QUIET_MS = 200;
/** So many wait before those that a later one makes useless are thrown away. */
const MANY = 256;

interface Write {
  path: readonly string[];
  value: unknown;
}

export class LuaLater {
  private rt: LuaRuntime | null = null;
  private put: LuaRuntime['setData'] = () => {};
  /** The oldest first. */
  private waiting: Write[] = [];
  private timer = false;
  /** What to do about a part of the game's state that has changed. */
  private readonly changed = new Map<string, () => void>();
  /** Lua is running: what changes now it may read at once. */
  private depth = 0;

  /** Takes a new runtime's writes. */
  take(rt: LuaRuntime): LuaRuntime {
    this.rt = rt;
    this.waiting = [];
    this.put = rt.setData.bind(rt);
    rt.setData = (path, value) => {
      if (this.depth > 0) return this.put(path, value);
      if (this.waiting.push({ path, value }) >= MANY) this.waiting = lasts(this.waiting);
      this.soon();
    };
    const [callRef, loadScript, close] = [rt.callRef.bind(rt), rt.loadScript.bind(rt), rt.close.bind(rt)];
    rt.callRef = (...a) => this.running(() => callRef(...a));
    rt.loadScript = (...a) => this.running(() => loadScript(...a));
    rt.close = () => {
      if (this.rt === rt) this.rt = null;
      this.waiting = [];
      close();
    };
    return rt;
  }

  /** The game's state for the script host: it makes up what `state` holds of the character and the group only when that is copied. */
  game(game: GameState): GameState {
    const subscribe: GameState['subscribe'] = (fn) => {
      const end = game.subscribe((part) => {
        if (this.depth > 0 || (part !== 'char' && part !== 'group')) return fn(part);
        this.changed.set(part, () => fn(part));
        this.soon();
      });
      return () => {
        this.changed.clear();
        end();
      };
    };
    return Object.create(game, { subscribe: { value: subscribe } }) as GameState;
  }

  private soon(): void {
    if (this.timer) return;
    this.timer = true;
    setTimeout(() => {
      this.timer = false;
      this.settle();
    }, QUIET_MS);
  }

  private running<T>(fn: () => T): T {
    this.settle();
    this.depth++;
    try {
      return fn();
    } finally {
      this.depth--;
    }
  }

  /** Nothing waits after this. */
  settle(): void {
    if (this.changed.size) {
      const parts = [...this.changed.values()];
      this.changed.clear();
      for (const fn of parts) fn();
    }
    if (!this.rt || this.waiting.length === 0) return;
    const all = lasts(this.waiting);
    this.waiting = [];
    for (const { path, value } of all) {
      try {
        this.put(path, value);
      } catch {
        // Too deep: it stays as it was, as the host has it.
      }
    }
  }
}

/** Only the last value of a place counts. */
function lasts(all: readonly Write[]): Write[] {
  const by = new Map<string, Write>();
  for (const w of all) {
    const key = w.path.join('\n');
    by.delete(key);
    by.set(key, w);
  }
  return [...by.values()];
}
