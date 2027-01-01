// Moria as the Landscape has it: not land at all, but halls cut in one block of dark rock and seen from above, the rock cut
// through at HIGH. A look of its own (style.ts), made for this place alone: nothing of the weather or the hour
// comes in here, and nothing is drawn but when somebody walks or what glows is in the picture.

import type { MapData } from '../../../../src/map/model';
import { Connections, LAND } from '../connections';
import { type GL, Mesh, Program, texture, textureSlowly } from '../gl';
import { type Shelf, kept } from '../kept';
import { HANDS } from '../labels';
import { noiseTile } from '../land/index';
import { Ink } from '../land/ink';
import { setLight } from '../light';
import { type Slow, part, some } from '../slow';
import { type Frame, type Look, type MakeStyle, type Style, type StyleHost, gridOf } from '../style';
import { T, type World } from '../world';
import { BIT, CLASS, WADE, FLOOR_FS, FLOOR_VS, THING_FS, THING_VS, TOP_FS, TOP_VS, WALL_FS, WALL_VS } from './moria-glsl';
import { type Cells, DX, DY, FINE, FLOOR_AT, type Lamp, LIT, WAY, bridgesOf, bytesOf, cellsOf, cutOf, fieldOf, islesOf, lightOf, plazas, rockTile, spanAt } from './moria-plan';
import { KINDS, type Placed, WAY_FS, WAY_VS, type WayKind, holesOf, waysGiven, waysOf } from './moria-ways';
import { GLOWS, type Stands, THINGS, type Thing, givenOf, lonesOf, marksOf, pillarsOf, shaded } from './moria-things';

/** Rock goes on so far beyond the map, rooms. */
const BEYOND = 400;
/** What glows is drawn anew at every so manyeth beat of what else moves. */
const SLOWLY = 3;

/** Where a room is so wide (CSS px) and less, all of it is a plan; from the second on nothing is. */
const PLAIN = [9, 28] as const;
/** How much of a plan it is. Even: each step of the wheel changes it as much. */
export const plainOf = (px: number): number => {
  const t = Math.min(1, Math.max(0, Math.log(PLAIN[1] / px) / Math.log(PLAIN[1] / PLAIN[0])));
  return t * t * (3 - 2 * t);
};

/** What of it hangs on the map alone, and takes long. */
interface Made { field: Uint8Array; top: Float32Array; wall: Float32Array; light: Uint8Array; things: Stands[]; ways: Placed[] }
function* madeOf(p: Cells, o: World, pillars: readonly Stands[]): Slow<Made> {
  const { map } = o;
  part('plan');
  const field = yield* fieldOf(p);
  part('walls');
  const { top, wall } = yield* cutOf(p, field);
  yield;
  const ways = yield* waysOf(p, o, field);
  yield;
  shaded(p, field, pillars, FINE);
  yield;
  part('light');
  const { evil, things, lamps } = marksOf(p, map, field);
  yield;
  const light = yield* lightOf(p, field, [...lampsOf(p, map), ...lamps], evil, (c) => /peak of|above the clouds/i.test(map.names[p.room[c]!]!));
  return { field: yield* bytesOf(field), top, wall, light, things: [...pillars, ...things], ways };
}

const MAZARBUL = 37201;
/** What gives light in there by itself: the molten rock, and the sky where one is out under it. */
export function lampsOf(p: Cells, map?: MapData): Lamp[] {
  const out: Lamp[] = [];
  // (Mazarbul's daylight: all over its floor.)
  const lit = map ? p.room.findIndex((r) => r >= 0 && map.extId[r] === MAZARBUL) : -1;
  if (lit >= 0) out.push({ x: p.x0 + (lit % p.w) + 0.5, y: p.y0 + Math.floor(lit / p.w) + 0.5, color: [0.72, 0.80, 0.86], reach: 1.1 });
  for (let c = 0; c < p.room.length; c++) if (p.rooms[p.room[c]!]?.cls === 'lava') out.push({ x: p.x0 + (c % p.w) + 0.5, y: p.y0 + Math.floor(c / p.w) + 0.5, color: [0.62, 0.17, 0.035], reach: 3.6 });
  else if (p.rooms[p.room[c]!]?.cls === 'open') out.push({ x: p.x0 + (c % p.w) + 0.5, y: p.y0 + Math.floor(c / p.w) + 0.5, color: [0.40, 0.50, 0.68], reach: 2.4 });
  return out;
}

/** Each room for the shaders (`uCells`): class and bits, stone, how its sides are open. */
export function told(p: Cells, map: MapData): Uint8Array {
  const out = new Uint8Array(p.w * p.h * 4);
  const wide = new Set(Array.from(plazas(p), ([x, y]) => (y - p.y0) * p.w + x - p.x0));
  for (let c = 0; c < p.room.length; c++) {
    const r = p.rooms[p.room[c]!];
    if (p.chasm[c]) out[c * 4] = CLASS.void;
    if (!r) continue;
    // (In a wide hall, where rooms lie four and four without a wall, no road is marked.)
    const here = [c, c + 1, c + p.w, c + p.w + 1].some((q) => wide.has(q));
    let band = 0;
    // (A band goes on where the next room has one.)
    for (let d = 0; d < 4; d++) if (here ? p.way[c * 4 + d] === WAY.WIDE : r.road && (p.way[c * 4 + d] === WAY.WIDE || p.way[c * 4 + d] === WAY.ARCH) && p.rooms[p.room[c + DY[d]! * p.w + DX[d]!]!]?.road) band |= 1 << d;
    if (r.cls === 'lava') band = Math.max(0, p.isle[c]!);
    // (Where one need not swim: a bit of its own.)
    if (r.cls === 'water') band = map.terrain[p.room[c]!]! >= T.WATER && map.terrain[p.room[c]!]! <= T.UNDERWATER ? 0 : WADE;
    if (r.cls === 'void') r.stone = spanAt(p, map, c);
    out.set([CLASS[r.cls] | (r.balrog ? BIT.balrog : 0) | (r.road ? BIT.road : 0) | (r.round ? BIT.round : 0) | (here && r.cls === 'hall' ? BIT.wide : 0), r.stone, band, 0], c * 4);
  }
  return out;
}

/** The floor of every room, open where a way goes down, and of the ways that go on into the rock: x, y, z; triangles. */
export function floorsOf(p: Cells, map: MapData, ways: readonly Placed[] = []): Float32Array {
  const holes = holesOf(ways);
  const out: number[] = [];
  const flat = (x: number, y: number, x1: number, y1: number, z: number): void => void out.push(x, y, z, x1, y, z, x1, y1, z, x, y, z, x1, y1, z, x, y1, z);
  for (let c = 0; c < p.room.length; c++) {
    const [x, y, z] = [p.x0 + (c % p.w), p.y0 + Math.floor(c / p.w), p.floor[c]!];
    if (p.chasm[c]) flat(x, y, x + 1, y + 1, FLOOR_AT.void);
    if (p.room[c]! < 0) continue;
    // (A room has one way down.)
    const [hole] = holes.get(c) ?? [];
    if (hole) {
      const [a, b, r] = hole;
      const [out4, in4] = [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], [[a - r, b - r], [a + r, b - r], [a + r, b + r], [a - r, b + r]]] as const;
      for (let k = 0; k < 4; k++) {
        const [q, w, e, t] = [out4[k]!, out4[(k + 1) % 4]!, in4[(k + 1) % 4]!, in4[k]!];
        for (const v of [q, w, e, q, e, t]) out.push(v[0], v[1], z);
      }
    } else flat(x, y, x + 1, y + 1, z);
    if (p.way[c * 4 + 2] === WAY.GATE) flat(x + 1, y + 0.1, x + 1.4, y + 0.9, z);
    if (p.way[c * 4 + 3] === WAY.GATE) flat(x - 0.4, y + 0.1, x, y + 0.9, z);
    if (p.way[c * 4] === WAY.STUB) flat(x + 0.3, y + 1, x + 0.7, y + 1.4, z);
    if (p.way[c * 4 + 1] === WAY.STUB) flat(x + 0.3, y - 0.4, x + 0.7, y, z);
    if (p.way[c * 4 + 2] === WAY.STUB) flat(x + 1, y + 0.3, x + 1.4, y + 0.7, z);
    if (p.way[c * 4 + 3] === WAY.STUB) flat(x - 0.4, y + 0.3, x, y + 0.7, z);
  }
  for (const { top } of [islesOf(p), bridgesOf(p, map)]) for (const v of top) out.push(v);
  return Float32Array.from(out);
}

class Moria implements Style {
  // (A hidden door's name in the violet of its bar, and it lies as low as the bar does.)
  readonly look: Look = { plane: true, fit: true, stairs: 26, unnamed: true, low: true, hands: { hidden: { ...HANDS.hidden, ink: '#e6d6ff', halo: 'rgba(38,14,66,0.96)', rim: 3.4 } } };
  readonly height = (): number => 0;
  readonly covers = (): boolean => true;
  readonly top = 1;
  readonly tilt = 52;
  private readonly gl: GL;
  private readonly shelf: Shelf | null;
  private readonly rock: Program;
  private readonly floor: Program;
  private readonly wall: Program;
  private readonly thing: Program;
  private readonly way: Program;
  private readonly connections: Connections;
  private readonly ink: Ink;
  private noise: WebGLTexture | null = null;
  private stone: WebGLTexture | null = null;
  private world: World | null = null;
  private plan: Cells | null = null;
  private work: Slow | null = null;
  private molten: (readonly [x: number, y: number])[] = [];
  private readonly stands: Mesh[] = [];
  private readonly rays: Mesh[] = [];
  private readonly ways: Mesh[] = [];
  private meshes: { top: Mesh; beyond: Mesh; wall: Mesh; isle: Mesh; floor: Mesh } | null = null;
  private maps: { field: WebGLTexture; cells: WebGLTexture; light: WebGLTexture; far: WebGLTexture } | null = null;

  constructor(h: StyleHost) {
    const gl = (this.gl = h.gl);
    this.shelf = h.shelf ?? null;
    this.rock = new Program(gl, 'Moria, rock', TOP_VS, TOP_FS);
    this.floor = new Program(gl, 'Moria, floors', FLOOR_VS, FLOOR_FS);
    this.wall = new Program(gl, 'Moria, walls', WALL_VS, WALL_FS);
    this.thing = new Program(gl, 'Moria, pillars', THING_VS, THING_FS);
    this.way = new Program(gl, 'Moria, ways up and down', WAY_VS, WAY_FS);
    this.ink = new Ink(gl);
    this.connections = new Connections(gl, { ...LAND, height: this.height });
  }
  setWorld(o: World): void {
    this.clear();
    this.world = o;
    this.work = this.make(o);
  }
  prepare(): boolean {
    if (this.work && some(this.work, 4)) this.work = null;
    return this.work === null;
  }
  private *make(o: World): Slow {
    const { gl } = this;
    part('noise');
    this.noise ??= texture(gl, { w: 256, h: 256, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, ...(yield* kept(this.shelf, 'noise', noiseTile)), mips: true, repeat: true });
    yield;
    this.stone ??= yield* textureSlowly(gl, { w: 512, h: 512, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, ...(yield* kept(this.shelf, 'rock', rockTile)), mips: true, repeat: true });
    yield;
    const p = (this.plan = cellsOf(o));
    yield;
    this.molten = Array.from(p.room, (r, c) => (p.rooms[r]?.cls === 'lava' ? [p.x0 + (c % p.w), p.y0 + Math.floor(c / p.w)] as const : null)).filter((q) => q !== null);
    const pillars = pillarsOf(p, o.map);
    const lones = lonesOf(p, o.map);
    yield;
    const made = yield* kept(this.shelf, 'moria', () => madeOf(p, o, pillars));
    part('to the card');
    const { x0, y0, w, h } = p;
    const [x1, y1, B] = [x0 + w - 0.5 / FINE, y0 + h - 0.5 / FINE, BEYOND];
    const [a, b] = [x0 + 0.5 / FINE, y0 + 0.5 / FINE];
    const quad = (x: number, y: number, u: number, v: number): number[] => [x, y, u, y, u, v, x, y, u, v, x, v];
    this.meshes = {
      top: new Mesh(gl, [[0, 2]], made.top),
      beyond: new Mesh(gl, [[0, 2]], new Float32Array([...quad(a - B, b - B, x1 + B, b), ...quad(a - B, y1, x1 + B, y1 + B), ...quad(a - B, b, a, y1), ...quad(x1, b, x1 + B, y1)])),
      wall: new Mesh(gl, [[0, 3], [1, 2]], made.wall),
      isle: new Mesh(gl, [[0, 3], [1, 2]], Float32Array.from([...islesOf(p).side, ...bridgesOf(p, o.map).side])),
      floor: new Mesh(gl, [[0, 3]], floorsOf(p, o.map, made.ways)),
    };
    for (const kind of Object.keys(THINGS) as Thing[]) {
      yield;
      const data = givenOf([...made.things, ...lones], kind);
      if (data.length) (GLOWS.has(kind) ? this.rays : this.stands).push(new Mesh(gl, [[0, 3], [1, 3], [2, 1]], THINGS[kind](), null, [[3, 4], [4, 4]]).give(data));
    }
    for (const kind of Object.keys(KINDS) as WayKind[]) {
      const data = waysGiven(made.ways, kind);
      if (data.length) this.ways.push(new Mesh(gl, [[0, 3], [1, 3], [2, 1]], KINDS[kind](), null, [[3, 4], [4, 4]]).give(data));
    }
    yield;
    const bytes = (w: number, h: number, data: Uint8Array): Slow<WebGLTexture> => textureSlowly(gl, { w, h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data });
    const field = yield* bytes(w * FINE, h * FINE, made.field);
    yield;
    const far = yield* bytes(o.w, o.h, Uint8Array.from(o.dist, (d) => Math.min(255, d * 8)));
    yield;
    const cells = texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: told(p, o.map), filter: gl.NEAREST });
    yield;
    const light = yield* textureSlowly(gl, { w: w * LIT, h: h * LIT, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: made.light });
    this.maps = { field, far, cells, light };
    yield;
    this.connections.make(o);
    yield;
    yield* this.ink.make(o);
  }

  draw(f: Frame): number {
    const { gl } = this;
    const { cam, light } = f;
    const [m, t, p, o] = [this.meshes!, this.maps!, this.plan!, this.world!];
    const common = (q: Program): Program => {
      setLight(q.use(), light, cam.eye, f.you, cam.distance);
      return q.mat4('uView', cam.matrix).set('uPx', cam.scale * cam.dpr).set('uPlain', plainOf(cam.scale)).set('uPlan', p.x0, p.y0, p.w, p.h).set('uGrid', ...gridOf(o))
        .tex('uNoise', 0, this.noise).tex('uField', 1, t.field).tex('uCells', 2, t.cells).tex('uLamps', 3, t.light).tex('uFar', 4, t.far).tex('uRock', 5, this.stone);
    };
    common(this.rock);
    m.top.draw();
    m.beyond.draw();
    common(this.wall);
    m.wall.draw();
    m.isle.draw();
    common(this.floor).set('uLines', f.grid ? 1 : 0);
    m.floor.draw();
    gl.enable(gl.CULL_FACE);
    common(this.way);
    for (const s of this.ways) s.draw();
    common(this.thing);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const s of this.stands) s.draw();
    gl.depthMask(false);
    for (const s of this.rays) s.draw();
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    this.ink.draw(f, null, null, null, null);
    f.cloth();
    this.connections.draw(f);
    f.ground();
    // (Molten rock moves so slowly that few pictures do.)
    return light.live && this.glows(cam.bounds()) ? f.beat * SLOWLY : Infinity;
  }

  /** Molten rock is in the picture. */
  private glows(b: { minX: number; maxX: number; minY: number; maxY: number }): boolean {
    return this.molten.some(([x, y]) => x > b.minX - 1 && x < b.maxX && y > b.minY - 1 && y < b.maxY);
  }

  private clear(): void {
    for (const m of Object.values(this.meshes ?? {}) as Mesh[]) m.dispose();
    for (const t of Object.values(this.maps ?? {}) as WebGLTexture[]) this.gl.deleteTexture(t);
    for (const m of [...this.stands.splice(0), ...this.rays.splice(0), ...this.ways.splice(0)]) m.dispose();
    this.meshes = this.maps = this.plan = this.work = null;
  }
  dispose(): void {
    this.clear();
    for (const p of [this.rock, this.floor, this.wall, this.thing, this.way]) p.dispose();
    this.connections.dispose();
    this.ink.dispose();
    for (const t of [this.noise, this.stone]) if (t) this.gl.deleteTexture(t);
  }
}
export const moria: MakeStyle = (h) => new Moria(h);
