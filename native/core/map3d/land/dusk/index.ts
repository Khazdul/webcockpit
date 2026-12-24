// The near view of the land, the film at dusk: houses by their people, open
// insides, yards, and the light that falls out of their windows. The land
// (../index.ts) holds one of these, gives it the world and draws it with its
// own things.

import { type GL, Mesh, Program } from '../../gl';
import type { Light } from '../../light';
import type { Slow } from '../../slow';
import type { World } from '../../world';
import { type Grown, KINDS } from '../grow';
import { type Home, type Roof, lands } from './folk';
import { GLOW_FS, GLOW_VS, THINGS_FS, things } from './glsl';
import { type Glsl, groundFs } from './ground';
import { type Piece, chimney, fill, hallPiece, porch } from './halls';
import { homeModel } from './houses';
import { type Inner, innerModel } from './insides';
import type { Model } from './kit';
import { Matter } from './matter';
import { EACH, type Key, Placing } from './place';
import { SPOT, Touch } from './touch';
import { type Yard, yardModel } from './yards';

const NOTHING = `#version 300 es
precision mediump float;
void main() {}`;
const DRAPED = /^(in|on|den):(floor|wallIn|wallGap|rug)$|^yard:(drystone|rail|picket|hedge|broken|palisade)$/;
/** Too small to be seen from high up, and to throw a shadow. */
const SMALL = /^(in|on|den):|^yard:(flowers|bench|crates|logs|bales|signpost|lamp|cart)/;

interface Thing {
  key: Key;
  near: Mesh;
  far: Mesh;
  glow: Mesh | null;
  start: Int32Array;
}
interface Shape {
  near: Model;
  far: Model;
}
const shapes = new Map<Key, Shape>();
function shapeOf(key: Key): Shape {
  const was = shapes.get(key);
  if (was) return was;
  const [what, name, more] = key.split(':') as [string, string, string | undefined];
  const pair = (make: (fine: boolean) => Model): Shape => ({ near: make(true), far: make(false) });
  const one = (m: Model): Shape => ({ near: m, far: m });
  const s = what === 'home' ? pair((f) => homeModel(name as Home, f, more === '2')!) : what === 'hall' ? pair((f) => hallPiece(name as Roof, more as Piece, f)) : what === 'yard' ? pair((f) => yardModel(name as Yard, f))
    : one(what === 'porch' ? porch(name as Roof, false) : what === 'inn' ? porch(name as Roof, true) : what === 'fill' ? fill(name as Roof) : what === 'stack' ? chimney(name as Roof) : innerModel(name as Inner));
  shapes.set(key, s);
  return s;
}

/** What the land gives with each frame. */
export interface View {
  seen: readonly number[];
  px: number;
  open: number;
  near: boolean;
  light: Readonly<Light>;
}

export class Dusk {
  private readonly prog: Program;
  private readonly dark: Program;
  private readonly glow: Program;
  readonly ground: Program;
  /** The same without what is only seen near by (px <= 26). */
  readonly plain: Program;
  private readonly matter: Matter;
  private readonly touch: Touch;
  private made: Thing[] = [];
  /** For live.ts: where smoke rises. */
  smoke: Float32Array = new Float32Array(0);
  private placing: Placing | null = null;

  constructor(private readonly gl: GL, glsl: Glsl, landVs: string) {
    this.prog = new Program(gl, 'dusk', things(glsl), THINGS_FS(glsl));
    this.dark = new Program(gl, 'dusk shadows', things(glsl), NOTHING);
    this.glow = new Program(gl, 'dusk glow', GLOW_VS(glsl), GLOW_FS(glsl));
    this.ground = new Program(gl, 'dusk ground', landVs, groundFs(glsl));
    this.plain = new Program(gl, 'dusk ground, far', landVs, groundFs(glsl, true));
    this.matter = new Matter(gl);
    this.touch = new Touch(gl);
  }

  /** Houses and all, before the land's own things are asked for. */
  *make(o: World, grown: Grown): Slow {
    const { gl } = this;
    yield* this.matter.make();
    const who = yield* lands(o);
    yield;
    const placing = (this.placing = new Placing(o, grown, who));
    yield* placing.all();
    const chunks = grown.cols * grown.rows;
    const { spots, smoke, lists } = placing.out;
    for (const [key, of] of lists) {
      yield;
      const s = shapeOf(key);
      yield;
      const start = new Int32Array(chunks + 1);
      let n = 0;
      for (let c = 0; c < chunks; c++) {
        start[c] = n;
        n += (of.get(c)?.n ?? 0) / EACH;
      }
      start[chunks] = n;
      const data = new Float32Array(n * EACH);
      for (const [c, l] of of) data.set(l.data, start[c]! * EACH);
      this.lights(key, s.near, data, spots, smoke);
      const mesh = (m: Model): Mesh => {
        const q = new Mesh(gl, [[0, 3], [1, 3], [2, 4]], m.data, null, [[3, 4], [4, 4], [5, 2]]);
        return q.give(data);
      };
      const near = mesh(s.near);
      yield;
      const far = s.far === s.near ? near : mesh(s.far);
      let glow: Mesh | null = null;
      if (s.near.gleams.length) {
        const g: number[] = [];
        for (const { at, to, size } of s.near.gleams) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) g.push(...at, a, b, ...to, size);
        glow = new Mesh(gl, [[0, 3], [1, 4], [2, 1]], new Float32Array(g), null, [[3, 4], [4, 4], [5, 2]]).give(data);
      }
      this.made.push({ key, near, far, glow, start });
    }
    this.smoke = smoke.data.slice();
  }
  /** The light its windows throw, the shade round it, its smoke. */
  private lights(key: Key, m: Model, data: Float32Array, spots: Placing['out']['spots'], smoke: Placing['out']['smoke']): void {
    const inner = key.startsWith('in:') || key.startsWith('on:') || key.startsWith('den:');
    if (inner) return;
    const house = /^(home|hall)/.test(key);
    for (let i = 0; i < data.length; i += EACH) {
      const [x, y, turn, size, high, , group, seed] = data.subarray(i, i + EACH) as unknown as [number, number, number, number, number, number, number, number];
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const at = (p: readonly number[]): [number, number] => [x + (c * p[0]! - s * p[1]!) * size, y + (s * p[0]! + c * p[1]!) * size];
      if (house) spots.push(x, y, turn, m.foot[0] * size, m.foot[1] * size, SPOT.BOX, 0.9, 0);
      if (!key.startsWith('yard')) for (const g of m.gleams) {
        if (g.at[2] > 0.5) continue;
        const [gx, gy] = at(g.at);
        const [tx, ty] = [c * g.to[0] - s * g.to[1], s * g.to[0] + c * g.to[1]];
        const [long, wide] = [0.34 + g.size * 0.9, 0.13 + g.size * 0.75];
        spots.push(gx + tx * long, gy + ty * long, Math.atan2(tx, -ty), wide, long, SPOT.POOL, Math.min(1, 0.45 + g.size * 2.2), seed);
      }
      if (m.smoke) {
        const [sx, sy] = at(m.smoke);
        smoke.push(sx, sy, 0, 0, 0, m.smoke[2] * high, 0, group);
      }
    }
  }
  /** What `grown` made of a kind, for the shade under it. */
  *shades(kind: (typeof KINDS)[number], data: Float32Array): Slow {
    if (this.placing && ['oak', 'pine', 'birch', 'gnarl', 'bush', 'rock'].includes(kind)) yield* this.placing.shades(kind, data);
  }
  *finish(o: World): Slow {
    yield* this.touch.make(o, this.placing!.out.spots.data);
    this.placing = null;
  }

  private run(m: Mesh, start: Int32Array, seen: readonly number[]): void {
    let [first, end] = [-1, -1];
    for (const c of seen) {
      const [a, b] = [start[c]!, start[c + 1]!];
      if (a === b) continue;
      if (a !== end) {
        if (first >= 0) m.draw(first, end - first);
        first = a;
      }
      end = b;
    }
    if (first >= 0) m.draw(first, end - first);
  }
  private each(p: Program, v: View, go: (t: Thing) => void): void {
    let was = -1;
    for (const t of this.made) {
      if (v.px < 14 && SMALL.test(t.key)) continue;
      if (v.open < 0 && t.key.startsWith('in:')) continue;
      if (v.light.cave < 0.5 && t.key.startsWith('den:')) continue;
      const how = (DRAPED.test(t.key) ? 1 : 0) + (/^(in|on|den):/.test(t.key) ? 2 : 0);
      if (how !== was) p.set('uDrape', how & 1).set('uIndoors', how >> 1), (was = how);
      go(t);
    }
  }
  shadows(v: View, set: (p: Program) => Program): void {
    const p = set(this.dark.use()).set('uOpen', v.open);
    this.each(p, v, (t) => {
      if (!/:(floor|rug|flowers)$/.test(t.key)) this.run(v.px > 150 ? t.near : t.far, t.start, v.seen);
    });
  }
  /** Lamps are lit: as it grows dark, and under the moon. */
  static lamps(l: Readonly<Light>): number {
    const ramp = (a: number, b: number, x: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));
    return Math.max(ramp(0.18, 0.7, l.night), ramp(1, 1.6, l.sun[2] / Math.max(0.01, l.sun[0])));
  }
  /** After the land's `common`: the pictures this look has of its own. */
  dress(p: Program, l: Readonly<Light>): Program {
    return p.tex('uTouch', 9, this.touch.tex).tex('uStuff', 10, this.matter.tex, this.gl.TEXTURE_2D_ARRAY).set('uLamp', Dusk.lamps(l));
  }
  /** Only how deep it is: then each dot is coloured once (draw, with EQUAL). */
  deep(v: View, set: (p: Program) => Program): void {
    const p = set(this.dark.use()).set('uOpen', v.open);
    this.each(p, v, (t) => this.run(this.of(t, v), t.start, v.seen));
  }
  private of(t: Thing, v: View): Mesh {
    return v.px > 72 ? t.near : t.far;
  }
  draw(v: View, common: (p: Program) => Program): void {
    const p = this.dress(common(this.prog), v.light).set('uOpen', v.open);
    this.each(p, v, (t) => this.run(this.of(t, v), t.start, v.seen));
  }
  /** Last of all, over the land. */
  glows(v: View, common: (p: Program) => Program, right: readonly number[], up: readonly number[], eye: readonly number[]): void {
    const lamp = Dusk.lamps(v.light);
    if (lamp <= 0.01 || v.px < 12) return;
    const { gl } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.depthMask(false);
    const p = common(this.glow).set('uOpen', v.open).set('uLamp', lamp).set('uAll', 0).set('uRight', right[0]!, right[1]!, right[2]!).set('uTop', up[0]!, up[1]!, up[2]!).set('uEyeAt', eye[0]!, eye[1]!, eye[2]!);
    this.each(p, v, (t) => {
      if (t.glow) this.run(t.glow, t.start, v.seen);
    });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  clear(): void {
    for (const t of this.made) {
      t.near.dispose();
      if (t.far !== t.near) t.far.dispose();
      t.glow?.dispose();
    }
    this.made = [];
    this.touch.free();
  }
  dispose(): void {
    this.clear();
    for (const p of [this.prog, this.dark, this.glow, this.ground, this.plain]) p.dispose();
    this.matter.dispose();
    this.touch.dispose();
  }
}
