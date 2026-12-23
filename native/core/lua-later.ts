// What the scripts can read of the game (`gmcp`, `state`: src/scripts/host.ts)
// is copied into Lua only when a script is about to run, or once the text has
// gone to the window: the game's text does not wait for it. No script can
// tell the difference.

import type { LuaRuntime } from '../../src/lua';

export class LuaLater {
  private rt: LuaRuntime | null = null;
  private put: LuaRuntime['setData'] = () => {};
  /** By place, the oldest first; only the last value of a place counts. */
  private readonly waiting = new Map<string, { path: readonly string[]; value: unknown }>();
  /** Lua is running: what changes now it may read at once. */
  private depth = 0;

  /** Takes a new runtime's writes. */
  take(rt: LuaRuntime): LuaRuntime {
    this.rt = rt;
    this.waiting.clear();
    this.put = rt.setData.bind(rt);
    rt.setData = (path, value) => {
      if (this.depth > 0) return this.put(path, value);
      const key = path.join('\n');
      this.waiting.delete(key);
      this.waiting.set(key, { path, value });
    };
    const [callRef, loadScript, close] = [rt.callRef.bind(rt), rt.loadScript.bind(rt), rt.close.bind(rt)];
    rt.callRef = (...a) => this.running(() => callRef(...a));
    rt.loadScript = (...a) => this.running(() => loadScript(...a));
    rt.close = () => {
      if (this.rt === rt) this.rt = null;
      this.waiting.clear();
      close();
    };
    return rt;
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
    if (!this.rt || this.waiting.size === 0) return;
    const all = [...this.waiting.values()];
    this.waiting.clear();
    for (const { path, value } of all) {
      try {
        this.put(path, value);
      } catch {
        // Too deep: it stays as it was, as the host has it.
      }
    }
  }
}
