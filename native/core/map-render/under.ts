// Under a roof on the flat map: when the character has come into a cave or a
// house, the rooms under the sky fall into shadow, from the character outwards,
// and those within stay lit; in a cave only as far as a lamp reaches. One
// triangle over the layer in view, and nothing at all out of doors.

import type { MapData } from '../../../src/map/model';
import type { View } from '../../../src/map/view';
import type { PlaceKind } from '../place';
import { type GL, type Shader, programSteps } from './field';
import { type Grid, gridOf, whole } from './light-grid';

/** Terrains with a roof: indoors, tunnel, cavern (src/map/model.ts). */
const ROOFED: ReadonlySet<number> = new Set([1, 13, 14]);

const VS = /* glsl */ `#version 300 es
uniform vec4 uView;
uniform float uW;
out vec2 vAt;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vAt = p * uW / uView.zw + uView.xy;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
// uGrid: 0 no room, 128 one with a roof, 255 one under the sky.
const FS = /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2D uGrid;
uniform vec4 uBox;   // the grid's first square and its size
uniform vec4 uHow;   // how far the shadow has come (0..1), the cave's part (0..1), the lamp, 0
uniform vec2 uYou;
in vec2 vAt;
out vec4 oColor;
void main() {
  ivec2 c = ivec2(floor(vAt - uBox.xy));
  bool on = c.x >= 0 && c.y >= 0 && c.x < int(uBox.z) && c.y < int(uBox.w);
  // (Between the rooms there are only their lines: they go into shadow too.)
  float v = on ? texelFetch(uGrid, c, 0).r : 1.0;
  float d = length(vAt - uYou);
  // It goes outwards from where one stands: twenty rooms in its time.
  float come = smoothstep(0.0, 1.0, clamp(uHow.x * 1.9 - d * 0.045, 0.0, 1.0)) * step(0.001, uHow.x);
  if (v < 0.25 || v > 0.75) { oColor = vec4(0.008, 0.011, 0.020, come * mix(0.60, 0.80, uHow.y)); oColor.rgb *= oColor.a; return; }
  float near = exp(-d * d / 9.0), far = smoothstep(2.0, 11.0, d);
  float dark = uHow.y * come * mix(0.30, 0.62, far) * (1.0 - near) + uHow.y * come * (1.0 - uHow.z) * 0.25;
  float glow = uHow.z * come * near * 0.13 * mix(0.6, 1.0, uHow.y);
  float a = dark + glow * (1.0 - dark);
  oColor = vec4(vec3(1.0, 0.58, 0.24) * glow * (1.0 - dark) + vec3(0.006, 0.007, 0.010) * dark, a);
}`;

export class Under {
  private how = 0;
  private cave = 0;
  private lamp = 1;
  private to: { how: number; cave: number; lamp: number } = { how: 0, cave: 0, lamp: 1 };
  private last = 0;
  private made: { p: Shader; vao: WebGLVertexArrayObject; tex: WebGLTexture; gl: GL } | null = null;
  private map: MapData | null = null;
  private grid: Grid | null = null;
  private floor = NaN;

  /** Another place (settled: core/place-settle.ts); null: the weather is off. `lamp`: one burns. */
  set(kind: PlaceKind | null, lamp: number, now: number): void {
    const cave = kind === 'cave' ? 1 : 0;
    const how = cave || kind === 'building' ? 1 : 0;
    this.to = { how, cave: how ? cave : this.to.cave, lamp: how ? lamp : this.to.lamp };
    if (this.how <= 0) [this.cave, this.lamp] = [this.to.cave, this.to.lamp];
    this.last = now;
  }
  setMap(map: MapData | null): void {
    this.map = map;
    this.grid = map && gridOf(map);
    this.floor = NaN;
  }
  get on(): boolean {
    return this.how > 0 || this.to.how > 0;
  }
  /** True: it is still on its way, another picture please. */
  draw(gl: GL, view: View, kx: number, ky: number, you: readonly [number, number] | null, now: number): boolean {
    if (!this.on || !this.map || !this.grid) return false;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const { to } = this;
    const step = (v: number, t: number, s: number): number => (v < t ? Math.min(t, v + dt / s) : Math.max(t, v - dt / s));
    [this.how, this.cave, this.lamp] = [step(this.how, to.how, to.how ? 2.4 : 1.4), step(this.cave, to.cave, 1.2), step(this.lamp, to.lamp, 0.8)];
    if (this.how <= 0) return false;
    this.make(gl);
    const { p, vao, tex } = this.made!;
    const { grid } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (view.layer !== this.floor) this.fill(gl, view.layer);
    gl.useProgram(p.p);
    gl.uniform4f(p.u.uView!, view.x, view.y, kx, ky);
    gl.uniform1f(p.u.uW!, 60 - 7 * view.layer);
    gl.uniform1i(p.u.uGrid!, 0);
    gl.uniform4f(p.u.uBox!, grid.x, grid.y, grid.w, grid.h);
    gl.uniform4f(p.u.uHow!, this.how, this.cave, this.lamp, 0);
    gl.uniform2f(p.u.uYou!, ...(you ?? ([view.x, view.y] as const)));
    gl.bindVertexArray(vao);
    // (What is drawn is moved towards the shadow and keeps its alpha: a clear pane's empty space stays clear, as in webgl.ts `fade`.)
    gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return this.how !== to.how || this.cave !== to.cave || this.lamp !== to.lamp;
  }
  private make(gl: GL): void {
    if (this.made) return;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    this.made = { p: whole(programSteps(gl, VS, FS, ['uView', 'uW', 'uGrid', 'uBox', 'uHow', 'uYou'])), vao: gl.createVertexArray()!, tex, gl };
    this.floor = NaN;
  }
  private fill(gl: GL, z: number): void {
    const [g, m] = [this.grid!, this.map!];
    const out = new Uint8Array(g.w * g.h);
    for (let r = 0; r < m.roomCount; r++) {
      const [x, y] = [m.x[r]! - g.x, m.y[r]! - g.y];
      if (m.z[r] === z && x < g.w && y < g.h) out[y * g.w + x] = ROOFED.has(m.terrain[r]!) ? 128 : 255;
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, g.w, g.h, 0, gl.RED, gl.UNSIGNED_BYTE, out);
    this.floor = z;
  }
  dispose(): void {
    if (!this.made) return;
    const { p, vao, tex, gl } = this.made;
    gl.deleteProgram(p.p);
    gl.deleteVertexArray(vao);
    gl.deleteTexture(tex);
    this.made = null;
  }
}
