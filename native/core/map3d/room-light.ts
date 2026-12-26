// The room whose box is open: its ground is lighter and has an edge, so that
// one sees which it is. It lies on the land as the land is, and is seen
// through a roof or a hill, weaker. In each look's own manner: pale light on
// the Landscape, a line of ink on warmer paper on the Parchment (pale ink in
// its caves), a white edge on the Board.

import type { Camera } from './camera';
import { type GL, Mesh, Program } from './gl';
import { TERRAIN } from '../../../src/map/model';
import type { World } from './world';

export type Shine = 'glass' | 'ink' | 'edge';
const KIND: Record<Shine, number> = { glass: 0, ink: 1, edge: 2 };
/** It reaches so far out of the room; the squares of its cloth each way. */
const OUT = 0.45;
const N = 28;
/** What hides it lets so much of it through. */
const THROUGH = 0.75;
const CAVES = new Set([TERRAIN.indexOf('tunnel'), TERRAIN.indexOf('cavern')]);

const VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aUv;
uniform mat4 uView;
out vec2 vUv;
void main() {
  gl_Position = uView * vec4(aAt, 1.0);
  gl_Position.z -= 0.0009 * gl_Position.w;
  vUv = aUv;
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uKind, uLay, uPx, uSeen, uDark, uCave;
out vec4 o;
float box(vec2 p, float r) { vec2 q = abs(p - 0.5) - (0.5 - r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
void main() {
  float px = 1.0 / uPx; // one CSS px, rooms
  float d = box(vUv, 0.07);
  float mid = 1.0 - 0.45 * smoothstep(0.0, 0.62, length(vUv - 0.5));
  vec3 gain; vec4 c; // what the ground is made lighter by; what lies on it
  if (uKind > 0.5 && uKind < 1.5) {
    float w = noise(vUv * 9.0) * 0.6 + noise(vUv * 23.0) * 0.4;
    float rough = d + (w - 0.5) * 0.05, in1 = smoothstep(0.015, -0.03, rough);
    gain = vec3(1.0, 0.84, 0.55) * in1 * mid * 0.6;
    float line = 1.0 - smoothstep(0.7 * px, 1.6 * px, abs(d + 0.035 + (noise(vUv * 7.0) - 0.5) * 0.018));
    c = vec4(mix(vec3(0.42, 0.10, 0.06), vec3(0.93, 0.76, 0.48), uCave), 1.0) * line * (0.75 + 0.25 * w);
    c.rgb += vec3(0.26, 0.17, 0.09) * smoothstep(0.02, -0.06, rough) * mid * uCave * (1.0 - c.a);
  } else {
    bool edge = uKind > 1.5;
    vec3 pale = vec3(1.0, 0.95, 0.84);
    float in1 = smoothstep(0.03, -0.13, d) * mid;
    float line = 1.0 - smoothstep(0.8 * px, 1.7 * px, abs(d + 0.02)), dark = exp(-max(0.0, d) / 0.05) * smoothstep(-0.05, 0.0, d);
    gain = pale * in1 * (edge ? 0.13 : 0.42);
    c = vec4(pale * (edge ? 0.0 : 0.07) * in1, (edge ? 0.55 : 0.42) * dark);
    c = c * (1.0 - line) + vec4(pale, 1.0) * line * (edge ? 1.0 : 0.92);
    c.rgb += pale * in1 * uDark * (1.0 - c.a);
  }
  if (uSeen < 0.9) { gain *= 0.45; c.a -= (c.a - max(c.r, max(c.g, c.b))) * 0.6; c *= uSeen; }
  o = uLay < 0.5 ? vec4(gain, 0.0) : c;
}`;

export class RoomLight {
  private readonly prog: Program;
  private readonly mesh: Mesh;
  private made = '';
  private of: World | null = null;
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'room light', VS, FS);
    this.mesh = new Mesh(gl, [[0, 3], [1, 2]], new Float32Array(0));
  }

  /** The depth of the land must be there. `night`: 0 by day .. 1. */
  draw(cam: Camera, o: World, room: number, height: (x: number, y: number) => number, shine: Shine, night: number): void {
    const { gl } = this;
    const { map } = o;
    const [x, y] = [map.x[room]!, map.y[room]!];
    const lie = `${room}|${cam.lift}|${shine}`;
    if (this.made !== lie || this.of !== o) {
      [this.made, this.of] = [lie, o];
      this.mesh.put(cloth(x, y, height));
    }
    const q = cam.project(x + 0.5, y + 0.5, height(x + 0.5, y + 0.5));
    if (!q) return;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    this.prog.use().mat4('uView', cam.matrix).set('uKind', KIND[shine]).set('uPx', cam.scaleAt(q.d)).set('uDark', shine === 'glass' ? 0.09 * night : 0).set('uCave', CAVES.has(map.terrain[room]!) ? 1 : 0);
    for (const [func, seen] of [[gl.LEQUAL, 1], [gl.GREATER, THROUGH]] as const) {
      gl.depthFunc(func);
      this.prog.set('uSeen', seen).set('uLay', 0);
      gl.blendFunc(gl.DST_COLOR, gl.ONE);
      this.mesh.draw();
      this.prog.set('uLay', 1);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      this.mesh.draw();
    }
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  dispose(): void {
    this.prog.dispose();
    this.mesh.dispose();
  }
}

/** Triangles over the room and a little beside it: x, y, z, and where in the room. Beside it the cloth hangs as at the room's side: it does not climb the neighbour's walls. */
function cloth(x: number, y: number, height: (x: number, y: number) => number): Float32Array {
  const at = (i: number): number => -OUT + (i / N) * (1 + 2 * OUT);
  const within = (v: number): number => Math.min(0.99, Math.max(0.01, v));
  const z: number[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) z.push(height(x + within(at(i)), y + within(at(j))) + 0.02);
  const out = new Float32Array(N * N * 30);
  let n = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
        const [u, v] = [at(i + a), at(j + b)];
        out.set([x + u, y + v, z[(j + b) * (N + 1) + i + a]!, u, v], n);
        n += 5;
      }
    }
  }
  return out;
}
