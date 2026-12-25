// When it lightens in a storm the game has told of: the sky behind the text
// (sky2/passes/storm.ts) and the maps in 3D (map3d/land/weather/state.ts) are
// drawn on threads of their own, and yet it is one sky. So the flashes after the
// told one are not drawn by lot: they follow from the clock, the same for
// all who ask. Pure.

/** A storm lasts so long after the last flash the game told of, ms, and leaves that one alone for so long. */
const LASTS = 75_000;
const QUIET = 3500;
/** Of each so many ms there is one flash: nearly even, never two at once. */
const SLOT = 9000;
/** So long after the told one some strike near (as the web's: director.ts, STORM_WINDOW_S). */
const NEAR = 30_000;

export interface Bolt {
  /** The clock's, ms. */
  at: number;
  /** How bright: 1 near, some 0.3 far off. */
  k: number;
}
/** Three numbers of a slot, 0 to 1: the same wherever they are asked for. */
function lots(n: number): [number, number, number] {
  let x = Math.imul(n | 0, 0x9e3779b1) >>> 0;
  const next = (): number => {
    x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
    x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
    return (x = (x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
  return [next(), next(), next()];
}
/** The first flash after `after` (ms) of a storm last told of at `told`; null: it has gone over. */
export function boltAfter(told: number, after: number): Bolt | null {
  const from = Math.max(after, told + QUIET);
  for (let n = Math.floor(from / SLOT); n * SLOT <= told + LASTS; n++) {
    const [when, near, much] = lots(n);
    const at = n * SLOT + (0.1 + 0.6 * when) * SLOT;
    if (at <= from) continue;
    if (at > told + LASTS) return null;
    return { at, k: at < told + NEAR && near < 0.6 ? 1 : 0.28 + 0.16 * much };
  }
  return null;
}
