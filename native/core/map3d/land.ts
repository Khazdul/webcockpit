// The landscape: the first, plain one. The ground in chunks, its heights made
// in the vertex shader; colour by the kind of ground.

import { type GL, Mesh, Program, texture } from './gl';
import { HEIGHT_GLSL, LIGHT_GLSL, setLight } from './light';
import { type Frame, type MakeStyle, type Style, type StyleHost, cornerTexture, gridOf, sheet } from './style';
import type { World } from './world';

const CHUNK = 16;

class Land implements Style {
  private readonly gl: GL;
  private readonly prog: Program;
  private readonly sheets: Mesh[];
  private corner: WebGLTexture | null = null;
  private cells: WebGLTexture | null = null;
  private world: World | null = null;

  constructor(h: StyleHost) {
    const gl = (this.gl = h.gl);
    this.prog = new Program(gl, 'land', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec2 aChunk;
uniform mat4 uView;
${HEIGHT_GLSL}
out vec3 vP;
void main() {
  vec2 p = aChunk + aAt * ${CHUNK}.0;
  vP = vec3(p, heightAt(p));
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2D uCells;
${HEIGHT_GLSL}
${LIGHT_GLSL}
in vec3 vP;
out vec4 o;
const vec3 KIND[15] = vec3[15](vec3(.2), vec3(.3,.2,.12), vec3(.42,.38,.32), vec3(.2,.27,.08), vec3(.05,.12,.04), vec3(.24,.21,.1), vec3(.33,.32,.33),
  vec3(.12,.25,.3), vec3(.05,.13,.25), vec3(.14,.27,.36), vec3(.02,.05,.12), vec3(.42,.33,.2), vec3(.14,.19,.07), vec3(.16,.11,.08), vec3(.12,.1,.13));
void main() {
  vec2 c = floor(vP.xy) - uGrid.xy;
  vec4 t = texelFetch(uCells, ivec2(clamp(c, vec2(0.0), uGrid.zw - 1.0)), 0);
  float e = 0.1;
  vec3 n = normalize(vec3(heightAt(vP.xy - vec2(e, 0.0)) - heightAt(vP.xy + vec2(e, 0.0)), heightAt(vP.xy - vec2(0.0, e)) - heightAt(vP.xy + vec2(0.0, e)), 2.0 * e));
  vec3 a = KIND[int(t.r * 255.0 + 0.5)];
  vec2 f = abs(fract(vP.xy) - 0.5);
  float room = t.b;
  a *= mix(1.0, 1.0 - 0.35 * smoothstep(0.46, 0.5, max(f.x, f.y)), room);
  vec3 k = lit(a, n, vP, 1.0, 1.0) * mix(1.0, uOutside, 1.0 - t.a);
  o = vec4(shown(misty(k, vP, smoothstep(1.0, 14.0, t.g * 255.0 / 8.0))), 1.0);
}`);
    this.sheets = [64, 32, 16].map((n) => {
      const s = sheet(n);
      return new Mesh(gl, [[0, 2]], s.data, s.index, [[1, 2]]);
    });
  }
  prepare(): boolean {
    return true;
  }
  setWorld(o: World): void {
    const { gl } = this;
    this.world = o;
    for (const t of [this.corner, this.cells]) if (t) gl.deleteTexture(t);
    this.corner = cornerTexture(gl, o);
    const data = new Uint8Array(o.w * o.h * 4);
    for (let c = 0; c < o.w * o.h; c++) {
      const r = o.room[c]!;
      data[c * 4] = o.kind[c]!;
      data[c * 4 + 1] = Math.min(255, o.dist[c]! * 8);
      data[c * 4 + 2] = r >= 0 ? 255 : 0;
      data[c * 4 + 3] = r >= 0 && o.inside[r] ? 255 : 0;
    }
    this.cells = texture(gl, { w: o.w, h: o.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data, filter: gl.NEAREST });
  }
  draw(f: Frame): number {
    const o = this.world!;
    const b = f.cam.bounds();
    const fine = f.cam.scale * f.cam.dpr;
    const m = this.sheets[fine > 40 ? 0 : fine > 14 ? 1 : 2]!;
    const at: number[] = [];
    for (let y = o.y0; y < o.y0 + o.h; y += CHUNK) for (let x = o.x0; x < o.x0 + o.w; x += CHUNK) if (x < b.maxX && x + CHUNK > b.minX && y < b.maxY && y + CHUNK > b.minY) at.push(x, y);
    this.prog.use().mat4('uView', f.cam.matrix).set('uGrid', ...gridOf(o)).tex('uCorner', 0, this.corner).tex('uCells', 1, this.cells);
    setLight(this.prog, f.light, f.cam.eye, f.you, f.cam.distance);
    m.give(new Float32Array(at)).draw();
    f.ground();
    return Infinity;
  }
  dispose(): void {
    const { gl } = this;
    this.prog.dispose();
    for (const m of this.sheets) m.dispose();
    for (const t of [this.corner, this.cells]) if (t) gl.deleteTexture(t);
  }
}
export const land: MakeStyle = (h) => new Land(h);
