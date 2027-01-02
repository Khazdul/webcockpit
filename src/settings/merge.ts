// Two windows, one settings record (ADR 0224): a window writes what it has
// changed itself, over what is stored by then, not its whole copy.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Parts that only make sense whole: half of one pane layout and half of another is neither. */
const WHOLE = new Set(['layout', 'layoutUndo']);

/**
 * `theirs` with what differs between `base` and `mine` laid over it. Plain
 * objects are compared key by key; arrays and the `WHOLE` parts are one
 * value each, and where both sides changed the same one, `mine` wins.
 * Shares parts with its arguments and changes none of them.
 */
export function mergeChanges<T>(base: T, mine: T, theirs: T): T {
  return merge(base, mine, theirs) as T;
}

function merge(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(base, mine)) return theirs;
  if (!isObj(base) || !isObj(mine) || !isObj(theirs)) return mine;
  const out: Obj = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const v = WHOLE.has(k) ? (same(base[k], mine[k]) ? theirs[k] : mine[k]) : merge(base[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
