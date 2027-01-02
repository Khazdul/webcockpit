// Regexes that may take a very long time on one line (ADR 0225). The
// browser's engine backtracks, and a match that has begun cannot be stopped.

/** This many unbounded repeats in a row of any shape: on a line of a few hundred characters, seconds. */
const MANY = 3;

/**
 * Whether the regex `src` may run away: something that is repeated has in
 * it a repeat or a choice of its own (`(a+)+`, `(a|ab)*`), or there are
 * `MANY` unbounded repeats. It says yes to many that are harmless, which
 * costs them a few microseconds on a line their literal is in (the mark of
 * `MatchWatch`), and never stops one from being matched. `src` compiles.
 */
export function mayRunAway(src: string): boolean {
  let unbounded = 0;
  /** For each open group: whether it has a repeat or a choice in it. */
  const open: boolean[] = [];
  let here = false;
  /** The atom just read is a group with one. */
  let inner = false;
  const n = src.length;
  for (let i = 0; i < n; i++) {
    const c = src.charCodeAt(i);
    if (c === 92) {
      i++; // an escape
      inner = false;
    } else if (c === 91) {
      // A set: to its end (`[]` and `[^]` are sets too, in JavaScript).
      for (i++; i < n && src.charCodeAt(i) !== 93; i++) if (src.charCodeAt(i) === 92) i++;
      inner = false;
    } else if (c === 40) {
      open.push(here);
      here = false;
      // `(?:`, `(?=`, `(?<name>`: its `?` is not a repeat.
      if (src.charCodeAt(i + 1) === 63) i++;
    } else if (c === 41) {
      inner = here;
      here = (open.pop() ?? false) || here;
    } else if (c === 124) here = true;
    else if (c === 42 || c === 43 || c === 63 || c === 123) {
      let more = c !== 63;
      let endless = c === 42 || c === 43;
      if (c === 123) {
        const m = /^\{(\d+)(,?)(\d*)\}/.exec(src.slice(i, i + 24));
        if (!m) {
          inner = false; // a plain brace
          continue;
        }
        i += m[0].length - 1;
        more = m[3] !== '' ? Number(m[3]) > 1 : m[2] === ',' || Number(m[1]) > 1;
        endless = m[2] === ',' && (m[3] === '' || Number(m[3]) > 20);
        // `{3}`: no choice in the number, so only what it repeats can have one.
        if (m[2] === '') {
          if (more && inner) return true;
          inner = false;
          continue;
        }
      }
      if (more && inner) return true;
      if (endless && ++unbounded >= MANY) return true;
      here = true;
      inner = false;
      // Lazy.
      if (src.charCodeAt(i + 1) === 63) i++;
    } else inner = false;
  }
  return false;
}
