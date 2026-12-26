// What the flat map says more clearly than its tiles do: a hidden door is
// violet, and where the ground is dark (Shimrod's caves) its doors, its walls
// and its ways up and down have a pale mark, as large as they are. Then the
// room whose box is open lit, in a frame, and from afar a ring round the player
// and a dot for each of the group. And the lines' dark rim over snow and sand.
//
// How dark the ground is the card reads from the tiles themselves, so it holds
// for every tileset and season; nothing is worked out for a picture.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, type MapData, TERRAIN_ROAD } from '../../../src/map/model';
import { roadIndex } from '../../../src/map/render/rooms';
import { L128 } from '../../../src/map/render/textures';
import type { View } from '../../../src/map/view';
import { type GL, type Shader, programSteps } from './field';
import { type Grid, gridOf, whole } from './light-grid';

export const VIOLET: readonly [number, number, number] = [0.78, 0.55, 1];
const PALE: readonly [number, number, number] = [0.93, 0.86, 0.72];

export const KIND = { BAR: 0, ARROW: 1, RING: 2, DOT: 3, FRAME: 4, WAY: 5 } as const;
/** Numbers a mark: its room (x, y, z); where in it; kind; how it is turned; colour and strength; from how many CSS px a room; 1: only on a dark floor, 2: only where it is all but black. */
export const EACH = 13;

const D = [[0.5, 1], [0.5, 0], [1, 0.5], [0, 0.5]] as const;
/** Indoors, tunnel, cavern: the tiles whose doors and stairs are lost in the dark. Out of doors the tiles are left as MMapper's users know them. */
const ROOFED: ReadonlySet<number> = new Set([1, 13, 14]);
/**
 * Has a door a name, from either side? 966 of the map's 2587 hidden doors have none: the shops'
 * of Tharbad and their like. They are violet too, but fainter: there is nothing to say to them.
 */
export function isNamed(map: MapData, slot: number): boolean {
  if (map.doorNames.get(slot)) return true;
  const back = (slot % DIR_COUNT) ^ 1;
  for (let k = map.outStart[slot]!; k < map.outStart[slot + 1]!; k++) if (map.doorNames.get(map.outTo[k]! * DIR_COUNT + back)) return true;
  return false;
}
/** The marks of a layer. */
export function marksOf(map: MapData, z: number): Float32Array {
  const out: number[] = [];
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== z) continue;
    const dim = ROOFED.has(map.terrain[r]!) ? 1 : 2;
    const put = (x: number, y: number, kind: number, turn: number, c: readonly number[], a: number, from: number, dark: number): void => void out.push(map.x[r]!, map.y[r]!, z, x, y, kind, turn, c[0]!, c[1]!, c[2]!, a, from, dark);
    for (let d = 0; d < 6; d++) {
      const slot = r * DIR_COUNT + d;
      const f = map.exitFlags[slot]!;
      const door = (f & EXIT_FLAG.DOOR) !== 0;
      const hidden = door && (map.doorFlags[slot]! & DOOR_FLAG.HIDDEN) !== 0;
      const much = hidden && !isNamed(map, slot) ? 0.6 : 1;
      if (d < 4) {
        const [x, y] = D[d]!;
        const side = d < 2 ? 0 : 1;
        if (hidden) put(x, y, KIND.BAR, side, VIOLET, much, 14, 0);
        else if (door) put(x, y, KIND.BAR, side, PALE, 0.85, 14, dim);
        // (Its walls: a hair within them, longer than a door.)
        if (!(f & EXIT_FLAG.EXIT)) put(x, y, KIND.BAR, side + 2, PALE, 0.36, 18, dim);
      } else if (f & EXIT_FLAG.EXIT) {
        const up = d === 4;
        const [x, y] = up ? [0.5, 0.8] : [0.5, 0.2];
        put(x, y, KIND.ARROW, up ? 1 : -1, hidden ? VIOLET : PALE, Math.max(much, 0.7), 14, hidden ? 0 : dim);
      }
    }
  }
  return new Float32Array(out);
}

/** Where a way through a side of the room stands (as MMapper has it: out by one half of the side, in by the other), and how it is turned. */
const OUT = [[0.75, 1, 0], [0.25, 0, 2], [1, 0.75, 1], [0, 0.25, 3]] as const;
const IN = [[0.25, 1, 2], [0.75, 0, 0], [1, 0.25, 3], [0, 0.75, 1]] as const;
/**
 * The ways of a layer's rooms to other layers, and those that only lead in from one: an arrow at
 * the room's side, whole, instead of the ends of a line whose middle is not seen. (By up and down
 * there are the stairs.)
 */
export function waysOf(map: MapData, z: number): Float32Array {
  const out: number[] = [];
  const put = (r: number, [x, y, turn]: readonly [number, number, number], slot: number): void => {
    const hidden = (map.exitFlags[slot]! & EXIT_FLAG.DOOR) !== 0 && (map.doorFlags[slot]! & DOOR_FLAG.HIDDEN) !== 0;
    out.push(map.x[r]!, map.y[r]!, z, x, y, KIND.WAY, turn, ...(hidden ? VIOLET : [1, 1, 1]), hidden && !isNamed(map, slot) ? 0.75 : 1, 8, 0);
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== z) continue;
    for (let d = 0; d < 4; d++) {
      const slot = r * DIR_COUNT + d;
      const to = map.outTo.subarray(map.outStart[slot]!, map.outStart[slot + 1]!);
      if (to.some((q) => map.z[q] !== z)) put(r, OUT[d]!, slot);
      for (let k = map.inStart[slot]!; k < map.inStart[slot + 1]!; k++) {
        const q = map.inFrom[k]!;
        const back = map.outTo.subarray(map.outStart[r * DIR_COUNT]!, map.outStart[(r + 1) * DIR_COUNT]!).includes(q);
        if (map.z[q] === z || back) continue;
        put(r, IN[d]!, slot);
        break;
      }
    }
  }
  return new Float32Array(out);
}

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform vec4 uView;
uniform highp sampler2D uGrid;  // which tile lies there, and one more; 0: none
uniform sampler2DArray uTiles;
uniform vec4 uBox;
// How light the tile of a square is, 0..1 as the eye has it; -1: there is none.
float light(vec2 at) {
  ivec2 c = ivec2(floor(at - uBox.xy));
  if (c.x < 0 || c.y < 0 || c.x >= int(uBox.z) || c.y >= int(uBox.w)) return -1.0;
  float t = floor(texelFetch(uGrid, c, 0).r * 255.0 + 0.5);
  if (t < 0.5) return -1.0;
  return dot(textureLod(uTiles, vec3(0.5, 0.5, t - 1.0), 12.0).rgb, vec3(0.3, 0.59, 0.11));
}
`;
const VS = `${HEAD}
layout(location = 0) in vec3 aRoom;
layout(location = 1) in vec2 aIn;
layout(location = 2) in vec2 aKind;
layout(location = 3) in vec4 aColor;
layout(location = 4) in vec2 aWhen;
uniform vec3 uPx; // the canvas, CSS px, and px a room
out vec2 vP;
flat out vec2 vKind;
flat out vec4 vColor;
void main() {
  float a = aColor.a * (aWhen.x > 0.0 ? smoothstep(aWhen.x, aWhen.x * 1.35, uPx.z) : 1.0);
  if (a > 0.0 && aWhen.y > 0.5) a *= aWhen.y < 1.5 ? 1.0 - smoothstep(0.285, 0.33, light(aRoom.xy + 0.5)) : 1.0 - smoothstep(0.15, 0.2, light(aRoom.xy + 0.5));
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (a < 0.02) return;
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  float reach = aKind.x < 0.5 ? (aKind.y > 1.5 ? uPx.z * 0.5 + 1.0 : uPx.z * 0.18 + 5.0) : aKind.x < 1.5 ? uPx.z * 0.11 + 6.0 : aKind.x < 3.5 ? uPx.z * 0.5 + 18.0 : aKind.x < 4.5 ? uPx.z * 0.5 + 4.0 : uPx.z * 0.3 + 8.0;
  vP = c * reach;
  vec4 p = vec4((aRoom.xy + aIn - uView.xy) * uView.zw, 0.0, 60.0 - 7.0 * aRoom.z);
  p.xy += vP * 2.0 / uPx.xy * p.w;
  gl_Position = p;
  vKind = aKind;
  vColor = vec4(aColor.rgb, a);
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec2 vKind;
flat in vec4 vColor;
uniform vec3 uPx;
out vec4 o;
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float tri(vec2 p, float h) { p.x = abs(p.x); return max(-p.y - h * 0.62, dot(p - vec2(0.0, h * 0.75), normalize(vec2(1.37, 1.0)))); }
void main() {
  float s = uPx.z, d, rim = 1.3, dark = 0.7;
  if (vKind.x < 0.5) {
    vec2 p = mod(vKind.y, 2.0) > 0.5 ? vP.yx : vP;
    bool wall = vKind.y > 1.5;
    vec2 h = wall ? vec2(s * 0.5, 0.45) : vec2(s * 0.16, clamp(s * 0.03, 1.0, 3.0));
    d = box(p, h, h.y);
    if (wall) { rim = 0.01; dark = 0.0; }
  } else if (vKind.x < 1.5) {
    d = tri(vec2(vP.x, vP.y * vKind.y), clamp(s * 0.1, 3.0, 9.0));
  } else if (vKind.x < 2.5) {
    d = abs(length(vP) - max(8.0, s * 0.72)) - 1.0;
  } else if (vKind.x < 3.5) {
    d = length(vP) - max(4.2, s * 0.3);
  } else if (vKind.x > 4.5) {
    vec2 p = vKind.y < 0.5 ? vP : vKind.y < 1.5 ? vec2(-vP.y, vP.x) : vKind.y < 2.5 ? -vP : vec2(vP.y, -vP.x);
    float h = clamp(s * 0.095, 2.2, 9.0), far = max(3.0, s * 0.17);
    d = min(tri(p - vec2(0.0, far * 0.75), h), box(p + vec2(0.0, far * 0.25), vec2(clamp(s * 0.022, 0.8, 2.2), far), 0.4));
  } else {
    // Lighter within, a white edge and a thin dark one round it.
    float e = box(vP, vec2(max(3.0, s * 0.5)), 1.0), line = 1.0 - smoothstep(0.7, 1.5, abs(e)), in2 = 1.0 - smoothstep(-0.5, 0.5, e);
    float out2 = (1.0 - smoothstep(2.3, 3.2, abs(e))) * 0.85, a = max(line, max(0.3 * in2, out2 * (1.0 - in2)));
    if (a < 0.004) discard;
    o = vec4(vec3(max(line, in2)), a * vColor.a);
    return;
  }
  float in1 = 1.0 - smoothstep(-0.5, 0.5, d);
  float out1 = (1.0 - smoothstep(rim - 0.5, rim + 0.7, d)) * dark * (1.0 - in1);
  float a = in1 + out1;
  if (a < 0.004) discard;
  o = vec4((vColor.rgb * in1 + vec3(0.02) * out1) / a, a * vColor.a);
}`;
const RIM_VS = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
uniform vec3 uPx;
uniform vec2 uOff; // CSS px
out vec2 vAt;
out float vA;
void main() {
  vec4 p = vec4((aPos.xy - uView.xy) * uView.zw, 0.0, 60.0 - 7.0 * aPos.z);
  p.xy += uOff * 2.0 / uPx.xy * p.w;
  gl_Position = p;
  vAt = aPos.xy;
  vA = aColor.a;
}`;
const RIM_FS = `${HEAD}
in vec2 vAt;
in float vA;
uniform vec3 uPx;
uniform vec4 uInk; // the rim's colour; 1: under white lines, 0: under dark ones
out vec4 o;
void main() {
  float l = light(vAt);
  if (l < 0.0) discard;
  float a = uInk.a > 0.5 ? smoothstep(0.36, 0.62, l) * 0.5 : (1.0 - smoothstep(0.16, 0.32, l)) * 0.5;
  // (Thin lines in a crowd are made thick by it: from afar they go without.)
  o = vec4(uInk.rgb, a * mix(vA * vA * vA, vA, smoothstep(20.0, 44.0, uPx.z)));
}`;

/** A plate under a name on light tiles, so that its white letters are read; on dark ones its own faint one is enough. */
const PLATE_VS = `${HEAD}
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec4 aColor;
layout(location = 2) in vec4 aBox; // device px, y up
uniform vec3 uPx;
uniform vec2 uOff; // device px of the canvas
flat out vec4 vColor;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float room = uPx.z * uOff.x / uPx.x;
  float l = max(light(aAt.xy + vec2(0.0, aBox.y + aBox.w) * 0.5 / room), max(light(aAt.xy + vec2(aBox.x * 0.8, aBox.y + aBox.w) * vec2(1.0, 0.5) / room), light(aAt.xy + vec2(aBox.z * 0.8, aBox.y + aBox.w) * vec2(1.0, 0.5) / room)));
  float a = aColor.a * smoothstep(0.36, 0.66, l);
  if (a < 0.01) return;
  vec4 p = vec4((aAt.xy - uView.xy) * uView.zw, 0.0, 60.0 - 7.0 * aAt.z);
  // (The letters' place is on a whole pixel: webgl.ts' FONT_VS.)
  vec2 at = floor((p.xy / p.w * 0.5 + 0.5) * uOff) + mix(aBox.xy, aBox.zw, vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)));
  gl_Position = vec4(at / uOff * 2.0 - 1.0, 0.0, 1.0);
  vColor = vec4(aColor.rgb, a * 0.72);
}`;
const PLATE_FS = /* glsl */ `#version 300 es
precision highp float;
flat in vec4 vColor;
out vec4 o;
void main() { o = vColor; }`;
const PLATE = [3, 4, 4] as const;

const LAYOUT = [3, 2, 2, 4, 2] as const;
interface Mesh {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  n: number;
}
interface Made {
  gl: GL;
  marks: Shader;
  rims: Shader;
  tex: WebGLTexture;
  still: Mesh;
  live: Mesh;
  ways: Mesh;
  plates: Mesh;
  plate: Shader;
}
/** One mark of this moment. */
export type Mark = readonly [x: number, y: number, z: number, inX: number, inY: number, kind: number, turn: number, r: number, g: number, b: number, a: number, from: number, dark: number];

export class Marks {
  private map: MapData | null = null;
  private grid: Grid | null = null;
  private floor = NaN;
  private made: Made | null = null;

  setMap(map: MapData | null): void {
    this.map = map;
    this.grid = map && gridOf(map);
    this.floor = NaN;
  }
  private make(gl: GL): Made {
    if (this.made) return this.made;
    const mesh = (layout: readonly number[] = LAYOUT): Mesh => {
      const each = layout.reduce((a, b) => a + b, 0);
      const m = { vao: gl.createVertexArray()!, vbo: gl.createBuffer()!, n: 0 };
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      let at = 0;
      layout.forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, each * 4, at * 4);
        gl.vertexAttribDivisor(i, 1);
        at += n;
      });
      gl.bindVertexArray(null);
      return m;
    };
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const names = ['uView', 'uGrid', 'uTiles', 'uBox', 'uPx'];
    return (this.made = { gl, marks: whole(programSteps(gl, VS, FS, names, true)), rims: whole(programSteps(gl, RIM_VS, RIM_FS, [...names, 'uOff', 'uInk'], true)), tex, still: mesh(), live: mesh(), ways: mesh(), plates: mesh(PLATE), plate: whole(programSteps(gl, PLATE_VS, PLATE_FS, [...names, 'uOff'], true)) });
  }
  /** The layer in view, on the card. */
  private lay(gl: GL, z: number): void {
    if (z === this.floor) return;
    const [m, g, made] = [this.map!, this.grid!, this.made!];
    this.floor = z;
    const tiles = new Uint8Array(g.w * g.h);
    for (let r = 0; r < m.roomCount; r++) {
      const [x, y] = [m.x[r]! - g.x, m.y[r]! - g.y];
      if (m.z[r] === z && x < g.w && y < g.h) tiles[y * g.w + x] = 1 + (m.terrain[r] === TERRAIN_ROAD ? L128.road(roadIndex(m, r)) : L128.terrain(m.terrain[r]!));
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, made.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, g.w, g.h, 0, gl.RED, gl.UNSIGNED_BYTE, tiles);
    this.put(gl, made.still, marksOf(m, z), gl.STATIC_DRAW);
    this.put(gl, made.ways, waysOf(m, z), gl.STATIC_DRAW);
  }
  private put(gl: GL, m: Mesh, data: Float32Array, how: number): void {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, how);
    m.n = data.length / EACH;
  }
  private use(gl: GL, p: Shader, view: View, kx: number, ky: number, w: number, h: number, tiles: WebGLTexture): void {
    const g = this.grid!;
    gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tiles);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.made!.tex);
    gl.uniform1i(p.u.uGrid!, 0);
    gl.uniform1i(p.u.uTiles!, 1);
    gl.uniform4f(p.u.uView!, view.x, view.y, kx, ky);
    gl.uniform4f(p.u.uBox!, g.x, g.y, g.w, g.h);
    gl.uniform3f(p.u.uPx!, w, h, (kx * w) / 2 / (60 - 7 * view.layer));
  }
  /** Whether the ways to other layers are shown (with the connections). */
  ways = true;
  /** What the map itself has, over its rooms and lines. */
  still(gl: GL, view: View, kx: number, ky: number, w: number, h: number, tiles: WebGLTexture): void {
    if (!this.map) return;
    const { marks, still, ways } = this.make(gl);
    this.lay(gl, view.layer);
    this.use(gl, marks, view, kx, ky, w, h, tiles);
    for (const m of [still, this.ways ? ways : null]) {
      if (!m?.n) continue;
      gl.bindVertexArray(m.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.n);
    }
    gl.bindVertexArray(null);
  }
  /** What is so just now. */
  live(gl: GL, view: View, w: number, h: number, tiles: WebGLTexture, list: readonly Mark[]): void {
    if (!this.map || !list.length) return;
    const { marks, live } = this.make(gl);
    this.lay(gl, view.layer);
    this.put(gl, live, new Float32Array(list.flat()), gl.DYNAMIC_DRAW);
    this.use(gl, marks, view, (5280 * view.zoom) / w, (5280 * view.zoom) / h, w, h, tiles);
    gl.bindVertexArray(live.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, live.n);
    gl.bindVertexArray(null);
  }
  /** Under the names' letters, where the tiles are light; `list` (names.ts `plates`): null, those of last time. */
  plates(gl: GL, view: View, w: number, h: number, dpr: number, tiles: WebGLTexture, list: Float32Array | null): void {
    if (!this.map) return;
    const { plates: m, plate: p } = this.make(gl);
    if (list) {
      this.put(gl, m, list, gl.DYNAMIC_DRAW);
      m.n = list.length / 11;
    }
    if (!m.n) return;
    this.lay(gl, view.layer);
    this.use(gl, p, view, (5280 * view.zoom) / w, (5280 * view.zoom) / h, w, h, tiles);
    gl.uniform2f(p.u.uOff!, w * dpr, h * dpr);
    gl.bindVertexArray(m.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.n);
    gl.bindVertexArray(null);
  }
  /** The rim of the lines that are drawn after this, where the ground is as light as they are (or as dark). */
  rims(gl: GL, view: View, kx: number, ky: number, w: number, h: number, tiles: WebGLTexture, lines: { vao: WebGLVertexArrayObject; count: number }, darkLines: boolean): void {
    if (!this.map || !lines.count) return;
    const { rims: p } = this.make(gl);
    this.lay(gl, view.layer);
    this.use(gl, p, view, kx, ky, w, h, tiles);
    gl.uniform4f(p.u.uInk!, ...(darkLines ? [0.95, 0.94, 0.9, 0] : [0.05, 0.07, 0.1, 1]) as [number, number, number, number]);
    gl.bindVertexArray(lines.vao);
    for (const [x, y] of [[0, 1], [0.87, -0.5], [-0.87, -0.5]] as const) {
      gl.uniform2f(p.u.uOff!, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, lines.count);
    }
    gl.bindVertexArray(null);
  }
  dispose(): void {
    if (!this.made) return;
    const { gl, marks, rims, tex, still, live, ways, plates, plate } = this.made;
    for (const p of [marks, rims, plate]) gl.deleteProgram(p.p);
    gl.deleteTexture(tex);
    for (const m of [still, live, ways, plates]) {
      gl.deleteVertexArray(m.vao);
      gl.deleteBuffer(m.vbo);
    }
    this.made = null;
  }
}
