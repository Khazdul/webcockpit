// The near view of the land, the film at dusk: houses by their people, open
// insides, yards, and the light that falls out of their windows. The land
// (../index.ts) holds one of these, gives it the world and draws it with its
// own things.

import { PLACES } from '../../areas';
import { risenTo, treeModel } from './aloft';
import { bodyModel, isBody } from './crags';
import { type GL, Mesh, Program } from '../../gl';
import type { Light } from '../../light';
import { type Slow, part } from '../../slow';
import { heightAt } from '../../world';
import type { World } from '../../world';
import { placeOf } from '../../areas';
import { type Grown, KINDS, TREES, chance } from '../grow';
import { type Draw, FULL, PLAIN, STEPS, type Seen, type Steps, type Trio, type Joined, joined, trio } from '../rank';
import { farHome, farYard } from './far';
import { type Home, type Roof } from './folk';
import { spanModel } from './bridges';
import { GLOW_FS, GLOW_VS, THINGS_FS, things } from './glsl';
import { Damp } from '../weather/glsl';
import { Caves, type Floor, type Glsl, Has, anyFloor, does, floorFs, sizeOf } from './ground';
import { type Piece, chimney, fill, hallPiece, porch, valley, tip } from './halls';
import { type Hole, holeModel } from './hobbits';
import { homeModel } from './houses';
import { type Inner, innerModel } from './insides';
import { CORNER, type Model } from './kit';
import { Matter } from './matter';
import { EACH, type Key, Placing } from './place';
import { type Shell, type ShellPart, shellModel } from './shells';
import { Sight } from './sight';
import { SPOT, Touch, hours } from './touch';
import { type Yard, yardModel } from './yards';

const NOTHING = `#version 300 es
precision mediump float;
void main() {}`;
const DRAPED = /^yard:stepping$|^rock:(rug|hide|rails)$|^(in|on):(floor|wallIn|wallGap|rug|hide|dug:\w+|shell:\w+)$|^(hall|porch|inn|stack|fill|valley|tip)On:|^hole:garden$|^yard:(talan|gangway|gate(?!Rock)\w+|drystone|rail|picket|hedge|broken|palisade)$|^ownOn:/;
/** It has a height of its own (things in glsl.ts). */
const SPANS = /^(span|ownAt):/;
/** From where on a shape is plainer (../rank.ts, CSS px a room): these have more to them than the land's own, near by. */
const HOUSE: Steps = { plain: 36, far: 12.5, none: 0 };
/** (What is round keeps its beds and its hoops longer.) */
const HOLE: Steps = { plain: 44, far: 12.5, none: 0 };
const GARDEN: Steps = { plain: 44, far: 26, none: 26 };
const WALL: Steps = { plain: 36, far: 14, none: 0 };
/** Gone before the house itself is only walls and roof. */
const PART: Steps = { plain: 12.5, far: 12.5, none: 12.5 };
const SMALL: Steps = { plain: 26, far: 13, none: 13 };

/** From so many CSS px a room shadows have all that the houses have (part of what a kept shadow goes by: ../index.ts). */
export const FINE_SHADE = 40;

interface Thing {
  key: Key;
  draw: Draw;
  meshes: readonly Mesh[];
  glow: Mesh | null;
  start: Int32Array;
  steps: Steps;
}
interface Shape { shapes: Trio<Model>; steps: Steps }
const shapes = new Map<Key, Shape>();
/** (For the tests too: they count triangles.) */
export function shapeOf(key: Key): Shape {
  const was = shapes.get(key);
  if (was) return was;
  const [as, name, more] = key.split(':') as [string, string, string | undefined];
  // (`On`: the same, but it follows the ground.)
  const what = as.replace(/On$/, '');
  const other = more && what === 'home' ? Number(more) - 1 : 0;
  const s = ((): Shape => {
    if (/^own(At)?$/.test(what)) { const make = PLACES.find((p) => p.id === name)!.models![more!]!; return { shapes: trio(make(0), make(1), make(2)), steps: HOUSE }; }
    if (what === 'home') return { shapes: trio(homeModel(name as Home, true, other)!, homeModel(name as Home, false, other)!, farHome(name as Home, other)), steps: HOUSE };
    if (what === 'hall') return { shapes: trio(hallPiece(name as Roof, more as Piece, true), hallPiece(name as Roof, more as Piece, false), hallPiece(name as Roof, more as Piece, false, true)), steps: HOUSE };
    if (what === 'hole' || name === 'dug') {
      const [a, b, c] = ([0, 1, 2] as const).map((d) => holeModel((more ?? name) as Hole, d)) as [Model, Model, Model];
      return { shapes: trio(a, b, c), steps: name === 'garden' ? GARDEN : what === 'hole' ? HOLE : STEPS.inside };
    }
    // (Up in the trees: a piece of the yards', the tree itself, a boat.)
    if (/^up\d/.test(what)) return { shapes: isBody(name) ? trio(...([0, 1, 2] as const).map((d) => bodyModel(name, more![more!.length - 2] === 's', parseInt(more!), Number(more!.at(-1)), d)) as [Model, Model, Model]) : name === 'bridge' ? trio(spanModel('rope', 0), spanModel('rope', 1), spanModel('rope', 2)) : name === 'swan' ? trio(spanModel('swan', 0), spanModel('swan', 1), spanModel('swan', 2)) : name === 'tree' || name === 'boughs' ? trio(treeModel(name === 'boughs', true), treeModel(name === 'boughs', false)) : trio(yardModel(name as Yard, true), yardModel(name as Yard, false)), steps: HOUSE };
    if (what === 'span') return { shapes: trio(spanModel(name!, 0), spanModel(name!, 1), spanModel(name!, 2)), steps: HOUSE };
    if (name === 'shell') {
      const [, shell, part] = /^(.*)(Floor|Wall|Gap)$/.exec(more!)!;
      return { shapes: trio(shellModel(shell as Shell, part as ShellPart)), steps: STEPS.inside };
    }
    if (what === 'yard') {
      const far = farYard(name as Yard);
      return { shapes: trio(yardModel(name as Yard, true), yardModel(name as Yard, false), far ?? undefined), steps: far ? WALL : SMALL };
    }
    if (what === 'valley') return { shapes: trio(valley(name as Roof)), steps: HOUSE };
    if (what === 'tip') return { shapes: trio(tip(name as Roof)), steps: PART };
    if (what === 'fill') return { shapes: trio(fill(name as Roof)), steps: HOUSE };
    if (what === 'porch' || what === 'inn') return { shapes: trio(porch(name as Roof, what === 'inn')), steps: PART };
    if (what === 'stack') return { shapes: trio(chimney(name as Roof)), steps: PART };
    return { shapes: trio(innerModel(name as Inner)), steps: STEPS.inside };
  })();
  shapes.set(key, s);
  return s;
}

/** What the land gives with each frame. */
export interface View {
  seen: Seen;
  /** A room, in the picture's own dots and in CSS px. */
  px: number;
  css: number;
  light: Readonly<Light>;
}

/** What burns on a post, and how high. */
const LAMPS: Readonly<Record<string, number>> = { 'yard:lamp': 0.35, 'yard:lampElf': 0.42, 'yard:lantern': 0.36 };

/** All that stands of houses, as numbers for the card: it hangs on the map alone (../../kept.ts). */
export interface Housed {
  list: { key: Key; start: Int32Array; data: Float32Array; steps: Steps; shapes: Joined[]; by: Trio<number>; gleams: Float32Array | null }[];
  bare: ReadonlySet<number>;
  smoke: Float32Array;
  mills: Float32Array;
  cloths: Float32Array;
  cocks: Float32Array;
  /** For touch.ts. */
  spots: Float32Array;
}
/** Where a weathercock stands on a roof: at one end of its ridge, clear of the chimney. */
export function ridgeOf(m: Model): readonly [number, number, number] | null {
  const { data, smoke } = m;
  let best: [number, number, number] | null = null;
  for (let i = 0; i < data.length; i += CORNER) {
    const p: [number, number, number] = [data[i]!, data[i + 1]!, data[i + 2]!];
    if (smoke && Math.hypot(p[0] - smoke[0], p[1] - smoke[1]) < 0.13) continue;
    if (!best || p[2] > best[2] + 0.012 || (p[2] > best[2] - 0.012 && p[0] + 0.01 * p[1] > best[0] + 0.01 * best[1])) best = p;
  }
  // (A little in from the gable.)
  return best && best[2] > 0.3 ? [best[0] * 0.86, best[1] * 0.86, best[2] - 0.01] : null;
}

/** Puts them where they stand, and makes their shapes. */
export class Houses {
  private readonly placing: Placing;
  private readonly list: Housed['list'] = [];
  private readonly cloths: number[] = [];
  private readonly cocks: number[] = [];
  constructor(private readonly o: World, private readonly grown: Grown) {
    this.placing = new Placing(o, grown);
  }
  /** Before the land's own things are asked for. */
  *make(): Slow {
    const { grown, placing } = this;
    part('placing');
    yield* placing.all();
    const chunks = grown.cols * grown.rows;
    const { spots, smoke, lists } = placing.out;
    part('shapes of houses');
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
      // (It swings in the wind: live.ts has it.)
      if (key === 'yard:washing') {
        for (let i = 0; i < data.length; i += EACH) this.cloths.push(...data.subarray(i, i + 4));
        continue;
      }
      this.lights(key, s.shapes[0], data, spots, smoke);
      const all = [...new Set(s.shapes)];
      const shapes: Joined[] = [];
      for (const m of all) {
        yield;
        shapes.push(joined(m.data, CORNER));
      }
      const g: number[] = [];
      for (const { at, to, size } of s.shapes[0].gleams) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) g.push(...at, a, b, ...to, size);
      this.list.push({ key, start, data, steps: s.steps, shapes, by: s.shapes.map((m) => all.indexOf(m)) as unknown as Trio<number>, gleams: g.length ? new Float32Array(g) : null });
    }
  }
  /** The light its windows throw, the shade round it, its smoke. */
  private lights(key: Key, m: Model, data: Float32Array, spots: Placing['out']['spots'], smoke: Placing['out']['smoke']): void {
    const inner = /^(in|on|rock):/.test(key);
    if (inner) return;
    const house = /^(home|hall|hole:(?!garden))/.test(key);
    const ridge = /^home:(timber|gabled|cottage|shop|barn)/.test(key) ? ridgeOf(m) : null;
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
      if (ridge && chance(Math.floor(x), Math.floor(y), 103) < 0.17) {
        const [rx, ry] = at(ridge);
        // (In a place that lies on a hill the ridge is as high as over the house's middle, not as over the ground below it.)
        const slope = placeOf(this.o.map) ? heightAt(this.o, x, y) - heightAt(this.o, rx, ry) : 0;
        this.cocks.push(rx, ry, ridge[2] * high + slope, 0.99 * chance(Math.floor(x), Math.floor(y), 104), group);
      }
      if (m.smoke) {
        const [sx, sy] = at(m.smoke);
        smoke.push(sx, sy, 0, 0, 0, m.smoke[2] * high, 0, group);
      }
    }
  }
  /** What `grown` made of a kind, for the shade under it. */
  *shades(kind: (typeof KINDS)[number], data: Float32Array): Slow {
    if ((TREES as readonly string[]).concat('bush', 'rock', 'log').includes(kind)) yield* this.placing.shades(kind, data);
  }
  done(): Housed {
    const { bare, out } = this.placing;
    return { list: this.list, bare, smoke: out.smoke.data.slice(), mills: new Float32Array(out.mills), cloths: new Float32Array(this.cloths), cocks: new Float32Array(this.cocks), spots: out.spots.data.slice() };
  }
}
export class Dusk {
  private readonly prog: Program;
  private readonly dark: Program;
  private readonly glow: Program;
  readonly ground: Program;
  /** The same without what is only seen near by (px <= 40): built when nothing else is, for until then `ground` does. */
  private plain: Program | null = null;
  private readonly floors = new Map<string, { is: Floor; program: Program }>();
  private readonly matter: Matter;
  private readonly touch: Touch;
  /** What gives way before the house that is open. */
  readonly sight: Sight;
  private made: Thing[] = [];
  /** For live.ts: mills' sails (`Placed`), and where smoke rises. */
  mills: Float32Array = new Float32Array(0);
  smoke: Float32Array = new Float32Array(0);
  /** Washing on its lines: x, y, turned, size; weathercocks: x, y, over the ground, seed, house. */
  cloths: Float32Array = new Float32Array(0);
  cocks: Float32Array = new Float32Array(0);
  /** Lamps on posts: x, y, how high they burn. */
  lamps: Float32Array = new Float32Array(0);
  /** Houses (grow.ts `group`) that have no roof: ruins, caves. */
  bare: ReadonlySet<number> = new Set();

  constructor(private readonly gl: GL, private readonly glsl: Glsl, private readonly landVs: string, private readonly fine: number) {
    // (What the houses wait for comes before what is large.)
    this.matter = new Matter(gl);
    this.touch = new Touch(gl);
    this.prog = new Program(gl, 'dusk', things(glsl), THINGS_FS(glsl));
    this.dark = new Program(gl, 'dusk shadows', things(glsl), NOTHING);
    this.glow = new Program(gl, 'dusk glow', GLOW_VS(glsl), GLOW_FS(glsl));
    this.ground = new Program(gl, 'dusk ground', landVs, floorFs(glsl, anyFloor(false, fine)));
    this.sight = new Sight(gl);
  }

  /**
   * The smallest program there is that does for so much (ground.ts `Floor`). What fits wholly is built when it is first asked for, one at a time (the card's compiler
   * may hold up the pictures); until then another draws, at the last the one for everything.
   */
  floor(want: Floor): Program {
    // (Only what is all of it cave can be one that is cut open, and nothing else.)
    const has = want.has === Has.CAVE && want.caves !== Caves.CUT ? Has.ROCK : want.has;
    const w = { ...want, has, caves: has < Has.CAVE ? Caves.SHUT : has !== Has.CAVE && want.caves === Caves.CUT ? Caves.ANY : want.caves };
    const key = JSON.stringify(w);
    let own = this.floors.get(key);
    const idle = (this.plain?.done ?? true) && ![...this.floors.values()].some((q) => !q.program.done);
    if (own?.program.done) {
      if (idle && !this.plain) this.plain = new Program(this.gl, 'dusk ground, far', this.landVs, floorFs(this.glsl, anyFloor(true, this.fine)));
      return own.program;
    }
    if (!own && idle) {
      const { far, damp, night, within, caves } = w;
      const name = `dusk ground, ${['bare', 'dry', 'bog', 'water', 'marsh', 'fall', 'broken', 'cave', 'rock', 'all'][has]!}${caves === Caves.CUT ? ' cut' : caves === Caves.ANY ? ' open' : ''}${far ? ', far' : ''}${damp ? `, weather ${damp}` : ''}${night ? ', night' : ''}${within ? ', within' : ''}`;
      this.floors.set(key, (own = { is: w, program: new Program(this.gl, name, this.landVs, floorFs(this.glsl, w)) }));
    }
    let best: { is: Floor; program: Program } | null = null;
    for (const q of this.floors.values()) if (q.program.done && does(q.is, w) && (!best || sizeOf(q.is) < sizeOf(best.is))) best = q;
    return best?.program ?? (w.far && this.plain?.done ? this.plain : this.ground);
  }
  /** Houses and all, as `Houses` reckoned them. */
  *make({ list, bare, smoke, mills, cloths, cocks }: Omit<Housed, 'spots'>): Slow {
    const { gl } = this;
    yield* this.matter.make();
    this.bare = bare;
    this.smoke = smoke;
    this.mills = mills;
    this.cloths = cloths;
    this.cocks = cocks;
    this.lamps = new Float32Array(list.flatMap(({ key, data }) => (LAMPS[key] ? Array.from({ length: data.length / EACH }, (_, i) => [data[i * EACH]!, data[i * EACH + 1]!, LAMPS[key]!]).flat() : [])));
    for (const { key, start, data, steps, shapes, by, gleams } of list) {
      yield;
      const meshes: Mesh[] = [];
      for (const { data: at, index } of shapes) {
        const q = new Mesh(gl, [[0, 3], [1, 3], [2, 4]], at, index, [[3, 4], [4, 4], [5, 2]]);
        meshes.push(meshes[0] ? q.like(meshes[0]) : q.give(data));
      }
      const glow = gleams && new Mesh(gl, [[0, 3], [1, 4], [2, 1]], gleams, null, [[3, 4], [4, 4], [5, 2]]).like(meshes[0]!);
      this.made.push({ key, draw: (rank, first, n) => meshes[by[rank]]!.draw(first, n), meshes, glow, start, steps });
    }
  }
  /** The light and the shade on the ground, last. */
  *finish(o: World, spots: Float32Array): Slow {
    yield* this.touch.make(o, spots);
  }

  /** What things are made of (matter.ts), for others that ask. */
  get stuff(): WebGLTexture | null {
    return this.matter.tex;
  }
  /** `uPlan`: how much of a cave's plan lies on its rock. */
  plan = 0;
  private each(p: Program, v: View, go: (t: Thing) => void): void {
    let was = -1;
    for (const t of this.made) {
      if (v.css < t.steps.none || t.key.startsWith('up')) continue;
      if (this.sight.seen < 0 && t.key.startsWith('in:')) continue;
      if (!this.sight.dug && t.key.startsWith('rock:')) continue;
      const how = SPANS.test(t.key) ? 16 : (DRAPED.test(t.key) ? 1 : 0) + (/^(in|on):/.test(t.key) ? 2 : 0) + (t.key.startsWith('home:') ? 4 : 0) + (t.key.startsWith('rock:') ? 8 : 0);
      if (how !== was) p.set('uDrape', how & 16 ? 2 : how & 1).set('uIndoors', how & 8 ? 2 : (how >> 1) & 1).set('uAlone', (how >> 2) & 1), (was = how);
      go(t);
    }
  }
  shadows(v: View, open: number, set: (p: Program) => Program): void {
    const p = this.sight.set(set(this.dark.use()), open).set('uCasts', 1).set('uAloft', 1, 0);
    this.each(p, v, (t) => {
      if (!/:(floor|rug|hide|flowers)$/.test(t.key)) v.seen.each(t.start, t.steps, 1, t.draw, v.css > FINE_SHADE ? FULL : PLAIN);
    });
  }
  /** Lamps are lit: as it grows dark, and under the moon. */
  static lamps(l: Readonly<Light>): number {
    const ramp = (a: number, b: number, x: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));
    return Math.max(ramp(0.18, 0.7, l.night), ramp(1, 1.6, l.sun[2] / Math.max(0.01, l.sun[0])));
  }
  /** After the land's `common`: the pictures this look has of its own. */
  dress(p: Program, l: Readonly<Light>): Program {
    return p.tex('uTouch', 11, this.touch.tex).tex('uStuff', 12, this.matter.tex, this.gl.TEXTURE_2D_ARRAY).tex('uHoused', 13, this.touch.housed).set('uPlan', this.plan).set('uLamp', Dusk.lamps(l)).set('uHours', ...hours(Dusk.lamps(l), l.late));
  }
  /** Only how deep it is: then each dot is coloured once (draw, with EQUAL). */
  deep(v: View, set: (p: Program) => Program): void {
    const p = this.sight.set(set(this.dark.use())).set('uCasts', 0).set('uAloft', 1, 0);
    this.each(p, v, (t) => v.seen.each(t.start, t.steps, 1, t.draw));
  }
  draw(v: View, common: (p: Program) => Program): void {
    const p = this.sight.set(this.dress(common(this.prog), v.light)).set('uAloft', 1, 0);
    this.each(p, v, (t) => v.seen.each(t.start, t.steps, 1, t.draw));
  }
  /** After the rest: what is in a house that one goes into or has left, and over it its outside and what stood before it, as they stood; each all as one. */
  leaving(v: View, set: (p: Program) => Program, common: (p: Program) => Program): void {
    if (!this.sight.fades) return;
    const { gl } = this;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    for (const which of [2, 1]) {
      const each = (p: Program): void => this.each(p.int('uWhole', which), v, (t) => void (/^(in|on|rock):/.test(t.key) === (which === 2) && v.seen.each(t.start, t.steps, 1, t.draw)));
      gl.colorMask(false, false, false, false);
      each(this.sight.set(set(this.dark.use())).set('uCasts', 0).set('uAloft', 1, 0));
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.EQUAL);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      each(this.sight.set(this.dress(common(this.prog), v.light)).set('uAloft', 1, 0));
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.depthFunc(gl.LEQUAL);
    }
  }
  /** What stands over the land on a layer (aloft.ts), `much` of it there: it grows out of the ground. */
  aloft(v: View, set: (p: Program) => Program, common: (p: Program) => Program, layer: number, much: number): void {
    const { gl } = this;
    let p: Program, dressed = false;
    const each = (): void => {
      let was = -1;
      for (const t of this.made) if (t.key.startsWith(`up${layer}:`) && v.css >= t.steps.none) {
        // (A body goes down to the land under it, wherever that is.)
        const drape = isBody(t.key.split(':')[1]!) ? 3 : 2;
        // (From inside a hollow the others are as dim as the land, but for a little.)
        if (drape !== was) p.set('uDrape', (was = drape)), dressed && p.set('uOutside', drape === 3 ? Math.max(0.6, v.light.outside) : 1);
        v.seen.each(t.start, t.steps, 1, t.draw);
      }
    };
    const stand = (p: Program): Program => this.sight.set(p).set('uIndoors', 0).set('uAlone', 0);
    // Whatever stands there, one sees it: where it comes, what was before it goes to the back first. Then how deep it is, and its colours last.
    p = stand(set(this.dark.use())).set('uCasts', 0).set('uAloft', risenTo(much), 1);
    gl.colorMask(false, false, false, false);
    gl.depthFunc(gl.ALWAYS);
    each();
    gl.depthFunc(gl.LEQUAL);
    p.set('uAloft', risenTo(much), 0);
    each();
    gl.colorMask(true, true, true, true);
    gl.depthFunc(gl.EQUAL);
    p = stand(this.dress(common(this.prog), v.light)).set('uAloft', risenTo(much), 0);
    dressed = true;
    each();
    gl.depthFunc(gl.LEQUAL);
  }
  /** Last of all, over the land. */
  glows(v: View, common: (p: Program) => Program, right: readonly number[], up: readonly number[], eye: readonly number[]): void {
    const lamp = Dusk.lamps(v.light);
    if (lamp <= 0.01 || v.px < 12) return;
    const { gl } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.depthMask(false);
    const p = this.sight.set(common(this.glow)).set('uLamp', lamp).set('uHours', ...hours(lamp, v.light.late)).set('uAll', 0).set('uRight', right[0]!, right[1]!, right[2]!).set('uTop', up[0]!, up[1]!, up[2]!).set('uEyeAt', eye[0]!, eye[1]!, eye[2]!);
    this.each(p, v, (t) => {
      if (t.glow) v.seen.each(t.start, t.steps, 1, (_, first, n) => t.glow!.draw(first, n));
    });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  clear(): void {
    for (const t of this.made) {
      t.glow?.dispose();
      for (const m of t.meshes) m.dispose();
    }
    this.made = [];
    this.touch.free();
    this.sight.free();
  }
  dispose(): void {
    this.clear();
    for (const p of [this.prog, this.dark, this.glow, this.ground, ...(this.plain ? [this.plain] : []), ...[...this.floors.values()].map((q) => q.program)]) p.dispose();
    this.matter.dispose();
    this.touch.dispose();
  }
}
