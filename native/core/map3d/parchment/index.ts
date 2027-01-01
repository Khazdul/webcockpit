// The parchment: the map as a chart drawn by hand on an old sheet, in the
// light of a lantern. The sheet lies nearly flat, with its folds and a worn
// edge; what is ink on it (walls, doors, roads, shores, hatching) is drawn in
// the fragment shader, and peaks, trees and houses are drawings (pen.ts) that
// stand up from it like those of a book, larger ones the further away.
// Caves are ink that has run out over the paper, with their lines left light.

import { Connections } from '../connections';
import { DIR_COUNT } from '../../../../src/map/model';
import { UNSEEN_GLSL, setFog } from '../../fog/unseen';
import { type GL, Mesh, Program, texture } from '../gl';
import type { Hand, HandName } from '../labels';
import { tokenRoom, toward } from '../overlay';
import type { Camera } from '../camera';
import { HEIGHT_GLSL } from '../light';
import { type Frame, type Look, type MakeStyle, type SignAt, type Style, type StyleHost, cornerTexture, gridOf, sheet } from '../style';
import { placeOf } from '../areas';
import { BUILDING, NEXT, SIDE, T, type World, heightAt, inRock, isWet, roomOn } from '../world';
import type { GateFigure } from '../gates';
import { GATE, gateFoot, type Marks, MARK, SCALES, TILE, empties, wideEmpty, floorOf, parts, rockOf, strew } from './marks';
import { CANDLE_GLSL, Dusk, candleOf, standsAt, toneOf } from './candle';
import { SIGN, flagOf, signsOf } from './signs';
import { LEGEND, legendSigns, legendSvg } from './legend';
import { greyNow } from '../land/grey';
import { marshAt } from '../land/lay';
import { SHOALS_GLSL, wadeOf } from '../land/shoal';
import { OVER, crossingsOf } from './crossing';
import { isFlet } from '../land/dusk/folk';
import { ACT, actOf, trailsOf } from './ways';
import { MARK as GULF, PERIL, perils } from '../land/peril';
import { SheetWeather, WEATHER_GLSL } from './weather';
import { CELL, COLS, DRAWN, ROWS, SIGN_AT, WAYS_AT, draw as drawAll } from './pen';

/** How much of the land's heights the sheet has, and how high its folds go (rooms). */
/** A bit of a cell's third byte: what is wet there is a marsh. */
const IS_MARSH = 128;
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
  danger: { font: 'Cormorant Garamond', size: 16, bold: true, ink: '#8c1008', halo: 'rgba(196,160,110,0.8)', rim: 4 },
  goal: { font: 'Cormorant Garamond', size: 15, bold: true, italic: true, ink: '#2b1a12', halo: 'rgba(196,160,110,0.8)', rim: 4 },
  door: { font: 'Cormorant Garamond', size: 15, bold: true, italic: true, ink: '#4a2a14', halo: 'rgba(196,160,110,0.85)', rim: 4 },
  hidden: { font: 'Cormorant Garamond', size: 15, bold: true, italic: true, ink: '#8a1a10', halo: 'rgba(196,160,110,0.85)', rim: 4 },
  someone: { font: 'Cinzel', size: 12, bold: true, ink: '#2b1610', halo: 'rgba(206,170,120,0.9)', rim: 4 },
  way: { font: 'Hack', size: 21, bold: true, ink: '#4a2a14', halo: 'rgba(206,170,120,0.92)', rim: 5 },
};
/** On cave ink they are light, with the ink itself around them. */
const NIGHT = 'rgba(17,11,8,0.88)';
const pale = (h: HandName, ink: string): Hand => ({ ...HANDS[h], ink, halo: NIGHT, rim: 5 });
const PALE: Partial<Record<HandName, Hand>> = {
  land: pale('land', '#ecd3a2'), town: pale('town', '#f0a27a'), river: pale('river', '#a9cbd8'), note: pale('note', '#e6cc9c'),
  mob: pale('mob', '#f2936f'), danger: pale('danger', '#ff9468'), goal: pale('goal', '#e6cc9c'), door: pale('door', '#dcb67c'), hidden: pale('hidden', '#ff9468'), way: pale('way', '#e6cc9c'),
};
const LOOK: Look = { rider: [{ ink: [0.40, 0.085, 0.05], rim: [0.80, 0.64, 0.43, 0.4], firm: [0.84, 0.62] }, { ink: [0.88, 0.54, 0.38], rim: [0.07, 0.045, 0.03, 0.7] }], hands: HANDS, pale: PALE, path: [0.56, 0.09, 0.06], ring: [0.5, 0.1, 0.07], paper: true, lit: 'ink', seal: true, signs: true, stairs: true };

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
${WEATHER_GLSL}
vec3 warm(vec3 c, float l, float dim) { return struck(c) * l * candle(gl_FragCoord.xy, dim) * mix(vec3(0.86, 0.72, 0.62), vec3(1.03, 1.0, 0.93), smoothstep(0.25, 1.0, l)); }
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

/** `here(cell)`: 1 in the house one is in. */
const HERE_GLSL = /* glsl */ `
uniform sampler2D uHere;
uniform vec4 uHereAt; // x0, y0, w, h; w 0: none
float here(vec2 c) {
  vec2 k = (c + 0.5 - uHereAt.xy) / max(uHereAt.zw, vec2(1.0));
  return uHereAt.z == 0.0 || k.x < 0.0 || k.y < 0.0 || k.x > 1.0 || k.y > 1.0 ? 0.0 : texture(uHere, k).r;
}`;
/** How large a sign is, CSS px, where a room is so large (as in the signs' own shader). */
const signPx = (cell: number, scale: number): number => (cell >= WAYS_AT ? Math.min(34, Math.max(11, scale * 0.31)) : cell === SIGN_AT.claws ? Math.min(38, Math.max(11, scale * 0.36)) : Math.min(38, Math.max(17, scale * 0.4)));

/** The ink of a room one has come into is wet so long, s. */
const DRIES = 1.8;
/** What a room is besides its ground, in the cells' third number over the road's four bits. */
const IS = { drop: 1, lava: 2, flet: 3 } as const;
/** The drawings grow a little towards the change of scale, so that those that take their place are of nearly one size. */
const grown = (level: number, s: number): number => {
  const from = (a: number, b: number): number => Math.min(1, Math.max(0, (s - a) / (b - a)));
  return level === 0 ? 1 - 0.28 * from(4.2, 7) : level === 1 ? 1 + 0.22 * (1 - from(7, 10)) - 0.2 * from(13, 16) : 1;
};
/** Which way up a drawing stands: leant back towards the eye. */
const stood = (up: ArrayLike<number>): readonly number[] => {
  const lean = 0.62;
  const all = [0, 1, 2].map((i) => up[i]! * lean + (i === 2 ? 1 - lean : 0));
  const l = Math.hypot(...all);
  return all.map((v) => v / l);
};
/** How long one scale's drawings take to give way to the next one's, s. */
const TURN = 0.3;

interface Floor {
  room: Int32Array;
  cells: WebGLTexture;
  /** Of each cell, what its four exits do (ways.ts ACT). */
  acts: WebGLTexture;
  field: WebGLTexture;
  wash: WebGLTexture;
  rock: Uint8Array;
  signs: Float32Array;
}

class Parchment implements Style {
  readonly look: Look = { ...LOOK, fit: true, gate: (g, cam, ground) => this.gateAt(g, cam, ground), signsAt: (cam, fog) => this.signsAt(cam, fog), dark: (...at) => this.darkAt(...at), within: () => { const o = this.world; return o ? [o.x0 + 20, o.y0 + 20, o.x0 + o.w - 20, o.y0 + o.h - 20] : null; }, clear: () => { const q = this.free, tall = LEGEND.h / LEGEND.w; return q && [q.x - q.w, q.y - q.w * tall, q.x + q.w, q.y + q.w * tall]; }, tone: () => this.tone };
  /** The way and the ring in ink that is as much darker than the sheet as by day (on cave ink they are the light ones, and stay). */
  private inks(cave: number): void {
    const by = (c: readonly number[]): [number, number, number] => [0, 1, 2].map((i) => c[i]! * (1 + (0.72 * this.tone[i]! - 1) * (this.tone[0] < 1 ? 1 - cave : 0))) as [number, number, number];
    this.look.path = by(LOOK.path!);
    this.look.ring = by(LOOK.ring!);
  }
  private readonly dusk = new Dusk();
  private readonly weather: SheetWeather;
  /** What the light makes of the letters. */
  private tone: readonly [number, number, number] = [1, 1, 1];
  top = 1;
  private readonly gl: GL;
  private readonly ground: Program;
  private readonly mark: Program;
  private readonly shade: Program;
  private readonly flat: Program;
  private readonly sheets: Mesh[];
  /** The drawings of the scale there is, and of the one it was (they take turns). */
  private readonly quads: { mesh: Mesh; count: number; gathered: string }[];
  private level = -1;
  private was = -1;
  /** 0..1: how far it has gone from the one to the other. */
  private turned = 1;
  /** The house one is in: its rooms, and where they lie. */
  private here: { layer: number; rooms: Set<number>; tex: WebGLTexture; at: [number, number, number, number] } | null = null;
  private outside = 1;
  /** The scale of the last picture, CSS px a room. */
  private afar = 40;
  /** The floor that is drawn, the one before it, and how far that has given way (0..1). */
  private onto = { now: 0, was: 0, much: 1 };
  /** The signs of the room one is in, those that matter most first, and where they stand in the picture. */
  private mine: { room: number; layer: number; signs: Float32Array; at: [number, number, number, number][] } | null = null;
  private readonly minePart: Mesh;
  /** Doors in rooms that have a house: drawn once more, over it. */
  private readonly doorPart: Mesh;
  private doors = 0;
  private readonly door: Program;
  /** The room one is in, since when. */
  private step = { x: 1e9, y: 0, age: 9 };
  /** How far the land without rooms is only sketched (Frame.grey). */
  private grey = 1;
  private readonly page: Mesh;
  private readonly sign: Program;
  private readonly signs: Mesh;
  /** Exits that lead elsewhere than to the room beside: thin strokes of the pen; the player's in the colour of the way. */
  private readonly connections: Connections;
  private noise: WebGLTexture | null = null;
  private atlas: WebGLTexture | null = null;
  private title: { tex: WebGLTexture; w: number; h: number } | null = null;
  private legend: WebGLTexture | null = null;
  private free: { x: number; y: number; w: number } | null = null;
  private corner: WebGLTexture | null = null;
  /** What is drawn on the sheet, for each floor (z) of the map. */
  private readonly floors = new Map<number, Floor>();
  private world: World | null = null;
  private marks: Marks[] = [];
  private spots: { x: number; y: number; r: number }[] = [];
  private work: Generator<boolean | undefined | void> | null = null;
  /** The floor whose signs the card has. */
  private signed: number | null = null;
  private began: number | null = null;

  constructor(private readonly h: StyleHost) {
    this.weather = new SheetWeather(h.weather);
    const gl = (this.gl = h.gl);
    this.connections = new Connections(gl, {
      line: [0.2, 0.1, 0.07, 0.62], rock: [0.6, 0.47, 0.31, 0.6], hidden: [0.4, 0.16, 0.56], own: () => this.look.path!, edge: [0, 0, 0, 0], wide: 0.8,
      height: (x, y) => this.height(x, y),
    });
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
uniform sampler2D uActs;
uniform sampler2D uField, uWash;
uniform vec4 uGrid, uPaper, uFold;
uniform highp sampler2D uCorner;
uniform float uSides; // 1: a place's sides in hachures (areas/place.ts)
uniform float uDpr, uLines, uMid, uAlpha;   // -, the grid, CSS px a room in the middle of the picture (roads are one kind in all of it), how much of it is seen
uniform vec3 uStep;                         // the room just entered and how wet its ink is
${PAPER_GLSL}
${UNSEEN_GLSL}
${HERE_GLSL}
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
// The same, reckoned here: near by, the card's own steps between two cells would be seen in a thin line.
float byte(ivec2 k) { return texelFetch(uField, clamp(k, ivec2(0), ivec2(uGrid.zw) - 1), 0).r; }
vec2 fine(vec2 p, vec2 b) {
  vec2 u = p - uGrid.xy - 0.5, i = floor(u), f = u - i, g = 1.0 - f;
  vec4 wx = vec4(g.x * g.x * g.x, 3.0 * f.x * f.x * f.x - 6.0 * f.x * f.x + 4.0, 0.0, f.x * f.x * f.x) / 6.0, wy = vec4(g.y * g.y * g.y, 3.0 * f.y * f.y * f.y - 6.0 * f.y * f.y + 4.0, 0.0, f.y * f.y * f.y) / 6.0;
  wx.z = 1.0 - wx.x - wx.y - wx.w;
  wy.z = 1.0 - wy.x - wy.y - wy.w;
  float s = 0.0;
  for (int j = 0; j < 4; j++) for (int k = 0; k < 4; k++) s += wx[k] * wy[j] * byte(ivec2(i) + ivec2(k - 1, j - 1));
  u = b - uGrid.xy - 0.5; i = floor(u); f = u - i;
  ivec2 n = ivec2(i);
  return vec2(s, mix(mix(byte(n), byte(n + ivec2(1, 0)), f.x), mix(byte(n + ivec2(0, 1)), byte(n + ivec2(1, 1)), f.x), f.y));
}
uvec4 cell(vec2 c) {
  vec2 k = c - uGrid.xy;
  if (any(lessThan(k, vec2(0.0))) || any(greaterThanEqual(k, uGrid.zw))) return uvec4(0u);
  return uvec4(texelFetch(uCells, ivec2(k), 0) * 255.0 + 0.5);
}
// How well the caves here are known: by their own rooms only, or a road beside one would give it away.
float caveKnown(vec2 p, float n) {
  if (uFogGrid.z == 0.0) return 1.0;
  float sum = 1e-3, all = 1e-3 * drawn(p, n);
  vec2 c = floor(p - 0.5);
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    vec2 at = c + vec2(i, j);
    uint r = cell(at).r;
    if ((r & 128u) == 0u || ((r >> 5) & 3u) < 2u) continue;
    vec2 d = max(vec2(0.0), 1.0 - abs(p - at - 0.5));
    float w = d.x * d.y, v = max(texture(uFog, (at + 0.5 - uFogGrid.xy) / uFogGrid.zw).r, uFogLift);
    sum += w;
    all += w * smoothstep(0.42, 0.8, v);
  }
  return smoothstep(0.2, 0.7, all / max(sum, 0.55) + (n - 0.5) * 0.5);
}

${SHOALS_GLSL}
// Stones in the water, as a pen makes them: rings of many sizes that are not quite round, thicker below, and short strokes where
// the water goes round them; in a marsh tufts, as on any chart. x: ink, y: within a ring.
vec2 pebbles(vec2 q, float much, float u, float aa) {
  vec2 is = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 0.37 : 0.21;
    mat2 turn = layer == 0 ? mat2(0.89, 0.46, -0.46, 0.89) : mat2(0.34, 0.94, -0.94, 0.34);
    vec2 g = turn * q / size + float(layer) * 13.7, i0 = floor(g - 0.5);
    for (int j = 0; j < 4; j++) {
      vec2 i = i0 + vec2(j & 1, j >> 1);
      vec4 lot = lots(i);
      if (lot.z > much) continue;
      vec2 d = (g - i - 0.5 - (lot.xy - 0.5) * 0.6) * turn * size, mid = q - d; // (from its middle, as the sheet lies)
      if (dot(d, d) > 0.056) continue; // (Nothing here is so large.)
      if (lot.z > much * (0.3 + 0.7 * shoals(mid)) * smoothstep(0.35, 0.60, textureLod(uField, (mid - uGrid.xy) / uGrid.zw, 0.0).a)) continue;
      if ((cell(floor(mid)).b & ${IS_MARSH}u) != 0u) {
        // (Its foot, and blades that spread.)
        if (layer > 0) continue;
        float w = 0.085 + 0.045 * lot.w, e = max(abs(d.y + 0.012 * sin(d.x * 40.0 + lot.w * 9.0)), abs(d.x) - w);
        for (int b = -2; b < 3; b++) {
          float k = float(b) + (lot.x - 0.5) * 0.5;
          vec2 from = vec2(0.014 * k, 0.0), to = vec2(0.034 * k * (0.8 + 0.5 * lot.y), 0.115 - 0.013 * k * k + 0.02 * lot.w) - from, h = d - from;
          e = min(e, length(h - to * clamp(dot(h, to) / dot(to, to), 0.0, 1.0)) + 0.002);
        }
        is.x = max(is.x, (1.0 - smoothstep(max(0.008, u * 0.45) - aa, max(0.008, u * 0.45) + aa, e)) * 0.9);
        continue;
      }
      float r = size * mix(0.13, 0.27, lot.w * lot.w), a = (lot.y - 0.5) * 1.2;
      vec2 e = vec2(d.x * cos(a) + d.y * sin(a), (d.y * cos(a) - d.x * sin(a)) * (1.3 + 0.5 * lot.x));
      float far = length(e), c3 = e.x / max(far, 1e-4);
      far -= r * (1.0 + 0.10 * (4.0 * c3 * c3 * c3 - 3.0 * c3));
      float thick = max(0.010 + 0.010 * smoothstep(0.3, -1.0, d.y / r), u * 0.55);
      float ring = 1.0 - smoothstep(thick - aa, thick + aa, abs(far)), in_ = 1.0 - smoothstep(-aa, aa, far);
      float by = abs(d.y + r * (0.55 + 0.3 * lot.x)), out_ = abs(abs(d.x) - r * 1.75);
      float stroke = (1.0 - smoothstep(max(0.007, u * 0.4) - aa, max(0.007, u * 0.4) + aa, by)) * step(out_, r * 0.42) * step(0.35, lot.y);
      if (far < aa + thick) is = vec2(max(is.x * (1.0 - in_), ring * 0.9), max(is.y, in_));
      else is.x = max(is.x, stroke * 0.55 * (1.0 - is.y));
    }
  }
  return is;
}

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
    // (It goes into the dark before it ends.)
    o = vec4(mix(vec3(0.03, 0.022, 0.016), warm(t, l * l * 1.1), smoothstep(-${TABLE - 20}.0, -45.0, edge)), 1.0);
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
  // (In the rain the washes run.)
  vec2 damp = uSky.x > 0.0 ? dampAt(p, u, smoothstep(0.55, 0.88, texture(uWash, (p - uGrid.xy) / uGrid.zw).a)) : vec2(0.0);
  vec4 wsh = soft(uWash, p + (0.4 * uSky.x + damp.x) * vec2(n2.r - 0.5, 0.35 + 0.9 * n2.g));

  // Ink that has run: caves. Its edge follows the paper's fibres.
  float cv = fld.g + (n2.a - 0.5) * 0.24 + (n3.a - 0.5) * 0.14;
  float cave = smoothstep(0.36, 0.46, cv);
  float seep = smoothstep(0.12, 0.42, cv) * (1.0 - cave);
  if (cv > 0.1) {
    float k = caveKnown(p + hand, 0.5 * n2.a + 0.5 * n3.a);
    cave *= k;
    seep *= k;
  }

  vec3 sheet = paper(p, u), bare = sheet;
  // Washes of thin colour, dry at their edges.
  sheet *= mix(vec3(1.0), vec3(0.83, 0.88, 0.76), wsh.r * 0.8 * (0.7 + 0.6 * n1.a));
  sheet *= mix(vec3(1.0), vec3(0.87, 0.85, 0.85), wsh.g * 0.8 * (0.7 + 0.6 * n1.a));
  sheet *= mix(vec3(1.06, 1.05, 1.03), vec3(1.0), smoothstep(0.0, 0.5, wsh.a));
  sheet *= 1.0 - 0.45 * seep;
  vec3 dark = vec3(0.125, 0.092, 0.072) * (0.75 + 0.6 * n2.a) * (cave > 0.0 ? 0.9 + 0.35 * (texture(uNoise, p * 0.6).b - 0.5) : 0.9);

  // From afar a cave is a hollow, hatched and with a line round it, no spilt ink.
  float hollow = 1.0 - smoothstep(3.4, 6.5, scale);
  if (cave > 0.0 && hollow > 0.0) {
    float h1 = fract((q.x - q.y) * 0.62 + n2.r * 0.5) - 0.5, line = 1.0 - smoothstep(0.13, 0.13 + 1.24 * u + 0.05, abs(h1));
    float rim = (1.0 - smoothstep(0.44, 0.62, cv)) * step(0.36, cv);
    dark = mix(dark, sheet * mix(vec3(0.7, 0.64, 0.58), vec3(0.24, 0.18, 0.15), clamp(line * (0.75 + 0.4 * n3.a) + rim, 0.0, 1.0)), hollow);
  }

  float ink = 0.0, wall = 0.0, red = 0.0;
  float near = smoothstep(9.0, 20.0, scale), mid = smoothstep(2.6, 7.0, scale);
  // (Where the sheet is damp the pen's lines have run a little.)
  float aa = dot1 * 0.75 + u * 0.9 * damp.x;
#define LINE(d, w) (1.0 - smoothstep((w) - aa, (w) + aa, abs(d)))
  // Where a valley's side begins: strokes down the hill, thick above and thin below, each as the ground falls where it stands.
  if (uSides > 0.0 && !room && mid > 0.0) {
    float foot = smoothstep(0.50, 0.66, wsh.a) * (1.0 - smoothstep(0.08, 0.2, fld.r)) * mid;
    for (int k = 0; k < 2; k++) {
      vec2 g = q / 0.46 + 0.5 * float(k), gi = floor(g);
      vec2 lot = fract(sin(vec2(dot(gi, vec2(12.99, 78.23)), dot(gi, vec2(39.35, 11.14)))) * 437.58);
      vec2 at = clamp((gi + 0.5 - 0.5 * float(k)) * 0.46 - uGrid.xy, vec2(0.0), uGrid.zw - 1.0);
      ivec2 i = ivec2(at);
      vec4 z = vec4(texelFetch(uCorner, i, 0).r, texelFetch(uCorner, i + ivec2(1, 0), 0).r, texelFetch(uCorner, i + ivec2(0, 1), 0).r, texelFetch(uCorner, i + ivec2(1), 0).r);
      vec2 up = 0.5 * vec2(z.y + z.w - z.x - z.z, z.z + z.w - z.x - z.y);
      float steep = length(up);
      if (steep < 0.45) continue;
      up /= steep;
      vec2 d = (fract(g) - 0.5 + 0.22 * (lot - 0.5)) * 0.46;
      float along = dot(d, up) / 0.19, across = dot(d, vec2(-up.y, up.x));
      ink = max(ink, foot * 0.8 * smoothstep(0.45, 0.85, steep) * LINE(across, max(0.008 + 0.012 * clamp(along + 0.5, 0.0, 1.0), u * 0.4)) * (1.0 - smoothstep(0.8, 1.0, abs(along))));
    }
  }

  if (room) {
    uint sides = t.g, way = t.b & 15u;
    uint inside = (t.r >> 5) & 3u, over = (t.a >> 4) & 7u;
    float thick = max(inside == 0u ? 0.022 : 0.034, u * (inside == 0u ? 0.55 : 0.8)) * press;
    vec4 d = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x); // N S E W
    for (int i = 0; i < 4; i++) {
      uint s = (sides >> (uint(i) * 2u)) & 3u;
      float a = (i < 2 ? f.x : f.y) - 0.5, e = d[i];
      if (e > 0.2 || (over > 0u && s == 1u)) continue;
      if (s == 1u) wall = max(wall, LINE(e, thick) * mix(inside == 0u ? 0.42 : 0.7, 1.0, near) * mid);
      else if (s == 2u) {
        wall = max(wall, LINE(e, thick) * step(0.2, abs(a)) * mid);
        vec2 b = abs(vec2(a, e)) - vec2(0.17, 0.075);
        float x = max(b.x, b.y);
        red = max(red, near * max(LINE(x, max(0.018, u * 0.6)), 0.55 * step(x, 0.0)));
      } else if (s == 3u) {
        wall = max(wall, LINE(e, thick) * mid * step(0.3, abs(a)));
        red = max(red, near * LINE(e, max(0.03, u)) * step(abs(a), 0.3) * step(0.38, fract(a * 9.0 + 0.2)));
      } else if ((t.a >> uint(i) & 1u) != 0u) ink = max(ink, 0.46 * uLines * LINE(e, max(0.011, u * 0.45)) * smoothstep(0.42, 0.5, abs(fract((i < 2 ? q.x : q.y) * 7.0) - 0.5) + 0.15));
    }
    // Houses are filled with fine strokes, streets are left open.
    if (inside == 1u) ink = max(ink, 0.42 * mid * press * LINE(fract((q.x + q.y) * 6.0 + n3.r * 0.35) / 6.0 - 0.08, max(0.008, u * 0.4)));
    // Roads: two lines near, one from afar. Trails, by the exits alone: one broken line that bends; streets: light, with stones across.
    bool great = kind == ${T.ROAD}u, town = kind == ${T.CITY}u;
    if (great || way != 0u) {
      vec2 m = f - 0.5;
      float r = 9.0, along = 0.0; // how far from the middle of the way, and from the side it goes to
      uint ns = way & 3u, ew = way >> 2;
      if (!great && (ns == 1u || ns == 2u) && (ew == 1u || ew == 2u)) {
        vec2 k = abs(m - vec2(ew == 1u ? 0.5 : -0.5, ns == 1u ? 0.5 : -0.5));
        float turn = atan(k.y, k.x);
        r = abs(length(k) - 0.5);
        along = 0.5 * min(turn, 1.5708 - turn);
      } else {
        for (int i = 0; i < 4; i++) {
          if ((way >> uint(i) & 1u) == 0u) continue;
          vec2 to = i < 2 ? vec2(0.0, i == 0 ? 1.0 : -1.0) : vec2(i == 2 ? 1.0 : -1.0, 0.0);
          float t = dot(m, to), e = length(m - to * clamp(t, 0.0, 0.6));
          if (e < r) r = e, along = 0.5 - clamp(t, 0.0, 0.5);
        }
        if (way == 0u) r = length(m);
      }
      // (Where the next room has none it runs out, and is not cut at the edge.)
      float out1 = 1.0;
      if (r < 0.24) for (int i = 0; i < 4; i++) {
        if ((way >> uint(i) & 1u) == 0u || d[i] > 0.4) continue;
        uvec4 b = cell(c + (i < 2 ? vec2(0.0, i == 0 ? 1.0 : -1.0) : vec2(i == 2 ? 1.0 : -1.0, 0.0)));
        uint k1 = b.r & 15u;
        bool on = (b.r & 128u) != 0u && (k1 == ${T.ROAD}u || ((b.b >> uint(i ^ 1) & 1u) != 0u && (!great || k1 == ${T.CITY}u || b.a > 15u)));
        if (!on) out1 = min(out1, smoothstep(0.0, 0.34, d[i] + 0.12 * (n3.r - 0.5)));
      }
      float close = smoothstep(13.0, 14.0, uMid), two = close * float(over == 0u);
      if (great) {
        red = max(red, (1.0 - close) * smoothstep(7.0, 8.0, uMid) * LINE(r, max(0.06, u * 0.75)));
        // (A lighter and broken line, or the sides would be walls.)
        ink = max(ink, two * 0.62 * LINE(r - 0.17, max(0.009, u * 0.4)) * out1 * smoothstep(0.22, 0.4, texture(uNoise, q * 0.9).a));
        sheet *= mix(vec3(1.0), vec3(1.16, 1.12, 1.02), two * out1 * (1.0 - smoothstep(0.13, 0.18, r)));
      } else {
        // (From afar the lesser goes first.)
        red = max(red, (1.0 - close) * (town ? 0.5 * smoothstep(7.0, 9.0, uMid) : 0.95 * smoothstep(3.6, 5.2, uMid)) * out1 * LINE(r, max(0.045, u * 0.6)));
        float dash = mix(smoothstep(0.14, 0.24, abs(fract(along * 2.0) - 0.5)), smoothstep(0.14, 0.22, abs(fract(along * 4.0) - 0.5)), smoothstep(24.0, 30.0, uMid));
        if (town) ink = max(ink, two * near * out1 * 0.4 * LINE((fract(along * 8.0) - 0.5) / 8.0, max(0.007, u * 0.35)) * (1.0 - smoothstep(0.09, 0.13, r + 0.05 * n3.g)));
        else ink = max(ink, two * out1 * 0.85 * dash * LINE(r, max(0.022, u * 0.85)));
        sheet *= mix(vec3(1.0), town ? vec3(1.13, 1.1, 1.03) : vec3(1.12, 1.09, 1.0), two * out1 * (1.0 - (town ? smoothstep(0.13, 0.17, r) : smoothstep(0.06, 0.14, r))));
      }
    }
    sheet *= 1.0 + 0.045 * near;
  } else if (near > 0.0) {
    // Around houses and in the rock: short strokes, this way and that.
    float r = 9.0;
    // (They reach less than half a room: only the three neighbours on the nearer side.)
    vec2 by = vec2(f.x < 0.5 ? -1.0 : 1.0, f.y < 0.5 ? -1.0 : 1.0);
    for (int n = 1; n < 4; n++) {
      vec2 i = by * vec2(n & 1, n >> 1);
      uvec4 b = cell(c + i);
      if ((b.r & 128u) != 0u && (b.r & 16u) == 0u && ((b.r >> 5) & 3u) != 0u) r = min(r, length(max(abs(f - i - 0.5) - 0.5, 0.0)));
    }
    float reach = 0.2 + 0.22 * n3.r;
    if (r < reach) {
      vec2 g = q * 3.1 + n2.rg * 0.8, gi = floor(g), gf = fract(g) - 0.5;
      float a = 6.2832 * fract(sin(dot(gi, vec2(12.99, 78.23))) * 437.58);
      float s = dot(gf, vec2(cos(a), sin(a)));
      ink = max(ink, near * 0.8 * LINE((abs(fract(s * 3.0) - 0.5)) / 9.3, max(0.012, u * 0.4)) * smoothstep(reach, reach * 0.7, r));
    }
  }

  if (below) { ink *= 0.3; wall *= 0.3; red *= 0.3; }
  // Roads from afar run smoothly.
  float road = wsh.b;
  if (road > 0.05 && uMid < 8.0) {
    float gr = max(1e-5, length(vec2(dFdx(road), dFdy(road))) / uDpr);
    red = max(red, (1.0 - smoothstep(7.0, 8.0, uMid)) * smoothstep(-0.7, 0.5, (road - mix(0.4, 0.585, smoothstep(2.5, 6.0, uMid))) / gr) * press);
  }

  if (uSky.y > 0.0 && cave < 1.0 && !(room && ((t.r >> 5) & 3u) != 0u)) {
    // (Looks of different size, one bent by the other: no pattern that comes again.)
    float wide = texture(uNoise, mat2(0.54, 0.84, -0.84, 0.54) * p * 0.0087 + 0.13).a;
    float drift = texture(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.0231 + 0.31 + 0.25 * wide).a;
    float cloud = 0.45 * wide + 0.55 * drift;
    sheet = snowed(sheet, p, (room ? 0.62 : 0.8 + 0.5 * max(wsh.r, wsh.g)) * (1.0 - smoothstep(0.2, 0.3, fld.r)) * (0.62 + 0.38 * wsh.a), mix(0.5, texture(uNoise, mat2(0.88, 0.47, -0.47, 0.88) * p * 0.093 + 0.45 * vec2(wide, -drift)).a, near), cloud);
  }
  // Shores: a firm line, a finer one within, and strokes on the water.
  // (Beside a room that is dry it keeps to the water's own cells, and walls and doors lie over it.)
  float dry = smoothstep(0.02, 0.3, fld.b);
  vec2 two = scale > 60.0 && fld.r > 0.02 ? fine(p + hand * 1.6, q) : vec2(fld.r, fld.r > 0.02 && dry > 0.0 ? texture(uField, (q - uGrid.xy) / uGrid.zw).r : 0.0);
  vec3 land = sheet * (1.0 + 0.05 * near);
  float wet = mix(two.x, two.y - 0.17, 0.72 * dry), gw = max(1e-5, length(vec2(dFdx(wet), dFdy(wet))) / uDpr);
  if (wet > 0.04) {
    float sd = (wet - 0.3) / gw, sd2 = (wet - 0.52) / gw;
    float shore = (1.0 - smoothstep(0.55, 1.35, abs(sd))) * press, inner = (1.0 - smoothstep(0.2, 1.0, abs(sd2))) * 0.45 * mid;
    float in1 = smoothstep(-0.5, 0.5, sd);
    sheet *= mix(vec3(1.0), vec3(0.78, 0.87, 0.93), uSky.x * (1.0 - in1) * smoothstep(0.03, 0.3, wet + 0.2 * (n2.a - 0.5)));
    // (Where one can wade the wash is thin, and stones are drawn in it: land/shoal.ts.)
    float wade = smoothstep(0.24, 0.54, texture(uField, (p + hand * 1.6 - uGrid.xy) / uGrid.zw).a + 0.24 * (n3.b - 0.5));
    sheet = mix(sheet, sheet * mix(vec3(0.5, 0.68, 0.84), vec3(0.85, 0.96, 0.97) * (0.94 + 0.12 * n3.g), wade), in1 * (0.7 + 0.35 * n1.a) * smoothstep(-0.5, 6.0, sd + 2.5));
    dark = mix(dark, mix(vec3(0.105, 0.165, 0.205), vec3(0.250, 0.285, 0.268), wade) * (0.8 + 0.5 * n1.a), in1);
    float wy = q.y * 4.0 + 0.32 * sin(q.x * 7.0) + n2.r;
    float wave = LINE((fract(wy) - 0.5) / 4.0, max(0.01, u * 0.4)) * step(0.62, texture(uNoise, vec2(q.x * 0.05, floor(wy) * 0.137)).r + 0.12) * smoothstep(0.42, 0.55, wet) * near * 0.6 * (1.0 - 0.75 * wade);
    ink = max(ink * (1.0 - 0.7 * in1), max(shore, max(inner * (1.0 - 0.6 * wade), wave)));
    if (uIce > 0.004) {
      // Ice: white laid thinly on the water, and no waves. What must be swum has it along its shore only.
      float g_ = clamp((n1.a * 0.6 + n3.g * 0.4 - 0.25) * 2.0, 0.0, 1.0), rim_ = in1 * smoothstep(0.62, 0.40, wet);
      float on = in1 * smoothstep(0.0, 0.32, max(wade * 1.08, 0.60 * rim_) * smoothstep(0.0, 0.60, uIce) * mix(0.86, 1.0, uIce) - 0.06 - 0.62 * g_) * mix(0.35, 0.72, uIce);
      sheet = mix(sheet, WHITE * vec3(0.93, 0.97, 1.0), on), dark = mix(dark, vec3(0.330, 0.355, 0.360), on);
      ink = max(max(ink - wave * on * 1.4, 0.0), shore);
    }
    if (wade > 0.02 && in1 > 0.0 && scale > 11.0) {
      vec2 s = pebbles(q, 0.56, u, aa) * in1 * smoothstep(11.0, 20.0, scale);
      sheet = mix(sheet, land, s.y);
      dark = mix(dark, vec3(0.125, 0.092, 0.072), 0.8 * s.y);
      ink = max(ink * (1.0 - s.y), s.x);
    }
  }
  // The floor is gone there: a ragged lip, and strokes that go down into the black, or lava's crust with its cracks.
  vec3 glow = vec3(0.0);
  float gone = 0.0;
  uint is = room && !below ? (t.b >> 4) & 7u : 0u;
  if (is == ${IS.drop}u || is == ${IS.lava}u) {
    vec4 d = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x);
    float g = 9.0, along = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 to = i < 2 ? vec2(0.0, i == 0 ? 1.0 : -1.0) : vec2(i == 2 ? 1.0 : -1.0, 0.0);
      if (((cell(c + to).b >> 4) & 7u) == is || d[i] > g) continue;
      g = d[i];
      along = i < 2 ? q.x : q.y;
    }
    float lip = 0.1 + 0.1 * (n3.r - 0.5) + 0.05 * texture(uNoise, q * 1.1).g;
    gone = smoothstep(-aa, aa, g - lip) * mid;
    float edge = LINE(g - lip, max(0.016, u * 0.6)) * mid;
    if (is == ${IS.drop}u) {
      float down = g - lip, len = 0.1 + 0.22 * texture(uNoise, vec2(floor(along * 11.0) * 0.137, 0.3)).a;
      float strokes = near * LINE((fract(along * 11.0) - 0.5) / 11.0, max(0.007, u * 0.4)) * step(0.0, down) * (1.0 - smoothstep(len * 0.5, len, down));
      sheet = mix(sheet, sheet * mix(vec3(0.62, 0.56, 0.5), vec3(0.16, 0.13, 0.11), smoothstep(0.0, 0.3, down)), gone);
      dark *= 1.0 - 0.72 * gone;
      ink = max(ink * (1.0 - 0.8 * gone), max(edge, strokes * 0.85));
    } else {
      float r1 = abs(texture(uNoise, q * 0.31).r - 0.5), r2 = abs(texture(uNoise, q.yx * 0.47 + 0.4).g - 0.5);
      float crack = max(1.0 - smoothstep(0.008, 0.03 + u * 0.12, r1), 0.8 * (1.0 - smoothstep(0.006, 0.024 + u * 0.12, r2)));
      glow = mix(vec3(0.2, 0.055, 0.03) * (0.8 + 0.5 * n3.a), vec3(0.93, 0.4, 0.12), crack * (0.7 + 0.5 * n2.a));
      ink = max(ink * (1.0 - gone), edge);
    }
  } else if (is == ${IS.flet}u) {
    // A round floor of planks, high up: its rail, and its shadow on what is below.
    float e = length(f - 0.5) - 0.43, there = smoothstep(9.0, 14.0, scale), on = there * (1.0 - smoothstep(-aa, aa, e));
    sheet *= 1.0 - 0.34 * there * smoothstep(0.1, 0.0, length(f - vec2(0.54, 0.45)) - 0.43) * (1.0 - on);
    sheet = mix(sheet, land * vec3(1.06, 1.0, 0.92), on);
    float s = f.x * 8.0 + 0.1 * n3.r;
    ink = max(ink * (1.0 - on), there * max(on * 0.5 * LINE((fract(s) - 0.5) / 8.0, max(0.006, u * 0.35)), max(LINE(e, max(0.018, u * 0.6)) * press, 0.7 * LINE(e + 0.065, max(0.008, u * 0.4)))));
  }
  if (room && t.a > 15u && !below) {
    // What crosses the water: along x, across y.
    uint over = (t.a >> 4) & 7u;
    vec2 m = (t.a & 128u) != 0u ? f.yx - 0.5 : f - 0.5;
    float there = smoothstep(9.0, 14.0, scale), e = 9.0, more = 0.0;
    if (over < 3u) {
      // A bridge, wider at its ends; planks across, or a double edge of stone.
      e = abs(m.y) - 0.17 - 0.9 * m.x * m.x * m.x * m.x;
      float s = m.x * (over == 1u ? 11.0 : 5.0) + 0.12 * n3.r;
      more = over == 1u ? 0.6 * LINE((fract(s) - 0.5) / 11.0, max(0.006, u * 0.35)) : max(0.75 * LINE(e + 0.055, max(0.008, u * 0.4)), 0.4 * LINE((fract(s + step(0.0, m.y) * 0.5) - 0.5) / 5.0, max(0.006, u * 0.35)));
      // Its shadow on the water.
      sheet *= 1.0 - 0.3 * there * smoothstep(0.1, 0.0, e) * step(0.0, e) * step(m.y, 0.0);
    } else if (over == 3u) {
      // A ford: stones to step on, in two rows.
      float s = m.x * 5.0 + 0.5 * step(0.0, m.y), k = floor(s);
      vec2 at = fract(vec2(k * 0.618, k * 0.377 + step(0.0, m.y) * 0.43)) - 0.5;
      e = length(vec2((fract(s) - 0.5 - at.x * 0.3) / 5.0, (abs(m.y) - 0.085 - at.y * 0.05) * 1.25)) - 0.052 - 0.02 * at.y;
    } else {
      // The ferry: a flat boat on its rope.
      vec2 b = abs(m) - vec2(0.27 - 1.4 * m.y * m.y, 0.17);
      e = max(b.x, b.y);
      more = 0.55 * LINE((fract(m.x * 9.0) - 0.5) / 9.0, max(0.006, u * 0.35));
      ink = max(ink, there * step(0.0, e) * 0.7 * LINE(m.y, max(0.008, u * 0.4)));
    }
    float on = there * (1.0 - smoothstep(-aa, aa, e));
    sheet = mix(sheet, uSky.y > 0.0 ? mix(land, vec3(0.8, 0.79, 0.76), 0.6 * uSky.y) : land, on);
    if (is > 0u) dark = mix(dark, vec3(0.27, 0.205, 0.15), on), glow *= 1.0 - on;
    ink = max(ink * (1.0 - on), there * max(more * on, LINE(e, max(over == 1u ? 0.013 : 0.02, u * 0.6)) * press));
  }
  // What an exit does, in the room it leads out of: rungs to climb, a brink with strokes down, thorns that hurt, rings
  // for what is not to be trusted. And an arrow the way the river takes one.
  if (room && !below && scale > 15.0) {
    uvec4 act = uvec4(texelFetch(uActs, ivec2(c - uGrid.xy), 0) * 255.0 + 0.5);
    if (act != uvec4(0u)) {
      float there = smoothstep(15.0, 23.0, scale);
      vec4 d = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x);
      for (int i = 0; i < 4; i++) {
        uint is1 = act[i] & 7u;
        float a = (i < 2 ? f.x : f.y) - 0.5, e = d[i];
        if (is1 > 0u && e < 0.24 && abs(a) < 0.36) {
          float w = max(0.014, u * 0.5), k = a * 10.0, b = (fract(k) - 0.5) / 10.0, on = step(abs(a), 0.3), n = floor(k);
          if (is1 == ${ACT.CLIMB}u) ink = max(ink, there * 0.66 * on * LINE(b, w * 0.8) * step(0.05, e) * step(e, 0.17));
          else if (is1 == ${ACT.FALL}u) red = max(red, there * max(LINE(e - 0.055, w) * on, on * LINE(b, w * 0.8) * step(0.055, e) * step(e, mod(n, 2.0) == 0.0 ? 0.2 : 0.13)));
          else if (is1 == ${ACT.HARM}u) red = max(red, there * on * step(0.045, e) * (1.0 - smoothstep(-aa, aa, abs((fract(a * 5.0) - 0.5) / 5.0) - 0.07 * (1.0 - (e - 0.045) / 0.15))) * step(e, 0.2));
          else ink = max(ink, there * on * 0.8 * LINE(length(vec2((fract(a * 7.0 + 0.5) - 0.5) / 7.0, e - 0.1)) - 0.036, w * 0.7));
        }
        if ((act[i] & ${ACT.CURRENT}u) != 0u && abs(a) < 0.17) {
          float to = 0.5 - e; // from the middle of the room to that side
          float line = LINE(a + 0.012 * sin(to * 14.0), max(0.02, u * 0.7)) * step(-0.12, to) * step(to, 0.4);
          float head = LINE(abs(a) - 0.7 * (0.43 - to), max(0.02, u * 0.7)) * step(0.23, to) * step(to, 0.45);
          // (The strokes on the water give way to it.)
          ink = max(ink * (1.0 - 0.8 * there * step(-0.15, to) * (1.0 - smoothstep(0.1, 0.17, abs(a)))), there * max(line, head));
        }
      }
    }
  }
  ink = max(ink, wall);
  float wetInk = uStep.z > 0.0 && c == uStep.xy ? uStep.z * near * max(ink, red) : 0.0;

  // Fog of war: what nobody has seen is not drawn yet; the ink runs out over the fibres as one comes there.
  float known = drawn(p + hand, 0.5 * n2.a + 0.5 * n3.a);
  ink *= known; red *= known;
  sheet = rained(mix(bare, sheet, known), damp);
  float far = veil(gl_FragCoord.xy);
  sheet = veiled(sheet, far);

  // The frame around it all.
  vec2 fr = min(q - uPaper.xy, uPaper.zw - q) - 15.0;
  float fd = min(fr.x, fr.y);
  float seg1 = step(0.5, fract((fr.x < fr.y ? q.y : q.x) / 16.0));
  ink = max(ink, max(LINE(fd, max(0.12, u * 0.6)), max(LINE(fd - 2.4, max(0.12, u * 0.6)), step(0.0, fd) * step(fd, 2.4) * seg1 * 0.8)));

  // It is written as one looks: the ink comes from where one is.
  float set = clamp(uAir.w * 2.6 - distance(gl_FragCoord.xy, uLamp.xy) / uLamp.z * 1.5 - n1.a * 0.8, 0.0, 1.0);
  ink *= set; red *= set; cave *= set;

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

  vec3 k = mix(sheet, mix(dark, sheet * 0.5, far * 0.8), cave);
  if (glow.r > 0.0) k = mix(k, glow, gone * known);
  ink *= 1.0 - 0.2 * far;
  k = mix(k, black(INK), inked(ink) * (0.9 + 0.06 * uCandle.z) * (1.0 - cave));
  k = mix(k, RED * (1.0 - 0.2 * uCandle.z), inked(red) * 0.88 * (1.0 - cave));
  k = mix(k, vec3(0.82, 0.66, 0.46), clamp(ink, 0.0, 1.0) * 0.78 * cave);
  k = mix(k, vec3(0.78, 0.36, 0.2), clamp(red, 0.0, 1.0) * 0.85 * cave);
  // It shines before it has dried.
  if (wetInk > 0.0) k = mix(k, vec3(0.86, 0.72, 0.52), wetInk * known * 0.75 * smoothstep(0.48, 0.66, 0.6 * n3.r + 0.4 * texture(uNoise, p * 0.9 + 0.3).g + 0.12 * uStep.z));
  k *= shade * bend;
  k = mix(k, k * 1.16 + 0.018, worn * 0.6);
  k *= 1.0 - 0.3 * max(cut.x, cut.y);
  // Handled for years: darker towards the edge.
  k *= mix(0.5, 1.0, smoothstep(0.0, 13.0, edge + 5.0 * n2.a)) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.8, edge)));
  // Inside the rock or a house the rest of the sheet goes into the dark, but for the house one is in.
  k *= mix(uAir.y, 1.0, max(cave, room && !below && ((t.r >> 5) & 3u) < 2u ? here(c) * known : 0.0));
  k = mix(k, vec3(dot(k, vec3(0.3, 0.6, 0.1))) * vec3(0.86, 0.95, 1.1), uAir.x);
  o = vec4(warm(k, veiled(l, far * (1.0 - cave)), 1.0 - cave), 1.0) * uAlpha;
}`);

    const markIn = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;       // -1..1, 0..1
layout(location = 1) in vec4 aMark;         // x, y, size, drawing
layout(location = 2) in vec2 aMore;         // turned over, strength
uniform mat4 uView;
uniform float uGrow;
uniform vec4 uRight, uUp;                   // the picture's directions; how far it has risen
uniform vec4 uClock;                        // since it was unrolled, size of what is seen (rooms), x, y of its middle
uniform float uDim;                         // how light the sheet is
uniform float uGrey;                        // land that is no room is only sketched
uniform float uMuch;                        // one scale's drawings dry as the next one's are drawn
${SHEET_GLSL}
${UNSEEN_GLSL}
${HERE_GLSL}
out vec4 vUv;
out vec3 vInk;                              // how strong the ink, how light it is there, no room is there
out vec3 vP;
void main() {
  // Each rises a little after the one before.
  float late = fract(aMark.x * 7.31 + aMark.y * 3.17);
  float up = clamp(uUp.w * 1.35 - 0.35 * late, 0.0, 1.0) * clamp(uClock.x * 2.2 - distance(aMark.xy, uClock.zw) / uClock.y * 1.4 - late * 0.3, 0.0, 1.0);
  // (Half known, or far from any room, it is paler; the body stays whole, or what is behind would shine through.)
  float known = drawn(aMark.xy, late);
  float beyond = step(1.5, abs(aMore.x)) * uGrey;
  vInk = vec3(aMore.y * known, mix(uDim, 1.0, here(floor(aMark.xy))), beyond);
  up = up * (2.0 - up);
  float size = aMark.z * uGrow;
  vec2 cellAt = vec2(mod(aMark.w, ${COLS}.0), floor(aMark.w / ${COLS}.0));
  vec2 uv = vec2(aCorner.x * sign(aMore.x) * 0.5 + 0.5, 1.0 - aCorner.y);
  vUv = vec4((cellAt + mix(vec2(0.012), vec2(0.988), uv)) / vec2(${COLS}.0, ${ROWS}.0), aCorner.y, uMuch * smoothstep(0.0, 0.25, up) * smoothstep(0.0, 0.3, known));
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
in vec3 vInk;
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
  // (Where no room is: the outline only, finer and browner, the paper within.)
  t.r = mix(t.r, clamp((t.r - 0.1) * 1.05, 0.0, 1.0), vInk.z);
  k *= 1.0 - 0.27 * t.b * vInk.x * (1.0 - 0.72 * vInk.z);
  k = mix(k, vec3(0.47, 0.12, 0.08), t.a * 0.62 * vInk.x);
  if (uSky.x > 0.01) k *= 1.0 - 0.06 * uSky.x;
  if (uSky.y > 0.01) {
    // White on roofs, and along the upper edge of all that stands.
    vec2 up = vec2(0.0, -1.0 / ${ROWS}.0);
    float top = max(t.g - texture(uAtlas, vUv.xy + up * 0.07, 0.5).g, 0.7 * (t.g - texture(uAtlas, vUv.xy + up * 0.16, 1.0).g));
    float n = texture(uNoise, vP.xy * 0.4 + vUv.xy * 9.0).a;
    float on = max(smoothstep(0.1, 0.55, t.a), smoothstep(0.25, 0.65, top * (0.35 + 1.3 * n) + 0.9 * (n - 0.5) + 0.34 * vUv.z * vUv.z));
    k = mix(k, WHITE, 0.92 * uSky.y * on);
  }
  float haze = veil(gl_FragCoord.xy);
  k = veiled(k, haze);
  k = mix(k, black(mix(vec3(0.13, 0.075, 0.05), vec3(0.27, 0.165, 0.1), vInk.z)), clamp(t.r * (0.93 + far * 0.9) * (1.0 + 0.2 * uCandle.z), 0.0, 0.97) * vInk.x * (1.0 - 0.2 * haze));
  k *= vInk.y;
  k = mix(k, vec3(dot(k, vec3(0.3, 0.6, 0.1))) * vec3(0.86, 0.95, 1.1), uAir.x);
  k = warm(k, veiled(lamp(gl_FragCoord.xy), haze));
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
in vec3 vInk;
in vec3 vP;
out vec4 o;
void main() {
  float a = texture(uAtlas, vUv.xy, 2.4).g * vUv.w * vInk.x * mix(0.42, 0.1, vUv.z);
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
uniform float uText;                        // 0: a drawing; 1: letters; 2: letters in a frame, with lines in their own colours; from 3: a drawing in the ink TONE says
${PAPER_GLSL}
in vec2 vUv;
out vec4 o;
void main() {
  vec4 t = texture(uTex, vUv);
  bool letters = uText > 0.5 && uText < 2.5;
  float ink = letters ? t.a : t.r;
  if (uText > 1.5 && letters) {
    vec2 e = min(vUv, 1.0 - vUv) * vec2(1.75, 1.0), w = fwidth(vUv) * vec2(1.75, 1.0);
    float d = min(e.x, e.y), l = max(w.x, w.y);
    ink = max(ink, max(1.0 - smoothstep(0.004, 0.004 + l, abs(d - 0.008)), 0.8 * (1.0 - smoothstep(0.0015, 0.0015 + l, abs(d - 0.024)))));
  }
  float a = max(ink, t.a) * 0.82 * uAir.y * clamp(uAir.w * 1.5 - 0.6, 0.0, 1.0);
  vec3 k = mix(vec3(0.47, 0.085, 0.055), vec3(0.13, 0.075, 0.05), letters || uText > 2.5 ? 1.0 : clamp(ink * 1.2, 0.0, 1.0));
  if (uText > 3.5) k = uText < 4.5 ? vec3(0.47, 0.085, 0.055) : uText < 5.5 ? vec3(0.09, 0.24, 0.34) : uText < 6.5 ? vec3(0.15, 0.27, 0.08) : vec3(0.34, 0.12, 0.47);
  else if (uText > 1.5 && letters && t.a > 0.02) k = mix(k, t.rgb / t.a, step(0.12, distance(t.rgb / t.a, vec3(1.0))));
  o = vec4(warm(k, lamp(gl_FragCoord.xy)) * a, a);
}`);
    // The signs: turned to the eye, never smaller than one can read.
    this.sign = new Program(gl, 'parchment signs', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;       // -1..1, 0..1
layout(location = 1) in vec4 aSign;         // x, y, drawing, from which scale
layout(location = 2) in vec2 aMore;         // colour, on cave ink
uniform mat4 uView;
uniform vec4 uSee;                          // CSS px a room at a distance of 1, half the picture in CSS px, CSS px a room in its middle
uniform vec4 uTurn;                         // to the right as the eye sees it; 1: x and y are CSS px of the picture; how much is seen
uniform vec2 uOwn;                          // the room one stands in: its signs stand round the seal
uniform vec2 uOver;                         // the room under the mouse
uniform float uDim;                         // how light the sheet is
${SHEET_GLSL}
${UNSEEN_GLSL}
${HERE_GLSL}
out vec3 vUv;
flat out float vLit;
flat out vec2 vMore;
void main() {
  // Their place in the room is as the eye sees it, however the sheet is turned.
  vec2 home = floor(aSign.xy) + 0.5, off = aSign.xy - home;
  vec2 q = uTurn.z > 0.5 ? aSign.xy : home + off.x * uTurn.xy + off.y * vec2(-uTurn.y, uTurn.x);
  vec4 at = uTurn.z > 0.5 ? vec4(q.x / uSee.y - 1.0, 1.0 - q.y / uSee.z, 0.0, 1.0) : uView * vec4(q, sheetAt(q) + 0.03, 1.0);
  float scale = uTurn.z > 0.5 ? uSee.w : uSee.x / at.w;
  float over = all(equal(floor(aSign.xy), uOver)) ? 1.0 : 0.0;
  float from = mix(aSign.w, min(aSign.w, 20.0), over);
  // (One scale for the whole picture: what is told of a room below is told of one above.)
  float seen = smoothstep(from * 0.985, from, uSee.w) * (uTurn.z > 0.5 ? 1.0 : drawn(aSign.xy, 0.5) * (floor(aSign.xy) == uOwn ? 0.0 : 1.0)) * uTurn.w;
  // (The ways up and down are smaller: they stand in most rooms of a tower, and say one thing.)
  float px = (aSign.z >= ${WAYS_AT}.0 ? clamp(scale * 0.31, 11.0, 34.0) : aSign.z == ${SIGN_AT.claws}.0 ? clamp(scale * 0.36, 11.0, 38.0) : clamp(scale * 0.4, 17.0, 38.0)) * (1.0 + 0.18 * over);
  vUv = vec3((vec2(mod(aSign.z, ${COLS}.0), floor(aSign.z / ${COLS}.0)) + mix(vec2(0.012), vec2(0.988), vec2(aCorner.x * 0.5 + 0.5, 1.0 - aCorner.y))) / vec2(${COLS}.0, ${ROWS}.0), seen);
  vMore = aMore;
  vLit = uTurn.z > 0.5 ? 1.0 : mix(uDim, 1.0, max(aMore.y, here(floor(aSign.xy))));
  at.xy += vec2(aCorner.x * 0.5, aCorner.y - 0.5) * px / uSee.yz * at.w;
  gl_Position = seen > 0.0 ? at : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
${PAPER_GLSL}
in vec3 vUv;
flat in vec2 vMore;
flat in float vLit;
out vec4 o;
const vec3 LIGHTINK[5] = vec3[5](vec3(0.13, 0.075, 0.05), vec3(0.56, 0.07, 0.04), vec3(0.09, 0.24, 0.34), vec3(0.15, 0.27, 0.08), vec3(0.34, 0.12, 0.47));
const vec3 DARKINK[5] = vec3[5](vec3(0.93, 0.79, 0.57), vec3(0.98, 0.45, 0.28), vec3(0.55, 0.77, 0.87), vec3(0.68, 0.82, 0.45), vec3(0.79, 0.62, 0.97));
void main() {
  vec4 t = texture(uAtlas, vUv.xy, -0.4);
  int i = int(vMore.x + 0.5);
  vec3 k = mix(vMore.y > 0.5 ? vec3(0.1, 0.07, 0.055) : veiled(vec3(0.83, 0.66, 0.45), veil(gl_FragCoord.xy)), vMore.y > 0.5 ? DARKINK[i] : LIGHTINK[i] * (1.0 - 0.2 * uCandle.z), smoothstep(0.15, 0.75, t.r));
  k = mix(k, vec3(0.045, 0.028, 0.02), t.b * (1.0 - t.r)); // the dark of a way down
  float a = max(t.g * 0.94, t.r) * vUv.z * clamp(uAir.w * 1.5 - 0.6, 0.0, 1.0);
  float l = max(lamp(gl_FragCoord.xy), 0.62);
  o = vec4(warm(k, l, 1.0 - vMore.y) * a * vLit, a);
}`);
    this.sheets = [32, 16, 8, 4].map((n) => {
      const s = sheet(n);
      return new Mesh(gl, [[0, 2]], s.data, s.index, [[1, 2]]);
    });
    this.quads = [0, 1].map(() => ({ mesh: new Mesh(gl, [[0, 2]], new Float32Array([-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1]), null, [[1, 4], [2, 2]]), count: 0, gathered: '' }));
    this.signs = new Mesh(gl, [[0, 2]], new Float32Array([-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1]), null, [[1, 4], [2, 2]]);
    this.minePart = new Mesh(gl, [[0, 2]], new Float32Array([-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1]), null, [[1, 4], [2, 2]]);
    this.doorPart = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4]]);
    this.door = new Program(gl, 'parchment doors', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aDoor;         // the middle of its wall, 1: the wall goes north, 1: hidden
uniform mat4 uView;
uniform float uDim, uMuch;
${SHEET_GLSL}
${UNSEEN_GLSL}
${HERE_GLSL}
out vec2 vAt;
flat out vec2 vHow;
void main() {
  vAt = aCorner * vec2(0.34, 0.12);
  vec2 p = aDoor.xy + (aDoor.z > 0.5 ? vAt.yx : vAt), room = floor(aDoor.xy - (aDoor.z > 0.5 ? vec2(0.5, 0.0) : vec2(0.0, 0.5)));
  vHow = vec2(aDoor.w, uMuch * drawn(aDoor.xy, 0.5) * mix(uDim, 1.0, max(here(room), here(room + (aDoor.z > 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0))))));
  gl_Position = uView * vec4(p, sheetAt(p) + 0.03, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
${PAPER_GLSL}
in vec2 vAt;
flat in vec2 vHow;
out vec4 o;
void main() {
  float u = 0.7 * length(vec2(length(dFdx(vAt)), length(dFdy(vAt))));
  float body, line;
  if (vHow.x < 0.5) {
    vec2 b = abs(vAt) - vec2(0.17, 0.075);
    float x = max(b.x, b.y);
    float w = max(0.018, u * 0.4);
    body = 1.0 - smoothstep(-0.5 * u, 0.5 * u, x);
    line = 1.0 - smoothstep(w - 0.4 * u, w + 0.4 * u, abs(x));
  } else {
    float x = max(abs(vAt.x) - 0.3, abs(vAt.y) - 0.05);
    body = 0.0;
    line = (1.0 - smoothstep(0.03, 0.03 + u, abs(vAt.y))) * step(abs(vAt.x), 0.3) * step(0.38, fract(vAt.x * 9.0 + 0.2));
  }
  float a = max(body, line) * vHow.y * clamp(uAir.w * 1.5 - 0.6, 0.0, 1.0);
  // (Paper in it, as those on the sheet have.)
  vec3 k = mix(vec3(0.7, 0.42, 0.29), vec3(0.5, 0.12, 0.08), line);
  o = vec4(warm(k, lamp(gl_FragCoord.xy)) * a, a);
}`);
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
    this.leave();
    this.signed = null;
    this.mine = null;
    this.doors = 0;
  }
  /** Whether most of a name lies on cave ink, or on a sheet gone dark round the house one is in. (`was`: it keeps what it has at the border.) */
  private darkAt(x: number, y: number, dx = 2, dy = 0, floor = 0, was = false): boolean {
    const o = this.world!;
    const { rock, room } = this.floors.get(floor) ?? this.floors.get(0)!;
    const N = 9;
    let n = 0;
    // (From afar the caves are hatched paper: dark ink reads there.)
    const caves = this.afar > (was ? 5.2 : 5.8);
    for (let i = 0; i < N; i++) {
      const t = (i / (N - 1)) * 2 - 1;
      const [cx, cy] = [Math.floor(x + dx * t) - o.x0, Math.floor(y + dy * t) - o.y0];
      // (Beside the sheet is the table.)
      if (cx < 0 || cy < 0 || cx >= o.w || cy >= o.h) {
        n++;
        continue;
      }
      const c = cy * o.w + cx;
      // (The ink runs out a room past the rock.)
      if ((caves && (rock[c] || rock[c - 1] || rock[c + 1] || rock[c - o.w] || rock[c + o.w])) || (this.outside < 0.6 && !this.here?.rooms.has(room[c]!))) n++;
    }
    return n > N * (was ? 0.34 : 0.5);
  }
  /** The house one stands in: from room to room through what is open between them. */
  private enter(o: World, floor: Floor, layer: number, x: number, y: number): void {
    const cellOf = (r: number): number => (o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0;
    const at = floor.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0] ?? -1;
    if (at < 0 || o.inside[at] === 0 || this.here?.rooms.has(at)) return;
    const rooms = new Set([at]);
    const box = [o.w, o.h, 0, 0] as [number, number, number, number];
    const steps = [o.w, -o.w, 1, -1];
    for (const r of rooms) {
      const c = cellOf(r);
      const [i, j] = [c % o.w, Math.floor(c / o.w)];
      [box[0], box[1], box[2], box[3]] = [Math.min(box[0], i), Math.min(box[1], j), Math.max(box[2], i), Math.max(box[3], j)];
      for (let d = 0; d < 4 && rooms.size < 6000; d++) {
        const s = o.side[r * 4 + d]!;
        const to = (s & 7) !== SIDE.WALL && s & NEXT ? floor.room[c + steps[d]!]! : -1;
        if (to >= 0 && o.inside[to] !== 0) rooms.add(to);
      }
    }
    this.leave();
    const { gl } = this;
    const [w, h] = [box[2] - box[0] + 1, box[3] - box[1] + 1];
    const data = new Uint8Array(w * h * 4);
    for (const r of rooms) data[((o.map.y[r]! - o.y0 - box[1]) * w + o.map.x[r]! - o.x0 - box[0]) * 4] = 255;
    this.here = { layer, rooms, at: [o.x0 + box[0], o.y0 + box[1], w, h], tex: texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data, filter: gl.NEAREST }) };
  }
  private leave(): void {
    if (this.here) this.gl.deleteTexture(this.here.tex);
    this.here = null;
  }
  setWorld(o: World): void {
    this.world = o;
    this.empty();
    this.marks = [];
    for (const q of this.quads) q.gathered = '';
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
  private *make(o: World): Generator<boolean | undefined | void> {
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
    const over = yield* crossingsOf(o);
    yield;
    for (const z of [...o.map.layers.keys()].sort((p, q) => Math.abs(p) - Math.abs(q))) yield* this.floor(o, z, over);
    if (!this.floors.has(0)) yield* this.floor(o, 0, over);
    this.connections.make(o);
    yield;
    this.marks = yield* strew(o, this.floors.get(0)!.rock, over);
    const doors = doorsOf(o, this.marks[2]!.housed ?? new Set());
    this.doorPart.give(new Float32Array(doors));
    this.doors = doors.length / 4;
    this.spots = yield* empties(o, 22);
    const [rose, title] = this.spots;
    this.free = yield* wideEmpty(o, 24, LEGEND.h / LEGEND.w, rose && title ? [{ ...rose, w: Math.min(62, rose.r * 1.05), h: Math.min(62, rose.r * 1.05) }, { ...title, w: Math.min(70, title.r * 1.5), h: 14 }] : []);
    yield;
    yield;
    if (!this.title) {
      const [w, h] = [700, 130];
      const at = `x="${w / 2}" text-anchor="middle" fill="#fff"`;
      const p = this.h.drawing(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text ${at} y="59" font-family="Cinzel" font-weight="700" font-size="56" letter-spacing="8">${placeOf(o.map)?.name ?? 'Middle-earth'}</text><text ${at} y="106" font-family="Cormorant Garamond" font-weight="700" font-style="italic" font-size="32" letter-spacing="1.5">as far as it has been walked</text></svg>`, w, h);
      yield;
      const q = this.h.drawing(legendSvg(), LEGEND.w, LEGEND.h);
      yield;
      this.legend = texture(gl, { ...bytes, w: q.width, h: q.height, data: q.data, mips: true });
      yield;
      this.title = { tex: texture(gl, { ...bytes, w: p.width, h: p.height, data: p.data, mips: true }), w, h };
    }
  }
  /** A floor's plan, its inks and its signs. */
  private *floor(o: World, z: number, over: ReadonlyMap<number, number>): Generator<boolean | undefined | void> {
    const { gl } = this;
    const place = placeOf(o.map);
    const runs = (c: number): boolean => z === 0 && !!place?.stream?.(o, o.x0 + (c % o.w), o.y0 + Math.floor(c / o.w));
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
    const acts = new Uint8Array(size * 4);
    yield;
    const wash = new Uint8Array(size * 4);
    yield;
    const falls = perils(o);
    yield;
    const wade = yield* wadeOf(o, undefined, undefined, room);
    const marsh = yield* wadeOf(o, undefined, (c) => marshAt(o, room[c]!), room);
    yield;
    const trails = trailsOf(o);
    yield;
    /** Other ground (a bridge, a gate) with the same road on two of its sides. */
    const joins = (r: number): boolean => [0, 1, 2, 3].filter((d) => trails[r]! >> d & 1 && o.side[r * 4 + d]! & NEXT && map.terrain[map.outTo[map.outStart[r * DIR_COUNT + d]!]!] === T.ROAD).length > 1;
    const plan = (c: number): void => {
      let r = room[c]!;
      const k = r < 0 ? o.kind[c]! : map.terrain[r]!;
      const thin = Math.max(0, 1 - o.dist[c]! / 11);
      cells[c * 4] = k;
      // A drop or lava in the rock, and what goes over it (the Landscape's own words for them).
      const gulf = r >= 0 && falls[r]! >= GULF ? falls[r]! : 0;
      const deep = gulf & 3;
      const span = gulf && gulf & 12 ? OVER.stone | (gulf & 8 && !(gulf & 4) ? OVER.north : 0) : 0;
      const cross = span || (z === 0 && r >= 0 ? (over.get(r) ?? 0) : 0);
      // (The river goes on under what crosses it.)
      const wet = r < 0 ? runs(c) : !span && (cross > 0 || isWet(k) || (gulf > 0 && deep === PERIL.WATER));
      field[c * 4] = wet ? 255 : 0;
      field[c * 4 + 1] = rock[c] ? 255 : 0;
      field[c * 4 + 2] = r >= 0 && !wet ? 255 : 0;
      field[c * 4 + 3] = wade[c]!;
      cells[c * 4 + 2] = marsh[c]! > 127 ? IS_MARSH : 0;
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
      } else wash[c * 4 + 2] = o.inside[r] === 0 && (k === T.ROAD || (trails[r]! && joins(r))) ? 255 : 0;
      let [sides, way, open] = [0, 0, 0];
      for (let d = 0; d < 4; d++) {
        const s = o.side[r * 4 + d]!;
        const what = s & 7;
        acts[c * 4 + d] = actOf(o, r, d);
        sides |= (what === SIDE.WALL ? 1 : what === SIDE.DOOR ? 2 : what === SIDE.HIDDEN ? 3 : 0) << (d * 2);
        if (what !== SIDE.WALL && s & NEXT) {
          open |= 1 << d;
          const to = map.terrain[map.outTo[map.outStart[r * DIR_COUNT + d]!]!]!;
          if (to === T.ROAD || to === T.CITY || what === SIDE.DOOR) way |= 1 << d;
        } else if (what !== SIDE.WALL) way |= 1 << d;
      }
      // A road that goes on as other ground does not end in a pocket.
      if (k === T.ROAD && (way & (way - 1)) === 0) {
        const on = open & ~way;
        const over = way ? ((way & 5) << 1) | ((way & 10) >> 1) : 0;
        way |= over & on || (on & -on);
      }
      if (k !== T.ROAD) way = trails[r]!;
      cells[c * 4] = (room[c]! < 0 ? 16 : 0) | k | 128 | (cross ? 0 : (o.earth[r] ? BUILDING : o.inside[r]!) << 5);
      cells[c * 4 + 1] = sides;
      cells[c * 4 + 2] = way | ((gulf && deep === PERIL.DEPTH ? IS.drop : gulf && deep === PERIL.LAVA ? IS.lava : isFlet(map, o, r) ? IS.flet : 0) << 4) | (marsh[c]! > 127 ? IS_MARSH : 0);
      cells[c * 4 + 3] = open | (cross << 4);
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
    const e = put(acts, gl.NEAREST);
    yield;
    this.floors.set(z, { cells: a, acts: e, field: b, wash: put(wash, gl.LINEAR), room, rock, signs });
    yield;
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
    this.weather.step(light, f.dt, f.still && !f.hop);
    const { bow } = this.weather;
    const tone = toneOf(candle.much, light.cave), white = this.weather.white * (1 - light.cave);
    this.tone = [tone[0] * (1 + 0.1 * white), tone[1] * (1 + 0.22 * white), tone[2] * (1 + 0.42 * white)];
    this.inks(light.cave);
    this.outside = light.outside;
    const greyTo = f.grey ? 1 : 0;
    this.grey = greyNow(this.grey, f);
    if (light.outside < 0.995 && f.you) this.enter(o, floor, f.layer, f.you[0], f.you[1]);
    else if (light.outside >= 0.995) this.leave();
    const here = this.here?.layer === f.layer ? this.here : null;
    // The lantern stands by the player, more in the middle the further out.
    const ratio = f.w / cam.w;
    const lampAt: [number, number, number, number] = [
      (seen.x * 0.6 + cam.w * (0.2 + bow.x)) * ratio, f.h - (seen.y * 0.6 + cam.h * 0.2) * ratio,
      Math.max(cam.h, cam.w * 0.62) * 0.72 * bow.left * ratio, 0.38 + 0.03 * candle.much,
    ];
    const common = (p: Program): Program => (setFog(p.use(), f.fog), this.weather.set(p)).mat4('uView', cam.matrix).set('uGrid', ...gridOf(o)).set('uPaper', ...paper).set('uFold', ...this.folds, TASTE.fold, TASTE.relief)
      .set('uLamp', ...lampAt).set('uCandle', seen.x * ratio, f.h - seen.y * ratio, candle.much, candle.stir).set('uAir', 0.12 * light.snow + 0.07 * light.wet + 0.1 * light.foggy, 0.38 + 0.62 * light.outside, light.night, age).set('uDpr', ratio)
      .tex('uCorner', 0, this.corner).tex('uNoise', 1, this.noise).tex('uHere', 6, here?.tex ?? null).set('uHereAt', ...(here?.at ?? ([0, 0, 0, 0] as const)));

    const step = this.step;
    if (f.you) {
      const [x, y] = [o.map.x[f.scene.room!]!, o.map.y[f.scene.room!]!];
      if (x !== step.x || y !== step.y) this.step = { x, y, age: step.x < 1e8 ? 0 : step.age };
      else step.age += f.dt;
    }
    const wetness = f.still || light.live === 0 ? 0 : Math.max(0, 1 - this.step.age / DRIES);

    this.afar = cam.scale;
    // Another floor comes as its ink does, over the one before.
    const onto = this.onto;
    if (onto.now !== f.layer) this.onto = { was: onto.now, now: f.layer, much: f.still || age < 0.1 ? 1 : 0 };
    else onto.much = f.still ? 1 : Math.min(1, onto.much + f.dt / TURN);
    const come = this.onto.much * this.onto.much * (3 - 2 * this.onto.much);
    const before = come < 1 ? this.floors.get(this.onto.was) : undefined;

    const at: number[] = [];
    for (let y = o.y0 - TABLE; y < o.y0 + o.h + TABLE; y += CHUNK) for (let x = o.x0 - TABLE; x < o.x0 + o.w + TABLE; x += CHUNK) if (x < b.maxX && x + CHUNK > b.minX && y < b.maxY && y + CHUNK > b.minY) at.push(x, y);
    const sheet = this.sheets[cam.scale > 40 ? 0 : cam.scale > 16 ? 1 : cam.scale > 6 ? 2 : 3]!.give(new Float32Array(at));
    const ground = (floor: Floor, much: number): void => void common(this.ground).tex('uCells', 2, floor.cells).tex('uActs', 5, floor.acts).tex('uField', 3, floor.field).tex('uWash', 4, floor.wash).set('uSides', placeOf(o.map)?.hachures ? 1 : 0).set('uStep', this.step.x, this.step.y, wetness).set('uLines', f.grid ? Math.min(1, Math.max(0, (cam.scale - 8) / 6)) : 0).set('uMid', cam.scale).set('uAlpha', much);
    ground(before ?? floor, 1);
    sheet.draw();
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (before) {
      gl.disable(gl.DEPTH_TEST);
      ground(floor, come);
      sheet.draw();
      gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(false);
    this.lying(common, b, cam.scale);
    // The drawings, those at the back first; one scale dries as the next is drawn, in a moment: whoever
    // stops there has one of them whole. (A little to and fro does not change it.)
    const s = cam.scale;
    const l0 = this.level;
    if (l0 < 0 || s < SCALES[l0]! * 0.96 || s > SCALES[l0 + 1]! * 1.04) {
      this.level = s < SCALES[1] ? 0 : s < SCALES[2] ? 1 : 2;
      if (this.level !== l0) {
        this.was = l0;
        this.turned = l0 < 0 || f.still ? 1 : 0;
        this.quads.reverse();
      }
    }
    this.turned = f.still ? 1 : Math.min(1, this.turned + f.dt / TURN);
    const stands = f.layer === 0 ? come : before && this.onto.was === 0 ? 1 - come : 0;
    if (stands > 0) {
      const up = stood(cam.up);
      const span = Math.max(cam.w, cam.h) / s / 2;
      const on = (p: Program, much: number, level: number): Program => common(p).set('uGrow', grown(level, s)).set('uDim', 0.38 + 0.62 * light.outside).set('uMuch', much).set('uGrey', this.grey * Math.min(1, Math.max(0, (s - 7) / 7))).set('uRight', ...cam.right, 0).set('uUp', up[0]!, up[1]!, up[2]!, 0.55 + 0.45 * light.outside).set('uClock', age, span, cam.x, cam.y).tex('uAtlas', 5, this.atlas);
      const [now, old] = this.quads as [typeof this.quads[0], typeof this.quads[0]];
      this.gather(now, this.level, f, b);
      // (The old ones last until the new ones stand.)
      const [more, less] = [Math.min(1, this.turned * 1.6) * stands, Math.min(1, (1 - this.turned) * 1.6) * stands];
      if (this.turned < 1 && this.was >= 0) {
        this.gather(old, this.was, f, b);
        on(this.shade, less, this.was);
        old.mesh.draw(0, old.count);
        on(this.mark, less, this.was);
        old.mesh.draw(0, old.count);
      }
      on(this.shade, more, this.level);
      now.mesh.draw(0, now.count);
      gl.depthMask(true);
      on(this.mark, more, this.level);
      now.mesh.draw(0, now.count);
      if (this.level === 2 && this.doors) {
        gl.disable(gl.DEPTH_TEST);
        common(this.door).set('uDim', 0.38 + 0.62 * light.outside).set('uMuch', more * Math.min(1, Math.max(0, (s - 15) / 5)));
        this.doorPart.draw(0, this.doors);
        gl.enable(gl.DEPTH_TEST);
      }
    }
    this.own(f, floor);
    if (s > 11) {
      if (this.signed !== f.layer) {
        this.signed = f.layer;
        this.signs.give(floor.signs);
      }
      const over = f.over >= 0 && o.map.z[f.over] === f.layer ? [o.map.x[f.over]!, o.map.y[f.over]!] as const : ([1e6, 1e6] as const);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      const mine = this.mine;
      const l = Math.hypot(cam.right[0]!, cam.right[1]!) || 1;
      const sign = (own: number): Program => common(this.sign).set('uSee', s * cam.distance, cam.w / 2, cam.h / 2, s).set('uTurn', cam.right[0]! / l, cam.right[1]! / l, own, come).set('uOwn', ...(mine ? [o.map.x[mine.room]!, o.map.y[mine.room]!] as const : ([1e6, 1e6] as const)))
        .set('uDim', 0.38 + 0.62 * light.outside).set('uOver', ...over).tex('uAtlas', 5, this.atlas);
      sign(0);
      this.signs.draw(0, floor.signs.length / SIGN);
      if (mine?.at.length) {
        sign(1);
        this.minePart.draw(0, mine.at.length);
      }
      gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    f.cloth();
    this.connections.draw(f);
    f.ground();
    return come < 1 || age < 1.9 || this.turned < 1 || this.grey !== greyTo || wetness > 0 ? 0 : dusk.gliding ? 33 : Math.min(candle.wait, this.weather.wait(light.live));
  }
  /** The signs of the room one stands in, between the arrows round the seal: the lower corners first. */
  private own(f: Frame, floor: Floor): void {
    const o = this.world!;
    const { cam, icon: you } = f;
    const c = you ? (Math.floor(you[1]) - o.y0) * o.w + Math.floor(you[0]) - o.x0 : -1;
    const room = floor.room[c] ?? -1;
    if (!you || room < 0) return void (this.mine = null);
    if (this.mine?.room !== room || this.mine.layer !== f.layer) {
      const all: number[][] = [];
      const [x, y] = [o.map.x[room]!, o.map.y[room]!];
      for (let k = 0; k < floor.signs.length; k += SIGN) if (Math.floor(floor.signs[k]!) === x && Math.floor(floor.signs[k + 1]!) === y) all.unshift([...floor.signs.subarray(k, k + SIGN)]);
      this.mine = { room, layer: f.layer, signs: new Float32Array(all.flat()), at: [] };
    }
    const { mine } = this;
    mine.at = [];
    const p = cam.project(...you);
    if (!p) return;
    const s = tokenRoom(cam.scaleAt(p.d));
    const ways = [toward(cam, -1, -1), toward(cam, 1, -1), toward(cam, -1, 1), toward(cam, 1, 1)] as const;
    const px: number[] = [];
    for (let k = 0; k < mine.signs.length; k += SIGN) {
      const [, , cell, from] = mine.signs.subarray(k, k + 4) as unknown as [number, number, number, number];
      if (cam.scale < from) continue;
      const n = mine.at.length;
      const size = signPx(cell, cam.scale);
      const far = s * 0.64 + size * 0.52 + (n > 3 ? size * 1.1 : 0);
      const [u, v] = ways[n % 4]!;
      mine.at.push([p.x + u * far, p.y - s * 0.4 + v * far, size * 0.5, cell]);
      px.push(p.x + u * far, p.y - s * 0.4 + v * far, cell, from, mine.signs[k + 4]!, mine.signs[k + 5]!);
    }
    if (px.length) this.minePart.give(new Float32Array(px));
  }
  /** Where a gate is drawn in the last picture (CSS px). */
  private readonly gateAt: GateFigure = (g, cam, ground) => {
    const size = this.level < 0 ? 0 : GATE[this.level]! * grown(this.level, cam.scale);
    if (!size || this.onto.now !== 0) return null;
    const [y, up] = [gateFoot(g), stood(cam.up)];
    const z = ground(g.x, y);
    const [foot, top] = [cam.project(g.x, y, z), cam.project(g.x + up[0]! * size * 0.94, y + up[1]! * size * 0.94, z + up[2]! * size * 0.94)];
    const side = foot && 0.47 * size * cam.scaleAt(foot.d);
    return foot && top && side ? [foot.x - side, foot.x + side, top.y, foot.y] : null;
  };
  /** Where the signs are in the last picture (CSS px). */
  private *signsAt(cam: Camera, fog: { at(x: number, y: number): number } | null): Generator<SignAt> {
    const floor = this.floors.get(this.onto.now) ?? this.floors.get(0);
    const o = this.world;
    if (!floor || !o || cam.scale <= 11) return;
    const { mine } = this;
    if (mine) for (const [x, y, r, cell] of mine.at) yield [x, y, r, mine.room, flagOf(o.map, mine.room, cell)];
    const [mx, my] = mine ? [o.map.x[mine.room]!, o.map.y[mine.room]!] : [1e9, 0];
    const b = cam.bounds();
    const l = Math.hypot(cam.right[0]!, cam.right[1]!) || 1;
    const [ux, uy] = [cam.right[0]! / l, cam.right[1]! / l];
    const all = floor.signs;
    for (let k = 0; k < all.length; k += SIGN) {
      const [x, y] = [all[k]!, all[k + 1]!];
      if (cam.scale < all[k + 3]! || x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
      const [i, j] = [Math.floor(x), Math.floor(y)];
      if ((i === mx && j === my) || (fog && fog.at(i, j) < 0.5)) continue;
      const [u, v] = [x - i - 0.5, y - j - 0.5];
      const [px, py] = [i + 0.5 + u * ux - v * uy, j + 0.5 + u * uy + v * ux];
      const p = cam.project(px, py, this.height(px, py) + 0.03);
      // (All of a skull and a little round it: one dies there.)
      const skull = all[k + 2] === SIGN_AT.skull;
      const room = roomOn(o, i + 0.5, j + 0.5, this.floors.has(this.onto.now) ? this.onto.now : 0);
      if (p && room >= 0 && p.x > -20 && p.y > -20 && p.x < cam.w + 20 && p.y < cam.h + 20) yield [p.x, p.y, signPx(all[k + 2]!, cam.scaleAt(p.d)) * (skull ? 0.5 : 0.4) + (skull ? 3 : 0), room, flagOf(o.map, room, all[k + 2]!)];
    }
  }
  private lying(common: (p: Program) => Program, b: { minX: number; maxX: number; minY: number; maxY: number }, scale: number): void {
    const [one, two] = this.spots;
    const three = this.free;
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
    if (!three || !this.legend) return;
    const a = three.w;
    const c = (a * LEGEND.h) / LEGEND.w;
    if (!inside(three.x, three.y, a, c)) return;
    common(this.flat).set('uAt', three.x, three.y, a, c).set('uUvAt', 0, 0, 1, 1).set('uText', 2).tex('uTex', 5, this.legend);
    this.page.draw();
    // (Too small to be told apart: the words' lines are enough.)
    if (scale * a < 120) return;
    const p = common(this.flat).tex('uTex', 5, this.atlas);
    for (const s of legendSigns) {
      p.set('uAt', three.x + (s.x * 2 - 1) * a, three.y - (s.y * 2 - 1) * c, s.w * 2 * a, s.h * 2 * c).set('uUvAt', (s.cell % COLS) / COLS, Math.floor(s.cell / COLS) / ROWS, 1 / COLS, 1 / ROWS).set('uText', 3 + s.tone);
      this.page.draw();
    }
  }
  /** The marks that may be seen, from the back to the front. */
  private gather(q: { mesh: Mesh; count: number; gathered: string }, level: number, f: Frame, b: { minX: number; maxX: number; minY: number; maxY: number }): void {
    const m = this.marks[level];
    if (!m) return void (q.count = 0);
    const o = this.world!;
    const over = [8, 4, 2][level]!;
    const lo = (v: number, first: number): number => Math.max(0, Math.floor((v - over - first) / TILE));
    const hi = (v: number, first: number, n: number): number => Math.min(n - 1, Math.floor((v + over - first) / TILE));
    const [i0, i1, j0, j1] = [lo(b.minX, o.x0), hi(b.maxX, o.x0, m.tilesW), lo(b.minY, o.y0), hi(b.maxY, o.y0, m.tilesH)];
    const turn = Math.round(f.cam.yaw / 0.035);
    const key = `${level} ${i0} ${i1} ${j0} ${j1} ${turn}`;
    if (key === q.gathered) return;
    q.gathered = key;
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
    const count = (q.count = n / MARK);
    const order = new Float64Array(count);
    for (let k = 0; k < count; k++) order[k] = Math.round((4000 - all[k * MARK]! * ax - all[k * MARK + 1]! * ay) * 64) * 1048576 + k;
    order.sort();
    const out = new Float32Array(n);
    for (let k = 0; k < count; k++) {
      const from = (order[k]! % 1048576) * MARK;
      for (let e = 0; e < MARK; e++) out[k * MARK + e] = all[from + e]!;
    }
    q.mesh.give(out);
  }
  dispose(): void {
    const { gl } = this;
    this.work = null;
    for (const p of [this.ground, this.mark, this.shade, this.flat, this.sign, this.door]) p.dispose();
    this.connections.dispose();
    for (const m of [...this.sheets, ...this.quads.map((q) => q.mesh), this.page, this.signs, this.minePart, this.doorPart]) m.dispose();
    this.empty();
    for (const t of [this.noise, this.atlas, this.title?.tex, this.legend]) if (t) gl.deleteTexture(t);
  }
}

/** The doors round those rooms: x, y (the middle of the wall), 1 when the wall goes north, 1 when hidden. */
export function doorsOf(o: World, rooms: ReadonlySet<number>): number[] {
  const out: number[] = [];
  const had = new Set<string>();
  for (const r of rooms) for (let d = 0; d < 4; d++) {
    const s = o.side[r * 4 + d]! & 7;
    if (s !== SIDE.DOOR && s !== SIDE.HIDDEN) continue;
    const at = [o.map.x[r]! + [0.5, 0.5, 1, 0][d]!, o.map.y[r]! + [1, 0, 0.5, 0.5][d]!, d > 1 ? 1 : 0, s === SIDE.HIDDEN ? 1 : 0];
    const key = at.join();
    if (!had.has(key)) out.push(...at);
    had.add(key);
  }
  return out;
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
