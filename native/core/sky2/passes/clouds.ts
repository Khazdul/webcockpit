// The high sky: not heaps but sheets, seen from below as they run out to the horizon. Highest the ice, fine hooked
// threads of it; under it fleece, small heaps of wool in rows with the blue between them; lowest broken flakes, large
// and flat. Each sheet has its own height, its own way and pace. In rain and snow a low cover of great soft masses closes
// under them (MASSES). Which kind of high sky it is goes by the game's day.
//
// Nothing is walked through step by step: a place of the window is a place on each sheet, and how thick that is there is
// a level in a tile woven once (cloudtiles.ts), less what the weather asks for (`need`). A cloud comes when `need` sinks:
// first the hearts of the heaps, then all of them, never a step. The light goes through what is thin and stays in what
// is thick, and is shaded by what lies between it and the sun. Leaves `clouds` (premultiplied; its alpha: how much of the
// sky they hide) for the rays and the birds.

import { Lones } from './lone'; // lone
import { type Draw, type Pass, SLOW } from '../pass';
import { Program, type Shared, full } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';
import { DAY_S } from '../../../../src/gmcp/clock';
import { type Tiles, weave } from './cloudtiles';

const SHEETS = `
uniform sampler2D uFleece, uFlakes, uThreads, uWeather;
uniform vec4 uView;            // the horizon (px), the focal length (px), how much the sheets bend down to it
uniform vec4 uMuch;            // how much there is: threads, fleece, flakes
uniform vec4 uAt[3];           // each sheet's drift (tiles), its patches' own (tiles)
uniform vec3 uLit[3], uShade[3], uAir;
uniform vec4 uSunDir;          // where the light is; w: how much of it shines through towards us
uniform float uMost, uAll, uHere;   // uHere: how far they have come, 0 to 1
const float HIGH[3] = float[3](1.9, 1.35, 1.0);
const float TILE[3] = float[3](0.30, 0.50, 0.44);
const float TURN[3] = float[3](-0.42, 0.34, -0.12);
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// A place's colour (not premultiplied): how thick it is there, what stands towards the light, how its side turns to it (-1 to 1).
vec3 glow(int i, float thick, float before, float side, float near) {
  float thin = exp(-thick * 0.85);
  float through = (0.34 + 0.66 * thin) * (0.42 + 0.58 * exp(-before * 0.95)) * (1.0 + 0.55 * side);
  float silver = near * exp(-thick * 1.7) * exp(-before * 0.5);
  return uLit[i] * (through + silver) + uShade[i] * (0.60 + 0.40 * thin + 0.16 * side);
}
// The ice. Seen everywhere the same it is wallpaper: so the sky lies in patches, each with a kind of its own (hooks, long threads,
// sheet), its own size, turn and place in the tile. A patch is smaller than the tile as it is seen there, so that nothing comes
// twice in it; they lie in a net of triangles, and go over into each other between its corners.
const vec3 ICE[6] = vec3[6](vec3(0.35, 1.05, 0.10), vec3(1.25, 0.12, 0.05), vec3(0.22, 0.45, 0.26), vec3(0.0, 1.05, 0.05), vec3(1.05, 0.10, 0.08), vec3(0.45, 0.50, 0.18));
const vec2 LIES[6] = vec2[6](vec2(0.75, 0.05), vec2(0.80, -0.12), vec2(0.70, 0.16), vec2(1.00, 0.34), vec2(1.20, 0.20), vec2(0.95, -0.30));
float ice(vec2 corner, vec2 at, vec2 x, vec2 y) {
  vec3 h = fract(vec3(mod(corner, 211.0).xyx + 0.5) * vec3(0.1031, 0.1030, 0.0973)); h += dot(h, h.yxz + 33.33); h = fract((h.xxy + h.yzz) * h.zyx);
  int k = int(h.x * 5.999);
  mat2 m = turn(LIES[k].y + (h.y - 0.5) * 0.36) * (LIES[k].x * (0.82 + 0.36 * h.z));
  return dot(textureGrad(uThreads, m * at + h.yz * 7.0, m * x, m * y).rgb, ICE[k]);
}
float ices(vec2 net, vec2 at, vec2 x, vec2 y) {
  vec2 n = mat2(1.0, 0.0, -0.57735, 1.1547) * net, c = floor(n), f = n - c;
  vec3 w = f.x + f.y < 1.0 ? vec3(1.0 - f.x - f.y, f) : vec3(f.x + f.y - 1.0, 1.0 - f.yx);
  vec2 far = f.x + f.y < 1.0 ? vec2(0.0) : vec2(1.0);
  // (Down to nothing well before the next corner: most places then look into one or two patches, not three.)
  w = max(w - 0.17, 0.0); w *= w; w /= w.x + w.y + w.z;
  float r = 0.0;
  if (w.x > 0.0) r += w.x * ice(c + far, at, x, y);
  if (w.y > 0.0) r += w.y * ice(c + vec2(1.0, 0.0), at, x, y);
  if (w.z > 0.0) r += w.z * ice(c + vec2(0.0, 1.0), at, x, y);
  return r;
}
float heap(int i, vec2 at, vec2 x, vec2 y) { return i == 1 ? textureGrad(uFleece, at, x, y).r : textureGrad(uFlakes, at, x, y).r; }
void main() {
  vec2 p = P;
  float e = (uView.x - p.y) / uView.y, b = shown(p);
  float t = 1.0 / (max(e, 0.0) + uView.z);
  vec2 g = vec2((p.x - uSize.x * 0.5) / uView.y, 1.0) * t;
  vec2 gx = dFdx(g), gy = dFdy(g);
  // (The wind up there bends slowly over the sky: here, where its bend can still be measured.)
  vec2 iq = turn(TURN[0]) * g * HIGH[0] * TILE[0] + uAt[0].xy;
  iq += vec2(0.22 * sin(iq.y * 0.9 + 0.8 * sin(iq.x * 0.37)), 0.32 * sin(iq.x * 0.8 + 1.7) + 0.11 * sin(iq.x * 1.9 + iq.y));
  vec2 ix = dFdx(iq), iy = dFdy(iq);
  if (e < 0.01 || b < 0.004) { o = vec4(0.0); return; }
  vec3 dir = normalize(vec3((p.x - uSize.x * 0.5) / uView.y, e, 1.0));
  float c = max(dot(dir, uSunDir.xyz), 0.0), near = uSunDir.w * (0.9 * pow(c, 120.0) + 0.75 * pow(c, 22.0) + 0.14 * c * c);
  vec2 sun = normalize(uSunDir.xz + 1e-4);
  float far = 1.0 - smoothstep(0.05, 0.30, e);
  vec4 all = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    float much = uMuch[i];
    if (much < 0.003) continue;
    mat2 m = turn(TURN[i]);
    float k = HIGH[i] * TILE[i];
    // (The heaps are no paint on a ceiling, they have a height: far off they are not pressed as flat as the ground is. The threads are.)
    vec2 l = g, lx = gx, ly = gy;
    if (i > 0) { float z = 1.0 / sqrt(t); l.y = 2.0 * t * z; lx.y *= z; ly.y *= z; }
    vec2 q = m * l * k, qx = m * lx * k, qy = m * ly * k, s = m * sun;
    vec2 at = q + uAt[i].xy, wh = q + uAt[i].zw;
    vec3 c3; float a;
    float slant = length(g), off = smoothstep(1.4, 5.0, slant);
    if (i == 0) {
      vec3 w = textureGrad(uWeather, wh * 0.17, qx * 0.17, qy * 0.17).rgb, w2 = textureGrad(uWeather, wh.yx * 0.071 + 0.4, qx.yx * 0.071, qy.yx * 0.071).rgb;
      // Much of it in some places, and wide ones with none.
      float room = w.r * 0.52 + w2.g * 0.52, from = 0.90 - much * 0.72;
      // (Nothing can be there, whatever the threads say.)
      if (room + 0.336 <= from) continue;
      float ice3 = ices(iq * 1.55 + (w.gb + w2.gb - 1.0) * 0.55, iq, ix, iy);
      // (Its edge is where the threads end, not a line of its own.)
      float here = smoothstep(from, from + 0.65, room + min(ice3, 0.8) * 0.42);
      float thick = ice3 * here * mix(0.55, 1.75, w.g);
      a = (1.0 - exp(-thick * 1.5)) * mix(0.55, 1.0, smoothstep(0.12, 0.55, e));
      c3 = uLit[0] * (0.95 + near * 0.8) + uShade[0] * 0.55;
    } else {
      float f = i == 1 ? 0.17 : 0.36;
      vec3 w1 = textureGrad(uWeather, wh * f, qx * f, qy * f).rgb, w2 = textureGrad(uWeather, wh * f * 2.7 + 0.37, qx * f * 2.7, qy * f * 2.7).rgb;
      float w = i == 1 ? w1.r * 0.70 + w2.g * 0.30 : w1.g * 0.62 + w2.b * 0.38;
      float here = smoothstep(-0.16, 0.24, w - 1.0 + much);
      // As they come all of a field swells at once, out of a haze.
      float need = 0.42 * (1.0 - uHere) + mix(1.02, i == 1 ? 0.27 : 0.23, here);
      if (need > 1.0) continue;
      // They hang down towards us, the thicker the lower: seen aslant a heap is round below and hides what is behind it.
      // And far off one looks through many of them: less and less sharp along the way there.
      vec2 back = m * (g / slant) * off * (i == 1 ? 0.014 : 0.036);
      qx += back * 0.05; qy += back * (i == 1 ? 0.60 : 0.16);
      float low = heap(i, at + back * 0.4, qx + back * 0.3, qy + back.yx * vec2(-0.3, 0.3));
      at += back * (0.6 - max(low - need, 0.0) / (1.1 - need));
      float h = heap(i, at, qx, qy);
      // Between the heaps there is a film of it, so that a field of them holds together.
      float film = here * (i == 1 ? 0.10 : 0.06) * smoothstep(0.25, 0.75, w2.r);
      float body = max(h - need, 0.0);
      if (body + film <= 0.0) continue;
      // (Towards the light, further and further, less and less sharply.)
      float far1 = i == 1 ? 0.011 : 0.013;
      float n1 = heap(i, at + s * far1, qx + vec2(0.004, 0.0), qy + vec2(0.0, 0.004)), n2 = heap(i, at + s * far1 * 2.6, qx + vec2(0.011, 0.0), qy + vec2(0.0, 0.011));
      float before = max(n1 - need, 0.0) * 1.1 + max(n2 - need, 0.0) * 1.3;
      float dense = i == 1 ? 3.0 : 2.7;
      float thick = body * dense * (1.0 - 0.38 * off), side = clamp((h - n1) * 4.2, -1.0, 1.0) * (1.0 - 0.6 * off);
      a = (1.0 - exp(-thick * thick * (i == 1 ? 1.7 : 2.2) - thick * 0.35)) * mix(i == 1 ? 0.90 : 0.96, i == 1 ? 0.50 : 0.72, off);
      // Where a field ends its heaps grow thin before they grow small: no lonely crumbs.
      a *= mix(i == 1 ? 0.10 : 0.35, 1.0, smoothstep(0.30, 0.90, here));
      a += (1.0 - a) * film * (i == 1 ? 2.2 : 1.6);
      c3 = glow(i, thick, before * dense * 0.55, side, near);
    }
    a *= smoothstep(0.0, i == 0 ? 1.0 : 0.75, uHere);
    c3 = mix(c3, uAir, far * (i == 0 ? 0.35 : 0.62));
    if (uFlash.z > 0.0) {
      // The flash is inside: near it all of the cloud glows, further off only what sees it.
      vec2 v = (p - uFlash.xy) / uSize.x * vec2(1.0, 1.35); float r = dot(v, v);
      c3 += vec3(0.74, 0.82, 1.0) * uFlash.z * (1.25 * exp(-r * 55.0) + 0.60 * exp(-r * 8.0) + 0.10) * (0.10 + 0.9 * luma(c3));
    }
    all = vec4(c3 * a, a) + all * (1.0 - a);
  }
  // (Nothing of it where the picture ends: e is 0.056 there at the most.)
  all *= smoothstep(0.058, 0.38, e);
  if (all.a < 0.002) { o = vec4(0.0); return; }
  // Never above what the text can bear.
  vec3 v = all.rgb / all.a; float l = luma(v);
  v *= min(1.0, (l < uMost * 0.6 ? l : uMost * (1.0 - 0.4 * exp(-(l - uMost * 0.6) / (uMost * 0.4)))) / max(l, 1e-4));
  // Quieter where the end of a long line may stand.
  all.a *= mix(0.70, 1.0, smoothstep(uText.x, uText.x + 0.26 * uSize.x, p.x));
  o = dithered(vec4(v, 1.0) * all.a * b * uAll);
}`;

// The weather's own: a low cover without an end, seen from below. No bodies with an outline: great quiet fields of darker and
// paler grey that go over into each other, as thick as they are dark; and under them, nearer and faster, rags torn out of it.
const MASSES = `
uniform sampler2D uMasses, uWeather;
uniform vec4 uView, uAt, uSunDir;   // uAt: the cover's drift, the rags'
uniform vec4 uHow;                  // how much of it has come, how heavy, how much it snows, how much of the light comes from one side
uniform vec3 uThin, uThick, uAir;
uniform float uMost, uAll;
uniform vec4 uGlow[3], uGlowHow;     // lightning within it: each channel's ends (g), how bright each is; w: any at all
uniform vec4 uGlowFar;               // how far the light of each reaches (g); w: the day's share
// How thick the cover is there, 0 to 1: three sizes of the same soft field, the wide one carrying the others.
float field(vec2 q, float l) {
  vec3 a = textureLod(uWeather, q * 0.19, l - 2.4).rgb, b = textureLod(uWeather, q.yx * vec2(0.47, -0.47) + a.b * 0.10, l - 1.1).rgb;
  float c = textureLod(uWeather, q * 1.15 + b.gb * 0.10, l + 0.6).g;
  return a.r * 0.46 + b.r * 0.33 + c * 0.21;
}
void main() {
  vec2 p = P; float e = (uView.x - p.y) / uView.y, x = e * uView.y / uView.x, b = shown(p);
  if (x < 0.07 || b < 0.004) { o = vec4(0.0); return; }
  // (It bends down to the horizon much more than the high sheets: what is far is small, but never only streaks.)
  float t = 1.0 / (e + uView.z);
  vec2 g = vec2((p.x - uSize.x * 0.5) / uView.y * pow(t, 0.42), 1.25 * log(t + 0.25));
  const mat2 M = mat2(0.94, 0.34, -0.34, 0.94);
  vec2 q = M * g + uAt.xy, s = normalize(M * (uSunDir.xz + 1e-4));
  float lod = log2(max(1.0, 512.0 * pow(t, 0.42) / uView.y));
  float h = field(q, lod), n1 = field(q + s * 0.10, lod + 1.0), n2 = field(q + s * 0.32, lod + 2.0);
  // It closes from many places at once, over the horizon first and overhead last: a haze that thickens.
  vec3 w = textureLod(uWeather, q * 0.33 + 0.6, 0.0).rgb;
  float come = uHow.x * 2.15 - 0.55 * (w.r * 0.55 + (1.0 - h) * 0.45) - 0.60 * smoothstep(0.1, 1.0, x), a = smoothstep(0.0, 1.0, come);
  float deep = smoothstep(0.26, 0.74, h), side = clamp((h - n1) * 1.6 + (h - n2) * 1.1, -1.0, 1.0);
  vec3 c = mix(uThin, uThick, deep) * (1.0 + side * uHow.w);
  // The rags, a little darker: thin where they end, and torn there in every size.
  vec2 r = (M * g) * 0.62 + uAt.zw;
  float torn = textureLod(uMasses, r * 0.9 + w.gb * 0.10, lod + 1.2).r, low = textureLod(uWeather, r * vec2(0.34, 0.42), 0.0).g * 0.56 + textureLod(uWeather, r.yx * 1.05, lod).r * 0.30 + textureLod(uWeather, r * vec2(2.3, 2.9) + w.gb * 0.12, lod + 1.2).b * 0.15 + torn * 0.14;
  float rag = smoothstep(0.55, 0.78, low) * smoothstep(0.35, 1.0, uHow.x) * (0.72 + 0.10 * uHow.y - 0.20 * uHow.z);
  c = mix(c, uThick * (0.74 + 0.20 * torn), rag);
  float far = smoothstep(1.2, 3.4, t); c = mix(c, uAir, far * 0.55);
  if (uGlowHow.w > 0.0) {
    // Lightning, inside it: the light comes through what is thin and lies on the sides of the folds that are turned to it; what is
    // thick stays dark, and so do the rags, which hang before it. All in the cover's own measure: far off it is small and flat.
    float heart = 0.0, wide = 0.0, round_ = 0.0, close = 0.0; vec2 way = vec2(0.0);
    for (int i = 0; i < 3; i++) {
      vec4 l = uGlow[i]; vec2 v = l.zw - l.xy, to = l.xy + v * sat(dot(g - l.xy, v) / max(dot(v, v), 1e-5)) - g;
      float d = dot(to, to) / (uGlowFar[i] * uGlowFar[i]), k = uGlowHow[i];
      float n = exp(-d * 1.5); close = max(close, n); heart += k * n; round_ += k / (1.0 + 0.045 * d); float u = k / ((1.0 + d) * (1.0 + 0.11 * d)); wide += u; way += to * u / (length(to) + 0.05);
    }
    if (wide > 0.002) {
      vec2 to = M * way / wide;
      vec2 fq = q * 0.55;
      float fold = textureLod(uMasses, fq, lod + 1.2).r, fold1 = textureLod(uMasses, fq + to * 0.045, lod + 2.2).r;
      float before = field(q + to * 0.085, lod + 0.5), beyond = field(q + to * 0.24, lod + 1.5);
      float thick = smoothstep(0.17, 0.74, mix(h, fold, 0.24 - 0.16 * uGlowFar.w));
      float turned = sat(0.36 + (h - before) * 2.2 + (h - beyond) * 1.6 + (fold - fold1) * 0.5);
      float through = max(exp(-thick * mix(2.9, 1.7, close)), 0.54 * close), light = heart * (1.0 * through + 0.42 * turned) + wide * (0.26 * through + 0.62 * turned * (0.30 + 0.70 * through)) + round_ * (0.05 * through + 0.05 * turned);
      // (Where it is thin all over there are still folds.)
      light *= mix(1.28, 0.45, smoothstep(0.22, 0.62, fold * 0.6 + torn * 0.4)) * (2.1 + 1.6 * uGlowFar.w) * (1.0 - 0.62 * rag);
      vec3 col = mix(vec3(0.42, 0.50, 0.82), vec3(0.74, 0.82, 1.0), sat(light * 0.8));
      col = mix(col, vec3(0.80, 0.85, 0.94), uGlowFar.w * 0.7);
      // (It fills what room there is up to the brightest that may be: no flat white, by day no layer.)
      vec3 add = col * light;
      c += add * max(0.0, 1.0 - luma(c) / uMost) / (1.0 + luma(add) / mix(0.52, uMost, uGlowFar.w));
    }
  }
  // It thins out downwards into what falls, ragged, and is gone well before the picture ends (PART): no level line.
  a *= smoothstep(0.02, 0.66, x + (noise(vec2(p.x * 0.0007 - uWind.z * 0.0001, p.y * 0.0005 + 0.3)).r - 0.5) * 0.34) * smoothstep(0.07, 0.34, x);
  float l = luma(c); c *= min(1.0, uMost / max(l, 1e-4));
  o = dithered(vec4(c, 1.0) * a * b * uAll);
}`;

const LAY = `${SOFT}
uniform sampler2D uClouds; uniform vec2 uPart;
void main() { vec2 uv = P / uSize / vec2(1.0, uPart.x); o = dithered((uPart.y > 0.7 ? textureLod(uClouds, uv, 0.0) : soft(uClouds, uv)) * smoothstep(0.0, 0.07, 1.0 - uv.y)); }`;

/** The clouds are drawn in this much of the height; their horizon lies here (of the height). */
export const PART = 0.62;
const HORIZON = 0.66;
/** What of a cloud's brightest places is let through (as the eye has it, 0 to 1). */
const MOST = 0.68;
/** The sheets come and go over so long, s, after the weather's own cover: softly at both ends. */
const TAU = 1.5;
/** The kinds of sky, one for each of the game's days: how much of threads, fleece and flakes there is; `often`: how often it comes. */
export const KINDS: readonly { name: string; much: readonly [number, number, number]; often: number }[] = [
  { name: 'veils', much: [1.0, 0, 0], often: 4 },
  { name: 'open blue', much: [0.82, 0, 0.27], often: 3 },
  { name: 'broken flakes', much: [0.68, 0, 0.47], often: 3 },
  { name: 'a field of fleece', much: [0.74, 0.44, 0], often: 1.5 },
];
/** One day's sky goes over into the next one's in the game's night, over so much of a day. */
const OVER = 0.16;
const kindOf = (day: number): readonly [number, number, number] => {
  let x = Math.imul((day | 0) ^ 0x5bd1e995, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  let u = (((x ^ (x >>> 13)) >>> 0) / 2 ** 32) * KINDS.reduce((a, k) => a + k.often, 0);
  for (const k of KINDS) if ((u -= k.often) < 0) return k.much;
  return KINDS[0]!.much;
};
/** For films and tries: this kind, whatever the day (check.ts). */
export const held: { kind: number | null } = { kind: null };
/** What the high sky asks for at a moment (days of the game since its epoch). */
const kindAt = (days: number): number[] => {
  if (held.kind !== null) return [...KINDS[held.kind]!.much];
  const day = Math.floor(days);
  const k = sst(1 - OVER, 1, days - day);
  const [a, b] = [kindOf(day), kindOf(day + 1)];
  return a.map((v, i) => lerp(v, b[i]!, k));
};
/** Each sheet's way: tiles a second along x and z, and how its patches go beside it (heaps are born at one end of a patch and die at the other). */
const WAY: readonly (readonly [number, number, number, number])[] = [
  [-0.00080, 0.00030, 0.00018, 0.0],
  [0.00215, 0.00115, -0.00080, 0.00036],
  [0.00190, -0.00085, 0.00040, 0.00060],
  // (The rain's masses, and their rags: faster.)
  [0.00120, 0.00050, 0.00190, 0.00110],
];

/** The light on the clouds of this moment, as the high sheets have it. */
export interface CloudLight {
  /** The horizon and the focal length, px: a place of the window looks along ((x - W/2) / f, (hy - y) / f, 1). */
  hy: number;
  f: number;
  /** The way to the sun or the moon in the same measure, of length 1. */
  sun: readonly number[];
  /** What falls straight on a low cloud (0 to 1, as the eye has it; after a sunset it has left it), what comes from all round, the haze far off. */
  lit: Rgb;
  shade: Rgb;
  air: Rgb;
  /** The brightest a place may be; all of it times this; how far the clouds have come (0 to 1). */
  most: number;
  all: number;
  here: number;
}

/** The lightning in the cover (`SkyState.glows`) in the measure MASSES has (its `g`). */
function lit3(s: SkyState, hy: number, f: number): { at: number[][]; how: number[]; far: number[] } {
  const g = ([x, y]: readonly [number, number]): [number, number] => {
    const t = 1 / (Math.max(0.03, (hy - y) / f) + 0.3);
    return [((x - s.geom.W * 0.5) / f) * t ** 0.42, 1.25 * Math.log(t + 0.25)];
  };
  const of = (i: number): (typeof s.glows)[number] | undefined => s.glows[i];
  return { at: [0, 1, 2].map((i) => (of(i) ? [...g(of(i)!.a), ...g(of(i)!.b)] : [0, 0, 0, 0])), how: [0, 1, 2].map((i) => of(i)?.k ?? 0).concat(s.glows.length ? 1 : 0), far: [0, 1, 2].map((i) => of(i)?.r ?? 1).concat(s.day) };
}

export class Clouds implements Pass {
  private readonly lone = new Lones(); // lone
  readonly id = 'clouds';
  private readonly sheets = new Program('clouds', SHEETS, undefined, ['uFleece', 'uFlakes', 'uThreads', 'uWeather']);
  private readonly masses = new Program('cloud masses shown', MASSES, undefined, ['uMasses', 'uWeather']);
  private readonly put = new Program('clouds laid on', LAY, undefined, ['uClouds']);
  private tiles: Tiles | null = null;
  private readonly work = weave(() => ({ no: -1, values: {}, noise: null, volume: null }) as unknown as Shared);
  /** Where the sheets are (tiles): by the clock on the wall at the start, so that each evening has a sky of its own. The last: the masses, their rags. */
  private at: number[][] | null = null;
  /** How much is there now: on its way after the weather (twice eased: it begins and ends without a jerk). */
  private much = [0, 0, 0];
  private mid = [0, 0, 0];
  /** How far the rain's masses have come (state.ts has their clock, for what falls waits for them); softly when they were woven late. */
  private low = 0;
  private woven = 0;
  /** How far they have come, 0 to 1, and the way there. */
  private here = 0;
  private near = 0;
  private first = true;
  private jump = false;
  private fine = 0;

  making(s: SkyState): boolean {
    if (this.tiles || (s.cover <= 0.01 && s.deck <= 0)) return false;
    for (let i = 0; i < 4 && !this.tiles; i++) {
      const r = this.work.next();
      if (r.done) this.tiles = r.value;
    }
    // (Nobody has seen the sky without them: they are there with it.)
    this.first = this.jump = true;
    return !this.tiles;
  }
  step(s: SkyState, dt: number): void {
    this.lone.step(s, dt); // lone
    if (!this.tiles) {
      const r = this.work.next();
      if (!r.done) return;
      this.tiles = r.value;
    }
    const w = 1 + s.grey * 0.8 + s.mix.heavy * 0.9;
    const wall = s.date() / 1000;
    this.at ??= WAY.map((v) => [v[0], v[1], v[0] + v[2], v[1] + v[3]].map((x) => (wall * x) % 50));
    WAY.forEach((v, i) => {
      const a = this.at![i]!;
      const k = dt * (i ? w : 1);
      a[0]! += v[0] * k;
      a[1]! += v[1] * k;
      a[2]! += (v[0] + v[2]) * k;
      a[3]! += (v[1] + v[3]) * k;
    });
    const to = this.wanted(s);
    const e = this.first ? 1 : 1 - Math.exp(-dt / TAU);
    for (let i = 0; i < 3; i++) {
      this.mid[i]! += (to[i]! - this.mid[i]!) * e;
      this.much[i]! += (this.mid[i]! - this.much[i]!) * e;
    }
    // (The tiles are woven while the sky has begun already: then too they come softly.)
    const soft = this.jump ? 1 : 1 - Math.exp(-dt / TAU);
    this.jump = false;
    this.near += (Math.min(1, s.cover / 0.55) - this.near) * soft;
    this.here += (this.near - this.here) * soft;
    this.woven += (1 - this.woven) * soft;
    this.low = s.deck;
    this.first = false;
  }
  /** How much of each sheet the weather and the hour ask for. */
  private wanted(s: SkyState): number[] {
    return kindAt((s.date() / 1000 - s.world.epoch) / DAY_S);
  }
  private tried = false;
  event(_: SkyState, name: string): void {
    this.lone.event(name); // lone
    if (name === 'jump') this.first = this.jump = true;
    // (`#weather test`: one kind of sky, until the next effect.)
    if (name === 'jump' && this.tried) [held.kind, this.tried] = [null, false];
    const kind = /^sky\.kind\.(\d)$/.exec(name);
    if (kind && KINDS[Number(kind[1])]) [held.kind, this.tried, this.first] = [Number(kind[1]), true, true];
  }
  wants(s: SkyState): number {
    // (From the first of the cover on, though nothing is seen of it yet: the rays ask for the picture.)
    return this.tiles && s.out > 0.003 && (this.lone.some /* // lone */ || this.here > 0.004 || s.cover > 0.01 || s.deck > 0.004) ? SLOW : 0;
  }

  before(d: Draw): void {
    const { s } = d;
    const { W, H } = s.geom;
    // (In steps, and back up later than down: a card that is now and then a little slow changes nothing.)
    const q = s.quality;
    if (!this.fine || q < 0.45 || q > 0.95) this.fine = q > 0.7 ? 0.78 : q > 0.45 ? 0.6 : 0.42;
    else this.fine = Math.min(this.fine, q > 0.65 ? 0.78 : 0.6);
    const t = s.turn;
    const l = s.light;
    const g = s.grey;
    const [hy, f] = [H * HORIZON, Math.max(0.4 * W, 0.72 * H)];
    const v: Rgb = [(l.x - W * 0.5) / f, (hy - l.y) / f, 1];
    const n = Math.hypot(...v);
    const pal = t?.palette ?? 0;
    const dayLit = s.day * 0.62 * (1 - 0.5 * g) + (t ? t.glow * 0.50 * (1 - 0.5 * g) : 0);
    const nightLit = s.moon.show * (0.15 + 0.85 * s.moon.phase) * 0.34 * (1 - 0.4 * g);
    let shade = mix3(mix3([0.030, 0.038, 0.062], [0.062, 0.080, 0.130], s.moonlit * (0.25 + 0.75 * s.moon.phase)), mix3([0.40, 0.48, 0.60], [0.46, 0.50, 0.56], g), s.day);
    if (t) shade = mix3(shade, mix3(t.kind === 'rise' ? [0.33, 0.29, 0.39] : [0.30, 0.26, 0.35], t.kind === 'set' ? mix3(times(shade, 0.8), [0.15, 0.13, 0.215], 0.75) : times(shade, 0.8), t.kind === 'rise' ? sst(0.55, 1, t.p) : sst(0.7, 1, t.p)), pal * 0.9);
    shade = times(shade, 1 - sst(0, 1, s.deck) * (0.30 * s.deckHeavy - 0.04 * s.deckSnow * s.day));
    const lit = times(mix3(mix3(l.color, [1, 1, 1], 0.6 * s.day * (1 - pal)), l.color, pal), Math.max(dayLit, nightLit));
    // The lower a sheet is, the sooner a setting sun has left it, and the later a rising one comes to it: the threads burn last.
    const left = t ? (t.kind === 'set' ? t.p : 1 - t.p) : 0;
    const keeps = [1, 1 - 0.45 * sst(0.55, 0.95, left), 1 - 0.75 * sst(0.35, 0.85, left)];
    const air: Rgb = mix3(times(s.ambient, 0.62), times(mix3(s.sun.color, [0.62, 0.36, 0.50], 0.6), 0.5), pal * 0.5);

    const pic = d.picture('clouds', this.fine, PART);
    const T = this.tiles!, at = this.at!;
    const all = s.out * (1 - 0.3 * s.mix.fog);
    const sun = [...times(v, 1 / n), 1];
    // Where the light stands for all that is drawn in this picture, and its colours: also for the lone clouds.
    const light: CloudLight = { hy, f, sun, lit: times(lit, keeps[2]!), shade: times(shade, 0.92), air, most: MOST, all, here: this.here };
    d.into(pic, true);
    if (this.low < 0.985) {
      d.blend('none');
      this.sheets.use(d, {
        uView: [hy, f, 0.05, 0], uMuch: [...this.much, 0],
        'uAt[0]': at[0]!, 'uAt[1]': at[1]!, 'uAt[2]': at[2]!,
        'uLit[0]': times(lit, keeps[0]!), 'uLit[1]': times(lit, keeps[1]!), 'uLit[2]': light.lit,
        'uShade[0]': shade, 'uShade[1]': shade, 'uShade[2]': light.shade,
        uAir: air, uSunDir: sun, uMost: MOST, uHere: this.here, uAll: all * (1 - sst(0.7, 0.98, this.low)),
      }, [T.fleece, T.flakes, T.threads, T.weather]);
      full(pic);
    }
    // --- The lone clouds are drawn HERE, into `pic` with blend 'over', by `light`: before the high sheets, behind the rain's masses. ---
    this.lone.draw(d, pic, light, this.low); // lone
    if (this.low > 0.004) {
      const [heavy, snow] = [s.deckHeavy, s.deckSnow];
      const thick = times(shade, lerp(0.52, 0.58, snow));
      d.blend('over');
      const glow = lit3(s, hy, f);
      this.masses.use(d, {
        'uGlow[0]': glow.at[0]!, 'uGlow[1]': glow.at[1]!, 'uGlow[2]': glow.at[2]!, uGlowHow: glow.how, uGlowFar: glow.far,
        uView: [hy, f, 0.30, 0], uAt: at[3]!, uSunDir: sun, uHow: [this.low * this.woven, heavy, snow, lerp(0.45, 0.35, snow)],
        uThin: mix3(times(shade, lerp(1.25, 1.00, snow)), lit, lerp(0.14, 0.06, snow)), uThick: thick, uAir: mix3(times(shade, 0.95), air, 0.35), uMost: MOST, uAll: all,
      }, [T.masses, T.weather]);
      full(pic);
    }
    d.left.clouds = pic;
  }

  back(d: Draw): void {
    const { W, H } = d.s.geom;
    const pic = d.left.clouds;
    if (!pic) return;
    this.put.use(d, { uPart: [PART, this.fine] }, [pic.tex]);
    full(d.to, [0, 0, W, H * PART]);
  }
}
