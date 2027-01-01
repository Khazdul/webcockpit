// The map's layers (core/map-layers.ts) over the ground of any style in 3D:
// a cloth that follows the style's heights, with the squares and patches of
// the flat map on it (map-render/field.ts). A hill hides what is behind it;
// a house or a wood on it lets it shine through. Drawn by styled.ts when the
// ground's depth is there: a style knows nothing of it.

import type { RoomLayers } from '../../../src/map/render/renderer';
import { LitField, nearness, softLevel } from '../map-render/field';
import { gridOf as squares } from '../map-render/light-grid';
import type { FogNow } from '../fog/fog';
import { FOG_UNIT, UNSEEN_GLSL, setFog } from '../fog/unseen';
import type { Camera } from './camera';
import { type GL, Mesh, Program } from './gl';
import { HEIGHT_GLSL } from './light';
import { cornerTexture, gridOf, sheet } from './style';
import type { World } from './world';

const CHUNK = 16;
/** Behind something: so much of it is seen. */
const THROUGH = 0.4;

const VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec2 aChunk;
uniform mat4 uView;
uniform float uUp;
uniform vec4 uOver; // the eye, and so many rooms of what stands on the ground it covers
uniform float uOwn; // 1: the style's own heights, a number a corner
${HEIGHT_GLSL}
out vec2 vAt;
float own(vec2 p) {
  vec2 u = clamp(p - uGrid.xy, vec2(0.0), uGrid.zw);
  if (uOwn > 1.5) { // in steps, a number a cell: over the highest that touches
    vec2 a = u - 0.02, b = u + 0.02;
    return max(max(cornerAt(ivec2(floor(a))), cornerAt(ivec2(floor(b)))), max(cornerAt(ivec2(floor(vec2(a.x, b.y)))), cornerAt(ivec2(floor(vec2(b.x, a.y))))));
  }
  ivec2 c = ivec2(floor(u));
  vec2 f = u - vec2(c);
  return mix(mix(cornerAt(c), cornerAt(c + ivec2(1, 0)), f.x), mix(cornerAt(c + ivec2(0, 1)), cornerAt(c + ivec2(1)), f.x), f.y);
}
void main() {
  vAt = aChunk + aAt * ${CHUNK}.0;
  gl_Position = uView * vec4(vAt, (uOwn > 0.5 ? own(vAt) : heightAt(vAt)) + uUp, 1.0);
  // (A little nearer than the ground, whose triangles are others.)
  gl_Position.z -= 0.0008 * gl_Position.w;
  if (uOver.w > 0.0) {
    vec3 at = vec3(vAt, (uOwn > 0.5 ? own(vAt) : heightAt(vAt)) + uUp);
    vec4 q = uView * vec4(at + normalize(uOver.xyz - at) * min(uOver.w, length(uOver.xyz - at) * 0.6), 1.0);
    gl_Position.z = q.z / q.w * gl_Position.w;
  }
}`;
/** What is not lit steps back, where there are rooms. */
const VEIL = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
uniform highp sampler2DArray uRooms;
uniform float uAt;
uniform vec4 uBox;
uniform float uShare;
uniform float uInk;
${UNSEEN_GLSL}
out vec4 o;
void main() { o = vec4(mix(vec3(0.012, 0.014, 0.02), vec3(0.09, 0.055, 0.03), uInk), uShare * (1.0 - unseen(vAt)) * smoothstep(0.0, 1.0, texture(uRooms, vec3((vAt - uBox.xy) / uBox.zw, uAt)).r)); }`;

export class Drape {
  private readonly field: LitField;
  private readonly veil: Program;
  private readonly sheets: Mesh[];
  private corner: WebGLTexture | null = null;
  private world: World | null = null;
  private height: ((x: number, y: number) => number) | undefined;
  private made: number | null = null;
  /** As uOwn: 0 the world's heights, 1 the style's, 2 the style's, in steps. */
  private own: 0 | 1 | 2 = 0;

  /** `ready`: there is something new to draw. */
  constructor(private readonly gl: GL, ready: () => void) {
    this.field = new LitField(gl, VS, ['uView', 'uGrid', 'uCorner', 'uUp', 'uOwn', 'uInk'], ready, true);
    this.veil = new Program(gl, 'layers', VS, VEIL);
    this.sheets = [48, 16].map((n) => {
      const s = sheet(n);
      return new Mesh(gl, [[0, 2]], s.data, s.index, [[1, 2]]);
    });
  }
  /** `height`: the style's own, when it has one; `stepped`: flat within a room. */
  set(world: World, lit: RoomLayers, height: ((x: number, y: number) => number) | undefined, stepped = false): void {
    this.field.set(world.map, lit);
    if (this.world === world) return;
    this.free();
    this.world = world;
    this.own = !height ? 0 : stepped ? 2 : 1;
    this.height = height;
    this.made = null;
  }
  /** The heights, when they are first needed; those in steps are another floor's when the player goes there. */
  private heights(layer: number): void {
    const { height, made } = this;
    if (made !== null && (this.own !== 2 || made === layer)) return;
    this.made = layer;
    if (this.corner) this.gl.deleteTexture(this.corner);
    const world = this.world!;
    const inside = this.own === 2 ? 0.5 : 0;
    let o = world;
    if (height) {
      const corner = new Float32Array(world.corner.length);
      for (let j = 0, k = 0; j <= world.h; j++) for (let i = 0; i <= world.w; i++) corner[k++] = height(world.x0 + i + inside, world.y0 + j + inside);
      o = { ...world, corner };
    }
    this.corner = cornerTexture(this.gl, o);
  }

  /** Nothing is lit any more: the programs stay. */
  clear(): void {
    this.field.clear();
    this.free();
  }
  /** Layers are lit that are not drawn yet. */
  get waits(): boolean {
    return this.field.waits;
  }

  /** `ink`: as washes on paper. */
  draw(cam: Camera, layer: number, fog: FogNow | null = null, ink = false): void {
    const { gl, field, veil } = this;
    const o = this.world;
    if (!o || !field.want(layer)) return;
    this.heights(field.floor);
    const near = nearness(cam.scale);
    const view = cam.matrix.map((v, i) => (i > 7 && i < 12 ? v * cam.lift : v)); // (as high as the land is drawn)
    const box = squares(o.map);
    const b = cam.bounds();
    const at: number[] = [];
    for (let y = box.y; y < box.y + box.h; y += CHUNK) for (let x = box.x; x < box.x + box.w; x += CHUNK) if (x < b.maxX && x + CHUNK > b.minX && y < b.maxY && y + CHUNK > b.minY) at.push(x, y);
    const mesh = this.sheets[cam.scale * cam.dpr > 14 ? 0 : 1]!.give(new Float32Array(at));
    const up = 0; // (all layers lie in one plane)
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    if (field.layers) {
      veil.use().mat4('uView', view).set('uGrid', ...gridOf(o)).tex('uCorner', 1, this.corner).set('uUp', up).set('uOwn', this.own);
      veil.set('uBox', box.x, box.y, box.w, box.h).tex('uRooms', 0, field.texture, gl.TEXTURE_2D_ARRAY).set('uAt', field.roomsAt).set('uShare', ink ? 0.06 + 0.26 * near : 0.42 + 0.08 * near).set('uInk', ink ? 1 : 0);
      // (A look may have hillocks and houses of its own on the ground: they step back too. Walls and doors on steps stay clear.)
      veil.set('uOver', cam.eye.x, cam.eye.y, cam.eye.z / cam.lift, this.own === 2 ? 0 : 9);
      setFog(veil, fog);
      mesh.draw();
    }
    const u = field.use(cam.scale * cam.dpr, cam.dpr);
    gl.uniformMatrix4fv(u.uView!, false, view);
    gl.uniform4f(u.uGrid!, ...gridOf(o));
    gl.uniform1i(u.uCorner!, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.corner);
    gl.activeTexture(gl.TEXTURE0);
    if (fog) {
      gl.activeTexture(gl.TEXTURE0 + FOG_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, fog.tex);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform4f(u.uFogGrid!, ...(fog?.grid ?? [0, 0, 0, 0]));
    gl.uniform1f(u.uFogLift!, fog?.lift ?? 1);
    gl.uniform1f(u.uUp!, up);
    gl.uniform1f(u.uOwn!, this.own);
    gl.uniform1f(u.uInk!, ink ? 1 : 0);
    const both = (level: number, share: number): void => {
      if (share <= 0) return;
      gl.depthFunc(gl.GREATER);
      field.what(level, share * THROUGH);
      mesh.draw();
      gl.depthFunc(gl.LEQUAL);
      field.what(level, share);
      mesh.draw();
    };
    if (field.ground) {
      field.what(-2, 0.72);
      mesh.draw();
    }
    if (field.layers) {
      both(-1, near);
      both(softLevel(cam.scale), 1 - near);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  private free(): void {
    if (this.corner) this.gl.deleteTexture(this.corner);
    this.corner = this.world = null;
  }
  dispose(): void {
    this.free();
    this.field.dispose();
    this.veil.dispose();
    for (const m of this.sheets) m.dispose();
  }
}
