// The head of every shader of the sky: the frame's values, the noises, the
// curves all passes share. Places are logical px from the window's top left
// (`P`), so y grows downwards; colours are premultiplied when they leave.

/** Given to every program for every frame (engine.ts `shared`). Name: type. */
export const UNIFORMS = {
  /** The window, logical px. */
  uSize: 'vec2',
  /** Seconds, since the sky began. */
  uTime: 'float',
  /** Where the dark band on the left ends, px (0: there is none); it is all dark to 0.57 of it. */
  uBand: 'float',
  /** The game's text: x where a line of 80 ends, y where its part of the window ends, px. */
  uText: 'vec2',
  /** The light that falls on things: where it stands (often outside the window), its strength. */
  uLight: 'vec3',
  uLightCol: 'vec3',
  /** What comes from the whole sky. */
  uAmbient: 'vec3',
  /** x: px a second to the right (mostly under 0), y: the gust now, 0 to 1; z: how far it has blown, px. */
  uWind: 'vec3',
  /** Lightning in the clouds: x, y, strength (0: none). */
  uFlash: 'vec3',
  /** How far the game's text reaches, 64 heights from the top to the bottom (reach.ts; `text()` reads it). */
  'uReach[0]': 'vec4[16]',
  /** How much of the sky is kept from behind the lines: 1 in a very wide window, where it begins right beside them. */
  uClear: 'float',
  /** How dark a darkness spell has it, 0 to 1. */
  uDark: 'float',
} as const;

export const HEAD = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform float uScale;
uniform sampler2D uNoise;
uniform sampler3D uVolume;
${Object.entries(UNIFORMS).map(([n, t]) => (t === 'vec4[16]' ? 'uniform vec4 uReach[16];' : `uniform ${t} ${n};`)).join('\n')}
#define P (gl_FragCoord.xy / uScale)
const float PI = 3.14159265;
float sat(float x) { return clamp(x, 0.0, 1.0); }
vec3 sat(vec3 x) { return clamp(x, 0.0, 1.0); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// Even noise from pixel to pixel, that never stands in rows.
float grain(vec2 px) { return fract(52.9829189 * fract(dot(floor(px), vec2(0.06711056, 0.00583715)))); }
// How much shows at x: nothing in the dark band on the left, where the game's text begins (src/weather/worker/band.ts).
float band(float x) {
  if (uBand <= 0.0) return 1.0;
  float u = sat((x / uBand - 0.57) / 0.43);
  return u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
}
// How much a place belongs to the game's text: 1 behind it, 0 well to the right of the lines that are there now.
// (Slowly at both its ends, so that a long line's edge is no wedge in a clear sky; the same in reach.ts, k().)
float edge(float x) { float u = sat((x - 14.0) / (306.0 + 494.0 * uClear)); return u * u * u * (u * (u * 6.0 - 15.0) + 10.0); }
float text(vec2 p) {
  float y = clamp(p.y / uSize.y * 64.0 - 0.5, 0.0, 63.0); int i = int(y), j = min(i + 1, 63);
  float r = mix(uReach[i >> 2][i & 3], uReach[j >> 2][j & 3], fract(y));
  return r <= 0.0 ? 0.0 : 1.0 - edge(p.x - r);
}
// uNoise tiles at 1: r value noise in 5 octaves, g the same elsewhere, b in ridges, a cells (1 in their middle).
vec4 noise(vec2 p) { return textureLod(uNoise, p, 0.0); }
`;

/**
 * How light it may be behind the text (WCAG luminance): under the lines, to
 * the right of them, behind the panes (which dim it once more). The owner's
 * rule, 2026-12-24: what comes behind the text complements it and never makes
 * it hard to read. A ceiling, not a wish: no flicker or flash comes over it.
 */
export const MOST = { lines: 0.006, beside: 0.030, panes: 0.12 } as const;

/** For fragment shaders only. */
export const FRAG = `out vec4 o;
// 0 under the lines of the text, 1 to the right of them: of those that are there now, and of 80 always (so that it seldom moves).
float beside(vec2 p) { return smoothstep(0.0, 0.10 * uSize.x, p.x - uText.x) * (1.0 - text(p)); }
float panes(float x) { return smoothstep(0.0, 0.03 * uSize.x, x - uText.y); }
// A place's light as the text can bear it (linear in, linear out): MOST.
vec3 quiet(vec3 c, vec2 at) {
  float b = beside(at), p = panes(at.x);
  float most = mix(mix(${MOST.lines}, ${MOST.beside}, b), ${MOST.panes}, p);
  c *= mix(mix(0.20, 1.0, b), 1.2, p);
  return c * most / (most + luma(c));
}
// The same for a colour that is on its way to the screen, premultiplied.
vec4 quietly(vec4 c, vec2 at) { return vec4(pow(quiet(pow(max(c.rgb, 0.0), vec3(2.2)), at), vec3(1.0 / 2.2)), c.a); }
// A step of 1/255 is spread over the pixels round it: no bands in a wide soft light. The last thing done to a colour.
vec4 dithered(vec4 c) { float d = (grain(gl_FragCoord.xy) - 0.5) / 255.0; return c.a <= 0.0 && luma(c.rgb) <= 0.0 ? c : max(vec4(c.rgb + d, c.a + d), 0.0); }
`;

/** Reads a small picture softly (four looks that make a cubic): for what is drawn at a half or a quarter. */
export const SOFT = `
vec4 soft(sampler2D t, vec2 uv) {
  vec2 n = vec2(textureSize(t, 0)), p = uv * n - 0.5, f = fract(p), i = p - f;
  vec2 a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 d = f * f * f / 6.0, c = 1.0 - a - b - d;
  vec2 g0 = a + b, g1 = c + d, h0 = (i - 0.5 + b / g0) / n, h1 = (i + 1.5 + d / g1) / n;
  return (textureLod(t, vec2(h0.x, h0.y), 0.0) * g0.x + textureLod(t, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y
    + (textureLod(t, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(t, vec2(h1.x, h1.y), 0.0) * g1.x) * g1.y;
}
`;
