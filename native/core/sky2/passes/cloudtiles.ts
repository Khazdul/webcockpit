// What the high sky is woven of (clouds.ts), made by the card once: tiles that go on for ever. `fleece`, `flakes`,
// `masses`: heaps of wool side by side, as thick as they are high (r), from small ones in rows to the great ones of the rain. `threads`: ice, of three
// kinds: what falls out of small tufts and is left behind by the wind in hooks (r), long straight threads (g), a thin sheet (b). `weather`: soft and large, where there is any.
//
// Ten bits a colour: a cloud's edge is a level in them, and eight would show as steps.

import { Program, type Shared, type Target, build, full, gl, gone, made } from '../gl';

const PERIODIC = `
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float value(vec2 p, vec2 n, float s) {
  vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h1(mod(i, n) + s), h1(mod(i + vec2(1, 0), n) + s), f.x), mix(h1(mod(i + vec2(0, 1), n) + s), h1(mod(i + 1.0, n) + s), f.x), f.y);
}
float values(vec2 u, vec2 n, float s, int oct) {
  float r = 0.0, a = 0.5, t = 0.0;
  for (int i = 0; i < 6; i++) { if (i >= oct) break; r += a * value(u * n, n, s + float(i) * 17.0); t += a; a *= 0.5; n *= 2.0; }
  return r / t;
}
// Round heaps, one a cell, laid as bricks so that they stand in rows; they grow together where they meet. n even.
// loose: how far each may lie from its place; uneven: how unlike each other they are.
float heaps(vec2 u, vec2 n, float s, vec2 loose, float uneven) {
  vec2 p = u * n; float j0 = floor(p.y), sum = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    float j = j0 + float(dy), off = 0.5 * mod(j, 2.0), i0 = floor(p.x - off);
    for (int dx = -1; dx <= 1; dx++) {
      float i = i0 + float(dx);
      vec3 h = h3(mod(vec2(i, j), n) + s);
      vec2 e = p - vec2(i + off + 0.5, j + 0.5) - (h.xy - 0.5) * loose;
      float r = mix(0.86, 0.42 + 0.62 * h.z, uneven);
      float b = max(0.0, 1.0 - dot(e, e) / (r * r)) * mix(1.0, 0.55 + 0.45 * h.z, uneven);
      sum += exp(9.0 * b) - 1.0;
    }
  }
  return log(1.0 + sum) / 9.0;
}
`;

// A field of heaps: large ones with smaller ones as their knots. One program for all such tiles, its measures given (`HEAPS`):
// written out for each it took the card's compiler a second.
const FIELD = `${PERIODIC}
uniform float uPx;
uniform vec4 uCells[5];   // how many a tile, along and across; which; how loose they lie
uniform vec4 uWeigh[5];   // how much they weigh, their middle, how much the fine warp takes them, how uneven
uniform vec4 uField;      // the wide warp, what the torn wool weighs, all of it times, and more
void main() {
  vec2 u = gl_FragCoord.xy / uPx;
  // The rows wind and the heaps are pulled out of shape: first widely, then at their edges.
  vec2 w1 = vec2(values(u, vec2(5.0), 1.0, 2), values(u, vec2(5.0), 9.0, 2)) - 0.5;
  vec2 w2 = vec2(values(u, vec2(38.0), 21.0, 3), values(u, vec2(38.0), 33.0, 3)) - 0.5;
  float big = values(u, vec2(7.0), 60.0, 3), s = 0.0;
  for (int i = 0; i < 5; i++) {
    vec4 c = uCells[i], w = uWeigh[i];
    if (w.x == 0.0) continue;
    float h = heaps(u + w1 * uField.x + w2 * w.z, c.xy, c.z, vec2(c.w), w.w);
    s += w.x * (h - w.y) * (w.y == 0.0 ? 0.70 + 0.45 * big : 1.0);
  }
  float torn = values(u + w2 * 0.01, vec2(120.0), 70.0, 4);
  s += (torn - 0.5) * uField.y;
  o = vec4(sat(s * uField.z + uField.w), torn, big, 1.0);
}`;
interface Field { cells: number[]; weigh: number[]; field: number[] }
const HEAPS: Record<'fleece' | 'flakes' | 'masses', Field> = {
  fleece: { cells: [12, 16, 3, 0.7, 28, 32, 11, 0.9, 74, 80, 27, 0.95, 0, 0, 0, 0, 0, 0, 0, 0], weigh: [0.80, 0, 0.026, 0.9, 0.24, 0.45, 0.018, 0.9, 0.09, 0.45, 0.018, 0.9, 0, 0, 0, 0, 0, 0, 0, 0], field: [0.10, 0.13, 0.95, 0.06] },
  flakes: { cells: [6, 8, 41, 0.9, 14, 16, 47, 0.95, 34, 38, 51, 0.95, 54, 62, 11, 0.9, 142, 158, 27, 0.95], weigh: [0.46, 0, 0.022, 1, 0.42, 0, 0.022, 1, 0.26, 0.45, 0.013, 0.9, 0.15, 0.45, 0.013, 0.9, 0.07, 0.45, 0.018, 0.9], field: [0.13, 0.15, 0.95, 0.06] },
  masses: { cells: [4, 4, 91, 0.95, 8, 8, 95, 0.95, 18, 20, 97, 0.95, 40, 42, 99, 0.95, 84, 88, 93, 0.95], weigh: [0.52, 0, 0.012, 1, 0.42, 0, 0.022, 1, 0.24, 0.4, 0.024, 1, 0.12, 0.4, 0.018, 1, 0.05, 0.4, 0.012, 1], field: [0.09, 0.08, 0.92, 0.06] },
};

// The tufts that the threads fall from: in flocks, each of many fine grains.
const TUFTS = `${PERIODIC}
uniform float uPx;
// (How many a tile, which, how much, from where on: written out one by one they take the compiler long.)
const vec4 GRAINS[5] = vec4[5](vec4(210, 23, 0.8, 0.45), vec4(97, 24, 1.1, 0.45), vec4(46, 26, 0.7, 0.40), vec4(128, 63, 1.1, 0.52), vec4(53, 64, 1.3, 0.55));
void main() {
  vec2 u = gl_FragCoord.xy / uPx;
  vec2 w = vec2(values(u, vec2(7.0), 5.0, 3), values(u, vec2(7.0), 8.0, 3)) - 0.5;
  float flock = smoothstep(0.46, 0.80, values(u + w * 0.05, vec2(5.0, 7.0), 12.0, 3));
  float tuft = pow(heaps(u + w * 0.10, vec2(12.0, 20.0), 14.0, vec2(0.95), 1.0), 1.6);
  // Grains of every size, and more in one place than in another: threads of one width in even rows would be hair.
  float some = values(u, vec2(21.0), 25.0, 3);
  float grains = 0.0, loose = 0.35;
  for (int i = 0; i < 5; i++) {
    vec4 c = GRAINS[i]; float g = c.z * pow(smoothstep(c.w, 1.0, value(u * c.x, vec2(c.x), c.y)), 1.4);
    if (i < 3) grains += g; else loose += g;
  }
  // What the long threads are drawn from: loose grains, thick in some rows and none in others, never a tuft.
  float rows = smoothstep(0.40, 0.85, values(u + w * 0.04, vec2(4.0, 13.0), 61.0, 3));
  o = vec4(sat(flock * tuft * (0.05 + 1.5 * grains * smoothstep(0.35, 0.7, some))), sat(flock * tuft), sat(rows * loose * 0.7), 1.0);
}`;
const THREADS = `${PERIODIC}
uniform sampler2D uTufts; uniform float uPx;
void main() {
  vec2 u = gl_FragCoord.xy / uPx;
  // Which way the wind lies there: nearly the same all over, never quite. Some hooks are steep and some hardly hooks, long ones
  // beside short ones.
  float turn = (values(u, vec2(3.0), 31.0, 2) - 0.5) * 0.7, bow = mix(-0.10, 0.34, values(u, vec2(4.0), 37.0, 2)), reach = mix(0.45, 1.5, values(u, vec2(5.0), 39.0, 2));
  mat2 m = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  float a = 0.0, b = 0.0, c = 0.0;
  for (int i = 0; i < 190; i++) {
    float s = (float(i) + 0.5) / 190.0, k = 1.0 - s;
    // Out of the tuft steeply, then more and more along the wind: a hook.
    vec2 t = textureLod(uTufts, u - m * vec2(0.38 * s * s + 0.10 * s, bow * 0.30 * (1.0 - k * k)) * reach, 0.0).rg;
    a += t.r * k; b += t.g * exp(-s * 5.0);
    // And the long ones: nearly straight, thinning out at both ends.
    float x = s - 0.5;
    c += textureLod(uTufts, u + vec2(x * 0.84, (turn * 0.16 + 0.05 * x) * x), 0.0).b * (1.0 - 4.0 * x * x);
  }
  // A thin sheet, combed a little, with no thread in it that one could follow.
  vec2 w = vec2(values(u, vec2(5.0), 71.0, 3), values(u, vec2(5.0), 73.0, 3)) - 0.5;
  float veil = values(u + w * 0.16, vec2(3.0, 5.0), 77.0, 5) * 0.72 + values(u + w * 0.10, vec2(5.0, 31.0), 79.0, 3) * 0.28;
  o = vec4(sat(a / 190.0 * 6.5 + b / 190.0 * 1.5), sat(c / 190.0 * 2.3 - 0.12), sat((veil - 0.36) * 2.4), 1.0);
}`;
const WEATHER = `${PERIODIC}
uniform float uPx;
void main() {
  vec2 u = gl_FragCoord.xy / uPx;
  vec2 w = vec2(values(u, vec2(5.0), 81.0, 2), values(u, vec2(5.0), 83.0, 2)) - 0.5;
  vec3 v = vec3(values(u + w * 0.12, vec2(6.0), 85.0, 4), values(u + w * 0.10, vec2(6.0), 88.0, 4), values(u, vec2(6.0), 91.0, 3));
  o = vec4(sat((v - 0.5) * 1.6 + 0.5), 1.0);
}`;

export interface Tiles {
  fleece: WebGLTexture;
  flakes: WebGLTexture;
  masses: WebGLTexture;
  threads: WebGLTexture;
  weather: WebGLTexture;
}

/** By its number: the app's own GL has no name for it. */
const RGB10_A2 = 0x8059;
function tile(px: number, mips: boolean): Target {
  const g = gl();
  const tex = made('Texture', g.createTexture()!);
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, tex);
  g.texStorage2D(g.TEXTURE_2D, mips ? Math.log2(px) + 1 : 1, RGB10_A2, px, px);
  for (const [k, v] of [[g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
  if (mips) {
    (g as Partial<WebGL2RenderingContext>).getExtension?.('EXT_texture_filter_anisotropic');
    g.texParameteri(g.TEXTURE_2D, 0x84fe, 4);
  }
  const fbo = made('Framebuffer', g.createFramebuffer()!);
  g.bindFramebuffer(g.FRAMEBUFFER, fbo);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
  return { tex, fbo, w: px, h: px, k: 1 };
}

/** The tiles, in steps: a picture can come between them. */
export function* weave(f: () => Shared): Generator<true | void, Tiles> {
  const g = gl();
  const STRIPS = 16;
  let field: Program | null = null;
  function* make(name: string, frag: string, px: number, from: Target | null, mips = true, of?: Field): Generator<true | void, Target> {
    const had = frag === FIELD ? field : null;
    const p = had ?? new Program(name, frag, undefined, from ? ['uTufts'] : [], yield* build(name, frag, undefined, true));
    if (of) field = p;
    yield;
    const t = tile(px, mips);
    for (let i = 0; i < STRIPS; i++) {
      g.disable(g.BLEND);
      g.bindFramebuffer(g.FRAMEBUFFER, t.fbo);
      g.viewport(0, 0, px, px);
      p.use({ ...f(), to: t }, { uPx: px, ...(of ? { 'uCells[0]': new Float32Array(of.cells), 'uWeigh[0]': new Float32Array(of.weigh), uField: of.field } : {}) }, from ? [from.tex] : []);
      full(t, [0, (px * i) / STRIPS, px, px / STRIPS]);
      yield;
    }
    if (mips) {
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, t.tex);
      g.generateMipmap(g.TEXTURE_2D);
    }
    gone('Framebuffer', t.fbo);
    yield;
    return t;
  }
  const weather = yield* make('cloud weather', WEATHER, 512, null);
  const fleece = yield* make('cloud fleece', FIELD, 1024, null, true, HEAPS.fleece);
  const flakes = yield* make('cloud flakes', FIELD, 1024, null, true, HEAPS.flakes);
  const masses = yield* make('cloud masses', FIELD, 1024, null, true, HEAPS.masses);
  // (Its framebuffer is gone, the picture is kept until the threads are drawn.)
  const tufts = yield* make('cloud tufts', TUFTS, 1024, null, false);
  const threads = yield* make('cloud threads', THREADS, 1024, tufts);
  gone('Texture', tufts.tex);
  return { fleece: fleece.tex, flakes: flakes.tex, masses: masses.tex, threads: threads.tex, weather: weather.tex };
}
