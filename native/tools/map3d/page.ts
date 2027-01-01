// The map in 3D in a browser, for looking at its styles: tools/map3d/look.mjs
// opens it and takes pictures. The same code as the app's thread runs, with a
// canvas for the picture and for the names.
import { LEVEL, LEVEL_NAMES } from '../../core/map3d/levels';
import { readMm2, inflateZlib } from '../../../src/map/mm2';
import { LAB } from '../../core/lab';
import { StyledRenderer } from '../../core/map3d/styled';
import { litRooms } from '../../core/map-layers';
import { STYLES } from '../../core/map3d/index';
import { assetResolver } from '../../../src/map/assets';
import { overlayFor } from '../../../src/map/tilesets';
import { NOON, lightOf } from '../../core/map3d/light';
import { LANDS } from '../../core/map3d/atlas-lands';
import { setGrey } from '../../core/map3d/land/grey';
import { OUTSIDE, worldOf } from '../../core/map3d/world';
import { type Scene, EMPTY_SCENE } from '../../../src/map/scene';
import { Fog } from '../../core/fog/fog';
import { rowsOf } from '../../core/fog/memory';
import { type Drawing, spoken } from '../../core/map3d/labels';
import { findRooms, placeOf, wayTo } from '../../../src/map/find';
import { PINS, PIN_COLORS } from '../../../src/map/own-notes';
import { signSvg } from '../../../src/map/pins';
import { type View, centredOn, pxPerRoom } from '../../../src/map/view';
import { passes, passesOf } from './passes';
import { Program } from '../../core/map3d/gl';

// (`?loose`: the programs as Windows has them, core/map3d/loops.ts.)
Program.loose = new URLSearchParams(location.search).has('loose');

const pad = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
/** The signs of guide.ts, drawn beforehand (a page draws an SVG in its own time). */
const signs = new Map<string, HTMLImageElement>();
const readySigns = (names: readonly string[]): Promise<unknown> => Promise.all(names.map(signSvg).filter((s) => !signs.has(s)).map(async (s) => {
  const i = new Image();
  i.src = `data:image/svg+xml,${encodeURIComponent(s)}`;
  await i.decode();
  signs.set(s, i);
}));
/** Reads back the one kind of SVG labels.ts writes, and the signs. */
const drawing: Drawing = (svg, w, h) => {
  pad.canvas.width = w;
  pad.canvas.height = h;
  const sign = signs.get(svg);
  if (sign) pad.drawImage(sign, 0, 0, w, h);
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  for (const t of doc.querySelectorAll('rect')) {
    const [x, y, u, v] = ['x', 'y', 'width', 'height'].map((n) => Number(t.getAttribute(n))) as [number, number, number, number];
    pad.fillStyle = t.getAttribute('fill')!;
    pad.fillRect(x, y, u, v);
  }
  for (const t of doc.querySelectorAll('text')) {
    const a = (n: string) => t.getAttribute(n) ?? '';
    pad.font = `${a('font-style')} ${a('font-weight')} ${a('font-size')}px "${a('font-family')}", monospace`;
    pad.letterSpacing = `${a('letter-spacing') || 0}px`;
    pad.textAlign = a('text-anchor') === 'start' ? 'left' : 'center';
    pad.lineJoin = 'round';
    if (a('fill') === 'none') {
      pad.strokeStyle = a('stroke');
      pad.lineWidth = Number(a('stroke-width'));
      pad.strokeText(t.textContent!, Number(a('x')), Number(a('y')));
    } else {
      pad.fillStyle = a('fill');
      pad.fillText(t.textContent!, Number(a('x')), Number(a('y')));
    }
  }
  const d = pad.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) {
    for (let k = 0; k < 3; k++) data[i + k] = (d[i + k]! * d[i + 3]!) / 255;
    data[i + 3] = d[i + 3]!;
  }
  return { width: w, height: h, data };
};

// (The flat map's signs ask the app's own way: map-over.ts.)
Object.assign(globalThis, { host: { drawing: (svg: string, w: number, h: number) => { const p = drawing(svg, w, h); return [p.width, p.height, p.data]; } } });

/** A film goes on from a shot: `sky` at times (s) with what is between them, `walk`: from its room to another, a room each `pace` ms, `px`: how near, at the start and at the end. */
interface Film {
  seconds: number;
  /** The second of the land's clock it begins at. */
  from?: number;
  fps?: number;
  sky?: [number, Partial<typeof NOON>][];
  walk?: { to: string; pace: number };
  px?: [number, number];
  /** Turned so far (radians) from its start to its end, evenly. */
  turn?: number;
  /** The parchment is unrolled at its start. */
  unroll?: boolean;
  /** With `places`: at which second each room is entered (name, #index, @x,y or its number in the file, `=17903`). */
  steps?: [number, string][];
}
let last: { view: { x: number; y: number; zoom: number; layer: number }; scene: Scene } | null = null;
let reel: { rooms: number[]; from: number } | null = null;
function frame(f: Film, i: number): string {
  const { view, scene } = last!;
  if (!reel) console.log(`film: ${f.walk ? wayTo(map, scene.room!, find(f.walk.to))?.rooms.length : 0} rooms`);
  reel ??= { rooms: f.walk ? [scene.room!, ...(wayTo(map, scene.room!, find(f.walk.to))?.rooms ?? []).filter((q) => q !== scene.room)] : [], from: performance.now() };
  const t = i / (f.fps ?? 30);
  tick = reel.from + (f.from ?? 60) * 1000 + t * 1000;
  r.still = false;
  if (f.unroll && i === 0) {
    const { style } = (r as unknown as { on: { style: { began?: number; draw(q: { time: number }): number } } }).on;
    const { draw } = style;
    style.draw = (q) => {
      style.began = q.time;
      style.draw = draw;
      return style.draw(q);
    };
  }
  if (f.sky) {
    const k = Math.max(0, f.sky.findLastIndex(([at]) => at <= t));
    const [a, b] = [f.sky[k]!, f.sky[k + 1] ?? f.sky[k]!];
    const g = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0;
    const now: Record<string, unknown> = { ...NOON, ...a[1] };
    for (const n of ['sun', 'day', 'moon', 'moonU', 'late'] as const) {
      const [u, v] = [Number(now[n] ?? 0), Number((b[1] as Record<string, unknown>)[n] ?? now[n] ?? 0)];
      now[n] = u < 0 || v < 0 ? u : u + (v - u) * g;
    }
    r.setSky(now as unknown as typeof NOON);
  }
  const zoom = f.px ? (f.px[0] * (f.px[1] / f.px[0]) ** Math.min(1, t / f.seconds)) / pxPerRoom(1, 0) : view.zoom;
  if (f.turn && i > 0) r.cam.turn(-f.turn / (f.seconds * (f.fps ?? 30)) / 0.0065, 0);
  if (f.walk) {
    const at = Math.min(reel.rooms.length - 1, Math.max(0, Math.floor(((t - 1.5) * 1000) / f.walk.pace)));
    const room = reel.rooms[at]!;
    r.setScene({ ...scene, room });
    r.render({ ...centredOn(r.placed(map, room), view, room), zoom });
  } else if (f.steps) {
    const room = find(f.steps.findLast(([at]) => at <= t)![1]);
    r.setScene({ ...scene, room });
    r.render({ ...centredOn(r.placed(map, room), view, room), zoom });
  } else r.render({ ...view, zoom });
  if (i + 1 >= f.seconds * (f.fps ?? 30)) [tick, reel, r.still] = [0, null, true];
  return canvas.toDataURL('image/jpeg', 0.94);
}
Object.assign(window, { frame });

/** The same moment with the light under fireflies and without: how many dots are lighter, by how much one is darker, and the sharpest edge the light has on land that is even. */
function poolsAt(seconds: number[], name: (typeof LEVEL_NAMES)[number], render: () => void): object {
  const level = LEVEL[name] as { pools: boolean };
  const [w, h] = [canvas.width, canvas.height];
  const all = { lighter: 0, darker: 0, edge: 0, at: [0, 0, 0] };
  const read = (on: boolean): Uint8Array => {
    level.pools = on;
    const to = new Uint8Array(w * h * 4);
    render();
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, to);
    return to;
  };
  for (const s of seconds) {
    tick = s * 1000;
    render();
    const [a, b] = [read(true), read(false)];
    level.pools = true;
    const light = new Int16Array(w * h), under = new Int16Array(w * h);
    for (let i = 0; i < w * h; i++) {
      for (let k = 0; k < 3; k++) {
        const d = a[i * 4 + k]! - b[i * 4 + k]!;
        all.darker = Math.max(all.darker, -d);
        light[i]! += d;
        under[i]! += b[i * 4 + k]!;
      }
      if (light[i]! > 0) all.lighter++;
    }
    let worst = 0;
    // (What stands before the light, a tree or a stone, has an edge of its own: only where the land is even is an edge the light's.)
    for (let i = 3 * w; i < w * (h - 3); i++) for (const to of [1, w]) {
      const leap = Math.abs(light[i]! - light[i + to]!);
      if (leap <= worst) continue;
      let even = true;
      for (let q = -2; q < 3; q++) if (Math.abs(under[i + q * to]! - under[i + (q + 1) * to]!) > 14) even = false;
      if (even) worst = leap;
      if (even && leap > all.edge) [all.edge, all.at] = [leap, [s, i % w, h - 1 - Math.floor(i / w)]];
    }
    if (all.at[0] !== s && s !== seconds[0]) continue;
    const show = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = show.getContext('2d')!, d = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) d.data[(y * w + x) * 4 + k] = k === 3 ? 255 : 6 * (a[((h - 1 - y) * w + x) * 4 + k]! - b[((h - 1 - y) * w + x) * 4 + k]!);
    c.putImageData(d, 0, 0);
    Object.assign(window, { picture: show.toDataURL('image/png') });
  }
  tick = 0;
  return all;
}

interface Shot {
  /** Bree, Moria and Rivendell have maps of their own (as in the app when nothing is switched off). `inside`: with `at` as x, y, the map that this room is on. */
  places?: boolean;
  inside?: string;
  style?: 'flat' | 'land' | 'board' | 'parchment';
  /** CSS size and device px to one. */
  w?: number; h?: number; dpr?: number;
  /** Where: a room's name (its first), `#index`, the room at `@x,y`, or x, y (nobody is there). */
  at?: string | [number, number];
  /** Among the rooms of that name. */
  n?: number;
  /** View.zoom, or px a room. */
  zoom?: number;
  px?: number;
  yaw?: number; tilt?: number;
  /** From straight above (Camera.face). */
  top?: boolean;
  sky?: Partial<typeof NOON>;
  you?: boolean;
  path?: number;
  /** The mouse rests on the room so many east and north of it. */
  over?: [number, number];
  /** The way from there to a room (its name or #index), where its light is (0..1), pins on that many of its rooms, and the room that is pointed at. */
  way?: string; light?: number; pins?: number; spot?: string;
  /** What a search from there finds (src/map/find.ts), marked; `herb:sage`. */
  found?: string;
  time?: number;
  /** The second the land's moving things stand at. */
  second?: number;
  /** A tileset's id (src/map/tilesets.ts). */
  tiles?: string;
  /** Others in rooms so many steps along the way, and who they are (tokens of public/tokens); the player's own health. */
  group?: number[];
  tokens?: boolean;
  hp?: number;
  /** Marks some rooms along the way. */
  marks?: number[];
  /** Fog of war; `seen`: how many steps somebody has wandered from the Prancing Pony, or rooms by name to walk between; `enter`: ms since the room was entered. */
  fog?: boolean;
  seen?: number | string[];
  enter?: number;
  back?: [number, number, number];
  /** Nothing on top of the land: no token, signs, names. */
  bare?: boolean;
  /** The room grid; as in the app, on when nothing is said. */
  grid?: boolean;
  /** Land without rooms greyed; as in the app, on when nothing is said. */
  grey?: boolean;
  /** The map's own names; written when nothing is said. */
  names?: boolean;
  /** Connections; as in the app when nothing is said. */
  ties?: 'off' | 'near' | 'all';
  /** How much the grid's lines stand out from the ground (`contrast` below). */
  lines?: boolean;
  /** The map's layers (core/map-layers.ts). */
  layers?: string[];
  /** Draws so many frames and says how long each took. */
  bench?: number;
  /** How long each part of the making took: work and time, ms. */
  parts?: boolean;
  /** A hand turns the view to and fro for so many seconds: pictures a second, how long each took, the dots there was time for (pace.ts); then how long until all are there. */
  turn?: number;
  /** The page does not show it meanwhile: laying it out costs the card as well, as the app's window does. */
  unseen?: boolean;
  /** And the picture kept is one of those from the turning, not one at rest. */
  turned?: boolean;
  /** Draws so many frames and says how long the card had each pass of them (./passes.ts). */
  passes?: number;
  /** Those are of a view that a hand turns, with so many of the dots each way (pace.ts). */
  coarse?: number;
  /** Ways to draw it that take turns meanwhile: `globalThis.TRY` says which. */
  tries?: string[];
  /** The scale changes too, picture by picture. */
  benchZoom?: boolean;
  /** Says of each of those pictures when it was done (ms since 1970) and how long it took: to lay beside the card's clock. */
  each?: boolean;
  /** Stands so many seconds as the app would, a picture whenever it asks for one: how many, and how long they kept the card in a second. */
  rest?: number;
  /** While it rests the hour goes on: so far of the day (`sun`) every so many seconds. */
  hours?: [number, number];
  /** As on the battery. */
  battery?: boolean;
  /** `bench` with the wind on. */
  sways?: boolean;
  /** The quality on Auto, beginning at `fine`; `even`: with so many dots each way from the start (pace.ts, `Even`). */
  auto?: boolean;
  even?: number;
  /** Which of LEVEL_NAMES (core/map3d/levels.ts); 2, High, when nothing is said. */
  fine?: number;
  /** At each of these seconds: what the light under fireflies does to the picture (pools.mjs), and in place of the picture that light, six times over. */
  pools?: number[];
}

const canvas = document.querySelector('canvas')!;
const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true })!;
for (const e of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_texture_filter_anisotropic']) gl.getExtension(e);
let errors: string[] = [];
let clock = 0;
const fog = new Fog({ post: () => {}, now: () => (clock ? clock : performance.now()), redraw: () => {}, hash: () => 'x' });
fog.still = true;
let asks = 0;
/** The clock of a film, ms; 0: the real one. */
let tick = 0;
/** The computer is on its battery (`battery` in a shot: calmer at rest). */
let battery = false;
const r = new StyledRenderer({
  gl, fog, drawing, styles: STYLES, onChange: () => void asks++, mains: () => !battery, facing: () => {}, now: () => tick || performance.now(), failed: (w) => (errors.push(w), console.warn(`failed: ${w}`)),
  assets: assetResolver({ kind: 'base', url: '/map/' }),
});
r.still = true;
const map = await readMm2(new Uint8Array(await (await fetch('/map/arda.mm2')).arrayBuffer()), inflateZlib);
const g0 = performance.now();
r.setMap(map);
await Promise.all([document.fonts.load('700 20px Cinzel'), document.fonts.load('400 20px Cinzel'), document.fonts.load('400 12px Hack'), document.fonts.load('700 12px Hack'), document.fonts.load('700 12px "Cormorant Garamond"'), document.fonts.load('italic 700 12px "Cormorant Garamond"')]);

let set = 'default';
/** A few pictures of public/tokens for the characters. */
const FACES = ['t/elf-m-old.webp', 't/elf-f-noldor.webp', 't/dwarf-m-mage.webp', 't/human-m-rohirrim-2.webp', 't/hobbit-f-scout.webp'];
const drawn = new Map<string, ImageBitmap>();
for (const f of FACES) drawn.set(f, await createImageBitmap(await (await fetch(`/tokens/${f}`)).blob(), { premultiplyAlpha: 'premultiply' }));
/** `+n`, as the app draws it but plainer. */
const plusses = await Promise.all(Array.from({ length: 10 }, (_, n) => {
  const c = new OffscreenCanvas(64, 64), g = c.getContext('2d')!;
  [g.fillStyle, g.font, g.textAlign, g.textBaseline] = ['#fff', '700 30px Hack', 'center', 'middle'];
  g.fillText(`+${n}`, 32, 34);
  return createImageBitmap(c, { premultiplyAlpha: 'premultiply' });
}));
r.setTokenSource({ image: (l) => (l.k === 'lib' ? drawn.get(l.id) ?? false : false), plus: (n) => plusses[n] ?? null });

const find = (name: string, n = 0): number => {
  if (name.startsWith('=')) return map.extId.indexOf(Number(name.slice(1)));
  if (name.startsWith('#')) return Number(name.slice(1));
  if (name.startsWith('@')) { const [x, y] = name.slice(1).split(',').map(Number); for (let i = 0; i < map.roomCount; i++) if (map.x[i] === x && map.y[i] === y && map.z[i] === 0) return i; }
  for (let i = 0; i < map.roomCount; i++) if (map.names[i]!.toLowerCase().includes(name.toLowerCase()) && n-- <= 0) return i;
  throw new Error(`no room ${name}`);
};

/** Where somebody has been who wandered so long, the same every time. */
function wandered(o: number | string[]): number[] {
  const been = new Set<number>();
  if (typeof o === 'number') {
    let seed = 7;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    let q = find('Prancing Pony');
    let d = 3;
    for (let i = 0; i < o; i++) {
      been.add(q);
      const open = [0, 1, 2, 3, 4, 5].filter((k) => map.outStart[q * 7 + k + 1]! > map.outStart[q * 7 + k]!);
      const road = open.filter((k) => k !== (d ^ 1) && map.terrain[map.outTo[map.outStart[q * 7 + k]!]!] === 11);
      const on = open.filter((k) => k !== (d ^ 1));
      const from = road.length && rnd() < 0.55 ? road : on.length ? on : open;
      d = from.includes(d) && rnd() < 0.72 ? d : from[Math.floor(rnd() * from.length)]!;
      q = map.outTo[map.outStart[q * 7 + d]!]!;
    }
    return [...been];
  }
  for (let i = 0; i + 1 < o.length; i++) {
    const [a, b] = [find(o[i]!), find(o[i + 1]!)];
    const from = new Map<number, number>([[a, -1]]);
    for (const q of from.keys()) {
      if (q === b) break;
      for (let k = map.outStart[q * 7]!; k < map.outStart[q * 7 + 6]!; k++) if (!from.has(map.outTo[k]!)) from.set(map.outTo[k]!, q);
    }
    for (let q = b; q >= 0; q = from.get(q) ?? -1) been.add(q);
  }
  return [...been];
}

const GROUND = ['none', 'inside', 'city', 'field', 'forest', 'hills', 'mountains', 'shallow', 'water', 'rapids', 'under water', 'road', 'brush', 'tunnel', 'cave'];
/** CIE lightness, 0 to 100, of every dot. */
function lightness(): Float32Array {
  const b = new Uint8Array(canvas.width * canvas.height * 4);
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, b);
  const lin = Float32Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return Float32Array.from({ length: b.length / 4 }, (_, i) => {
    const y = 0.2126 * lin[b[i * 4]!]! + 0.7152 * lin[b[i * 4 + 1]!]! + 0.0722 * lin[b[i * 4 + 2]!]!;
    return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
  });
}
/** Between rooms of the same ground: the line's lightness less that of the same dots without it: the middle, a tenth from either end, how light the ground is, and at how many points it was seen. */
function contrast(view: Parameters<StyledRenderer['render']>[0]): Record<string, string> {
  const on = lightness();
  r.setGrid(false);
  r.render(view);
  const off = lightness();
  r.setGrid(true);
  r.render(view);
  const at = new Map<string, number>();
  for (let i = 0; i < map.roomCount; i++) if (map.z[i] === view.layer) at.set(`${map.x[i]},${map.y[i]}`, i);
  const ground = r.cam.ground;
  const by: Record<string, { d: number[]; l: number[] }> = {};
  for (const [k, i] of at) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      const j = at.get(`${x + dx},${y + dy}`);
      if (j === undefined || map.terrain[i] !== map.terrain[j]) continue;
      for (let s = 0.15; s < 0.9; s += 0.1) {
        const [u, v] = dx ? [x + 1, y + s] : [x + s, y + 1];
        const p = r.cam.project(u, v, r.cam.lift * ground(u, v));
        const [px, py] = p ? [Math.round((p.x / r.cam.w) * canvas.width), Math.round((1 - p.y / r.cam.h) * canvas.height)] : [-9, -9];
        if (px < 9 || py < 9 || px > canvas.width - 9 || py > canvas.height - 9) continue;
        let [best, l] = [0, 0];
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
          const q = (py + b) * canvas.width + px + a;
          const d = on[q]! - off[q]!;
          if (Math.abs(d) > Math.abs(best)) [best, l] = [d, off[q]!];
        }
        if (Math.abs(best) > 0.4) { const e = (by[GROUND[map.terrain[i]!]!] ??= { d: [], l: [] }); e.d.push(best); e.l.push(l); }
      }
    }
  }
  const mid = (v: number[], q: number): string => v.sort((a, b) => a - b)[Math.floor((v.length - 1) * q)]!.toFixed(1);
  return Object.fromEntries(Object.entries(by).filter(([, e]) => e.d.length > 30).map(([k, { d, l }]) => [k, `${mid(d, 0.5)} (${mid(d, 0.1)} to ${mid(d, 0.9)}) on ${mid(l, 0.5)}, ${d.length}`]));
}

type Rgb = [number, number, number];
/** CIE Lab of a colour of the screen, 0..255. */
function lab(c: Rgb): Rgb {
  const [r8, g8, b8] = c.map((v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  const f = (v: number): number => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const [x, y, z] = [f((0.4124 * r8 + 0.3576 * g8 + 0.1805 * b8) / 0.9505), f(0.2126 * r8 + 0.7152 * g8 + 0.0722 * b8), f((0.0193 * r8 + 0.1192 * g8 + 0.9505 * b8) / 1.089)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const between = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const middle = (v: number[]): number => v.sort((a, b) => a - b)[v.length >> 1]!;
const middles = (v: Rgb[]): Rgb => [0, 1, 2].map((k) => middle(v.map((c) => c[k]!))) as Rgb;

Object.assign(window, {
  /**
   * Land by land, where most of its open rooms lie together, and then most of its road (tools/map3d/lands.mjs): how far in colour its
   * ground is from its own greyed self, and the road from the ground beside it (CIE Lab; 2 is just seen).
   */
  lands(sky: Partial<typeof NOON>): { land: string; rooms: number; grey: number; light: number; roads: number; road: number }[] {
    const o = worldOf(map);
    const { land } = o.atlas;
    const now = { ...NOON, ...sky };
    const u: Record<string, number[]> = {};
    setGrey({ set(name: string, ...v: number[]) { return (u[name] = v), this; } } as unknown as Parameters<typeof setGrey>[0], 1, lightOf(now), 0);
    const [tint, by] = [u.uGreyTint!, u.uGreyGround!];
    const dulled = (c: Rgb): Rgb => {
      const l = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
      const own = c.map((v) => Math.min(1.5, Math.max(0.6, v / 255 / Math.max(l, 0.03))));
      return c.map((v, k) => v + (255 * tint[k]! * (0.83 + 0.17 * own[k]!) * (by[0]! + l * (by[1]! + l * by[2]!)) - v) * 0.93) as Rgb;
    };
    Object.assign((r as unknown as { on: { overlay: Record<string, unknown> } }).on.overlay, { ground: () => {}, top: () => false });
    r.setSky(now);
    r.setScene(EMPTY_SCENE);
    r.setGrid(false);
    const b = new Uint8Array(canvas.width * canvas.height * 4);
    const dot = (x: number, y: number): Rgb | null => {
      const p = r.cam.project(x, y, r.cam.lift * r.cam.ground(x, y));
      if (!p) return null;
      const [px, py] = [Math.round((p.x / r.cam.w) * canvas.width), Math.round((1 - p.y / r.cam.h) * canvas.height)];
      if (px < 9 || py < 9 || px > canvas.width - 9 || py > canvas.height - 9) return null;
      const sum: Rgb = [0, 0, 0];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k < 3; k++) sum[k]! += b[((py + j) * canvas.width + px + i) * 4 + k]! / 9;
      return sum;
    };
    /** The rooms of `all` that lie about where most of them are, drawn. */
    const seen = (all: number[]): number[] => {
      let [best, at] = [0, all[0]!];
      const near = (q: number) => (i: number) => Math.abs(map.x[i]! - map.x[q]!) <= 6 && Math.abs(map.y[i]! - map.y[q]!) <= 4;
      for (const q of all) { const n = all.filter(near(q)).length; if (n > best) [best, at] = [n, q]; }
      const view = { x: map.x[at]! + 0.5, y: map.y[at]! + 0.5, zoom: 64 / pxPerRoom(1, 0), layer: 0 };
      for (let i = 0; i < 3 || !r.settled; i++) r.render(view);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, b);
      return all.filter(near(at));
    };
    const out = LANDS.map(({ id }, l) => {
      const mine = [...o.room].filter((q) => q >= 0 && land[q] === l && o.atlas.blend[q]! < 0.3 && o.inside[q] === OUTSIDE);
      const open = mine.filter((q) => [3, 5, 6, 12].includes(map.terrain[q]!)); // (In a wood the trees tell it.)
      const roads = mine.filter((q) => map.terrain[q] === 11);
      const colours: Rgb[] = [];
      for (const q of open.length > 2 ? seen(open) : []) for (const [i, j] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const) { const c = dot(map.x[q]! + i, map.y[q]! + j); if (c) colours.push(c); }
      const told: number[] = [];
      for (const q of roads.length > 2 ? seen(roads) : []) {
        const [x, y] = [map.x[q]!, map.y[q]!];
        const road = [dot(x + 0.5, y + 0.5), dot(x + 0.47, y + 0.53), dot(x + 0.53, y + 0.47)].filter((c) => c !== null);
        const by = [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].map(([i, j]) => dot(x + i!, y + j!)).filter((c) => c !== null);
        if (road.length === 3 && by.length === 4) told.push(between(lab(middles(road)), lab(middles(by))));
      }
      const own = colours.length ? middles(colours) : null;
      return { land: id, rooms: colours.length >> 2, grey: own ? between(lab(own), lab(dulled(own))) : NaN, light: own ? lab(own)[0] : NaN, roads: told.length, road: told.length ? middle(told) : NaN };
    });
    r.setGrid(true);
    return out;
  },
  gpu: () => {
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?';
  },
  async shot(o: Shot): Promise<unknown> {
    errors = [];
    const tiles = o.tiles ?? 'default';
    if (tiles !== set) {
      const overlay = overlayFor(tiles);
      r.setAssets(assetResolver({ kind: 'base', url: new URL('/map/', location.href).href, ...(overlay ? { tileset: overlay } : {}) }), { ...(overlay?.streamsAsIs ? { streamsAsIs: true } : {}), ...(overlay?.tints ? { tints: overlay.tints } : {}) });
      set = tiles;
    }
    const { w = 850, h = 550, dpr = 2 } = o;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    for (let i = 0; i < 400 && !(r as unknown as { flat: { complete: boolean } }).flat.complete; i++) await new Promise((d) => setTimeout(d, 20));
    r.resize(canvas.width, canvas.height, dpr);
    r.setQuality(o.auto || o.even ? 'auto' : LEVEL_NAMES[o.fine ?? 2]!, LEVEL_NAMES[o.fine ?? 2]!);
    const inside = r as unknown as { even: { coarse: number; goal: number }; pace: { coarse: number }; steady: boolean };
    Object.assign(inside.even, { coarse: o.even ?? 1, goal: o.even ?? 1 });
    spoken.on = o.names ?? true;
    r.choose(o.style ?? 'land');
    r.second = o.second ?? 7;
    r.setSky({ ...NOON, ...o.sky });
    r.setPlaces(!!o.places);
    r.setGrid(o.grid ?? true);
    r.setGrey(o.grey ?? true);
    r.point(-1);
    r.setTies(o.ties ? { flat: o.ties, board: o.ties, parchment: o.ties, land: o.ties } : LAB.map.connections);
    r.setLayers(o.layers?.length ? litRooms(map, o.layers) : null);
    r.cam.face({ heading: 0, top: !!o.top }, true);
    const room = typeof o.at === 'string' ? find(o.at, o.n) : -1;
    const zoom = o.zoom ?? (o.px ?? 44) / pxPerRoom(1, 0);
    const stands = room >= 0 ? room : o.inside ? find(o.inside) : null;
    r.placed(map, stands);
    const view: View = { x: room >= 0 ? map.x[room]! + 0.5 : (o.at as [number, number])?.[0] ?? 217, y: room >= 0 ? map.y[room]! + 0.5 : (o.at as [number, number])?.[1] ?? -83, zoom, layer: room >= 0 ? map.z[room]! : 0 };
    const path: number[] = [];
    for (let q = room, d = -1, i = 0; q >= 0 && i < (o.path ?? 0); i++) {
      const open = [0, 1, 2, 3].filter((k) => k !== (d ^ 1) && map.outStart[q * 7 + k + 1]! > map.outStart[q * 7 + k]!);
      d = open.includes(d) ? d : open[0] ?? -1;
      if (d < 0) break;
      q = map.outTo[map.outStart[q * 7 + d]!]!;
      path.push(q);
    }
    let scene: Scene = room >= 0 && o.you !== false ? { ...EMPTY_SCENE, room, located: true, color: 0xffcc33, path } : EMPTY_SCENE;
    if (o.way) {
      const w0 = performance.now();
      const rooms = wayTo(map, room, find(o.way))?.rooms ?? [];
      const wayMs = performance.now() - w0;
      scene = { ...scene, route: { rooms, ...(o.light === undefined ? {} : { light: o.light }) } };
      console.log(`way: ${rooms.length} rooms in ${wayMs.toFixed(1)} ms`);
    }
    if (o.pins) scene = { ...scene, pins: Array.from({ length: o.pins }, (_, i) => ({ room: (scene.route?.rooms ?? [room])[i * 5 + 3] ?? (room + i * 7) % map.roomCount, pin: PINS[i % PINS.length]!, color: PIN_COLORS[i % PIN_COLORS.length]! })) };
    if (o.spot) scene = { ...scene, spot: { room: find(o.spot), grown: 1 } };
    if (o.found) {
      const { rooms, weak } = findRooms(map, placeOf(o.found) ?? { text: o.found }, room < 0 ? null : room, new Map());
      scene = { ...scene, found: { rooms, weak } };
    }
    await readySigns(['goal', 'up', 'down', 'found', ...(scene.pins ?? []).map((q) => `${q.pin}|${q.color}`)]);
    const along = (n: number): number => (n < 0 ? room : path[Math.min(n, path.length - 1)] ?? room);
    const faces = [...FACES];
    const face = (id: string, hp: number) => ({ look: { k: 'lib' as const, id }, hp });
    const members = (o.group ?? []).map((n, i) => ({ id: i + 1, room: along(n), text: ['Beren', 'Ithiliel', 'Grimbold', 'Halla', 'Oin'][i % 5]!, color: [0x4aa3ff, 0x5fd068, 0xd860c8, 0xff7a4a, 0x40d8d0][i % 5]!, npc: false }));
    const full: Scene = {
      ...scene, members,
      ...(o.marks ? { marks: [{ rooms: o.marks.map(along), color: 0xff5a3c, alpha: 1, arrows: true, label: 'Orc patrol' }] } : {}),
      ...(o.tokens !== false ? { tokens: { hp: true, self: face(faces[0]!, o.hp ?? 0.7), members: new Map(members.map((m, i) => [m.id, face(faces[(i + 1) % faces.length]!, [0.95, 0.4, 0.15, 0.8, 0.6][i % 5]!)])), colors: { ok: 0x5fbf5a, low: 0xe0b040, critical: 0xe04a3a } } } : {}),
    };
    if (o.fog) {
      fog.still = true;
      clock = 1e6;
      const been = wandered(o.seen ?? 3000).filter((q) => q !== room || !o.enter);
      fog.take({ t: 'fogWho', who: `x${clock}${Math.random()}`, rows: rowsOf(map, been), fresh: false });
    }
    if (o.back) r.setBackground([...o.back, 1]);
    fog.take({ t: 'fog', on: !!o.fog, live: true, all: false });
    r.setScene(o.enter ? { ...full, room: null } : full); // (where one stands is always shown)
    last = { view, scene: full };
    r.cam.turn(-(o.yaw ?? 0) / 0.0065, (o.tilt ?? 0) / 0.005);
    // (The flat map's tiles are fetched.)
    for (let i = 0; o.style === 'flat' && i < 200 && (r.render(view), !r.complete); i++) await new Promise((f) => setTimeout(f, 20));
    const t0 = performance.now();
    let n = 0;
    do {
      const where = r.placed(map, stands);
      if (room >= 0) Object.assign(view, centredOn(where, view, room));
      r.render(view);
      await new Promise((f) => setTimeout(f, 4));
    } while (!r.settled && ++n < 9000);
    const { longest, all, parts: pieces } = r.held;
    const parted = pieces.slice(0, -1).map((q, i) => [q.name, Math.round(pieces[i + 1]!.work - q.work), Math.round(pieces[i + 1]!.at - q.at)]);
    if (o.bare) {
      const { overlay } = (r as unknown as { on: { overlay: Record<string, unknown> } }).on;
      Object.assign(overlay, { ground: () => {}, top: () => false });
    }
    if (o.over && o.style === 'flat') {
      const at = [view.x + o.over[0], view.y + o.over[1]].map((q) => Math.floor(q));
      r.point(map.x.findIndex((x, i) => x === at[0] && map.y[i] === at[1] && map.z[i] === view.layer));
      for (let i = 0; i < 40; i++) (r.render(view), await new Promise((f) => setTimeout(f, 4)));
    } else if (o.over) {
      const p = r.cam.project(view.x + o.over[0], view.y + o.over[1], r.cam.z)!;
      r.point(r.projection?.roomAt(map, view, p.x, p.y)?.room ?? -1);
      for (let i = 0; i < 40; i++) (r.render(view), await new Promise((f) => setTimeout(f, 4)));
    }
    const made = performance.now() - t0;
    while (r.waits) await new Promise((f) => setTimeout(f, 5));
    if (o.fog && o.enter) {
      fog.here(room);
      r.setScene(full);
      fog.still = false;
      // (As it goes, picture by picture.)
      for (const end = clock + o.enter; clock < end; clock += 16) r.render(view);
      // (And the clock stands: the pictures after this are of the same moment.)
    }
    for (let i = 0; i < (o.enter ? 1 : 30); i++) r.render(view); // (Names are written a few at a time.)
    const px = new Uint8Array(4);
    let ms: number[] = [];
    const at: number[] = [];
    // (What was asked for above is done first.)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (o.sways) r.still = false; // (Then the wind blows, and the shadows are drawn anew with every picture.)
    for (let i = 0; i < (o.bench ?? 0); i++) {
      const a = performance.now();
      r.render({ ...view, x: view.x + i * 0.02, ...(o.benchZoom ? { zoom: view.zoom * (1 + 0.004 * i) } : {}) });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      ms.push(performance.now() - a);
      at.push(performance.timeOrigin + performance.now());
    }
    if (o.sways) r.still = true;
    const each = ms.map((v, i) => [Math.round(at[i]!), +v.toFixed(1)]);
    const first = ms.slice(0, 6).map((v) => Math.round(v)).join(" ");
    ms = ms.sort((a, b) => a - b);
    let moved = 0; // (Every picture is of another view: one that is as the last is not drawn anew.)
    const pools = o.pools ? poolsAt(o.pools, LEVEL_NAMES[o.fine ?? 2]!, () => r.render(view)) : undefined;
    const draw = (): void => {
      if (o.coarse) (r as unknown as { pace: { coarse: number } }).pace.coarse = Number((globalThis as { TRY?: string }).TRY) || o.coarse, r.still = false, r.turn((moved * 100) % 40 < 20 ? 4 : -4, 0);
      r.render({ ...view, x: view.x + (moved += 0.01) });
    };
    const parts = o.passes ? await (o.tries ? passesOf(gl, o.passes, o.tries, draw) : passes(gl, o.passes, draw)) : null;
    if (o.coarse) r.still = true;
    const lines = o.lines ? contrast(view) : null;
    let turning = {};
    if (o.turn) {
      const inner = r as unknown as { moving: boolean };
      r.still = false;
      const took: number[] = [];
      const own: number[] = [];
      // (Those for which the shadows were drawn anew, too.)
      const anew: number[] = [];
      const sun = (r as unknown as { on: { style: { sun?: { has: unknown } } } }).on.style.sun;
      const coarse: number[] = [];
      const one = (): void => {
        const a = performance.now(), had = sun?.has;
        r.render(view);
        own.push(performance.now() - a);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const ms = performance.now() - a;
        r.took(ms);
        (sun?.has === had ? took : anew).push(ms);
        coarse.push((inside.steady ? inside.even : inside.pace).coarse);
      };
      if (o.unseen) canvas.style.display = 'none';
      const from = performance.now();
      for (let to = 1; performance.now() - from < o.turn * 1000; to = Math.floor((performance.now() - from) / 500) % 2 ? -1 : 1) {
        r.turn(4 * to, 0);
        one();
        await new Promise((f) => setTimeout(f, 0));
      }
      const pictures = (took.length + anew.length) / ((performance.now() - from) / 1000);
      canvas.style.display = '';
      const last = performance.now();
      if (!o.turned) {
        while (inner.moving && performance.now() - last < 3000) (r.render(view), gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), await new Promise((f) => setTimeout(f, 4)));
        r.still = true;
      }
      const s = [...took].sort((a, b) => a - b);
      turning = { pictures: pictures.toFixed(0), half: s[s.length >> 1]!.toFixed(1), anew: anew.map(Math.round).join(' '), processor: own.sort((a, b) => a - b)[own.length >> 1]!.toFixed(1), slowest: s[Math.floor(s.length * 0.95)]!.toFixed(1), coarse: coarse.filter((_, i) => i % Math.ceil(coarse.length / 12) === 0).map((c) => c.toFixed(2)).join(' '), least: Math.min(...coarse.slice(coarse.length >> 1)).toFixed(2), sharp: Math.round(performance.now() - last) };
    }
    let rest = {};
    if (o.rest) {
      r.still = false;
      battery = !!o.battery; (r as unknown as { mainsAt: number }).mainsAt = -Infinity;
      const took: number[] = [];
      let due = 1, told = 0;
      for (const from = performance.now(); performance.now() - from < o.rest * 1000 + 1000; ) {
        if (o.hours && performance.now() - from > (told + 0.4) * o.hours[1] * 1000) r.setSky({ ...NOON, ...o.sky, sun: (o.sky?.sun ?? NOON.sun) + ++told * o.hours[0] });
        due = asks;
        asks = 0;
        if (due) {
          const a = performance.now();
          r.render(view);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          // (The first second is for coming to rest.)
          if (a - from > 1000) took.push(performance.now() - a);
        }
        await new Promise((f) => setTimeout(f, 4));
      }
      r.still = true;
      battery = false;
      took.sort((a, b) => a - b);
      rest = { pictures: (took.length / o.rest).toFixed(1), busy: `${(took.reduce((a, b) => a + b, 0) / o.rest / 10).toFixed(0)} %`, small: took[took.length >> 2]?.toFixed(1), large: took[Math.floor(took.length * 0.95)]?.toFixed(1) };
    }
    // Frames it asks for by itself in a second at rest (0: a still picture costs nothing).
    asks = 0;
    r.render(view);
    let asked = 0;
    for (let i = 0; i < 10; i++) {
      await new Promise((f) => setTimeout(f, 100));
      if (!asks) continue;
      asks = 0;
      r.render(view);
      asked++;
    }
    const e = gl.getError();
    if (e) errors.push(`GL ${e}`);
    return { ...(pools ? { pools } : {}), made: Math.round(made), prepares: n, asked, ...rest, ...(o.turn ? { turning } : {}), ...(parts ? { passes: parts } : {}), ...(lines ? { lines } : {}), ...(longest ? { longest: longest.toFixed(1), work: Math.round(all), ...(o.parts ? { parts: parted } : {}) } : {}), ...(ms.length ? { ms: ms[ms.length >> 1]!.toFixed(1), worst: ms.at(-1)!.toFixed(1), first, ...(o.each ? { each } : {}) } : {}), ...(errors.length ? { errors } : {}) };
  },
  /**
   * One place at many zooms, one after the other: how far each picture is from the one before, where both see the same land.
   * `mean`: of all of it, `most`: of the 5 % of its parts that changed most, 0..255; `bits`: small spots
   * of a thousand that became quite others. `again`: dots of a
   * thousand that are not as they were when it was here before (tools/map3d/steps.mjs).
   */
  zooms(o: Shot, all: number[]): { px: number; mean: number; most: number; bits: number; again: number }[] {
    const small = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
    const was = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).getContext('2d')!;
    const look = (c: HTMLCanvasElement, part: number, W: number, H: number): Uint8ClampedArray => {
      // (By halves: a picture made this much smaller in one go is a sample of its dots.)
      let from = c;
      let [sw, sh] = [c.width * part, c.height * part];
      let [sx, sy] = [(c.width - sw) / 2, (c.height - sh) / 2];
      while (sw > W * 2) {
        const t = Object.assign(document.createElement('canvas'), { width: Math.ceil(sw / 2), height: Math.ceil(sh / 2) });
        t.getContext('2d')!.drawImage(from, sx, sy, sw, sh, 0, 0, t.width, t.height);
        [from, sx, sy, sw, sh] = [t, 0, 0, t.width, t.height];
      }
      [small.canvas.width, small.canvas.height] = [W, H];
      small.imageSmoothingQuality = 'high';
      small.drawImage(from, sx, sy, sw, sh, 0, 0, W, H);
      return small.getImageData(0, 0, W, H).data;
    };
    let before = 0;
    tick = performance.now(); // (Nothing moves meanwhile.)
    const kept = new Map<number, Uint8ClampedArray>();
    const paint = (): Uint8ClampedArray => was.getImageData(0, 0, was.canvas.width, was.canvas.height).data;
    // (The land that stands on the screen is not drawn anew at the same zoom: it would be of before the clock stood.)
    r.render({ ...last!.view, zoom: (all[0]! * 1.01) / pxPerRoom(1, 0) });
    const l = all.map((px, at) => {
      const view = { ...last!.view, zoom: px / pxPerRoom(1, 0) };
      // (Trees do not sway meanwhile.)
      for (let i = 0; i < 2; i++) ((r as unknown as { on: { style: { clock?: number } } }).on.style.clock = 7), r.render(view);
      let [mean, most, bits] = [0, 0, 0];
      if (before) {
        const both = (W: number, H: number) => [look(was.canvas, Math.min(1, before / px), W, H), look(canvas, Math.min(1, px / before), W, H)] as const;
        const [a, b] = both(36, 24);
        const sum = [0, 0, 0], each: number[] = [];
        for (let i = 0; i < a.length; i += 4) {
          for (let k = 0; k < 3; k++) sum[k]! += b[i + k]! - a[i + k]!;
          each.push(Math.max(...[0, 1, 2].map((k) => Math.abs(b[i + k]! - a[i + k]!))));
        }
        mean = (Math.max(...sum.map(Math.abs)) * 4) / a.length;
        const [c, d] = both(225, 150);
        for (let i = 0; i < c.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(c[i + k]! - d[i + k]!))) > 28) bits += 4000 / c.length;
        each.sort((x, y) => y - x);
        const n = Math.ceil(each.length / 20);
        most = each.slice(0, n).reduce((x, y) => x + y, 0) / n;
      }
      was.drawImage(canvas, 0, 0);
      before = px;
      // (On the way back it is to be the same picture: every tenth is looked at dot by dot.)
      let again = 0;
      const old = kept.get(px);
      if (old) {
        const d = paint();
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i + 1]! - old[i + 1]!) > 16) again += 4000 / d.length;
        kept.delete(px);
      } else if (at % 10 === 0) kept.set(px, paint());
      return { px, mean, most, bits, again };
    });
    tick = 0;
    return l;
  },
});
document.title = `ready ${Math.round(performance.now() - g0)}`;
