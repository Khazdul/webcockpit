// What scripts read as `gmcp` and `state`, on its way into Lua (ADR 0211).
//
// Copying a message into Lua tables costs more than all else the host does
// with it, and most messages are never read. So a value waits here, only the
// newest of each path, until a script that can see it is about to run
// (`flush`, before every host→Lua call); while Lua runs (`running`) it goes
// in at once. Lua can only look when it runs, so no script can tell.
//
// - A waiting value is as it was when it was put: callers hand over objects
//   that nothing changes afterwards.
// - A value nested too deep is left out and the one before it stays, as when
//   each was written (`LuaRuntime.setData` throws). So one that would replace
//   a waiting value is looked at first.
// - A path above or below a waiting one (all of `gmcp`, emptied at a new
//   connection; `Char` and `Char.Vitals`) sends what waits in first: a script
//   may have kept the table that is replaced, and it is to have the last values.

import type { LuaRuntime } from '../lua';

type Root = 'gmcp' | 'state';

/** What a script's code can reach: all of a table, nothing, or these names in `state`. */
export interface Sees {
  readonly gmcp: boolean;
  readonly state: boolean | ReadonlySet<string>;
}

/** Can it reach `state.<name>`? */
export const seesState = ({ state }: Sees, name: string): boolean => (typeof state === 'boolean' ? state : state.has(name));

/** The nesting `setData` takes (src/lua/runtime.ts MAX_DEPTH). */
const DEEP = 32;

export class GameData {
  /** By root, then by the path's parts joined with dots; '' is the root itself. */
  private readonly waiting: Record<Root, Map<string, unknown>> = { gmcp: new Map(), state: new Map() };
  private running = 0;
  private readonly rt: LuaRuntime;

  constructor(rt: LuaRuntime) {
    this.rt = rt;
  }

  /** `path`: a package (`Char.Vitals`), a name in `state`, or '' for the whole table. */
  put(root: Root, path: string, value: unknown): void {
    const w = this.waiting[root];
    if (w.has(path)) {
      if (tooDeep(value, DEEP)) return;
    } else {
      for (const p of w.keys()) {
        if (!below(p, path) && !below(path, p)) continue;
        this.write(root);
        break;
      }
    }
    w.set(path, value);
    if (this.running > 0) this.write(root);
  }

  /** Runs `lua`, a call into a script that `sees` so much, with all of that in place. */
  run<T>(sees: Sees, lua: () => T): T {
    if (sees.gmcp) this.write('gmcp');
    if (sees.state === true) this.write('state');
    else if (sees.state) this.write('state', sees.state);
    this.running++;
    try {
      return lua();
    } finally {
      this.running--;
    }
  }

  private write(root: Root, only?: ReadonlySet<string>): void {
    const w = this.waiting[root];
    for (const [path, value] of w) {
      if (only && !only.has(path)) continue;
      w.delete(path);
      try {
        this.rt.setData(path === '' ? [root] : [root, ...path.split('.')], value);
      } catch {
        /* too deep: the table stays as it was */
      }
    }
  }
}

const below = (path: string, above: string): boolean => above === '' || path.startsWith(above + '.');

function tooDeep(v: unknown, left: number): boolean {
  if (typeof v !== 'object' || v === null) return false;
  if (left === 0) return true;
  for (const x of Object.values(v)) if (tooDeep(x, left - 1)) return true;
  return false;
}

/** Lua's comments, strings, names, dots and `=`; else one sign at a time. A quote that begins no string is such a sign. */
const TOKENS =
  /--\[(=*)\[[^]*?\]\1\]|--[^\r\n]*|\[(=*)\[[^]*?\]\2\]|"(?:\\z\s*|\\\r\n|\\[^]|[^"\\\r\n])*"|'(?:\\z\s*|\\\r\n|\\[^]|[^'\\\r\n])*'|[A-Za-z_][A-Za-z0-9_]*|\.+|==|\S/g;

/**
 * What `source` can reach. The two are globals: code gets at them by name, or
 * through the table of globals by a name it makes up. `x.state` and
 * `state = …` read neither; `state.group` reads that alone. Anything unclear
 * counts as all.
 */
export function seesOf(source: string): Sees {
  const all: Sees = { gmcp: true, state: true };
  const code = [...source.matchAll(TOKENS)].map((m) => m[0]).filter((t) => !t.startsWith('--'));
  let gmcp = false;
  let whole = false;
  const names = new Set<string>();
  for (const [i, t] of code.entries()) {
    if (t === '_G' || t === '_ENV' || t === '"' || t === "'") return all;
    if ((t !== 'gmcp' && t !== 'state') || code[i - 1] === '.' || code[i + 1] === '=') continue;
    if (t === 'gmcp') gmcp = true;
    else if (code[i + 1] === '.' && /^[A-Za-z_]/.test(code[i + 2] ?? '')) names.add(code[i + 2]!);
    else whole = true;
  }
  return { gmcp, state: whole || (names.size > 0 && names) };
}
