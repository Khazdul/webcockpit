// The board (track `board`): today's map as a finely made board game. Every
// room is a piece on a table with today's tile on it, bevelled, raised a
// little where the land is; walls and doors stand in it, stairs and shafts
// lead up and down, cords go to rooms further away, and the characters stand
// on feet. What stands where is worked out by board-parts.ts, once a map and
// layer; here it is drawn: a dozen instanced meshes, in chunks.
//
// Shadows are worked out in the shaders (a piece knows how high its four
// neighbours are, the table reads the pieces near a place), so that nothing
// is drawn twice and nothing crawls when the map moves.

import type { LoadedTiles } from '../../../src/map/render/renderer';
import { type Cords, type Level, type PartName, CORD, END, PARTS, WALL, buildLevel, cellsOf, cordsOf, linesOf, topsOf } from './board-parts';
import { boardPrograms, clothProgram } from './board-shaders';
import { BoardWeather } from './board-weather';
import { type GL, Floats, Mesh, type Program, texture } from './gl';
import { type Light, setLight } from './light';
import type { Camera } from './camera';
import { type Frame, type Look, type MakeStyle, type SignAt, type Style, type StyleHost, gridOf } from './style';
import { FLAGS, MATTERS } from '../../../src/map/signs';
import { LOOKS, sheetOf } from './symbols';
import { type World, roomOn } from './world';

/** EXT_texture_filter_anisotropic, which both the browser and the app have. */
const ANISOTROPY = 0x84fe;
/** A room this wide (CSS px) has its own signs. */
const FROM = 24;
const now = (): number => performance.now();
/** A colour as light. */
const lin3 = (c: readonly number[]): [number, number, number] => [c[0]! ** 2.2, c[1]! ** 2.2, c[2]! ** 2.2];

type Rgb = readonly [number, number, number];
const srgb = (hex: number): [number, number, number] => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2) as [number, number, number];

/** What the board is made of: slate, iron and brass (the owner's choice of three, 2026-12-24). */
const MADE_OF = {
  /** The table, and the lines set into it. */
  tableA: 0x23272b, tableB: 0x16181b, inlay: 0x6e5c40,
  /** The pieces' sides, and their worn edges. */
  core: 0x6b5d4a, edge: 0xb79a68,
  wall: 0x4b4a4c, border: 0x3c3a38, door: 0xa8622a, hidden: 0x5d5a5a, post: 0xb08a4a, cord: 0xe8dcc0,
  /** How round the bevel is, 0..1, and how much it shines. */
  bevel: 1, shine: 0.5,
} as const;

/** The board is lit so that it can always be read: night is a dim blue, not black, and shadows are short. */
export function boardLight(l: Readonly<Light>): Light {
  const d = l.dir;
  const flat = Math.hypot(d[0], d[1]) || 1;
  const el = Math.min(0.74, Math.max(0.62, Math.asin(d[2])));
  // Never straight from behind the eye, nor along the rows: walls each way need their shadows.
  const dir: [number, number, number] = [(d[0] / flat) * Math.cos(el), Math.max(-0.55, d[1] / flat) * Math.cos(el), Math.sin(el)];
  const n = Math.hypot(...dir);
  // Fog and rain scatter the day's light: it comes from all sides, and day is told from night in any weather.
  const pale = Math.max(0.3 * l.foggy, 0.15 * Math.min(1, l.wet / 0.7)) * (1 - l.night);
  const least = (a: Rgb, b: Rgb): [number, number, number] => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
  const times = (a: Rgb, k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];
  return {
    ...l,
    dir: [dir[0] / n, dir[1] / n, dir[2] / n],
    sun: least(times(l.sun, 0.8), [0.42, 0.52, 0.72]),
    sky: least(times(l.sky, 0.8), [0.24, 0.28, 0.38]).map((v) => v + pale) as [number, number, number],
    ground: least(l.ground, [0.14, 0.14, 0.16]),
    outside: Math.max(l.outside, 0.42),
  };
}

/** A rounded square in rings: at the table, at the shoulder, on the bevel, inside it; and its middle. */
function pieceMesh(gl: GL, round: number): Mesh {
  const v: number[] = [];
  const rings = round > 1 ? 4 : 3;
  const n = round * 4;
  for (let k = 0; k < rings; k++) {
    const ring = rings === 3 && k === 2 ? 3 : k;
    for (let c = 0; c < 4; c++) {
      const [cx, cy] = [[1, 1], [0, 1], [0, 0], [1, 0]][c]!;
      for (let i = 0; i < round; i++) {
        const a = ((c + (round > 1 ? i / (round - 1) : 0.5)) * Math.PI) / 2;
        const s = round > 1 ? 1 : Math.SQRT2;
        v.push(cx!, cy!, Math.cos(a) * s, Math.sin(a) * s, ring);
      }
    }
  }
  v.push(0.5, 0.5, 0, 0, 4);
  const index: number[] = [];
  for (let k = 0; k + 1 < rings; k++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [k * n + i, k * n + ((i + 1) % n)];
      index.push(a, b, b + n, a, b + n, a + n);
    }
  }
  for (let i = 0; i < n; i++) index.push((rings - 1) * n + i, (rings - 1) * n + ((i + 1) % n), rings * n);
  return new Mesh(gl, [[0, 4], [1, 1]], new Float32Array(v), new Uint16Array(index), [[2, 4], [3, 4], [4, 4]]);
}

/** A beam along a side: its profile (which corner of it, `aAt.y`) along two ends, and what closes the ends. */
function beamMesh(gl: GL): Mesh {
  const v: number[] = [];
  const strip = (p: number, q: number, n: [number, number]): void => {
    for (const [a, k] of [[0, p], [1, p], [1, q], [0, p], [1, q], [0, q]] as const) v.push(a, k, 0, n[0], n[1]);
  };
  // 0 foot outside, 1 shoulder outside, 2 top outside, 3 top inside, 4 shoulder inside, 5 foot inside
  strip(0, 1, [-1, 0]);
  strip(1, 2, [-0.7, 0.7]);
  strip(2, 3, [0, 1]);
  strip(3, 4, [0.7, 0.7]);
  strip(4, 5, [1, 0]);
  for (const a of [0, 1]) for (const [i, j, k] of [[0, 1, 5], [1, 4, 5], [1, 2, 4], [2, 3, 4]] as const) for (const q of [i, j, k]) v.push(a, q, a * 2 - 1, 0, 0);
  return new Mesh(gl, [[0, 2], [1, 3]], new Float32Array(v), null, [[2, 4], [3, 4], [4, 4]]);
}

/** Boxes with their sides' directions: x0, y0, z0, x1, y1, z1 each (no floor). */
function boxes(list: readonly (readonly number[])[]): Float32Array {
  const v: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1] of list as readonly [number, number, number, number, number, number][]) {
    const quad = (n: number[], ...p: number[][]): void => { for (const i of [0, 1, 2, 0, 2, 3]) v.push(...p[i]!, ...n); };
    quad([0, 0, 1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    quad([0, -1, 0], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    quad([0, 1, 0], [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
    quad([-1, 0, 0], [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
    quad([1, 0, 0], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  }
  return new Float32Array(v);
}

const QUAD = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
const CORD_STEPS = 18;
/** Where along a cord its pieces meet: closer at its ends, where it bends. */
const bend = (t: number): number => t - (0.75 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);

const DEATH = FLAGS.indexOf('deathtrap');
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Seconds from the land's full light to none. */
const DIMS_S = 0.42;

/** The inlays with what each kind looks like. */
function painted(data: Float32Array): Float32Array {
  const n = data.length / PARTS.inlay;
  const out = new Float32Array(n * (PARTS.inlay + 11));
  for (let i = 0; i < n; i++) {
    const one = data.subarray(i * PARTS.inlay, (i + 1) * PARTS.inlay);
    out.set(one, i * (PARTS.inlay + 11));
    out.set(LOOKS[one[4]!]!, i * (PARTS.inlay + 11) + PARTS.inlay);
  }
  return out;
}

interface Stock {
  level: Level;
  /** Made when they are first drawn; `coarse`: the pieces seen from afar. */
  meshes: Partial<Record<PartName | 'coarse', Mesh>>;
}

class Board implements Style {
  private readonly gl: GL;
  private readonly tiles: () => LoadedTiles | null;
  private readonly progs: Map<string, Program>;
  private readonly ghosts: Mesh;
  private readonly cordMesh: Mesh;
  private readonly endMesh: Mesh;
  private readonly tableMesh: Mesh;
  private readonly footMesh: Mesh;
  private cloth: WebGLTexture | null = null;
  private weaving: Generator<void, void> | null = null;
  private readonly weather: BoardWeather;
  private world: World | null = null;
  private tops: Float32Array = new Float32Array(0);
  private building: Generator<void, Level> | null = null;
  private readonly stock = new Map<number, Stock>();
  private zs: number[] = [];
  private layer = 0;
  /** How bright the land is: all of it, or dimmed round the layer one is on; it takes a moment. */
  private land = 1;
  private cells: { z: number; tex: WebGLTexture } | null = null;
  private cords: { z: number; all: Cords } | null = null;
  private crisp: WebGLTexture | null = null;
  readonly stepped = true;
  /** The rooms' signs are let into the pieces; its stairs and shafts are too small to be made out from afar. */
  readonly look: Look = { signs: true, lit: 'edge', stairs: 34, plane: true, fit: true, signsAt: (cam, fog) => this.signsAt(cam, fog), own: () => this.sheet };
  /** The room whose signs stand round the token (symbols.ts), not on its piece. */
  private mine = -1;
  private sheet: WebGLTexture | null = null;
  private gone = false;
  top = 1.2;

  constructor(h: StyleHost) {
    this.weather = new BoardWeather(h.weather);
    const gl = (this.gl = h.gl);
    this.tiles = h.tiles;
    this.ghosts = new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4]]);
    const strip: number[] = [];
    for (let i = 0; i < CORD_STEPS; i++) for (const [a, s] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) strip.push(bend((i + a!) / CORD_STEPS), s!);
    this.cordMesh = new Mesh(gl, [[0, 2]], new Float32Array(strip), null, [[1, 4], [2, 4], [3, 4], [4, 4]]);
    // A pin's head (a low dome) and an arrow's, both with their directions; `aAt.w` says which.
    const end: number[] = [];
    const N = 8;
    const dome = (i: number, k: number): number[] => {
      const [a, e] = [(i / N) * 2 * Math.PI, (k / 2) * (Math.PI / 2)];
      const n = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)];
      return [n[0]! * 0.052, n[1]! * 0.052, n[2]! * 0.052, 0, ...n];
    };
    for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) end.push(...dome(i, k), ...dome(i + 1, k), ...dome(i + 1, k + 1), ...dome(i, k), ...dome(i + 1, k + 1), ...dome(i, k + 1));
    const tip = [0.1, 0, 0.03], back = [-0.09, 0, 0.03], ridge = [-0.05, 0, 0.075];
    for (const s of [1, -1]) {
      const wing = [-0.11, s * 0.1, 0.03];
      for (const p of [tip, wing, ridge]) end.push(...p, 1, 0.25, s * 0.55, 0.8);
      for (const p of [wing, back, ridge]) end.push(...p, 1, -0.6, s * 0.2, 0.75);
    }
    this.endMesh = new Mesh(gl, [[0, 4], [1, 3]], new Float32Array(end), null, [[2, 4], [3, 4]]);
    this.tableMesh = new Mesh(gl, [[0, 2]], QUAD);
    // A foot that a character stands on: rings of a turned piece.
    const foot: number[] = [];
    const turned = [[1, 0], [1, 0.42], [0.86, 0.62], [0.5, 0.72], [0.42, 1], [0, 1]] as const;
    for (let i = 0; i < 24; i++) {
      for (let k = 0; k + 1 < turned.length; k++) {
        const [r0, z0] = turned[k]!;
        const [r1, z1] = turned[k + 1]!;
        const l = Math.hypot(z1 - z0, r0 - r1) || 1;
        const p = (j: number, r: number, z: number): number[] => { const a = (j / 24) * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, z, (Math.cos(a) * (z1 - z0)) / l, (Math.sin(a) * (z1 - z0)) / l, (r0 - r1) / l]; };
        foot.push(...p(i, r0, z0), ...p(i + 1, r0, z0), ...p(i + 1, r1, z1), ...p(i, r0, z0), ...p(i + 1, r1, z1), ...p(i, r1, z1));
      }
    }
    this.footMesh = new Mesh(gl, [[0, 3], [1, 3]], new Float32Array(foot), null, [[2, 4], [3, 4]]);
    this.progs = boardPrograms(gl);
    void sheetOf(gl, () => this.gone).then((t) => {
      this.sheet = t;
      if (t) h.changed();
    });
  }

  // ------------------------------------------------------------ the heights

  readonly height = (x: number, y: number): number => {
    const o = this.world;
    if (!o) return 0;
    let r = roomOn(o, x, y, this.layer);
    if (r < 0 && this.layer !== 0) r = roomOn(o, x, y, 0);
    return r < 0 ? 0 : this.tops[r]!;
  };
  readonly heightOf = (room: number, x: number, y: number): number => {
    const z = this.world?.map.z[room] ?? this.layer;
    return z === this.layer || z === undefined ? this.height(x, y) : this.layer === 0 && z > 0 ? z * 0.9 : this.tops[room]!;
  };

  // ---------------------------------------------------------------- the table

  /** The table's material, made once by the graphics card, a strip at a time: a square that repeats, colour and how it leans. */
  private *weave(): Generator<void, void> {
    const { gl } = this;
    const look = MADE_OF;
    const S = 1024;
    const STRIP = 128;
    const p = clothProgram(gl);
    while (!p.done) yield;
    const m = new Mesh(gl, [[0, 2]], QUAD);
    const tex = texture(gl, { w: S, h: S, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null, repeat: true });
    const fbo = gl.createFramebuffer()!;
    try {
      for (let y = 0; y < S; y += STRIP) {
        yield;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.viewport(0, 0, S, S);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, y, S, STRIP);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        p.use().set('uA', ...srgb(look.tableA)).set('uB', ...srgb(look.tableB));
        m.draw();
        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      yield;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, ANISOTROPY, 8);
      this.cloth = tex;
    } finally {
      p.dispose();
      m.dispose();
      gl.deleteFramebuffer(fbo);
      if (!this.cloth) gl.deleteTexture(tex);
    }
  }

  // ------------------------------------------------------------- getting ready

  setWorld(o: World): void {
    this.drop();
    this.world = o;
    this.tops = topsOf(o);
    this.top = this.tops.reduce((a, b) => Math.max(a, b), 0) + WALL + 0.05;
    this.zs = [...o.map.layers.keys()].sort((a, b) => Math.abs(a) - Math.abs(b));
    this.building = null;
  }
  prepare(): boolean {
    const o = this.world;
    if (!o) return true;
    const until = now() + 5;
    if (!this.cloth) {
      (this.weaving ??= this.weave()).next();
      return false;
    }
    this.weaving = null;
    while (now() < until) {
      const z = this.zs.find((l) => !this.stock.has(l));
      if (z === undefined) {
        // (The cords in a step of their own.)
        if (this.cords) return true;
        if (now() > until - 4) return false;
        this.tie(this.layer);
        return false;
      }
      this.building ??= buildLevel(o, z, this.tops);
      const got = this.building.next();
      if (!got.done) continue;
      this.building = null;
      this.stock.set(z, { level: got.value, meshes: {} });
    }
    return false;
  }
  /** The cords of a layer. */
  private tie(z: number): void {
    if (this.cords?.z === z) return;
    const o = this.world!;
    this.layer = z;
    const a = cordsOf(o, z, (r) => (o.map.z[r] === z ? this.tops[r]! : this.heightOf(r, 0, 0)));
    const b = linesOf(o.map, z, this.height);
    const join = (p: Float32Array, q: Float32Array): Float32Array => {
      const s = new Float32Array(p.length + q.length);
      s.set(p);
      s.set(q, p.length);
      return s;
    };
    this.cords = { z, all: { cords: join(a.cords, b.cords), ends: join(a.ends, b.ends), rooms: a.rooms, endOf: a.endOf } };
  }
  private drop(): void {
    for (const s of this.stock.values()) for (const m of Object.values(s.meshes)) m.dispose();
    this.stock.clear();
    if (this.cells) this.gl.deleteTexture(this.cells.tex);
    this.cells = this.cords = null;
  }

  // ----------------------------------------------------------------- a frame

  draw(f: Frame): number {
    const { gl } = this;
    const look = MADE_OF;
    const o = this.world!;
    const { cam } = f;
    this.layer = f.layer;
    this.mine = cam.scale >= FROM && f.scene.room !== null && o.map.z[f.scene.room] === f.layer ? f.scene.room : -1;
    const px = cam.scale * cam.dpr * (f.w / Math.max(1, cam.w * cam.dpr));
    const light = boardLight(f.light);
    this.weather.step(f.light, f.dt, f.still && !f.hop);
    const tiles = this.tiles();
    if (tiles && this.crisp !== tiles.a128) {
      // Seen from aside the tiles need finer mipmaps along the way than across; on the flat map it changes nothing.
      this.crisp = tiles.a128;
      for (const t of [tiles.a128, tiles.a64]) {
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, ANISOTROPY, 8);
      }
    }
    if (this.cells?.z !== f.layer) {
      if (this.cells) gl.deleteTexture(this.cells.tex);
      this.cells = { z: f.layer, tex: texture(gl, { w: o.w, h: o.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: cellsOf(o, f.layer, this.tops), filter: gl.NEAREST }) };
    }
    this.tie(f.layer);
    // A wall right before the eye leaves a tenth of a room of the floor behind it hidden, no more.
    const back = [cam.eye.x - cam.x, cam.eye.y - cam.y] as const;
    const flat = Math.hypot(...back) || 1;
    const sink = [back[0] / flat, back[1] / flat, Math.min(1, Math.max(0.3, (0.1 * Math.tan(cam.pitch)) / WALL))] as const;
    const use = (name: string, seen = 1): Program => {
      const p = this.progs.get(name)!.use().mat4('uView', cam.matrix);
      p.set('uSink', ...sink).set('uGrid', ...gridOf(o)).tex('uCells', 2, this.cells!.tex).set('uUnder', seen < 1 ? 1 : 0);
      setLight(p, light, cam.eye, f.you, cam.distance);
      this.weather.set(p, px / cam.dpr);
      p.set('uHere', 1, seen, px, tiles ? 1 : 0).set('uBevel', look.bevel).set('uShine', look.shine).set('uCore', ...srgb(look.core)).set('uEdge', ...srgb(look.edge));
      if (tiles) {
        p.tex('uTiles', 0, tiles.a128, gl.TEXTURE_2D_ARRAY).tex('uTrails', 1, tiles.a64, gl.TEXTURE_2D_ARRAY);
        p.set('uTintDark', ...lin3(tiles.dark)).set('uTintSun', ...lin3(tiles.noSundeath));
      }
      return p;
    };
    const b = cam.bounds();
    const inView = (x0: number, y0: number, x1: number, y1: number): boolean => x0 < b.maxX && x1 > b.minX && y0 < b.maxY && y1 > b.minY;

    // The layer one is on, and round it the land: dimmed, open where that layer's rooms are.
    const lands = f.layer === 0 ? 1 : f.layer < 0 ? 0.12 : 0.34;
    const step = f.dt / DIMS_S;
    this.land = f.still ? lands : lands > this.land ? Math.min(lands, this.land + step) : Math.max(lands, this.land - step);
    const shown: [Stock, number][] = [];
    for (const z of f.layer === 0 ? [0] : [f.layer, 0]) {
      const s = this.stock.get(z);
      if (s) shown.push([s, z === 0 ? this.land : 1]);
    }
    for (const [s, seen] of shown) {
      use('piece', seen);
      this.part(s, 'piece', inView, px <= 46);
      if (px > 5) {
        const p = use('beam', seen);
        for (const k of ['wall', 'border', 'door', 'hidden', 'post'] as const) p.set(`u${k[0]!.toUpperCase()}${k.slice(1)}`, ...srgb(look[k]));
        this.part(s, 'beam', inView);
        use('stair', seen).set('uHatch', 0);
        this.part(s, 'stair', inView);
        use('stair', seen).set('uHatch', 1).set('uDoor', ...srgb(look.door));
        this.part(s, 'hatch', inView);
      }
    }
    const mid = o.map.bounds;
    use('table').set('uBox', b.minX - 2, b.minY - 2, b.maxX + 2, b.maxY + 2).set('uTableZ', 0)
      .set('uEdgeBox', (mid.minX + mid.maxX + 1) / 2, (mid.minY + mid.maxY + 1) / 2, (mid.maxX - mid.minX + 1) / 2 + 9, (mid.maxY - mid.minY + 1) / 2 + 9)
      .set('uInlay', ...srgb(look.inlay)).tex('uCloth', 3, this.cloth);
    this.tableMesh.draw();

    f.cloth();
    // What lies on the pieces.
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const own = this.mine < 0 ? [1e6, 1e6] as const : [o.map.x[this.mine]!, o.map.y[this.mine]!] as const;
    for (const [here, seen] of px > 5 ? shown : []) {
      use('shaft', seen);
      this.part(here, 'shaft', inView);
      if (tiles) {
        use('sign', seen).set('uAsIs', tiles.streamsAsIs ? 1 : 0);
        this.part(here, 'sign', inView);
      }
      if (this.sheet) {
        use('inlay', seen).set('uTurn', Math.cos(cam.yaw), Math.sin(cam.yaw)).set('uWide', px / cam.dpr, MATTERS).set('uOwn', own[0], own[1]).tex('uSheet', 3, this.sheet);
        this.part(here, 'inlay', inView);
      }
      use('bead', seen);
      this.part(here, 'bead', inView);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.feet(f, use, px);
    gl.enable(gl.BLEND);
    f.ground();
    gl.enable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // (From afar they go slowly: a maze is a crust of them.)
    const fade = Math.min(1, Math.max(0, (px / cam.dpr - 7) / 7));
    if (fade > 0) this.strings(f, use, inView, fade);
    // The layers above the land, as glass.
    for (const { level } of f.layer === 0 ? this.stock.values() : []) {
      if (level.z <= f.layer) continue;
      gl.depthMask(false);
      use('ghost').set('uLift', (level.z - f.layer) * 0.9);
      const all = level.parts.piece.data;
      const at: number[] = [];
      for (let i = 0; i < all.length; i += PARTS.piece) if (inView(all[i]!, all[i + 1]!, all[i]! + 1, all[i + 1]! + 1)) at.push(all[i]!, all[i + 1]!, 0, 0);
      this.ghosts.give(new Float32Array(at)).draw();
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
    return this.land === lands ? this.weather.wait(px / cam.dpr) : 0;
  }

  /** A foot under every character, in their colour. */
  private feet(f: Frame, use: (name: string) => Program, px: number): void {
    if (!f.feet.length) return;
    const v = new Floats();
    for (const q of f.feet) {
      // As large as the token on it (overlay.ts), which never gets too small to see.
      const size = q.size / (px / f.cam.dpr);
      v.push(q.x, q.y, q.z, size, ((q.color >> 16) & 255) / 255, ((q.color >> 8) & 255) / 255, (q.color & 255) / 255, 1);
    }
    use('foot');
    this.footMesh.give(v.data).draw();
  }

  /** Cords to rooms further away, their shadows and their ends. */
  private strings(f: Frame, use: (name: string) => Program, inView: (x0: number, y0: number, x1: number, y1: number) => boolean, fade: number): void {
    const { gl } = this;
    const { cords, ends, rooms, endOf } = this.cords!.all;
    const { ties } = f;
    // (The map's own lines are not connections.)
    const share = (k: number): number => (k * 2 < rooms.length ? ties.share(rooms[k * 2]!, rooms[k * 2 + 1]!) : 1);
    const shareOf = (end: number): number => (end < endOf.length ? share(endOf[end]!) : 1);
    const pick = (all: Float32Array, size: number, seen: (i: number) => boolean): Float32Array => {
      const at: number[] = [];
      for (let i = 0; i < all.length; i += size) if (seen(i)) at.push(i);
      const out = new Float32Array(at.length * size);
      at.forEach((i, n) => out.set(all.subarray(i, i + size), n * size));
      return out;
    };
    const seenCord = (i: number): boolean => share(i / CORD) > 0 && inView(Math.min(cords[i]!, cords[i + 4]!) - 1, Math.min(cords[i + 1]!, cords[i + 5]!) - 1, Math.max(cords[i]!, cords[i + 4]!) + 1, Math.max(cords[i + 1]!, cords[i + 5]!) + 1);
    const c = pick(cords, CORD, seenCord);
    const seenEnd = (i: number): boolean => shareOf(i / END) > 0 && inView(ends[i]! - 0.2, ends[i + 1]! - 0.2, ends[i]! + 0.2, ends[i + 1]! + 0.2);
    const e = pick(ends, END, seenEnd);
    // (4 and 3: as 0 and 1, from the room one stands in or points at. What is after the point: how much of it is not there.)
    const less = (n: number): number => 0.4 * (1 - n);
    for (let i = 0, n = 0; i < ends.length; i += END) {
      if (!seenEnd(i)) continue;
      e[n + 4] = e[n + 4]! + less(shareOf(i / END));
      n += END;
    }
    for (let i = 0, n = 0; i < cords.length; i += CORD) {
      if (!seenCord(i)) continue;
      const k = i / CORD;
      if (k * 2 < rooms.length && ties.whole(rooms[k * 2]!, rooms[k * 2 + 1]!) > 0.5) c[n + 12] = c[n + 12] === 1 ? 3 : 4;
      c[n + 12] = c[n + 12]! + less(share(k));
      n += CORD;
    }
    this.cordMesh.give(c);
    gl.depthMask(false);
    for (const shade of [1, 0]) {
      const p = use('cord').set('uPx', f.w / 2, f.h / 2).set('uCord', ...srgb(MADE_OF.cord)).set('uShade', shade).set('uFade', fade);
      p.set('uSunDir_', ...boardLight(f.light).dir);
      this.cordMesh.draw();
    }
    gl.depthMask(true);
    use('end').set('uCord', ...srgb(MADE_OF.cord)).set('uFade', fade);
    this.endMesh.give(e).draw();
  }

  /** Where the signs are, as board-shaders.ts' `inlay` has them. */
  private *signsAt(cam: Camera, fog: { at(x: number, y: number): number } | null): Generator<SignAt> {
    yield* this.platesOf(this.layer, cam, fog);
    // (Of the land round another layer only those that say one dies there.)
    if (this.layer !== 0) yield* this.platesOf(0, cam, fog, true);
  }
  private *platesOf(z0: number, cam: Camera, fog: { at(x: number, y: number): number } | null, deadly = false): Generator<SignAt> {
    const px = cam.scale;
    const here = this.stock.get(z0);
    if (px <= 9 || !here || !this.sheet) return;
    const { map } = this.world!;
    const [mx, my] = this.mine >= 0 && map.z[this.mine] === z0 ? [map.x[this.mine]!, map.y[this.mine]!] : [NaN, NaN];
    const { chunks, parts } = here.level;
    const { data, starts } = parts.inlay;
    const b = cam.bounds();
    const [c, s] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
    for (let i = 0; i < chunks.length; i++) {
      const [x0, y0, x1, y1] = chunks[i]!.box;
      if (x1 < b.minX || x0 > b.maxX || y1 < b.minY || y0 > b.maxY) continue;
      for (let k = starts[i]! * PARTS.inlay; k < starts[i + 1]! * PARTS.inlay; k += PARTS.inlay) {
        const [x, y, z, , kind, u, v, half, cx, cy, which] = data.subarray(k, k + PARTS.inlay) as unknown as number[] as [number, number, number, number, number, number, number, number, number, number, number];
        if ((x === mx && y === my) || (deadly && (kind !== DEATH || roomOn(this.world!, x, y, this.layer) >= 0)) || x < b.minX - 1 || x > b.maxX || y < b.minY - 1 || y > b.maxY) continue;
        if (which % 4 ? px < 28 : kind > MATTERS && px < 16) continue;
        if (fog && fog.at(x, y) <= 0.5) continue;
        const near = Math.max(smooth(25.5, 28, px), which > 3 ? smooth(16, 19, px) : 0);
        const p = cam.project(x + 0.5 + (cx - 0.5 + c * u - s * v) * near, y + 0.5 + (cy - 0.5 + s * u + c * v) * near, z);
        if (!p || p.x < -20 || p.y < -20 || p.x > cam.w + 20 || p.y > cam.h + 20) continue;
        yield [p.x, p.y, ((1 - near) * Math.min(0.31, Math.max(0.25, half * 1.25)) * Math.min(1.3, Math.max(1, 24 / px)) + near * half) * cam.scaleAt(p.d) * (kind === DEATH ? 1 : 0.9) + (kind === DEATH ? 3 : 0), roomOn(this.world!, x, y, z0), FLAGS[kind]];
      }
    }
  }

  private shape(name: PartName | 'coarse'): Mesh {
    const { gl } = this;
    const box = (list: number[][]): Mesh => new Mesh(gl, [[0, 3], [1, 3]], boxes(list), null, [[2, 4], [3, 4]]);
    switch (name) {
      case 'piece': return pieceMesh(gl, 4);
      case 'coarse': return pieceMesh(gl, 1);
      case 'beam': return beamMesh(gl);
      case 'inlay': return new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4], [2, 4], [3, 3], [4, 2], [5, 3], [6, 3], [7, 3]]);
      case 'sign': case 'shaft': return new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4], [2, 4]]);
      case 'bead': return new Mesh(gl, [[0, 2]], QUAD, null, [[1, 4], [2, 4], [3, 1]]);
      case 'stair': return box([0, 1, 2, 3].map((i) => [0, i * 0.25, 0, 1, 1, (i + 1) * 0.25]));
      case 'hatch': return box([[0, 0, 0, 1, 1, 1]]);
    }
  }
  /** Draws those of a part that may be in sight: chunks that follow each other go together. */
  private part({ level, meshes }: Stock, name: PartName, inView: (x0: number, y0: number, x1: number, y1: number) => boolean, coarse = false): void {
    const { data, starts } = level.parts[name];
    if (!data.length) return;
    const shape = coarse ? 'coarse' : name;
    const m = (meshes[shape] ??= this.shape(shape).give(name === 'inlay' ? painted(data) : data));
    let first = 0;
    let n = 0;
    level.chunks.forEach(({ box }, i) => {
      if (!inView(...box)) return;
      const [a, b] = [starts[i]!, starts[i + 1]!];
      if (a !== first + n) {
        if (n) m.draw(first, n);
        [first, n] = [a, 0];
      }
      n += b - a;
    });
    if (n) m.draw(first, n);
  }

  dispose(): void {
    this.gone = true;
    if (this.sheet) this.gl.deleteTexture(this.sheet);
    this.drop();
    this.weaving?.return();
    for (const p of this.progs.values()) p.dispose();
    for (const m of [this.ghosts, this.cordMesh, this.endMesh, this.tableMesh, this.footMesh]) m.dispose();
    if (this.cloth) this.gl.deleteTexture(this.cloth);
  }
}
export const board: MakeStyle = (h) => new Board(h);
