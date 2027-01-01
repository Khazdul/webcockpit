// What a shader needs to know of the fog of war, in 3D and for the map's
// layers there: `unseen(place)`, 1 where nobody has been, 0 where it is clear;
// `drawn(place, noise)`, for a look that is ink: 1 where it is drawn, a third
// or so in the rooms beside, and between them it runs out by the noise (0..1).

import type { Program } from '../map3d/gl';
import type { FogNow } from './fog';

/** The unit the fog's picture is in: a style keeps to those below. */
export const FOG_UNIT = 7;

export const UNSEEN_GLSL = /* glsl */ `
uniform sampler2D uFog;
uniform vec4 uFogGrid; // x0, y0, w, h; w 0: none
uniform float uFogLift;
float unseen(vec2 p) {
  if (uFogGrid.z == 0.0) return 0.0;
  float v = texture(uFog, (p - uFogGrid.xy) / uFogGrid.zw).r;
  return smoothstep(0.32, 0.86, 1.0 - max(v, uFogLift));
}
float drawn(vec2 p, float n) {
  if (uFogGrid.z == 0.0) return 1.0;
  float v = max(texture(uFog, (p - uFogGrid.xy) / uFogGrid.zw).r, uFogLift);
  return smoothstep(0.2, 0.78, v + (n - 0.5) * 0.5 * smoothstep(0.0, 0.3, v) * (1.0 - v));
}
`;

/** Gives a program the fog (null: none). Always, or two kinds of picture may meet in one unit, which is a fault. */
export function setFog(p: Program, fog: FogNow | null): Program {
  return p.tex('uFog', FOG_UNIT, fog?.tex ?? null).set('uFogGrid', ...(fog?.grid ?? ([0, 0, 0, 0] as const))).set('uFogLift', fog?.lift ?? 1);
}
