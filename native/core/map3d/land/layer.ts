// Where one stands when it is over or under the land (some 250 rooms: beneath a
// bridge, a hole, up a tree): the land steps back, and those rooms lie open in
// it where the map has them, as pits one looks down into or as floors that
// stand over it. The shape is the card's; nothing is made but a list of rooms.

import { DIR_COUNT, EXIT_FLAG } from '../../../../src/map/model';
import { type GL, Mesh, Program } from '../gl';
import type { Light } from '../light';
import type { Frame } from '../style';
import { T, type World, inRock } from '../world';
import { aloftAt, risenTo } from './dusk/aloft';

/** How much of the land goes: under it, and over it. (By `Light.outside`, in its own shaders: a veil over the picture cost 0.7 ms.) */
const [UNDER, OVER] = [0.78, 0.5];
/** Seconds it takes. */
const SOFT = 0.3;
/** Numbers a room: x, y, what it is made of (STUFF), its sides (two bits each, N S E W: 0 closed, 1 a way out, 2 on to the next room). */
export const EACH = 4;
export const STUFF = { EARTH: 0, ROCK: 1, WATER: 2, BOARDS: 3, GRASS: 4 } as const;

/** Rooms called indoors where nobody has laid a floor. */
const UNBUILT = /\b(under|beneath|culvert|debris|fallen)\b/i;
const stuffOf = (terrain: number, up: boolean, rock: boolean): number => {
  switch (terrain) {
    case T.SHALLOW: case T.WATER: case T.RAPIDS: case T.UNDERWATER: return STUFF.WATER;
    case T.INDOORS: return rock ? STUFF.ROCK : STUFF.BOARDS;
    case T.CITY: case T.ROAD: return up ? STUFF.BOARDS : STUFF.ROCK;
    case T.TUNNEL: case T.CAVERN: case T.MOUNTAINS: return STUFF.ROCK;
    case T.FOREST: return up ? STUFF.BOARDS : STUFF.EARTH;
    default: return up ? STUFF.GRASS : STUFF.EARTH;
  }
};
const D = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
/** The rooms of a layer, and in the same order their numbers in the map. */
export function roomsOf(o: World, layer: number): { data: Float32Array; rooms: number[] } {
  const { map } = o;
  const data: number[] = [];
  const rooms: number[] = [];
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== layer) continue;
    let sides = 0;
    D.forEach(([dx, dy], d) => {
      const slot = r * DIR_COUNT + d;
      if (!(map.exitFlags[slot]! & EXIT_FLAG.EXIT)) return;
      let on = 1;
      for (let k = map.outStart[slot]!; k < map.outStart[slot + 1]!; k++) {
        const q = map.outTo[k]!;
        if (map.z[q] === layer && map.x[q] === map.x[r]! + dx && map.y[q] === map.y[r]! + dy) on = 2;
      }
      sides |= on << (d * 2);
    });
    data.push(map.x[r]!, map.y[r]!, stuffOf(map.terrain[r]!, layer > 0, inRock(o.inside[r]!) || UNBUILT.test(map.names[r]!)), sides);
    rooms.push(r);
  }
  return { data: Float32Array.from(data), rooms };
}

/** Those that have nothing of their own (dusk/aloft.ts). */
function plainOf(o: World, layer: number): Float32Array {
  const { data, rooms } = roomsOf(o, layer);
  return Float32Array.from(rooms.flatMap((r, i) => (aloftAt(o, r) ? [] : [...data.subarray(i * EACH, (i + 1) * EACH)])));
}

const CELLS = 6;
/** So far out from the room its edge goes. */
const RIM = 0.22;

export class OtherLayer {
  private readonly room: Program;
  private readonly all: Mesh;
  private world: World | null = null;
  /** The layer that is drawn (it stays while it goes away), and how much of it. */
  private layer = 0;
  private given: number | null = null;
  private much = 0;

  /** `ground`: `groundOf`; `light`: LIGHT_GLSL and uNoise. */
  constructor(private readonly gl: GL, ground: string, light: string) {
    this.room = new Program(gl, 'layer rooms', /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aRoom;
uniform mat4 uView;
uniform vec4 uAway;
${ground}
out vec3 vP;
out vec2 vAt;
flat out vec2 vWhat;
void main() {
  vAt = mix(vec2(-${RIM}), vec2(1.0 + ${RIM}), aAt);
  vec2 p = aRoom.xy + vAt;
  // (A floor of boards is level.)
  vP = vec3(p, groundOf(uAway.z > 0.0 && abs(aRoom.z - 3.0) < 0.5 ? aRoom.xy + 0.5 : p).r);
  vWhat = aRoom.zw;
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `#version 300 es
precision highp float;
${light}
uniform vec4 uAway; // the way from the eye over the map; 1 over the land, -1 under it; how much
in vec3 vP;
in vec2 vAt;
flat in vec2 vWhat;
out vec4 o;
// How a side is: 0 closed, 1 a way out, 2 on to the next room.
float sideOf(int d) { return float((int(vWhat.y + 0.5) >> (d * 2)) & 3); }
void main() {
  bool over = uAway.z > 0.0;
  vec2 q = vAt;
  vec4 n = texture(uNoise, vP.xy * 0.37), m = texture(uNoise, vP.xy * 0.11);
  float px = max(length(dFdx(q)), length(dFdy(q)));
  // How far in from each side: N S E W; a side that goes on is none.
  vec4 in_ = vec4(1.0 - q.y, q.y, 1.0 - q.x, q.x);
  vec4 kind = vec4(sideOf(0), sideOf(1), sideOf(2), sideOf(3));
  vec4 along = vec4(q.x, q.x, q.y, q.y);
  // The rim is broken, but straight on a made floor.
  float rough = (n.b - 0.5) * (over && vWhat.x > 2.5 && vWhat.x < 3.5 ? 0.01 : 0.10);
  float inside = 9.0, wall = 0.0, lip = 9.0;
  // On the far side one sees a pit's wall, on the near one its edge alone.
  vec4 far = vec4(uAway.y, -uAway.y, uAway.x, -uAway.x);
  for (int i = 0; i < 4; i++) {
    if (kind[i] > 1.5) { if (in_[i] < 0.0) discard; continue; }
    float e = in_[i] + rough;
    inside = min(inside, e);
    float gap = kind[i] > 0.5 ? smoothstep(0.17, 0.13, abs(along[i] - 0.5)) : 0.0;
    float high = over ? 0.0 : (0.05 + 0.20 * max(0.0, far[i])) * (1.0 - gap);
    wall = max(wall, smoothstep(high + px, high - px, e) * step(0.001, high));
    lip = min(lip, e + gap * 0.3);
  }
  float body = smoothstep(-px, px, inside);
  vec3 c;
  float stone = n.a * 0.6 + m.b * 0.5;
  if (vWhat.x < 0.5) c = mix(vec3(0.115, 0.080, 0.050), vec3(0.20, 0.145, 0.09), stone);
  else if (vWhat.x < 1.5) c = mix(vec3(0.10, 0.095, 0.09), vec3(0.23, 0.215, 0.20), stone);
  else if (vWhat.x < 2.5) c = mix(vec3(0.018, 0.055, 0.095), vec3(0.05, 0.13, 0.19), smoothstep(0.3, 0.8, texture(uNoise, vP.xy * vec2(0.5, 0.9) + uNow.w * vec2(0.012, 0.02)).b));
  else if (vWhat.x < 3.5) {
    float b = q.y * 7.0;
    c = mix(vec3(0.15, 0.095, 0.052), vec3(0.27, 0.18, 0.10), fract(sin(floor(b) * 7.7 + floor(vP.x) * 3.1) * 43.7) * 0.6 + n.a * 0.4) * mix(0.45, 1.0, smoothstep(0.0, 0.07 + px * 7.0, abs(fract(b) - 0.5) * -1.0 + 0.5));
  } else c = mix(vec3(0.045, 0.068, 0.018), vec3(0.095, 0.12, 0.038), stone);
  vec3 up = vec3(0.0, 0.0, 1.0);
  if (over) {
    c = lit(c, up, vP, 1.0, 1.0);
    c *= mix(0.55, 1.0, smoothstep(0.0, 0.05, lip)); // its edge
  } else {
    // It is dark down there but for one's own light, and what comes in from above.
    float shade = smoothstep(0.0, 0.45, inside);
    vec3 d = vec3(uLantern.xy - vP.xy, 0.5);
    c = c * (mix(0.16, 0.42, shade) * (0.3 * uSkyCol + 0.7) + vec3(1.0, 0.68, 0.38) * 1.5 / (0.6 + 2.2 * dot(d, d)));
    c = mix(c, c * 0.5 + vec3(0.006, 0.005, 0.004), wall);
  }
  c = shown(c);
  // Round it: the edge of the land over a pit, a shadow under a floor.
  float edge = over ? 0.62 * smoothstep(-0.2, 0.0, inside) : 0.75 * smoothstep(-0.13, 0.0, inside);
  vec3 rim = over ? vec3(0.0) : mix(vec3(0.05, 0.045, 0.03), vec3(0.30, 0.27, 0.19), smoothstep(-0.035, -0.015, inside) * (0.55 + 0.6 * n.b));
  float a = mix(edge, 1.0, body);
  o = vec4(mix(rim, c, body) * a, a) * uAway.w * (1.0 - unseen(vP.xy));
  if (o.a < 0.01) discard;
}`);
    const at: number[] = [];
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) at.push((i + x) / CELLS, (j + y) / CELLS);
    this.all = new Mesh(gl, [[0, 2]], new Float32Array(at), null, [[1, 4]]);
  }
  make(o: World): void {
    this.world = o;
    this.given = null;
    this.much = 0;
  }
  /** It comes or goes. */
  goes = false;
  /** So far the land steps back for what is over it: not at all for a flet or a boat, which are under the same sky. */
  private away = OVER;
  /** A moment later; how much of the land steps back (0..1). `deck`: one stands under the open sky. */
  step(f: Frame, light: Readonly<Light>, deck = false): number {
    const to = f.layer === 0 ? 0 : 1;
    if (f.layer !== 0) this.layer = f.layer;
    const was = this.much;
    this.much = f.still ? to : to > this.much ? Math.min(1, this.much + f.dt / SOFT) : Math.max(0, this.much - f.dt / SOFT);
    this.goes = this.much !== to;
    if (to) {
      const away = deck ? 0 : OVER;
      const by = (OVER * f.dt) / SOFT;
      this.away = f.still || (this.much < 1 && was === 0) ? away : away > this.away ? Math.min(away, this.away + by) : Math.max(away, this.away - by);
      if (this.away !== away) this.goes = true;
    }
    return (this.layer > 0 ? this.away : UNDER) * this.much * (1 - 0.45 * light.night);
  }
  /** What stands over the land: its layer (0: nothing does) and how much of it. */
  get over(): readonly [number, number] {
    return [this.much > 0 && this.layer > 0 ? this.layer : 0, this.much];
  }
  /** What is on that layer and stands `up` over the ground when all of it is there, now. */
  rise(layer: number, up: number): number {
    return layer === this.layer ? up * risenTo(this.much) : 0;
  }
  /** Over all of the land, before what is laid on the ground. */
  draw(f: Frame, common: (p: Program) => Program): void {
    const { gl } = this;
    if (this.much <= 0 || !this.world) return;
    if (this.given !== this.layer) this.all.give(plainOf(this.world, (this.given = this.layer)));
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Whatever stands there, one sees them; and what is laid on the ground is laid on them.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    const { cam } = f;
    const l = Math.hypot(cam.x - cam.eye.x, cam.y - cam.eye.y) || 1;
    common(this.room).set('uAway', (cam.x - cam.eye.x) / l, (cam.y - cam.eye.y) / l, this.layer > 0 ? 1 : -1, this.much);
    this.all.draw();
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
  }
  dispose(): void {
    this.room.dispose();
    this.all.dispose();
  }
}
