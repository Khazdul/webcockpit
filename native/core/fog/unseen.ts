// What a shader needs to know of the fog of war, in 3D and for the map's
// layers there: `unseen(place)`, 1 where nobody has been, 0 where it is clear.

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
`;
