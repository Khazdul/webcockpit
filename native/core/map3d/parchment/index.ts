// The parchment: the map as a chart drawn by hand on an old sheet, in the
// light of a lantern. The sheet lies nearly flat, with its folds and a worn
// edge; what is ink on it (walls, doors, roads, shores, hatching) is drawn in
// the fragment shader, and peaks, trees and houses are drawings (pen.ts) that
// stand up from it like those of a book, larger ones the further away.
// Caves are ink that has run out over the paper, with their lines left light.

import { DIR_COUNT } from '../../../../src/map/model';
import { UNSEEN_GLSL, setFog } from '../../fog/unseen';
import { type GL, Mesh, Program, texture } from '../gl';
import type { Hand, HandName } from '../labels';
import { HEIGHT_GLSL } from '../light';
import type { Ribbons } from '../overlay';
import { type Frame, type Look, type MakeStyle, type Style, type StyleHost, cornerTexture, gridOf, sheet } from '../style';
import { BUILDING, NEXT, SIDE, T, type World, heightAt, inRock, isWet } from '../world';
import { type Marks, MARK, SCALES, TILE, empties, floorOf, parts, rockOf, strew } from './marks';
import { CANDLE_GLSL, Dusk, candleOf, standsAt, toneOf } from './candle';
import { SIGN, signsOf } from './signs';
import { CELL, COLS, DRAWN, ROWS, WAYS_AT, draw as drawAll } from './pen';

/** How much of the land's heights the sheet has, and how high its folds go (rooms). */
const TASTE = { relief: 0.13, fold: 3.2 };
const CHUNK = 16;
/** Ground beyond the sheet that is drawn: the table. */
const TABLE = 160;
const NOISE = 256;

const HANDS: Record<HandName, Hand> = {
  realm: { font: 'Cinzel', size: 25, bold: true, wide: 0.34, ink: '#2b1610', halo: 'rgba(192,156,106,0.78)', rim: 4 },
  land: { font: 'Cinzel', size: 17, bold: true, wide: 0.34, ink: '#2b1610', halo: 'rgba(192,156,106,0.78)', rim: 4 },
  town: { font: 'Cinzel', size: 14, bold: true, wide: 0.06, ink: '#64150f', halo: 'rgba(196,160,110,0.72)', rim: 4 },
  river: { font: 'Cormorant Garamond', size: 16, bold: true, italic: true, wide: 0.1, ink: '#152a3c', halo: 'rgba(176,152,112,0.75)', rim: 4 },
  note: { font: 'Cormorant Garamond', size: 15, bold: true, ink: '#2b1a12', halo: 'rgba(196,160,110,0.8)', rim: 4 },
  mob: { font: 'Cormorant Garamond', size: 15, bold: true, italic: true, ink: '#7a1710', halo: 'rgba(196,160,110,0.8)', rim: 4 },
  door: { font: 'Cormorant Garamond', size: 15, bold: true, italic: true, ink: '#4a2a14', halo: 'rgba(196,160,110,0.85)', rim: 4 },
  hidden: { font: 'Cormorant Garamond', size: 15, bold: true, italic: true, ink: '#8a1a10', halo: 'rgba(196,160,110,0.85)', rim: 4 },
  someone: { font: 'Cinzel', size: 12, bold: true, ink: '#2b1610', halo: 'rgba(206,170,120,0.9)', rim: 4 },
};
/** On cave ink they are light, with the ink itself around them. */
const NIGHT = 'rgba(17,11,8,0.88)';
const pale = (h: HandName, ink: string): Hand => ({ ...HANDS[h], ink, halo: NIGHT, rim: 5 });
const PALE: Partial<Record<HandName, Hand>> = {
  land: pale('land', '#ecd3a2'), town: pale('town', '#f0a27a'), river: pale('river', '#a9cbd8'), note: pale('note', '#e6cc9c'),
  mob: pale('mob', '#f2936f'), door: pale('door', '#dcb67c'), hidden: pale('hidden', '#ff9468'),
};
const LOOK: Look = { hands: HANDS, pale: PALE, path: [0.56, 0.09, 0.06], ring: [0.5, 0.1, 0.07], seal: true, signs: true, stairs: true };

/** The sheet: its form and its paper, the same in all that lies or stands on it. */
const SHEET_GLSL = /* glsl */ `
${HEIGHT_GLSL}
uniform vec4 uPaper;   // x0, y0, x1, y1 of the sheet
uniform vec4 uFold;    // a panel's width and height, how high, relief
float tent(float x) { return abs(fract(x * 0.5) * 2.0 - 1.0); }
float sheetAt(vec2 p) {
  vec2 q = (p - uPaper.xy) / uFold.xy;
  float z = heightAt(p) * uFold.w + (tent(q.x) + tent(q.y) * 0.7) * uFold.z;
  // The corners have begun to roll.
  vec2 e = min(p - uPaper.xy, uPaper.zw - p);
  float c = max(0.0, 1.0 - max(0.0, e.x + e.y) / 90.0);
  return z + 11.0 * c * c;
}`;
const PAPER_GLSL = /* glsl */ `
uniform sampler2D uNoise;
uniform vec4 uLamp;   // where (dots of the picture), how far, how strong it is around
uniform vec4 uAir;    // warmth lost, outside, night, seconds since it was unrolled
float lamp(vec2 at) {
  vec2 d = (at - uLamp.xy) / uLamp.z;
  return mix(uLamp.w, 1.0, 1.0 / (1.0 + dot(d, d) * 1.7 + dot(d, d) * dot(d, d) * 0.8));
}
${CANDLE_GLSL}
vec3 warm(vec3 c, float l, float dim) { return c * l * candle(gl_FragCoord.xy, dim) * mix(vec3(0.86, 0.72, 0.62), vec3(1.03, 1.0, 0.93), smoothstep(0.25, 1.0, l)); }
vec3 warm(vec3 c, float l) { return warm(c, l, 1.0); }
// The paper itself. u: rooms a CSS px. Its grain is as large whatever the scale.
vec3 paper(vec2 p, float u) {
  float s = log2(u * 24.0), k = fract(s), g = exp2(floor(s));
  vec4 a = texture(uNoise, p / (g * 11.0)), b = texture(uNoise, p / (g * 22.0));
  float fibre = mix(a.b, b.b, k) - 0.5, cloud = mix(a.a, b.a, k) - 0.5;
  float stain = texture(uNoise, p * 0.0031 + 0.31).a - 0.5;
  vec3 c = vec3(0.77, 0.595, 0.4) * (1.0 + 0.15 * fibre + 0.17 * cloud + 0.42 * stain);
  c.gb *= 1.0 - vec2(0.03, 0.12) * cloud - vec2(0.1, 0.2) * max(0.0, -stain);
  return c;
}`;

interface Floor {
  cells: WebGLTexture;
  field: WebGLTexture;
  wash: WebGLTexture;
  rock: Uint8Array;
  signs: Float32Array;
}

class Parchment implements Style {
  readonly look: Look = { ...LOOK, dark: (x, y) => this.darkAt(x, y), tone: () => this.tone };
  /** The way and the ring in ink that is as much darker than the sheet as by day (on cave ink they are the light ones, and stay). */
  private inks(cave: number): void {
    const by = (c: readonly number[]): [number, number, number] => [0, 1, 2].map((i) => c[i]! * (1 + (0.72 * this.tone[i]! - 1) * (this.tone[0] < 1 ? 1 - cave : 0))) as [number, number, number];
    this.look.path = by(LOOK.path!);
    this.look.ring = by(LOOK.ring!);
  }
  private readonly dusk = new Dusk();
  /** What the light makes of the letters. */
  private tone: readonly [number, number, number] = [1, 1, 1];
  top = 1;
  private readonly gl: GL;
  private readonly ground: Program;
  private readonly mark: Program;
  private readonly shade: Program;
  private readonly flat: Program;
  private readonly sheets: Mesh[];
  private readonly quad: Mesh;
  private readonly page: Mesh;
  private readonly sign: Program;
  private readonly signs: Mesh;
  /** Exits that lead elsewhere: how crowded it is around each (0..1). */
  private crowd = new Uint8Array(0);
  private noise: WebGLTexture | null = null;
  private atlas: WebGLTexture | null = null;
  private title: { tex: WebGLTexture; w: number; h: number } | null = null;
  private corner: WebGLTexture | null = null;
  /** What is drawn on the sheet, for each floor (z) of the map. */
  private readonly floors = new Map<number, Floor>();
  private world: World | null = null;
  private marks: Marks[] = [];
  private spots: { x: number; y: number; r: number }[] = [];
  private work: Generator<void> | null = null;
  /** The floor whose signs the card has. */
  private signed: number | null = null;
  private began: number | null = null;
  /** What the marks on the card were gathered for. */
  private gathered = '';
  private count = 0;

  constructor(private readonly h: StyleHost) {
    const gl = (this.gl = h.gl);
    this.ground = new Program(gl, 'parchment', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec2 aChunk;
uniform mat4 uView;
${SHEET_GLSL}
out vec3 vP;
out vec2 vN;
void main() {
  vec2 p = aChunk + aAt * ${CHUNK}.0;
  vP = vec3(p, sheetAt(p));
  float e = 0.35;
  vN = vec2(heightAt(p - vec2(e, 0.0)) - heightAt(p + vec2(e, 0.0)), heightAt(p - vec2(0.0, e)) - heightAt(p + vec2(0.0, e))) / (2.0 * e);
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2D uCells;
uniform sampler2D uField, uWash;
uniform vec4 uGrid, uPaper, uFold;
uniform float uDpr;
${PAPER_GLSL}
${UNSEEN_GLSL}
in vec3 vP;
in vec2 vN;
out vec4 o;
const vec3 INK = vec3(0.13, 0.075, 0.05);
const vec3 RED = vec3(0.47, 0.085, 0.055);

vec4 soft(sampler2D t, vec2 p) { // a cubic B-spline over the cells
  vec2 u = p - uGrid.xy - 0.5, i = floor(u), f = u - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (3.0 * f * f * f - 6.0 * f * f + 4.0) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3, s = uGrid.zw;
  vec2 p0 = (i - 0.5 + w1 / a) / s, p1 = (i + 1.5 + w3 / b) / s;
  return (texture(t, vec2(p0.x, p0.y)) * a.x + texture(t, vec2(p1.x, p0.y)) * b.x) * a.y + (texture(t, vec2(p0.x, p1.y)) * a.x + texture(t, vec2(p1.x, p1.y)) * b.x) * b.y;
}
uvec4 cell(vec2 c) {
  vec2 k = c - uGrid.xy;
  if (any(lessThan(k, vec2(0.0))) || any(greaterThanEqual(k, uGrid.zw))) return uvec4(0u);
  return uvec4(texelFetch(uCells, ivec2(k), 0) * 255.0 + 0.5);
}
float seg(vec2 p, vec2 a) { return length(p - a * clamp(dot(p, a) / dot(a, a), 0.0, 1.0)); }

void main() {
  vec2 p = vP.xy;
  vec2 dx = dFdx(p), dy = dFdy(p);
  float dot1 = sqrt(max(1e-9, abs(dx.x * dy.y - dx.y * dy.x))); // rooms a dot
  float u = dot1 * uDpr;                                        // rooms a CSS px
  float scale = 1.0 / u;
  float l = lamp(gl_FragCoord.xy);

  // The edge is worn and torn; beyond it a dark table.
  vec4 n1 = texture(uNoise, p * 0.0117), n2 = texture(uNoise, p * 0.061), n3 = texture(uNoise, p * 0.27);
  vec2 e2 = min(p - uPaper.xy, uPaper.zw - p);
  float edge = min(e2.x, e2.y) - 1.0 - 9.0 * max(0.0, n1.a - 0.42) - 3.2 * n2.r - 1.1 * n3.g;
  if (edge < 0.0) {
    float under = smoothstep(-9.0, 0.0, edge) * 0.65;
    vec3 t = vec3(0.105, 0.078, 0.058) * (0.8 + 0.5 * texture(uNoise, vec2(p.x * 0.004, p.y * 0.05)).a) * (1.0 - under);
    o = vec4(warm(t, l * l * 1.1), 1.0);
    return;
  }

  // The hand is not quite steady.
  vec2 hand = (n2.rg - 0.5) * 0.17 + (n3.rg - 0.5) * 0.075;
  vec2 q = p + hand;
  vec2 c = floor(q), f = q - c;
  uvec4 t = cell(c);
  uint kind = t.r & 15u;
  bool below = (t.r & 16u) != 0u; // a room of the ground, seen faintly from another floor
  bool room = (t.r & 128u) != 0u;
  float press = 0.62 + 0.75 * n3.a; // how hard the pen is held
  vec4 fld = soft(uField, p + hand * 1.6);
  vec4 wsh = soft(uWash, p);

  // Ink that has run: caves. Its edge follows the paper's fibres.
  float cv = fld.g + (n2.a - 0.5) * 0.24 + (n3.a - 0.5) * 0.14;
  float cave = smoothstep(0.36, 0.46, cv);
  float seep = smoothstep(0.12, 0.42, cv) * (1.0 - cave);

  vec3 sheet = paper(p, u), bare = sheet;
  // Washes of thin colour, dry at their edges.
  sheet *= mix(vec3(1.0), vec3(0.83, 0.88, 0.76), wsh.r * 0.8 * (0.7 + 0.6 * n1.a));
  sheet *= mix(vec3(1.0), vec3(0.87, 0.85, 0.85), wsh.g * 0.8 * (0.7 + 0.6 * n1.a));
  sheet *= mix(vec3(1.06, 1.05, 1.03), vec3(1.0), smoothstep(0.0, 0.5, wsh.a));
  sheet *= 1.0 - 0.45 * seep;
  vec3 dark = vec3(0.125, 0.092, 0.072) * (0.75 + 0.6 * n2.a) * (0.9 + 0.35 * (texture(uNoise, p * 0.6).b - 0.5));

  dark = mix(sheet * vec3(0.4, 0.33, 0.3), dark, smoothstep(3.0, 6.5, scale));

  float ink = 0.0, red = 0.0, pale = 0.0;
  float near = smoothstep(9.0, 20.0, scale), mid = smoothstep(2.6, 7.0, scale);
  float aa = dot1 * 0.75;
#define LINE(d, w) (1.0 - smoothstep((w) - aa, (w) + aa, abs(d)))

  if (room) {
    uint sides = t.g, way = t.b & 15u;
    uint inside = (t.r >> 5) & 3u;
    float thick = max(inside == 0u ? 0.022 : 0.034, u * (inside == 0u ? 0.55 : 0.8)) * press;
    vec4 d = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x); // N S E W
    for (int i = 0; i < 4; i++) {
      uint s = (sides >> (uint(i) * 2u)) & 3u;
      float a = (i < 2 ? f.x : f.y) - 0.5, e = d[i];
      if (e > 0.2) continue;
      if (s == 1u) ink = max(ink, LINE(e, thick) * mix(inside == 0u ? 0.42 : 0.7, 1.0, near) * mid);
      else if (s == 2u) {
        ink = max(ink, LINE(e, thick) * step(0.2, abs(a)) * mid);
        vec2 b = abs(vec2(a, e)) - vec2(0.17, 0.075);
        float x = max(b.x, b.y);
        red = max(red, near * max(LINE(x, max(0.018, u * 0.6)), 0.55 * step(x, 0.0)));
      } else if (s == 3u) {
        ink = max(ink, LINE(e, thick) * mid * step(0.3, abs(a)));
        red = max(red, near * LINE(e, max(0.03, u)) * step(abs(a), 0.3) * step(0.38, fract(a * 9.0 + 0.2)));
      } else if ((t.a >> uint(i) & 1u) != 0u) ink = max(ink, 0.36 * near * LINE(e, max(0.011, u * 0.45)) * smoothstep(0.42, 0.5, abs(fract((i < 2 ? q.x : q.y) * 7.0) - 0.5) + 0.15));
    }
    // Houses are filled with fine strokes, streets are left open.
    if (inside == 1u) ink = max(ink, 0.42 * mid * press * LINE(fract((q.x + q.y) * 6.0 + n3.r * 0.35) / 6.0 - 0.08, max(0.008, u * 0.4)));
    // Roads: two lines near, one from afar.
    if (kind == ${T.ROAD}u) {
      vec2 m = f - 0.5;
      float r = 9.0;
      if ((way & 1u) != 0u) r = min(r, seg(m, vec2(0.0, 0.6)));
      if ((way & 2u) != 0u) r = min(r, seg(m, vec2(0.0, -0.6)));
      if ((way & 4u) != 0u) r = min(r, seg(m, vec2(0.6, 0.0)));
      if ((way & 8u) != 0u) r = min(r, seg(m, vec2(-0.6, 0.0)));
      if (way == 0u) r = length(m);
      float two = smoothstep(11.0, 17.0, scale);
      red = max(red, (1.0 - two) * smoothstep(2.8, 3.8, scale) * LINE(r, max(0.06, u * 0.75)));
      ink = max(ink, two * 0.85 * LINE(r - 0.17, max(0.014, u * 0.5)) * smoothstep(0.1, 0.3, n3.a + 0.12));
      sheet *= 1.0 + 0.09 * two * step(r, 0.17);
    }
    sheet *= 1.0 + 0.045 * near;
  } else if (near > 0.0) {
    // Around houses and in the rock: short strokes, this way and that.
    float r = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      uvec4 b = cell(c + vec2(i, j));
      if ((b.r & 128u) != 0u && (b.r & 16u) == 0u && ((b.r >> 5) & 3u) != 0u) r = min(r, length(max(abs(f - vec2(i, j) - 0.5) - 0.5, 0.0)));
    }
    float reach = 0.2 + 0.22 * n3.r;
    if (r < reach) {
      vec2 g = q * 3.1 + n2.rg * 2.0, gi = floor(g), gf = fract(g) - 0.5;
      float a = 6.2832 * fract(sin(dot(gi, vec2(12.99, 78.23))) * 437.58);
      float s = dot(gf, vec2(cos(a), sin(a)));
      ink = max(ink, near * 0.8 * LINE((abs(fract(s * 3.0) - 0.5)) / 9.3, max(0.012, u * 0.4)) * smoothstep(reach, reach * 0.7, r));
    }
  }

  if (below) { ink *= 0.3; red *= 0.3; }
  // Roads from afar run smoothly.
  float road = wsh.b;
  if (road > 0.05 && scale < 3.8) {
    float gr = max(1e-5, length(vec2(dFdx(road), dFdy(road))) / uDpr);
    red = max(red, (1.0 - smoothstep(2.8, 3.8, scale)) * smoothstep(-0.7, 0.5, (road - 0.4) / gr) * press);
  }

  // Shores: a firm line, a finer one within, and strokes on the water.
  float wet = fld.r, gw = max(1e-5, length(vec2(dFdx(wet), dFdy(wet))) / uDpr);
  if (wet > 0.04) {
    float sd = (wet - 0.3) / gw, sd2 = (wet - 0.52) / gw;
    float shore = (1.0 - smoothstep(0.55, 1.35, abs(sd))) * press, inner = (1.0 - smoothstep(0.2, 1.0, abs(sd2))) * 0.45 * mid;
    float in1 = smoothstep(-0.5, 0.5, sd);
    sheet = mix(sheet, sheet * vec3(0.5, 0.68, 0.84), in1 * (0.7 + 0.35 * n1.a) * smoothstep(-0.5, 6.0, sd + 2.5));
    dark = mix(dark, dark * vec3(0.55, 0.75, 1.0), in1);
    float wy = q.y * 4.0 + 0.32 * sin(q.x * 7.0) + n2.r;
    float wave = LINE((fract(wy) - 0.5) / 4.0, max(0.01, u * 0.4)) * step(0.62, texture(uNoise, vec2(q.x * 0.05, floor(wy) * 0.137)).r + 0.12) * smoothstep(0.42, 0.55, wet) * near * 0.6;
    ink = max(ink * (1.0 - 0.7 * in1), max(shore, max(inner, wave)));
  }

  // Fog of war: what nobody has seen is not drawn yet; the ink runs out over the fibres as one comes there.
  float known = drawn(p + hand, 0.5 * n2.a + 0.5 * n3.a);
  ink *= known; red *= known; cave *= known;
  sheet = mix(bare, sheet, known);

  // The frame around it all.
  vec2 fr = min(q - uPaper.xy, uPaper.zw - q) - 15.0;
  float fd = min(fr.x, fr.y);
  float seg1 = step(0.5, fract((fr.x < fr.y ? q.y : q.x) / 16.0));
  ink = max(ink, max(LINE(fd, max(0.12, u * 0.6)), max(LINE(fd - 2.4, max(0.12, u * 0.6)), step(0.0, fd) * step(fd, 2.4) * seg1 * 0.8)));

  // It is written as one looks: the ink comes from where one is.
  float dry = clamp(uAir.w * 2.6 - distance(gl_FragCoord.xy, uLamp.xy) / uLamp.z * 1.5 - n1.a * 0.8, 0.0, 1.0);
  ink *= dry; red *= dry; cave *= dry;

  float slope = dot(vN, normalize(vec2(-0.7, 0.7))) * uFold.w;
  float shade = 1.0 + 0.5 * slope;
  // Folds: worn light along the crease, a dark line beside it.
  vec2 pf = (p - uPaper.xy) / uFold.xy, away = (abs(fract(pf + 0.5) - 0.5)) * uFold.xy, side = sign(fract(pf + 0.5) - 0.5);
  vec2 real = step(0.5, floor(pf + 0.5)) * step(floor(pf + 0.5), vec2(uFold.x > 0.0 ? floor((uPaper.zw - uPaper.xy) / uFold.xy + 0.5) - 0.5 : vec2(0.0)));
  vec2 broad = max(vec2(1.1), vec2(u * 5.0));
  vec2 crease = exp(-away * away / (broad * broad)) * real;
  float worn = max(crease.x, crease.y) * (0.4 + 0.9 * n3.a);
  float bend = 1.0 + 0.055 * (2.0 * step(0.5, fract(pf.x * 0.5)) - 1.0) + 0.04 * (2.0 * step(0.5, fract(pf.y * 0.5)) - 1.0);
  vec2 cut = (1.0 - smoothstep(vec2(0.0), max(vec2(0.1), vec2(u)), abs(away + side * 0.0))) * real;

  vec3 k = mix(sheet, dark, cave);
  k = mix(k, black(INK), inked(ink) * (0.9 + 0.06 * uCandle.z) * (1.0 - cave));
  k = mix(k, RED * (1.0 - 0.2 * uCandle.z), inked(red) * 0.88 * (1.0 - cave));
  k = mix(k, vec3(0.82, 0.66, 0.46), clamp(ink, 0.0, 1.0) * 0.78 * cave);
  k = mix(k, vec3(0.78, 0.36, 0.2), clamp(red, 0.0, 1.0) * 0.85 * cave);
  k *= shade * bend;
  k = mix(k, k * 1.16 + 0.018, worn * 0.6);
  k *= 1.0 - 0.3 * max(cut.x, cut.y);
  // Handled for years: darker towards the edge.
  k *= mix(0.5, 1.0, smoothstep(0.0, 13.0, edge + 5.0 * n2.a)) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.8, edge)));
  // Inside the rock or a house the rest of the sheet goes into the dark.
  k *= mix(uAir.y, 1.0, max(cave, room && !below && ((t.r >> 5) & 3u) != 0u ? known : 0.0));
  k = mix(k, vec3(dot(k, vec3(0.3, 0.6, 0.1))) * vec3(0.86, 0.95, 1.1), uAir.x);
  o = vec4(warm(k, l, 1.0 - cave), 1.0);
}`);

    const markIn = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;       // -1..1, 0..1
layout(location = 1) in vec4 aMark;         // x, y, size, drawing
layout(location = 2) in vec2 aMore;         // turned over, strength
uniform mat4 uView;
uniform vec4 uRight, uUp;                   // the picture's directions; how far it has risen
uniform vec4 uClock;                        // since it was unrolled, size of what is seen (rooms), x, y of its middle
${SHEET_GLSL}
${UNSEEN_GLSL}
out vec4 vUv;
out vec3 vP;
void main() {
  float a = aMore.y;
  // Each rises a little after the one before.
  float late = fract(aMark.x * 7.31 + aMark.y * 3.17);
  float up = clamp(uUp.w * 1.35 - 0.35 * late, 0.0, 1.0) * clamp(uClock.x * 2.2 - distance(aMark.xy, uClock.zw) / uClock.y * 1.4 - late * 0.3, 0.0, 1.0);
  up *= drawn(aMark.xy, late);
  up = up * (2.0 - up);
  float size = aMark.z;
  vec2 cellAt = vec2(mod(aMark.w, ${COLS}.0), floor(aMark.w / ${COLS}.0));
  vec2 uv = vec2(aCorner.x * aMore.x * 0.5 + 0.5, 1.0 - aCorner.y);
  vUv = vec4((cellAt + mix(vec2(0.012), vec2(0.988), uv)) / vec2(${COLS}.0, ${ROWS}.0), aCorner.y, a * smoothstep(0.0, 0.25, up));
  vec3 base = vec3(aMark.xy, sheetAt(aMark.xy));
`;
    this.mark = new Program(gl, 'parchment marks', `${markIn}
  vP = base + uRight.xyz * (aCorner.x * 0.5 * size) + uUp.xyz * ((aCorner.y - 0.02) * size * up);
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform float uDpr;
${PAPER_GLSL}
in vec4 vUv;
in vec3 vP;
out vec4 o;
void main() {
  vec4 t = texture(uAtlas, vUv.xy, -0.6);
  float a = max(t.g, t.r) * vUv.w;
  if (a < 0.02) discard;
  float u = sqrt(max(1e-9, length(dFdx(vP)) * length(dFdy(vP)))) * uDpr;
  // Far away the strokes would grow faint: more ink in the pen.
  vec2 d = dFdx(vUv.xy) * vec2(${CELL * COLS}.0, ${CELL * ROWS}.0);
  float far = clamp(log2(max(1.0, length(d))) * 0.5, 0.0, 1.4);
  vec3 k = paper(vP.xy + vec2(0.0, vP.z), u) * 1.07;
  k *= 1.0 - 0.27 * t.b;
  k = mix(k, vec3(0.47, 0.12, 0.08), t.a * 0.62);
  k = mix(k, black(vec3(0.13, 0.075, 0.05)), clamp(t.r * (0.93 + far * 0.9) * (1.0 + 0.2 * uCandle.z), 0.0, 0.97));
  k *= uAir.y;
  k = mix(k, vec3(dot(k, vec3(0.3, 0.6, 0.1))) * vec3(0.86, 0.95, 1.1), uAir.x);
  k = warm(k, lamp(gl_FragCoord.xy));
  // At its foot it is still a part of the sheet.
  a *= max(smoothstep(0.0, 0.1, vUv.z), t.r);
  o = vec4(k * a, a);
}`);
    this.shade = new Program(gl, 'parchment shadows', `${markIn}
  vec2 g = uRight.xy * (aCorner.x * 0.5 * size) + vec2(0.62, 0.16) * (aCorner.y * size * up * 0.62);
  vP = vec3(aMark.xy + g, sheetAt(aMark.xy + g) + 0.012);
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
in vec4 vUv;
in vec3 vP;
out vec4 o;
void main() {
  float a = texture(uAtlas, vUv.xy, 2.4).g * vUv.w * mix(0.42, 0.1, vUv.z);
  o = vec4(vec3(0.05, 0.02, 0.01) * a, a);
}`);
    // The rose and the title lie flat.
    this.flat = new Program(gl, 'parchment page', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
uniform mat4 uView;
uniform vec4 uAt, uUvAt;
${SHEET_GLSL}
out vec2 vUv;
void main() {
  vec2 p = uAt.xy + aCorner * uAt.zw;
  vUv = uUvAt.xy + (vec2(aCorner.x, -aCorner.y) * 0.5 + 0.5) * uUvAt.zw;
  gl_Position = uView * vec4(p, sheetAt(p) + 0.05, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uText;
${PAPER_GLSL}
in vec2 vUv;
out vec4 o;
void main() {
  vec4 t = texture(uTex, vUv);
  float ink = uText > 0.5 ? t.a : t.r, a = max(ink, t.a) * 0.82 * uAir.y * clamp(uAir.w * 1.5 - 0.6, 0.0, 1.0);
  vec3 k = mix(vec3(0.47, 0.085, 0.055), vec3(0.13, 0.075, 0.05), uText > 0.5 ? 1.0 : clamp(ink * 1.2, 0.0, 1.0));
  o = vec4(warm(k, lamp(gl_FragCoord.xy)) * a, a);
}`);
    // The signs: turned to the eye, never smaller than one can read.
    this.sign = new Program(gl, 'parchment signs', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;       // -1..1, 0..1
layout(location = 1) in vec4 aSign;         // x, y, drawing, from which scale
layout(location = 2) in vec2 aMore;         // colour, on cave ink
uniform mat4 uView;
uniform vec4 uSee;                          // CSS px a room at a distance of 1, half the picture in CSS px, -
uniform vec2 uOver;                         // the room under the mouse
${SHEET_GLSL}
${UNSEEN_GLSL}
out vec3 vUv;
flat out vec2 vMore;
void main() {
  vec4 at = uView * vec4(aSign.xy, sheetAt(aSign.xy) + 0.03, 1.0);
  float scale = uSee.x / at.w;
  float over = all(equal(floor(aSign.xy), uOver)) ? 1.0 : 0.0;
  float from = mix(aSign.w, min(aSign.w, 20.0), over);
  float seen = smoothstep(from * 0.94, from * 1.04, scale) * drawn(aSign.xy, 0.5);
  // (The ways up and down are smaller: they stand in most rooms of a tower, and say one thing.)
  float px = (aSign.z >= ${WAYS_AT}.0 ? clamp(scale * 0.31, 11.0, 34.0) : clamp(scale * 0.4, 17.0, 38.0)) * (1.0 + 0.18 * over);
  vUv = vec3((vec2(mod(aSign.z, ${COLS}.0), floor(aSign.z / ${COLS}.0)) + mix(vec2(0.012), vec2(0.988), vec2(aCorner.x * 0.5 + 0.5, 1.0 - aCorner.y))) / vec2(${COLS}.0, ${ROWS}.0), seen);
  vMore = aMore;
  at.xy += vec2(aCorner.x * 0.5, aCorner.y - 0.5) * px / uSee.yz * at.w;
  gl_Position = seen > 0.0 ? at : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
${PAPER_GLSL}
in vec3 vUv;
flat in vec2 vMore;
out vec4 o;
const vec3 LIGHTINK[5] = vec3[5](vec3(0.13, 0.075, 0.05), vec3(0.56, 0.07, 0.04), vec3(0.09, 0.24, 0.34), vec3(0.15, 0.27, 0.08), vec3(0.34, 0.12, 0.47));
const vec3 DARKINK[5] = vec3[5](vec3(0.93, 0.79, 0.57), vec3(0.98, 0.45, 0.28), vec3(0.55, 0.77, 0.87), vec3(0.68, 0.82, 0.45), vec3(0.79, 0.62, 0.97));
void main() {
  vec4 t = texture(uAtlas, vUv.xy, -0.4);
  int i = int(vMore.x + 0.5);
  vec3 k = mix(vMore.y > 0.5 ? vec3(0.1, 0.07, 0.055) : vec3(0.83, 0.66, 0.45), vMore.y > 0.5 ? DARKINK[i] : LIGHTINK[i] * (1.0 - 0.2 * uCandle.z), smoothstep(0.15, 0.75, t.r));
  k = mix(k, vec3(0.045, 0.028, 0.02), t.b * (1.0 - t.r)); // the dark of a way down
  float a = max(t.g * 0.94, t.r) * vUv.z * clamp(uAir.w * 1.5 - 0.6, 0.0, 1.0);
  float l = max(lamp(gl_FragCoord.xy), 0.62);
  o = vec4(warm(k, l, 1.0 - vMore.y) * a * mix(uAir.y, 1.0, max(vMore.y, 0.0)), a);
}`);
    this.sheets = [32, 16, 8, 4].map((n) => {
      const s = sheet(n);
      return new Mesh(gl, [[0, 2]], s.data, s.index, [[1, 2]]);
    });
    this.quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1]), null, [[1, 4], [2, 2]]);
    this.signs = new Mesh(gl, [[0, 2]], new Float32Array([-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1]), null, [[1, 4], [2, 2]]);
    const p = sheet(16);
    this.page = new Mesh(gl, [[0, 2]], p.data.map((v) => v * 2 - 1), p.index);
  }

  // ---------------------------------------------------------------- getting ready

  private empty(): void {
    const { gl } = this;
    if (this.corner) gl.deleteTexture(this.corner);
    this.corner = null;
    for (const f of this.floors.values()) for (const t of [f.cells, f.field, f.wash]) gl.deleteTexture(t);
    this.floors.clear();
    this.signed = null;
  }
  private darkAt(x: number, y: number): boolean {
    const o = this.world!;
    const rock = this.floors.get(0)?.rock;
    // (A name is some rooms wide: what most of it lies on.)
    let n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) n += rock?.[(Math.floor(y) + j - o.y0) * o.w + Math.floor(x) + i - o.x0] ?? 0;
    return n > 6;
  }
  setWorld(o: World): void {
    this.world = o;
    this.empty();
    this.marks = [];
    this.gathered = '';
    this.top = o.top * TASTE.relief + 2 * TASTE.fold;
    this.work = this.make(o);
  }
  prepare(): boolean {
    const end = performance.now() + 3;
    while (this.work) {
      if (this.work.next().done) this.work = null;
      else if (performance.now() > end) return false;
    }
    return true;
  }
  private *make(o: World): Generator<void> {
    const { gl } = this;
    const bytes = { inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE } as const;
    yield;
    if (!this.noise) {
      const data = yield* noise();
      this.noise = texture(gl, { ...bytes, w: NOISE, h: NOISE, data, mips: true, repeat: true });
      yield;
    }
    if (!this.atlas) {
      this.atlas = texture(gl, { ...bytes, w: CELL * COLS, h: CELL * ROWS, data: null });
      yield;
      for (const p of drawAll()) {
        if (p) {
          gl.bindTexture(gl.TEXTURE_2D, this.atlas);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, (p.cell % COLS) * CELL, Math.floor(p.cell / COLS) * CELL, CELL, CELL, gl.RGBA, gl.UNSIGNED_BYTE, p.data);
        }
        yield;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      yield;
    }
    this.corner = cornerTexture(gl, o);
    yield;
    for (const z of [...o.map.layers.keys()].sort((p, q) => Math.abs(p) - Math.abs(q))) yield* this.floor(o, z);
    if (!this.floors.has(0)) yield* this.floor(o, 0);
    yield* this.crowds(o);
    this.marks = yield* strew(o, this.floors.get(0)!.rock);
    this.spots = yield* empties(o, 22);
    yield;
    yield;
    if (!this.title) {
      const [w, h] = [700, 130];
      const at = `x="${w / 2}" text-anchor="middle" fill="#fff"`;
      const p = this.h.drawing(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text ${at} y="59" font-family="Cinzel" font-weight="700" font-size="56" letter-spacing="8">Middle-earth</text><text ${at} y="106" font-family="Cormorant Garamond" font-weight="700" font-style="italic" font-size="32" letter-spacing="1.5">as far as it has been walked</text></svg>`, w, h);
      yield;
      this.title = { tex: texture(gl, { ...bytes, w: p.width, h: p.height, data: p.data, mips: true }), w, h };
    }
  }
  /** A floor's plan, its inks and its signs. */
  private *floor(o: World, z: number): Generator<void> {
    const { gl } = this;
    const { map } = o;
    const size = o.w * o.h;
    const room = floorOf(o, z);
    yield;
    const rock = yield* rockOf(o, room);
    yield;
    // Each cell: its kind and room, its sides, where its road goes, where it is open to the next.
    const cells = new Uint8Array(size * 4);
    yield;
    const field = new Uint8Array(size * 4);
    yield;
    const wash = new Uint8Array(size * 4);
    yield;
    const plan = (c: number): void => {
      let r = room[c]!;
      const k = r < 0 ? o.kind[c]! : map.terrain[r]!;
      const thin = Math.max(0, 1 - o.dist[c]! / 11);
      cells[c * 4] = k;
      field[c * 4] = r >= 0 && isWet(k) ? 255 : 0;
      field[c * 4 + 1] = rock[c] ? 255 : 0;
      wash[c * 4] = k === T.FOREST ? 255 * thin : 0;
      wash[c * 4 + 1] = k === T.MOUNTAINS ? 255 * thin : k === T.HILLS ? 120 * thin : 0;
      wash[c * 4 + 3] = 255 * thin;
      if (r < 0) {
        // The ink runs out a little past the walls.
        const [i, j] = [c % o.w, Math.floor(c / o.w)];
        if (rock[c] || i < 1 || j < 1 || i >= o.w - 1 || j >= o.h - 1) return;
        const n = rock[c - 1]! + rock[c + 1]! + rock[c - o.w]! + rock[c + o.w]! + rock[c - o.w - 1]! + rock[c - o.w + 1]! + rock[c + o.w - 1]! + rock[c + o.w + 1]!;
        if (n) field[c * 4 + 1] = Math.min(255, 110 + n * 40);
        // From another floor the ground below is seen faintly.
        if (z === 0 || n || (r = o.room[c]!) < 0) return;
      } else wash[c * 4 + 2] = k === T.ROAD && o.inside[r] === 0 ? 255 : 0;
      let [sides, way, open] = [0, 0, 0];
      for (let d = 0; d < 4; d++) {
        const s = o.side[r * 4 + d]!;
        const what = s & 7;
        sides |= (what === SIDE.WALL ? 1 : what === SIDE.DOOR ? 2 : what === SIDE.HIDDEN ? 3 : 0) << (d * 2);
        if (what !== SIDE.WALL && s & NEXT) {
          open |= 1 << d;
          const to = map.terrain[map.outTo[map.outStart[r * DIR_COUNT + d]!]!]!;
          if (to === T.ROAD || to === T.CITY || what === SIDE.DOOR) way |= 1 << d;
        } else if (what !== SIDE.WALL) way |= 1 << d;
      }
      cells[c * 4] = (room[c]! < 0 ? 16 : 0) | k | 128 | ((o.earth[r] ? BUILDING : o.inside[r]!) << 5);
      cells[c * 4 + 1] = sides;
      cells[c * 4 + 2] = way;
      cells[c * 4 + 3] = open;
    };
    yield* parts(size, plan, 2048);
    yield;
    const signs = yield* signsOf(o, z, rock);
    yield;
    const put = (data: Uint8Array, filter: number): WebGLTexture => texture(gl, { w: o.w, h: o.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data, filter });
    const a = put(cells, gl.NEAREST);
    yield;
    const b = put(field, gl.LINEAR);
    yield;
    this.floors.set(z, { cells: a, field: b, wash: put(wash, gl.LINEAR), rock, signs });
    yield;
  }
  /** How many exits that lead elsewhere begin near each: where they are many (the Old Forest) they are kept quiet. */
  private *crowds(o: World): Generator<void> {
    const { map, links: l } = o;
    const at = (r: number): number => ((map.y[r]! - o.y0) >> 2) * (o.w >> 2) + ((map.x[r]! - o.x0) >> 2);
    const n = new Uint16Array((o.w >> 2) * ((o.h >> 2) + 2));
    for (let i = 0; i < l.count; i++) for (const r of [l.from[i]!, l.to[i]!]) n[at(r)] = n[at(r)]! + 1;
    yield;
    this.crowd = new Uint8Array(l.count);
    for (let i = 0; i < l.count; i++) this.crowd[i] = Math.max(n[at(l.from[i]!)]!, n[at(l.to[i]!)]!) > 5 ? 1 : 0;
  }

  // --------------------------------------------------------------------- the frame

  private get folds(): [number, number] {
    const o = this.world!;
    return [o.w / 6, o.h / 3];
  }
  /** SHEET_GLSL's `sheetAt`. */
  readonly height = (x: number, y: number): number => {
    const o = this.world!;
    const [fw, fh] = this.folds;
    const tent = (v: number): number => Math.abs((v * 0.5 - Math.floor(v * 0.5)) * 2 - 1);
    const z = heightAt(o, x, y) * TASTE.relief + (tent((x - o.x0) / fw) + tent((y - o.y0) / fh) * 0.7) * TASTE.fold;
    const [ex, ey] = [Math.min(x - o.x0, o.x0 + o.w - x), Math.min(y - o.y0, o.y0 + o.h - y)];
    return z + 11 * Math.max(0, 1 - Math.max(0, ex + ey) / 90) ** 2;
  };

  draw(f: Frame): number {
    const { gl } = this;
    const o = this.world!;
    const { cam, light } = f;
    const floor = this.floors.get(f.layer) ?? this.floors.get(0)!;
    // Unrolled just now, or (the map came late, a check) long since.
    this.began ??= f.time > 6 ? -9 : f.time;
    const age = f.time - this.began;
    gl.clearColor(0.03, 0.022, 0.016, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const b = cam.bounds();
    const paper: [number, number, number, number] = [o.x0, o.y0, o.x0 + o.w, o.y0 + o.h];
    const you = f.you && cam.project(...f.you);
    const seen = standsAt(you, cam.w, cam.h);
    const dusk = this.dusk.step(light.night, f.dt, light.time);
    const candle = candleOf({ night: dusk.night, cave: light.cave, live: light.live, time: light.time });
    this.tone = toneOf(candle.much, light.cave);
    this.inks(light.cave);
    // The lantern stands by the player, more in the middle the further out.
    const ratio = f.w / cam.w;
    const lampAt: [number, number, number, number] = [
      (seen.x * 0.6 + cam.w * 0.2) * ratio, f.h - (seen.y * 0.6 + cam.h * 0.2) * ratio,
      Math.max(cam.h, cam.w * 0.62) * 0.72 * ratio, 0.38 + 0.03 * candle.much,
    ];
    const common = (p: Program): Program => (setFog(p.use(), f.fog), p).mat4('uView', cam.matrix).set('uGrid', ...gridOf(o)).set('uPaper', ...paper).set('uFold', ...this.folds, TASTE.fold, TASTE.relief)
      .set('uLamp', ...lampAt).set('uCandle', seen.x * ratio, f.h - seen.y * ratio, candle.much, candle.stir).set('uAir', 0.12 * light.snow + 0.1 * light.wet, 0.38 + 0.62 * light.outside, light.night, age).set('uDpr', ratio)
      .tex('uCorner', 0, this.corner).tex('uNoise', 1, this.noise);

    const at: number[] = [];
    for (let y = o.y0 - TABLE; y < o.y0 + o.h + TABLE; y += CHUNK) for (let x = o.x0 - TABLE; x < o.x0 + o.w + TABLE; x += CHUNK) if (x < b.maxX && x + CHUNK > b.minX && y < b.maxY && y + CHUNK > b.minY) at.push(x, y);
    common(this.ground).tex('uCells', 2, floor.cells).tex('uField', 3, floor.field).tex('uWash', 4, floor.wash);
    this.sheets[cam.scale > 40 ? 0 : cam.scale > 16 ? 1 : cam.scale > 6 ? 2 : 3]!.give(new Float32Array(at)).draw();

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.lying(common, b);
    // The drawings, those at the back first; one scale lies down as the next rises.
    const s = cam.scale;
    const level = s < SCALES[1] ? 0 : s < SCALES[2] ? 1 : 2;
    const from = SCALES[level]!;
    const to = SCALES[level + 1]!;
    const wide = (v: number, a: number, z: number): number => Math.min(1, Math.max(0, Math.log2(v / a) / z));
    const rise = 0.25 + 0.75 * Math.min(from ? wide(s, from, 0.25) : 1, wide(to, s, 0.25));
    if (f.layer === 0) {
      this.gather(level, f, b);
      const lean = 0.62;
      const up = [0, 1, 2].map((i) => cam.up[i]! * lean + (i === 2 ? 1 - lean : 0));
      const l = Math.hypot(...up);
      const span = Math.max(cam.w, cam.h) / s / 2;
      const on = (p: Program): Program => common(p).set('uRight', ...cam.right, 0).set('uUp', up[0]! / l, up[1]! / l, up[2]! / l, rise * (0.55 + 0.45 * light.outside)).set('uClock', age, span, cam.x, cam.y).tex('uAtlas', 5, this.atlas);
      on(this.shade);
      this.quad.draw(0, this.count);
      gl.depthMask(true);
      on(this.mark);
      this.quad.draw(0, this.count);
    }
    if (s > 11) {
      if (this.signed !== f.layer) {
        this.signed = f.layer;
        this.signs.give(floor.signs);
      }
      const over = f.over >= 0 && o.map.z[f.over] === f.layer ? [o.map.x[f.over]!, o.map.y[f.over]!] as const : ([1e6, 1e6] as const);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      common(this.sign).set('uSee', s * cam.distance, cam.w / 2, cam.h / 2, 0).set('uOver', ...over).tex('uAtlas', 5, this.atlas);
      this.signs.draw(0, floor.signs.length / SIGN);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    f.ground((r, height) => this.links(f, b, r, height));
    return age < 1.9 ? 0 : dusk.gliding ? 33 : candle.wait;
  }
  private lying(common: (p: Program) => Program, b: { minX: number; maxX: number; minY: number; maxY: number }): void {
    const [one, two] = this.spots;
    if (!one || !two) return;
    const inside = (x: number, y: number, w: number, h: number): boolean => x + w > b.minX && x - w < b.maxX && y + h > b.minY && y - h < b.maxY;
    const r = Math.min(62, one.r * 1.05);
    if (inside(one.x, one.y, r, r)) {
      const c = DRAWN.rose[0];
      common(this.flat).set('uAt', one.x, one.y, r, r).set('uUvAt', (c % COLS) / COLS, Math.floor(c / COLS) / ROWS, 1 / COLS, 1 / ROWS).set('uText', 0).tex('uTex', 5, this.atlas);
      this.page.draw();
    }
    const t = this.title;
    if (!t) return;
    const w = Math.min(70, two.r * 1.5);
    if (inside(two.x, two.y, w, w)) {
      common(this.flat).set('uAt', two.x, two.y, w, (w * t.h) / t.w).set('uUvAt', 0, 0, 1, 1).set('uText', 1).tex('uTex', 5, t.tex);
      this.page.draw();
    }
  }
  /** The marks that may be seen, from the back to the front. */
  private gather(level: number, f: Frame, b: { minX: number; maxX: number; minY: number; maxY: number }): void {
    const m = this.marks[level];
    if (!m) return void (this.count = 0);
    const o = this.world!;
    const over = [8, 4, 2][level]!;
    const lo = (v: number, first: number): number => Math.max(0, Math.floor((v - over - first) / TILE));
    const hi = (v: number, first: number, n: number): number => Math.min(n - 1, Math.floor((v + over - first) / TILE));
    const [i0, i1, j0, j1] = [lo(b.minX, o.x0), hi(b.maxX, o.x0, m.tilesW), lo(b.minY, o.y0), hi(b.maxY, o.y0, m.tilesH)];
    const turn = Math.round(f.cam.yaw / 0.035);
    const key = `${level} ${i0} ${i1} ${j0} ${j1} ${turn}`;
    if (key === this.gathered) return;
    this.gathered = key;
    let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) n += m.tiles[j * m.tilesW + i]!.length;
    const all = new Float32Array(n);
    n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = m.tiles[j * m.tilesW + i]!;
      all.set(t, n);
      n += t.length;
    }
    // Sorted by how far away: the distance and the number in one.
    const [ax, ay] = [-Math.sin(turn * 0.035), Math.cos(turn * 0.035)];
    this.count = n / MARK;
    const order = new Float64Array(this.count);
    for (let k = 0; k < this.count; k++) order[k] = Math.round((4000 - all[k * MARK]! * ax - all[k * MARK + 1]! * ay) * 64) * 1048576 + k;
    order.sort();
    const out = new Float32Array(n);
    for (let k = 0; k < this.count; k++) {
      const from = (order[k]! % 1048576) * MARK;
      for (let e = 0; e < MARK; e++) out[k * MARK + e] = all[from + e]!;
    }
    this.quad.give(out);
  }
  /**
   * Exits that lead elsewhere than to the room beside: a thin bow to it when it is near, else a stroke that ends in the open.
   * Where they are many, only those near the player; from the room one stands in and the one under the mouse the whole way.
   */
  private links(f: Frame, b: { minX: number; maxX: number; minY: number; maxY: number }, r: Ribbons, height: (room: number, x: number, y: number) => number): void {
    if (f.cam.scale < 14) return;
    const o = this.world!;
    const { map, links: l } = o;
    const D = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
    let n = 0;
    for (let i = 0; i < l.count && n < 260; i++) {
      for (const [from, to, d] of [[l.from[i]!, l.to[i]!, l.dir[i]!], [l.to[i]!, l.from[i]!, l.back[i]!]] as const) {
        const [x, y] = [map.x[from]! + 0.5, map.y[from]! + 0.5];
        if (d > 3 || map.z[from] !== f.layer || x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
        const [dx, dy] = D[d]!;
        const [tx, ty] = [map.x[to]! + 0.5, map.y[to]! + 0.5];
        const pale = (inRock(o.inside[from]!) && !o.earth[from]);
        const c = pale ? ([0.6, 0.47, 0.31] as const) : ([0.2, 0.1, 0.07] as const);
        let a = (pale ? 0.6 : 0.62) * (o.inside[from] === 0 ? f.light.outside : 1) * (f.fog?.at(x, y) ?? 1);
        if (a < 0.05) continue;
        const far = Math.hypot(tx - x, ty - y);
        const mine = from === f.over || to === f.over || from === f.scene.room || to === f.scene.room;
        if (this.crowd[i] && !mine) {
          const d = f.you ? Math.hypot(x - f.you[0], y - f.you[1]) : 99;
          if (d > 2.5 || far > 9) continue;
          a *= Math.min(1, (2.5 - d) / 0.9) * 0.6;
        }
        const pts: number[] = [];
        n++;
        if (far <= (mine ? 26 : 3.2) && map.z[to] === f.layer) {
          if (from === l.to[i]! && l.dir[i]! <= 3) continue; // (Drawn from the other side.)
          const back = l.back[i]! <= 3 && from === l.from[i]! ? D[l.back[i]!]! : [-dx, -dy];
          const [sx, sy, ex, ey] = [x + dx * 0.42, y + dy * 0.42, tx + back[0]! * 0.42, ty + back[1]! * 0.42];
          const bow = far > 3.2 ? 30 : 12;
          const pull = 0.35 + Math.min(2.4, far * 0.3);
          for (let k = 0; k <= bow; k++) {
            const t = k / bow;
            const [w0, w1, w2, w3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
            const u = sx * w0 + (sx + dx * pull) * w1 + (ex + back[0]! * pull) * w2 + ex * w3;
            const v = sy * w0 + (sy + dy * pull) * w1 + (ey + back[1]! * pull) * w2 + ey * w3;
            pts.push(u, v, height(from, u, v));
          }
          r.line(pts, mine ? this.look.path! : c, mine ? 0.8 : a, mine ? 0.045 : 0.03, mine ? 1.7 : 1.1);
        } else {
          const at = (e: number, s: number): [number, number, number] => {
            const [u, v] = [x + dx * e - dy * s, y + dy * e + dx * s];
            return [u, v, height(from, u, v)];
          };
          r.line([...at(0.38, 0), ...at(0.76, 0)], c, a, 0.03, 1.1);
          r.line([...at(0.62, 0.11), ...at(0.78, 0), ...at(0.62, -0.11)], c, a, 0.03, 1.1);
        }
      }
    }
  }
  dispose(): void {
    const { gl } = this;
    this.work = null;
    for (const p of [this.ground, this.mark, this.shade, this.flat, this.sign]) p.dispose();
    for (const m of [...this.sheets, this.quad, this.page, this.signs]) m.dispose();
    this.empty();
    for (const t of [this.noise, this.atlas, this.title?.tex]) if (t) gl.deleteTexture(t);
  }
}

/** Two slow waves (how the hand shakes), the paper's fibres, and its clouds. It goes on where it ends. */
function* noise(): Generator<void, Uint8Array> {
  const N = NOISE;
  const out = new Uint8Array(N * N * 4);
  const wave = (n: number, seed: number): ((x: number, y: number) => number) => {
    const v = new Float32Array(n * n);
    let s = seed;
    for (let i = 0; i < v.length; i++) v[i] = (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    return (x, y) => {
      const [u, w] = [(x / N) * n, (y / N) * n];
      const [i, j] = [Math.floor(u), Math.floor(w)];
      const [f, g] = [u - i, w - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
      const at = (a: number, b: number): number => v[(b % n) * n + (a % n)]!;
      return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    };
  };
  const [a, b, a2, b2] = [wave(16, 3), wave(16, 77), wave(32, 5), wave(32, 91)];
  const cloud = [wave(4, 11), wave(8, 12), wave(16, 13), wave(32, 14), wave(64, 15), wave(128, 16)];
  const [fine, long, across] = [wave(256, 21), wave(128, 22), wave(64, 23)];
  const row = (y: number): void => {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      out[i] = 255 * (0.7 * a(x, y) + 0.3 * a2(x, y));
      out[i + 1] = 255 * (0.7 * b(x, y) + 0.3 * b2(x, y));
      out[i + 2] = 255 * (0.45 * fine(x, y) + 0.3 * long(x * 0.25, y) + 0.25 * across(x, y * 0.5));
      let c = 0;
      for (let k = 0; k < 6; k++) c += cloud[k]!(x, y) * 0.5 ** (k * 0.8);
      out[i + 3] = 255 * Math.min(1, Math.max(0, 0.5 + (c / 2.2 - 0.5) * 1.5));
    }
  };
  yield* parts(N, row, 2);
  return out;
}

export const parchment: MakeStyle = (h) => new Parchment(h);
