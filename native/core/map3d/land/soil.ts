// What the ground is like, land by land (atlas-lands.ts `ground` and `rock`):
// chalk downs, prairie, needle litter, ash. Made for the painting of the ground
// (dusk/paint.ts), which mixes each cell's grass, brush and rock towards it; a
// picture costs nothing for it. Lands go over into each other within some rooms.

import { type Ground, LANDS } from '../atlas-lands';
import type { Slow } from '../slow';
import type { World } from '../world';

/** In the shader: how much of each there is, four to a texture; what is left is meadow. */
export const SOILS: readonly Ground[] = ['downs', 'heath', 'dry grass', 'prairie', 'marsh', 'stony', 'moss', 'needle litter', 'snow', 'sand', 'blighted', 'farmland'];
/** How many flowers stand in the grass: 1 as in a meadow. */
const FLOWERS: Record<Ground, number> = { meadow: 1, farmland: 0.8, downs: 0.55, heath: 0.3, 'dry grass': 0.35, prairie: 0.5, marsh: 0, stony: 0.1, moss: 0.25, 'needle litter': 0, snow: 0, sand: 0, blighted: 0 };
/** The rock the paint is made for. */
const PLAIN_ROCK = 0.45;

const CHANNELS = SOILS.length + 4;
/** By land: how much of each soil, its rock beside the plain one (0.5: as it is), its flowers. */
const OF = LANDS.map((l) => {
  const v = new Float32Array(CHANNELS);
  const i = SOILS.indexOf(l.ground);
  if (i >= 0) v[i] = 1;
  l.rock.forEach((c, k) => (v[SOILS.length + k] = Math.min(1, (0.5 * c) / PLAIN_ROCK)));
  v[SOILS.length + 3] = FLOWERS[l.ground];
  return v;
});

export interface Soil {
  /** Four textures of four, 0..255 a cell: SOILS, then the rock (rgb) and the flowers. */
  sheets: Uint8Array[];
}

/** By cell of the grid. */
export function* soilOf(o: World): Slow<Soil> {
  const { w, h, atlas } = o;
  const n = w * h;
  let v = new Float32Array(n * CHANNELS);
  for (let c = 0; c < n; c++) {
    if (c % 16384 === 0) yield;
    const r = atlas.near[c]!;
    const [own, next, part] = r < 0 ? [OF[0]!, OF[0]!, 0] : [OF[atlas.land[r]!]!, OF[atlas.next[r]!]!, atlas.blend[r]!];
    for (let k = 0; k < CHANNELS; k++) v[c * CHANNELS + k] = own[k]! * (1 - part) + next[k]! * part;
  }
  // Softly, over some three rooms: the mean of the five about it, along and across.
  // (A column of rows at a time: the numbers beside each other are added together.)
  const row = w * CHANNELS;
  for (const [step, end, size] of [[CHANNELS, w, h], [row, h, 1]] as const) {
    const to = new Float32Array(v.length);
    const long = step === row ? row : CHANNELS;
    for (let y = 0; y < size; y++) for (let at = 0; at < end; at++) {
      if (at % 64 === 0 && (step === row || y % 16 === 0)) yield;
      const first = y * row, o = first + at * step;
      for (let d = -2; d <= 2; d++) {
        const q = first + Math.min(end - 1, Math.max(0, at + d)) * step;
        for (let k = 0; k < long; k++) to[o + k] = to[o + k]! + v[q + k]! * 0.2;
      }
    }
    v = to;
  }
  const sheets = [0, 1, 2, 3].map(() => new Uint8Array(n * 4));
  for (let c = 0; c < n; c++) {
    if (c % 32768 === 0) yield;
    for (let k = 0; k < CHANNELS; k++) sheets[k >> 2]![c * 4 + (k & 3)] = Math.round(v[c * CHANNELS + k]! * 255);
  }
  return { sheets };
}

/** After GROUND_GLSL. */
export const SOIL_GLSL = /* glsl */ `
uniform sampler2D uSoil0, uSoil1, uSoil2, uSoil3;
// ${SOILS.join(', ')}; the rock beside the plain one.
struct Soil { vec4 a, b, c; vec3 rock; };
Soil soilAt(vec2 p) {
  // (The border winds, or the rooms' squares would show in it.)
  vec2 q = (p - uGrid.xy + (vec2(fbm(p * 0.45 + 60.0), fbm(p * 0.45 + 90.0)) - 0.5) * 4.0) / uGrid.zw;
  vec3 r = texture(uSoil3, q).rgb * 2.0;
  return Soil(texture(uSoil0, q), texture(uSoil1, q), texture(uSoil2, q), r * sqrt(r));
}
// What grows on open ground, or lies there: c is a meadow's.
vec3 soiled(vec3 c, Soil s, vec2 p, float n1, float n2, float n3, float n4) {
  float rest = max(0.0, 1.0 - dot(s.a, vec4(1.0)) - dot(s.b, vec4(1.0)) - dot(s.c, vec4(1.0)));
  float dry = smoothstep(0.3, 0.72, n1 * 0.55 + n2 * 0.5), fine = 0.78 + 0.44 * n3;
  vec3 sum = c * rest;
  // Downs: short pale turf that sheep keep, and the chalk under it.
  if (s.a.x > 0.004) {
    vec3 v = mix(vec3(0.118, 0.150, 0.062), vec3(0.205, 0.205, 0.108), dry) * (0.9 + 0.2 * n3);
    sum += s.a.x * mix(v, vec3(0.44, 0.43, 0.36) * (0.85 + 0.3 * n4), 0.8 * smoothstep(0.60, 0.70, n2 * 0.7 + n3 * 0.3));
  }
  // Heath: ling and dry grass, violet here and there.
  if (s.a.y > 0.004) {
    vec3 v = mix(vec3(0.098, 0.102, 0.040), vec3(0.185, 0.148, 0.068), dry) * fine;
    sum += s.a.y * mix(v, vec3(0.138, 0.086, 0.104) * (0.7 + 0.6 * n4), 0.7 * smoothstep(0.52, 0.64, n2 * 0.6 + n3 * 0.4));
  }
  // Dry grass, bleached.
  if (s.a.z > 0.004) sum += s.a.z * mix(vec3(0.150, 0.142, 0.068), vec3(0.262, 0.222, 0.132), dry) * fine;
  // Prairie: long, and the wind has combed it.
  if (s.a.w > 0.004) {
    vec2 q = vec2(p.x * 0.24 + p.y * 0.97, p.x * 0.97 - p.y * 0.24);
    float comb = noise(vec2(q.x * 3.1, q.y * 0.55)) * 0.55 + noise(vec2(q.x * 7.0 + 4.0, q.y * 1.1)) * 0.45;
    sum += s.a.w * mix(vec3(0.098, 0.128, 0.040), vec3(0.300, 0.240, 0.094), clamp(dry * 0.5 + (comb - 0.5) * 1.5 + 0.28, 0.0, 1.0)) * (0.9 + 0.2 * n3);
  }
  // Marsh: sedge, and black earth that is never dry.
  if (s.b.x > 0.004) {
    vec3 v = mix(vec3(0.054, 0.082, 0.018), vec3(0.142, 0.132, 0.036), dry) * fine;
    sum += s.b.x * mix(v, vec3(0.040, 0.030, 0.014) * (0.8 + 0.4 * n4), 0.85 * smoothstep(0.50, 0.60, n2 * 0.65 + n3 * 0.35));
  }
  // Stony: thin grass between scree and gravel.
  if (s.b.y > 0.004) {
    vec3 v = mix(vec3(0.092, 0.118, 0.042), vec3(0.178, 0.165, 0.074), dry) * fine;
    sum += s.b.y * mix(v, vec3(0.350, 0.285, 0.190) * mix(vec3(1.0), sqrt(s.rock), 0.4) * (0.55 + 0.9 * n4), 0.9 * smoothstep(0.46, 0.56, n2 * 0.55 + n3 * 0.45));
  }
  // Moss, deep and cool, in cushions.
  if (s.b.z > 0.004) sum += s.b.z * mix(vec3(0.028, 0.064, 0.032), vec3(0.082, 0.128, 0.036), smoothstep(0.35, 0.65, n2 * 0.45 + n3 * 0.55)) * (0.8 + 0.4 * n4);
  // Needles and old leaves, brown, a little green left.
  if (s.b.w > 0.004) {
    vec3 v = mix(vec3(0.074, 0.049, 0.023), vec3(0.150, 0.099, 0.046), n3 * 0.55 + n4 * 0.45);
    sum += s.b.w * mix(v, vec3(0.050, 0.066, 0.026), 0.75 * smoothstep(0.50, 0.64, n2));
  }
  if (s.c.x > 0.004) sum += s.c.x * mix(vec3(0.60, 0.65, 0.73) * (0.9 + 0.2 * n3), c * 1.1, 0.6 * smoothstep(0.62, 0.72, n2 * 0.6 + n3 * 0.4));
  // Sand, with stiff grass on its backs.
  if (s.c.y > 0.004) {
    float wave = 0.5 + 0.5 * sin(dot(p, vec2(5.0, 9.0)) + n2 * 9.0);
    sum += s.c.y * mix(mix(vec3(0.40, 0.335, 0.225), vec3(0.54, 0.465, 0.335), wave * 0.5 + n3 * 0.5), vec3(0.175, 0.185, 0.085) * fine, 0.8 * smoothstep(0.56, 0.68, n2));
  }
  // Blighted: cracked earth of brown and violet, scorched here and there, and sick yellow grass.
  if (s.c.z > 0.004) {
    // (Never near grey: that is land without rooms, grey.ts.)
    vec3 v = mix(vec3(0.096, 0.058, 0.050), vec3(0.194, 0.130, 0.096), n1 * 0.4 + n3 * 0.6);
    v = mix(v, vec3(0.158, 0.148, 0.044) * fine, 0.7 * smoothstep(0.50, 0.68, n2 * 0.7 + n3 * 0.3));
    v = mix(v, vec3(0.046, 0.029, 0.024), 0.75 * smoothstep(0.62, 0.72, n1 * 0.45 + n4 * 0.55));
    sum += s.c.z * v * mix(0.5, 1.0, smoothstep(0.0, 0.10, abs(noise(p * 4.3 + 7.0) - 0.5)));
  }
  // Tilled land: fresher and more even than a meadow.
  if (s.c.w > 0.004) sum += s.c.w * mix(mix(vec3(0.066, 0.118, 0.028), vec3(0.128, 0.166, 0.046), dry) * (0.88 + 0.24 * n3), c, 0.25);
  return sum;
}
`;
