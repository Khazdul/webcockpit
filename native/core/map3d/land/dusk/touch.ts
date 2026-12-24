// Where things meet the ground: one picture over the whole map (DOTS a room)
// of the shade that lies round every house, wall and tree (r), of the light
// that falls out of windows and doors (g) and whose it is (b), and of where
// the ground is paved (a). Laid down once, as soft spots.

import { type GL, Mesh, Program, texture } from '../../gl';
import type { Slow } from '../../slow';
import { gridOf } from '../../style';
import { type World } from '../../world';

export const DOTS = 6;
/** x, y, turned, half its length, half its width; what (SPOT), how much, whose. */
export const SPOT_EACH = 8;
export const SPOT = { BOX: 0, ROUND: 1, POOL: 2, PAVED: 3, GLOW: 4 } as const;

const VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aI;
layout(location = 2) in vec4 aJ;
uniform vec4 uGrid;
out vec2 vAt;
out vec2 vP;
flat out vec4 vI;
flat out vec2 vHalf;
void main() {
  vec2 h = vec2(aI.w, aJ.x);
  float rim = aJ.y < 0.5 ? 0.34 : 0.0;
  vec2 q = aAt * (h + rim);
  float c = cos(aI.z), s = sin(aI.z);
  vP = aI.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vAt = q;
  vHalf = h;
  vI = vec4(aJ.y, aJ.z, aJ.w, rim);
  gl_Position = vec4((vP - uGrid.xy) / uGrid.zw * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
in vec2 vP;
flat in vec4 vI;
flat in vec2 vHalf;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  int k = int(vI.x + 0.5);
  o = vec4(0.0);
  if (k == ${SPOT.BOX}) {
    float d = length(max(abs(vAt) - vHalf, 0.0));
    o.r = vI.y * pow(max(0.0, 1.0 - d / 0.34), 2.2);
  } else if (k == ${SPOT.ROUND}) {
    float r = length(vAt / vHalf);
    o.r = vI.y * pow(max(0.0, 1.0 - r), 1.3);
  } else if (k == ${SPOT.POOL}) {
    // From the window outwards (y from +1 to -1): narrow and bright, then wide and weak.
    float t = 0.5 - 0.5 * vAt.y / vHalf.y;
    float w = abs(vAt.x) / vHalf.x / mix(0.42, 1.0, t);
    o.g = vI.y * smoothstep(1.0, 0.25, w) * smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.6);
    o.b = o.g > 0.004 ? vI.z : 0.0;
  } else if (k == ${SPOT.GLOW}) {
    float r = length(vAt / vHalf);
    o.g = vI.y * pow(max(0.0, 1.0 - r), 1.8);
    o.b = o.g > 0.004 ? vI.z : 0.0;
  } else {
    // (Elves' courts have round corners.)
    vec2 q = abs(vAt) / vHalf;
    float e = vI.z > 0.5 ? pow(dot(q * q * q, q * q * q), 1.0 / 6.0) : max(q.x, q.y);
    float w = smoothstep(1.0, 0.72, e + 0.42 * (noise(vP * 3.1) - 0.5) + 0.2 * (noise(vP * 9.0) - 0.5));
    o.a = vI.z > 0.5 ? (w > 0.02 ? 0.5 + 0.5 * w * vI.y : 0.0) : 0.5 * w * vI.y;
  }
}`;

export class Touch {
  tex: WebGLTexture | null = null;
  private readonly prog: Program;
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'touch', VS, FS);
  }
  *make(o: World, spots: Float32Array): Slow {
    const { gl } = this;
    this.free();
    const tex = (this.tex = texture(gl, { w: o.w * DOTS, h: o.h * DOTS, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null }));
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.finish();
    yield;
    while (!this.prog.done) yield true;
    const quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), null, [[1, 4], [2, 4]]);
    quad.give(spots);
    yield;
    const each = 12000;
    for (let i = 0; i < quad.instances; i += each) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, o.w * DOTS, o.h * DOTS);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.blendEquation(gl.MAX);
      this.prog.use().set('uGrid', ...gridOf(o));
      quad.draw(i, Math.min(each, quad.instances - i));
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.finish();
      yield;
    }
    // (Smaller ones too: read as it is from high up it takes longer than all the rest of the ground.)
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    quad.dispose();
    gl.deleteFramebuffer(fbo);
  }
  free(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
    this.tex = null;
  }
  dispose(): void {
    this.free();
    this.prog.dispose();
  }
}
