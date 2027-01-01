// The room grid: thin lines on the ground between the rooms, so that one sees
// where one can go. A piece of its own that any ground takes in with two lines
// (notes/lab/ground3d.md). It is drawn last, on the colour as the screen has it.

import type { Program } from '../gl';
import type { Frame } from '../style';

/** How wide a line is, CSS px. */
const WIDE = 1.15;
/** Lines closer than this, CSS px, are none; and all there at the other. */
const [GONE, WHOLE] = [9, 27];

/**
 * After LINE_GLSL; wants uCells (a cell's blue: 0 where there is no room) and uGrid.
 * c: the ground as the screen has it; p: where on the map; grain: 0..1, noise
 * that lies still on the ground; lost: how much of the ground is hidden here.
 */
export const GRID_GLSL = /* glsl */ `
uniform vec2 uLines; // dots half a line is wide (0: no grid), dots to a CSS px
vec3 gridded(vec3 c, vec2 p, vec2 grain, float lost) {
  if (uLines.x <= 0.0) return c;
  // (How much of a room a dot is, each way: before the branch, where the dots beside it are known.)
  vec2 dot1 = vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))) + 1e-6;
  vec2 q = p + (grain - 0.5) * 0.02;
  vec2 to = floor(q + 0.5);
  vec2 on = clamp(uLines.x + 0.5 - abs(q - to) / dot1, 0.0, 1.0) * smoothstep(${GONE}.0, ${WHOLE}.0, 1.0 / (dot1 * uLines.y));
  float k = max(on.x, on.y) * (1.0 - lost);
  if (k <= 0.0) return c;
  // A room on this side of the line or the other.
  vec2 half1 = on.x > on.y ? vec2(0.5, 0.0) : vec2(0.0, 0.5), side = mix(floor(p) + 0.5, to, step(0.25, half1));
  ivec2 a = ivec2(floor(side + half1 - uGrid.xy)), b = ivec2(floor(side - half1 - uGrid.xy)), end = ivec2(uGrid.zw) - 1;
  vec2 one = texelFetch(uCells, clamp(a, ivec2(0), end), 0).ba, two = texelFetch(uCells, clamp(b, ivec2(0), end), 0).ba;
  // (None round land that rooms close in, grey.ts SHUT: it would be the frame of a room.)
  if (one.x + two.x < 0.002 || (one.x < 0.002 && one.y > 0.5) || (two.x < 0.002 && two.y > 0.5)) return c;
  // (At dusk whole stretches of land turn from dark lines to light: by the ground's own noise they were white with black nicks.)
  float turn = 0.5 + 0.5 * sin(p.x * 0.19 + 1.9 * sin(p.y * 0.13 + 0.7) + 0.8 * sin(p.y * 0.31));
  return lined(c, k * (0.72 + 0.56 * smoothstep(0.3, 0.7, grain.y)), turn);
}
`;

/** `f.grid`: the switch in Settings. `setLines` (line.ts) is wanted too. */
export function setGrid(p: Program, f: Frame): Program {
  const dots = f.w / f.cam.w;
  return p.set('uLines', f.grid ? Math.max(0.5, (WIDE * dots) / 2) : 0, dots);
}
