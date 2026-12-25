// To a place far away on the map the view does not fly: the picture goes out
// into its own mean colour, and the other place comes out of it. Pure.

/** Out, and in, ms. */
export const OVER_MS = 420;

/** At `t` (0..1): how much of the haze lies over the picture that is left, and how much of all that is seen over the new one. */
export function leapAt(t: number): { haze: number; seen: number } {
  const soft = (v: number): number => v * v * (3 - 2 * v);
  return t < 0.5 ? { haze: soft(t * 2), seen: 1 } : { haze: 1, seen: 1 - soft(Math.min(1, t * 2 - 1)) };
}
