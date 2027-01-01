// The sky in a page of a browser without a window, for tools/sky-sheet.mjs:
// any weather at any moment within a second, over a picture of the text.

import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type PaneGeom, type WeatherEvent, type WeatherState } from '../../../src/weather/protocol';
import { type PlaceKind, kindOf } from '../place';
import { type Look, lookFor, lookOf } from '../place-look';
import { Program, prepare, type Target, blend, full, gl, target, texture } from './gl';
import type { Pass } from './pass';
import { ALL_SHOWN, type Shows } from './shows';
import type { Layers } from './passes';
import { held } from './passes/clouds';
import { goers } from './passes/land/zoned';
import { ZONE_PLACES } from '../zone-try';
import { Sky2 } from './engine';
import { birdProgram, birdQuads, edgeOf, putBird } from './life/birdgl';
import { type Kind, SPECIES, at, eyeOf } from './life/flocks';
import type { Draw } from './pass';
import { type LifeWord, isLife } from './plan';
import { NO_WORLD, type World } from './world';

interface Shot {
  state?: Partial<WeatherState>;
  /** A zone's word of `#weather` (`{ zone: 'shire-wood-2' }`), a kind, traits of one (`{ kind: 'forest', mirk: 1 }`), or a room as the game has it (`{ name, area, environment, light }`). */
  place?: PlaceKind | (Partial<Look> & { kind: PlaceKind }) | { name: string; area?: string; environment: string; light?: string } | { zone: string };
  /** What goes about in a zone's picture comes at once. */
  goer?: boolean;
  /** The place before, left `change` seconds before the picture. */
  fromPlace?: Shot['place'];
  /** What the card takes for each pass (`costs` in what is printed): the picture drawn again and again with it and without. */
  costs?: boolean;
  /** How much a picture differs from the one so many seconds before (all of `every`), over eight such pairs: the light of the screen's 256 steps by which
   *  dots changed. For how often what moves slowly must be drawn (`steps` in what is printed). */
  steps?: number[];
  /** Categories that are off. */
  off?: (keyof typeof ALL_CATEGORIES)[];
  /** Seconds until the picture; steps of a thirtieth. */
  after?: number;
  /** Seconds to the sun's turn when the picture is taken (-60 … 0). */
  rise?: number;
  set?: number;
  /** Events by their second before the picture. */
  /** Which kind of high sky (passes/clouds.ts KINDS). */
  kind?: number;
  /** So many hours later than the others: another sky. */
  hours?: number;
  events?: [number, WeatherEvent | LifeWord, unknown?][];
  /** The state before, which changes to `state` so many seconds before the picture. */
  from?: Partial<WeatherState>;
  change?: number;
  /** And after that: other states, each so many seconds before the end. */
  then?: [number, Partial<WeatherState>][];
  panes?: 'dock' | 'floats' | 'both' | 'none';
  size?: [number, number];
  scale?: number;
  quality?: number;
  /** So many frames after one another, `every` s apart, of this part of the window (logical px), side by side in rows of `cols`: movement cannot be judged from one picture. */
  strip?: { n: number; every: number; crop: [number, number, number, number]; cols?: number };
  world?: Partial<World>;
  /** Every kind of bird through one beat of its wings, large, on the sky of the shot. */
  plate?: boolean | { px: number; kinds?: Kind[]; at?: number };
  seed?: number;
  /** How far the text reaches; without: as in the picture of the text. `line`: a long one, there and as far (px). */
  line?: [number, number];
  /** The dock begins at this part of the window's width (0.7023); a letter's width, px; the rows of the text, y and end of each in turn, px (none: as in the picture of it). */
  dock?: number;
  cell?: number;
  rows?: number[];
  /** The text moves: from so many seconds before the end on these rows (as `rows`). */
  texts?: [number, number[]][];
  /** How light places are on the way there, every so many seconds of the last `seconds` (`levels` in what is printed: WCAG luminance, times 1000):
   *  each a box, px, `moon` (its disc, wherever it is) or `[x, y, w, h]`; the brightest twentieth of it, its middle, and all of it. */
  levels?: { every: number; seconds: number; of: Record<string, 'moon' | [number, number, number, number]> };
  /** Passes that are not there, by their `id`: a cloud goes before the moon. */
  without?: string[];
  /** Switches that are off. */
  hide?: (keyof Shows)[];
  /** And turned: so many seconds before the end, those that are off from then on. */
  turns?: [number, (keyof Shows)[]][];
  /** A film of its last seconds: `fast` steps a frame until `slow` seconds before the end, then as it goes; `crop`: this part of the window only (px). */
  film?: { seconds: number; fast?: number; slow?: number; crop?: [number, number, number, number] };
  /** Panes moved: which, how many seconds before the end, how long it takes, how far (px). */
  moves?: [string, number, number, number, number][];
  /** Without the text and the panes. */
  bare?: boolean;
}
const looked = (p: NonNullable<Shot['place']>): Look =>
  typeof p === 'string' ? lookFor(p, { flame: 1 }) : 'zone' in p ? ZONE_PLACES.find((z) => z.words.includes(p.zone))!.look : 'environment' in p ? lookOf({ area: '', id: 0, kind: kindOf(p.environment), ...p }, p.light) : { ...lookFor(p.kind, p), ...(p.land ? { land: p.land, seat: p.seat ?? 0 } : {}) };
const W0 = 1716;
const H0 = 1056;
function geometry(o: Shot): Geometry {
  const [W, H] = o.size ?? [W0, H0];
  const at = o.dock ?? 0.7023, most = o.panes === 'none' ? 1 : at - 0.0023;
  const pane = (id: string, x: number, y: number, w: number, h: number, more: Partial<PaneGeom>): PaneGeom => ({ id, x, y, w, h, box: { x, y, w, h }, border: 6, label: id, floating: false, z: 0, clear: false, bg: null, ...more });
  const dock = pane('dock:right', W * at, 0, W * (1 - at), H, { border: 4, rims: [{ side: 'l', a0: 0, a1: H }] });
  const line = (id: string, y: number, y1: number): PaneGeom => pane(id, W * at + 4, y * H, W * (1 - at) - 4, H * (y1 - y), { border: 0 });
  const f = (id: string, x: number, y: number, w: number, h: number, z: number): PaneGeom => pane(id, x * W, y * H, w * W, h * H, { floating: true, z, plate: { x: x * W + 30, w: 90, y1: y * H + 17, lip: 2, r: 4 } });
  const panes = o.panes === 'none' ? [] : o.panes === 'floats' ? [f('character', 0.68, 0.05, 0.3, 0.2, 1), f('map', 0.6, 0.32, 0.38, 0.42, 2), f('group', 0.44, 0.14, 0.18, 0.13, 3)] : [...(o.panes === 'both' ? [f('group', 0.5, 0.16, 0.17, 0.16, 3)] : []), dock, line('character', 0, 0.171), line('group', 0.171, 0.291), line('map', 0.291, 0.7), line('comm', 0.7, 1)];
  return { W, H, dpr: 1, out: { x: 0, y: 0, w: W * most, h: H - 32 }, panes, protect: { solidTop: H - 28, fadeTop: H - 74, left: 0 }, cell: { w: o.cell ?? 10, h: 18, size: 17, font: '17px Hack' } };
}

let canvas: HTMLCanvasElement;
let overlay: WebGLTexture | null = null;
/** The text's rows in the picture of it: y, x of the end. */
let lines: number[] = [];
const words: number[] = [];
const out = { back: null as Target | null, front: null as Target | null };
const CLOCK = 1.8e12;
let clock = CLOCK;
const now = (): number => clock;
Date.now = now;

const SHOW = `
uniform sampler2D uBack, uFront, uOver; uniform vec4 uDock; uniform vec4 uFloat[3]; uniform vec2 uWhat;
vec3 blurred(vec2 uv) { vec3 s = vec3(0.0); float w = 0.0; for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) { float k = exp(-float(x * x + y * y) / 6.0); s += texture(uBack, uv + vec2(x, y) * 2.0 / uSize).rgb * k; w += k; } return s / w; }
void main() {
  vec2 p = vec2(P.x, uSize.y - P.y), uv = p / uSize;
  vec3 c = texture(uBack, uv).rgb;
  if (uWhat.x > 0.5) {
    vec3 t = texture(uOver, uv).rgb;
    bool glass = p.x > uDock.x && p.x < uDock.x + uDock.z && p.y > uDock.y && p.y < uDock.y + uDock.w;
    if (uDock.z > 0.0) { if (glass) c = blurred(uv) * 0.45; float a = sat(max(t.r, max(t.g, t.b)) * 1.6); c = glass ? max(c, t) : mix(c, t, a); }
    else { float a = p.x < 0.46 * uSize.x ? sat(max(t.r, max(t.g, t.b)) * 1.6) : 0.0; c = mix(c, t, a); }
    {
      for (int i = 0; i < 3; i++) { vec4 f = uFloat[i]; vec2 q = min(p - f.xy, f.xy + f.zw - p); if (min(q.x, q.y) > 0.0) c = min(q.x, q.y) < 5.0 ? mix(vec3(0.05), vec3(0.24, 0.21, 0.17), exp(-pow(min(q.x, q.y) - 2.5, 2.0))) : blurred(uv) * 0.45 + vec3(0.012); }
    }
  }
  vec4 f = texture(uFront, uv); c = c * (1.0 - f.a) + f.rgb;
  o = vec4(c, 1.0);
}`;
let show: Program;

const base64 = (all: Uint8Array): string => {
  let bin = '';
  for (let i = 0; i < all.length; i += 32768) bin += String.fromCharCode(...all.subarray(i, i + 32768));
  return btoa(bin);
};
/** Every kind of bird, a row each: eight moments of a beat from beside, two from below, one in a turn. */
function plate(sky: Sky2, to: Target, p0: NonNullable<Shot['plate']>): void {
  const o = typeof p0 === 'object' ? p0 : { px: 74 };
  const { d, s } = sky as unknown as { d: Draw; s: Sky2['s'] };
  const [later, q] = [birdProgram(), birdQuads()];
  prepare(() => performance.now(), Infinity);
  const prog = later.get()!;
  const eye = eyeOf(s.geom.W, s.geom.H);
  const kinds = o.kinds ?? (Object.keys(SPECIES) as Kind[]).filter((k) => k !== 'greatEagle' && k !== 'raven' && k !== 'starling');
  kinds.forEach((k, row) => {
    const sp = SPECIES[k];
    for (let i = 0; i < 12; i++) {
      const z = (sp.span * eye.f) / (o.px * 0.92);
      const p = at(eye, s.geom.W * (o.at ?? 0.47) + (0.46 + i) * o.px, (0.54 + row) * o.px, z);
      const a = i < 8 ? 0.6 : i < 10 ? 1.57 : -0.5;
      putBird(q, { p, v: [Math.cos(a), i < 8 ? 0.1 : i < 10 ? 1 : 0.2, i < 10 ? Math.sin(a) * 0.4 : -1], up: i === 11 ? [0.7, 0.7, 0] : i < 8 || i > 9 ? [0, 1, 0] : [0, 0, -1], ph: (i / 8) * Math.PI * 2, amp: i < 8 ? 1 : 0, shut: k === 'finch' && i === 10 ? 1 : 0, hz: 1, size: 1, beating: true, turn: 0, seed: 0, slot: [0, 0, 0] }, sp, 1);
    }
  });
  d.into(to);
  d.blend('over');
  prog.use(d, { uEye: [eye.cx, eye.hy, eye.f, 0], uHide: [1e3, 1e4], uAir: [0, 0.01], uEdge: edgeOf(s) }, [d.noise]);
  q.draw();
}

const api = {
  async start(over: string | null): Promise<string> {
    canvas = document.createElement('canvas');
    const g = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true })!;
    (globalThis as { mapGl?: unknown }).mapGl = g;
    show = new Program('show', SHOW, undefined, ['uBack', 'uFront', 'uOver']);
    if (over) {
      const img = await createImageBitmap(await (await fetch(over)).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
      c.drawImage(img, 0, 0);
      const px = c.getImageData(0, 0, img.width, img.height).data;
      const k = img.width / W0;
      for (let y = 0; y < H0 - 40; y += 6) {
        let end = 0;
        for (let x = 0; x < W0 * 0.695; x += 1) {
          const i = 4 * (Math.floor(y * k) * img.width + Math.floor(x * k));
          if (px[i]! + px[i + 1]! + px[i + 2]! > 150) end = x + 6;
        }
        if (end) lines.push(y, end);
      }
      // And in the panes, a row at a time.
      for (let y = 0; y < H0; y += 18) {
        let [a, b] = [1e9, 0];
        for (let yy = y; yy < y + 18; yy += 3) for (let x = Math.ceil(W0 * 0.7023) + 6; x < W0; x++) {
          const i = 4 * (Math.floor(yy * k) * img.width + Math.floor(x * k));
          if (px[i]! + px[i + 1]! + px[i + 2]! > 150) [a, b] = [Math.min(a, x), Math.max(b, x)];
        }
        if (b) words.push(a, y, b, y + 18);
      }
      overlay = texture(img.width, img.height, { data: new Uint8Array(c.getImageData(0, 0, img.width, img.height).data.buffer) });
    }
    const e = g.getExtension('WEBGL_debug_renderer_info');
    return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '?';
  },
  /** The picture as a PNG, what went wrong, and what the brightest places behind the text are. */
  async shot(o: Shot): Promise<{ png: string; errors: string[]; ms: number; mean: number[]; text: number; hidden: number; panes: number }> {
    const g = gl();
    const errors: string[] = [];
    let geom = geometry(o);
    const home = geom;
    const scale = o.scale ?? 2;
    const after = o.after ?? 12;
    // (Every shot at the same hour of the same day: a picture does not hang on those before it.)
    clock = CLOCK + (o.hours ?? 0) * 3.6e6;
    held.kind = o.kind ?? null;
    goers.soon = !!o.goer;
    const end = clock + after * 1000;
    const full_ = (s: Partial<WeatherState> = {}): WeatherState => ({
      ...DEFAULT_STATE, weather: ' ', ...s,
      ...(o.rise !== undefined ? { clock: 'night', dayAt: end - o.rise * 1000 } : {}), ...(o.set !== undefined ? { clock: 'day', sunU: 0.98, nightAt: end - o.set * 1000 } : {}),
    });
    let seed = o.seed ?? 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let news: number[] | null = o.rows ?? (o.bare ? null : [...lines, ...(o.line ?? [])].flatMap((v, i, a) => (i % 2 ? [] : [(v * geom.H) / H0, a[i + 1]! > 0.46 * W0 && o.panes === 'floats' && !o.line ? 0 : a[i + 1]!])));
    const sky = new Sky2(
      {
        begin(w, h, fw, fh) {
          if (out.back?.w !== w || out.back.h !== h) out.back = target(w, h, 1);
          if (out.front?.w !== fw || out.front.h !== fh) out.front = target(fw, fh, 1);
          return [out.back.fbo, out.front.fbo];
        },
        mains: () => (o.quality ?? 1) > 0.8,
        error: (w, e) => errors.push(`${w}: ${String(e)}`),
        date: now,
        reach: () => {
          const v = news;
          news = null;
          return v;
        },
      },
      { geom, cats: { ...ALL_CATEGORIES, ...Object.fromEntries((o.off ?? []).map((c) => [c, false])) }, state: full_(o.from ?? o.state), place: o.place && { t: 'place', look: looked(o.fromPlace ?? o.place) }, scale, world: { ...NO_WORLD, ...o.world }, shows: { ...ALL_SHOWN, ...Object.fromEntries((o.hide ?? []).map((k) => [k, false])) } },
    );
    if (o.without) (sky as unknown as { list: Pass[] }).list = (sky as unknown as { list: Pass[] }).list.filter((p) => !o.without!.includes(p.id));
    // (What is turned on later is ready by then: a film's clouds wait for nothing.)
    if (o.turns) (sky as unknown as { layers: Layers }).layers.of(ALL_SHOWN);
    prepare(() => performance.now(), Infinity);
    if (o.panes === 'floats') sky.handle({ t: 'words', at: geom.panes.flatMap((p) => [p.x, p.y + 6, p.x + p.w, p.y + p.h]) });
    else if (words.length && !o.panes) sky.handle({ t: 'words', at: [...words, 0.7023 * geom.W, 0.291 * geom.H, geom.W, 0.7 * geom.H] });
    // (Its numbers begin again with every sky: a new one, or it keeps the last one's size.)
    show = new Program('show', SHOW, undefined, ['uBack', 'uFront', 'uOver']);
    const paint = (): void => {
      const [w, h] = [geom.W * scale, geom.H * scale];
      canvas.width = w;
      canvas.height = h;
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.viewport(0, 0, w, h);
      const screen: Target = { tex: 0 as never, fbo: null as never, w, h, k: scale };
      blend('none');
      const fl = geom.panes.filter((p) => p.floating);
      const dock = geom.panes.find((p) => p.rims);
      const to = { ...(sky as unknown as { d: ConstructorParameters<typeof Sky2>[0] & { to: Target } }).d, to: screen } as never as Parameters<Program['use']>[0];
      show.use(to, {
        uDock: dock ? [dock.x, dock.y, dock.w, dock.h] : [0, 0, 0, 0], 'uFloat[0]': new Float32Array([0, 1, 2].flatMap((i) => (fl[i] ? [fl[i].x, fl[i].y, fl[i].w, fl[i].h] : [0, 0, 0, 0]))), uWhat: [o.bare || !overlay ? 0 : 1, 0],
      }, [out.back!.tex, out.front!.tex, overlay ?? out.back!.tex]);
      full(screen);
    };
    const n = Math.round(after * 30);
    const events = [...(o.events ?? [])].map(([t, name, data]) => [n - Math.round(t * 30), name, data] as const);
    const change = o.from || o.fromPlace ? n - Math.round((o.change ?? after) * 30) : -1;
    for (let i = 0; i <= n; i++) {
      if (i === change) {
        sky.handle({ t: 'state', s: full_(o.state), instant: false, settle: true });
        if (o.fromPlace) sky.handle({ t: 'place', look: looked(o.place!) });
      }
      for (const [t, st] of o.then ?? []) if (i === n - Math.round(t * 30)) sky.handle({ t: 'state', s: full_(st), instant: false, settle: true });
      for (const [t, off] of o.turns ?? []) if (i === n - Math.round(t * 30)) sky.handle({ t: 'shows', on: { ...ALL_SHOWN, ...Object.fromEntries(off.map((k) => [k, false])) } });
      // (What is worked out in pictures is there from the first on.)
      if (i === 1 || i === change + 2 || (o.fromPlace && i > change - 45 && i < change + 200)) sky.draw();
      for (const [at, name, data] of events) if (at === i) sky.handle(isLife(name) && name !== 'birds' && name !== 'shoot' ? { t: 'life', word: name } : { t: 'event', name: name as WeatherEvent, data });
      if (i === n) break;
      clock += 1000 / 30;
      sky.s.quality = o.quality ?? 1;
      for (const [id, t, long, dx, dy] of o.moves ?? []) {
        const k = (i - (n - t * 30)) / (long * 30);
        if (k <= 0 || k > 1 + 1 / 30) continue;
        const e = Math.min(1, k) ** 2 * (3 - 2 * Math.min(1, k));
        const at = home.panes.find((p) => p.id === id)!;
        const [x, y] = [dx * e, dy * e];
        const now = { ...at, x: at.x + x, y: at.y + y, box: { ...at.box, x: at.box.x + x, y: at.box.y + y }, ...(at.plate ? { plate: { ...at.plate, x: at.plate.x + x, y1: at.plate.y1 + y } } : {}) };
        geom = { ...geom, panes: geom.panes.map((p) => (p.id === id ? now : p)) };
        sky.handle({ t: 'geom', g: geom });
      }
      sky.step(clock);
      // (What is only made when it is wanted, a zone's own forms: a picture here waits for it.)
      prepare(() => performance.now(), Infinity);
      const left = n - i;
      for (const [t, rows] of o.texts ?? []) if (left === Math.round(t * 30)) news = rows;
      if (o.levels && left <= o.levels.seconds * 30 && left % Math.round(o.levels.every * 30) === 0) {
        sky.draw();
        const b = out.back!, line: string[] = [], lin = (v: number): number => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        g.bindFramebuffer(g.FRAMEBUFFER, b.fbo);
        for (const [name, of] of Object.entries(o.levels.of)) {
          const m = sky.s.moon, [x, y, w, h] = (of === 'moon' ? [m.x - m.r * 0.7, m.y - m.r * 0.7, m.r * 1.4, m.r * 1.4] : of).map(Math.round) as [number, number, number, number];
          const px = new Uint8Array(w * h * 4);
          // (The first row of the picture is the window's top.)
          g.readPixels(x, y, w, h, g.RGBA, g.UNSIGNED_BYTE, px);
          const v = Array.from({ length: w * h }, (_, k) => 0.2126 * lin(px[4 * k]!) + 0.7152 * lin(px[4 * k + 1]!) + 0.0722 * lin(px[4 * k + 2]!)).sort((p, q) => p - q);
          line.push(`${name} ${(v[Math.floor(v.length * 0.95)]! * 1000).toFixed(2)} ${(v[v.length >> 1]! * 1000).toFixed(2)} ${((v.reduce((p, q) => p + q, 0) / v.length) * 1000).toFixed(2)}`);
        }
        console.log('levels', (left / 30).toFixed(1), line.join('  '));
      }
      if (o.film && left <= o.film.seconds * 30 && (left <= (o.film.slow ?? 0) * 30 || left % (o.film.fast ?? 1) === 0)) {
        sky.draw();
        paint();
        const [cx, cy, cw, ch] = (o.film.crop ?? [0, 0, geom.W, geom.H]).map((v) => v * scale) as [number, number, number, number];
        const cut = new OffscreenCanvas(cw, ch);
        cut.getContext('2d')!.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
        const blob = await cut.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
        await (globalThis as unknown as { frame(b: string): Promise<void> }).frame(base64(new Uint8Array(await blob.arrayBuffer())));
      }
    }
    const px = new Uint8Array(4);
    let ms = 0;
    const st = o.strip;
    const cols = st?.cols ?? 4;
    const film = st ? new OffscreenCanvas(cols * (st.crop[2] * scale + 6), Math.ceil(st.n / cols) * (st.crop[3] * scale + 6)) : null;
    const film2 = film?.getContext('2d');
    if (film2) (film2.fillStyle = '#555'), film2.fillRect(0, 0, film!.width, film!.height);
    for (let k = 0; k < (st?.n ?? 1); k++) {
      for (let i = 0; k > 0 && i < Math.max(1, Math.round(st!.every * 30)); i++) {
        clock += 1000 / 30;
        sky.step(clock);
      }
      const t0 = performance.now();
      sky.draw();
      g.bindFramebuffer(g.FRAMEBUFFER, out.back!.fbo);
      g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
      ms = performance.now() - t0;
      if (o.plate) plate(sky, out.back!, o.plate);
      const err = g.getError();
      if (err) errors.push(`gl ${err}`);
      paint();
      if (st) film2!.drawImage(canvas, st.crop[0] * scale, st.crop[1] * scale, st.crop[2] * scale, st.crop[3] * scale, (k % cols) * (st.crop[2] * scale + 6) + 3, Math.floor(k / cols) * (st.crop[3] * scale + 6) + 3, st.crop[2] * scale, st.crop[3] * scale);
    }
    for (const every of o.steps ?? []) {
      const size = out.back!.w * out.back!.h;
      const grab = (): Uint8Array => {
        sky.draw();
        const b = new Uint8Array(size * 4);
        g.bindFramebuffer(g.FRAMEBUFFER, out.back!.fbo);
        g.readPixels(0, 0, out.back!.w, out.back!.h, g.RGBA, g.UNSIGNED_BYTE, b);
        return b;
      };
      const by = [0, 0, 0, 0, 0]; // (1, 2, 3, 4 and 5 or more)
      let most = 0;
      let last = grab();
      for (let k = 0; k < 8; k++) {
        for (let i = 0, m = Math.max(1, Math.round(every * 60)); i < m; i++) sky.step((clock += (every * 1000) / m));
        const next = grab();
        for (let i = 0; i < next.length; i += 4) {
          const d = Math.max(Math.abs(next[i]! - last[i]!), Math.abs(next[i + 1]! - last[i + 1]!), Math.abs(next[i + 2]! - last[i + 2]!));
          if (d) by[Math.min(5, d) - 1]!++, (most = Math.max(most, d));
        }
        last = next;
      }
      console.log('steps', `${every} s apart: most ${most}; share of the dots by 1, 2, 3, 4, more: ${by.map((n) => `${((100 * n) / size / 8).toFixed(3)} %`).join(', ')}`);
    }
    if (o.costs) {
      const { list, wants } = sky as unknown as { list: Pass[]; wants: Map<Pass, number> };
      const draw = (): number => {
        const t0 = performance.now();
        sky.draw();
        g.bindFramebuffer(g.FRAMEBUFFER, out.back!.fbo);
        g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
        return performance.now() - t0;
      };
      const mid = (v: number[]): number => v.sort((p, q) => p - q)[v.length >> 1]!;
      for (let i = 0; i < 80; i++) draw();
      ms = mid(Array.from({ length: 30 }, draw));
      // (By turns with it and without: the card's pace wanders.)
      const costs = [...list].map((p) => {
        const w = wants.get(p) ?? 0;
        if (!w) return [p.id, 0] as const;
        const v = Array.from({ length: 25 }, () => {
          const t = draw();
          wants.set(p, 0);
          const u = draw();
          wants.set(p, w);
          return t - u;
        });
        return [p.id, mid(v)] as const;
      });
      console.log('costs', costs.filter(([, t]) => t > 0.15).sort((p, q) => q[1] - p[1]).map(([id, t]) => `${id} ${t.toFixed(1)}`).join(', '));
    }
    const blob = film ? await film.convertToBlob({ type: 'image/png' }) : await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/png'));
    const all = new Uint8Array(await blob.arrayBuffer());
    // The light behind the text (the game's own part), as WCAG has it: its brightest spot, and at the end of a line of 80.
    const b = out.back!;
    const rows = new Uint8Array(b.w * b.h * 4);
    g.bindFramebuffer(g.FRAMEBUFFER, b.fbo);
    g.readPixels(0, 0, b.w, b.h, g.RGBA, g.UNSIGNED_BYTE, rows);
    const lin = (v: number): number => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const lum = (x0: number, x1: number): number => {
      const v: number[] = [];
      for (let y = 4; y < b.h * 0.93; y += 5) for (let x = Math.floor(x0 * b.w); x < x1 * b.w; x += 5) { const i = (y * b.w + x) * 4; v.push(0.2126 * lin(rows[i]!) + 0.7152 * lin(rows[i + 1]!) + 0.0722 * lin(rows[i + 2]!)); }
      return v.sort((p, q) => p - q)[Math.floor(v.length * 0.9995)]!;
    };
    // Where a word can be: the brightest places behind it, and how much of it what comes over the panes takes away.
    const f = out.front!;
    const over = new Uint8Array(f.w * f.h * 4);
    g.bindFramebuffer(g.FRAMEBUFFER, f.fbo);
    g.readPixels(0, 0, f.w, f.h, g.RGBA, g.UNSIGNED_BYTE, over);
    const behind: number[] = [];
    const before: number[] = [];
    for (let y = 6; y < geom.H - 80; y += 3) {
      const end = sky.s.reach.at(y);
      for (let x = 2; x < end; x += 4) {
        const i = 4 * (Math.floor((y * b.h) / geom.H) * b.w + Math.floor((x * b.w) / geom.W));
        behind.push(0.2126 * lin(rows[i]!) + 0.7152 * lin(rows[i + 1]!) + 0.0722 * lin(rows[i + 2]!));
        before.push(sky.frontEmpty ? 0 : over[4 * (Math.floor((y * f.h) / geom.H) * f.w + Math.floor((x * f.w) / geom.W)) + 3]! / 255);
      }
    }
    // And over the panes, whose numbers are read as well: what lies there at large (a snowflake or a drop does not count).
    const panes: number[] = [];
    if (!sky.frontEmpty) for (const p of geom.panes) for (let y = p.y + 4; y < p.y + p.h - 4; y += 5) for (let x = p.x + 4; x < p.x + p.w - 4; x += 5) panes.push(over[4 * (Math.floor((y * f.h) / geom.H) * f.w + Math.floor((x * f.w) / geom.W)) + 3]! / 255 || 0);
    const most = panes.sort((p, q) => p - q)[Math.floor(panes.length * 0.95)] ?? 0;
    const top = (v: number[]): number => v.sort((p, q) => p - q)[Math.floor(v.length * 0.998)] ?? 0;
    return { png: base64(all), errors, ms, text: top(behind), hidden: top(before), panes: most, mean: [lum(0, 0.466), lum(0.466, 0.7), lum(0.7, 1)] };
  },
};
(globalThis as { sky?: typeof api }).sky = api;
