// The dock edge strip's profile per theme (ADR 0178, stage 82 plan §1, §2).
//
// Every dock edge strip is `E` device px thick (`edgeThickness` in
// dock-frame.ts): a vertical strip lies in the gap column against the
// game, a horizontal one in the gap row against the game or the input row.
// `themeMetrics` says, in whole device px measured from the game (or input)
// edge outward into the dock, what each theme draws in that strip, so the
// CSS (written as variables by the dock layer) and the weather's rim agree
// and every line lands on a device pixel. One `E` for both orientations
// means a joint is an `E` × `E` box and the profiles mitre at every size.
//
// The numbers come from the approved mockups at device scale 1 and E = 10
// (notes/research/dock-mockups/round3-src/variants/31.css, 32.css, 33.css)
// and scale with E and the device pixel ratio. Parts B and E refine them.
//
// - Iron (stage 85: mockup 100's band, from round 5's 93 Lyktshuven,
//   notes/research/dock-mockups/round5-src/variants/100.css; at E 10, dpr 1,
//   from the game): 2 px free, the lamp's small glow on the game (a
//   hairline), then the lantern's iron band: a dark contour, the game-side
//   hairline, a 3 px body (shaded toward the game, lit toward the panes in
//   the CSS), the pane-side hairline, a dark seam against the surface. The
//   surface covers the strip up to the glow (the mock's `--gap: 0.3`), under
//   the band. Which hairline is lit depends on the side (light from the
//   screen's top left: on the right and bottom docks the game-side one, on
//   the left and top docks the pane-side one); that is the CSS's business,
//   not this table's. (Stages 82 and 83 had round 1's 05 band here: two
//   body halves and 2 px of surface past the band.)
// - Braid (32.css): the braid fills the whole strip, which the surface
//   leaves (`--gap: 1`); a hairline at the panes' side is the edge line and
//   the grip.
// - Light (33.css): one hairline half the strip from the game (`--gap:
//   0.5`, rounded down), on the surface's rim; the surface covers the rest.

/** A dock theme (the settings type is part A2's `DockTheme`; the same ids). */
export type DockThemeId = 'iron' | 'braid' | 'light';

/** What a stripe of the strip is. */
export type StripRole =
  | 'glow'
  | 'contour'
  | 'hair-game'
  | 'body-game'
  | 'body-pane'
  | 'hair-pane'
  | 'braid'
  | 'line';

/** A stripe across the strip: `px` device px thick, starting `at` device px from the game edge. */
export interface StripMark {
  role: StripRole;
  at: number;
  px: number;
}

/** A theme's edge strip profile, all in whole device px from the game (or input) edge outward. */
export interface StripMetrics {
  theme: DockThemeId;
  /** The strip's thickness (`edgeThickness`). */
  E: number;
  dpr: number;
  /** A hairline: max(1, round(dpr)). */
  hair: number;
  /** Px between the game edge and the band: nothing is drawn there. */
  free: number;
  /** The band (everything the theme draws in the strip): from `band.at` for `band.px`. */
  band: { at: number; px: number };
  /** The stripes, in order from the game edge, inside `band`, none overlapping. */
  marks: StripMark[];
  /**
   * Px of the strip, from the game edge, that the dock surface leaves
   * uncovered (its clip); the surface covers the remaining `E - surfaceGap`
   * px on the panes' side. With the border off the surface covers the whole
   * strip (the dock layer passes 0 then).
   */
  surfaceGap: number;
  /** The hot (grip) line: from `grip.at` for `grip.px`. */
  grip: { at: number; px: number };
}

/** A hairline in device px at `dpr`. */
export function hairline(dpr: number): number {
  return Math.max(1, Math.round(dpr > 0 ? dpr : 1));
}

/** Marks laid one after another from `at`. */
function stack(at: number, parts: readonly [StripRole, number][]): StripMark[] {
  const out: StripMark[] = [];
  let y = at;
  for (const [role, px] of parts) {
    if (px <= 0) continue;
    out.push({ role, at: y, px });
    y += px;
  }
  return out;
}

function iron(E: number, h: number): Omit<StripMetrics, 'theme' | 'E' | 'dpr' | 'hair'> {
  if (E >= 5 * h + 2) {
    // The reference at E 10, dpr 1: 2 free, then glow 1, contour 1, lit 1, body 3, dark 1, seam 1.
    let free = Math.round(E * 0.2);
    let body = E - free - 5 * h;
    // The body at least two hairlines (its shaded and its lit stripe); the free px give way first.
    while (body < 2 * h && free > 0) {
      free--;
      body++;
    }
    const bg = Math.floor(body / 2);
    const marks = stack(free, [['glow', h], ['contour', h], ['hair-game', h], ['body-game', bg], ['body-pane', body - bg], ['hair-pane', h], ['contour', h]]);
    // The hot line: two hairlines (or the body) down the middle of the iron.
    const g = Math.min(2 * h, body);
    return { free, band: { at: free, px: E - free }, marks, surfaceGap: free + h, grip: { at: free + 3 * h + Math.floor((body - g) / 2), px: g } };
  }
  if (E >= 2 * h + 2) {
    // Too thin for the glow and the contours: the two hairlines round the body.
    const body = E - 2 * h;
    const bg = Math.floor(body / 2);
    const marks = stack(0, [['hair-game', h], ['body-game', bg], ['body-pane', body - bg], ['hair-pane', h]]);
    return { free: 0, band: { at: 0, px: E }, marks, surfaceGap: E, grip: { at: h, px: body } };
  }
  return { free: 0, band: { at: 0, px: E }, marks: stack(0, [['line', E]]), surfaceGap: E, grip: { at: 0, px: E } };
}

function braid(E: number, h: number): Omit<StripMetrics, 'theme' | 'E' | 'dpr' | 'hair'> {
  // The braid over the whole strip; its edge line on the panes' side (in the
  // mock just past the strip, on the surface's rim; here its last px).
  const line = Math.min(h, E);
  const marks = E > line ? stack(0, [['braid', E - line], ['line', line]]) : stack(0, [['line', line]]);
  const g = Math.min(2 * h, E);
  return { free: 0, band: { at: 0, px: E }, marks, surfaceGap: E, grip: { at: E - g, px: g } };
}

function light(E: number, h: number): Omit<StripMetrics, 'theme' | 'E' | 'dpr' | 'hair'> {
  const line = Math.min(h, E);
  const free = Math.min(Math.floor(E / 2), E - line);
  const g = Math.min(2 * h, E - free);
  return { free, band: { at: free, px: line }, marks: stack(free, [['line', line]]), surfaceGap: free, grip: { at: free, px: g } };
}

/**
 * The edge strip profile of `theme` for a strip `E` device px thick at
 * device pixel ratio `dpr` (see the file header). Every number is a whole
 * device px; the marks lie inside [0, E).
 */
export function themeMetrics(theme: DockThemeId, E: number, dpr: number): StripMetrics {
  const e = Math.max(1, Math.round(E));
  const h = hairline(dpr);
  const body = theme === 'braid' ? braid(e, h) : theme === 'light' ? light(e, h) : iron(e, h);
  return { theme, E: e, dpr, hair: h, ...body };
}
