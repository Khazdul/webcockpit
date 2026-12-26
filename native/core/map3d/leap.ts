// To a place far away on the map the view does not fly: the picture as it stood
// goes evenly over into the one of the other place (so long: src/map/view.ts
// `OVER_MS`). Pure.

/** What is not whole after so long is shown as it is. */
export const HOLD_MS = 700;

/** How much of the old picture is seen at `t` (0..1). */
export const overAt = (t: number): number => (1 - t) ** 2 * (1 + 2 * t);
