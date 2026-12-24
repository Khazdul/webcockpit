// The sky in a page of a browser without a window, for tools/sky-sheet.mjs:
// any weather at any moment within a second, over a picture of the text.

import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type PaneGeom, type WeatherEvent, type WeatherState } from '../../../src/weather/protocol';
import { type PlaceKind, kindOf } from '../place';
import { type Look, lookFor, lookOf } from '../place-look';
import { pace } from './stage';
import { Pen } from './passes/small';
import type { Drawing } from './life/smallgl';
import { Program, prepare, type Target, type Value, blend, full, gl, target, texture } from './gl';
import type { Pass } from './pass';
import { Sky2 } from './engine';
import { birdProgram, birdQuads, edgeOf, putBird } from './life/birdgl';
import { type Kind, SPECIES, at, eyeOf } from './life/flocks';
import type { Draw } from './pass';
import { type LifeWord, isLife } from './life/plan';
import { NO_WORLD, type World } from './life/world';

interface Shot {
  state?: Partial<WeatherState>;
  /** A kind, traits of one (`{ kind: 'cave', flame: 1 }`), or a room as the game has it (`{ name, area, environment, light }`). */
  place?: PlaceKind | (Partial<Look> & { kind: PlaceKind }) | { name: string; area?: string; environment: string; light?: string };
  /** The place before, left `change` seconds before the picture. */
  fromPlace?: Shot['place'];
  seed?: number;
  /** Seconds until the picture; steps of a thirtieth. */
  after?: number;
  /** Seconds to the sun's turn when the picture is taken (-60 … 0). */
  rise?: number;
  set?: number;
  /** Events by their second before the picture. */
  events?: [number, WeatherEvent | LifeWord, unknown?][];
  /** The state before, which changes to `state` so many seconds before the picture. */
  from?: Partial<WeatherState>;
  change?: number;
  panes?: 'dock' | 'floats' | 'none';
  size?: [number, number];
  scale?: number;
  quality?: number;
  /** So many frames after one another, `every` s apart, of this part of the window (logical px), side by side in rows of `cols`: movement cannot be judged from one picture. */
  strip?: { n: number; every: number; crop: [number, number, number, number]; cols?: number };
  /** `<name>.mp4`: so many seconds of this part of the window (logical px), at 30 a second of the sky's own time. */
  film?: { secs: number; crop: [number, number, number, number] };
  world?: Partial<World>;
  /** Every kind of bird through one beat of its wings, large, on the sky of the shot. */
  plate?: boolean;
  seed?: number;
  /** How far the text reaches; without: as in the picture of the text. `line`: a long one, there and as far (px). */
  line?: [number, number];
  /** The small things (life/smallgl.ts) in some of their poses, large. */
  small?: boolean;
  /** Without the text and the panes. */
  bare?: boolean;
  /** Says what a picture costs the card, and what each pass that draws has of it (ms, 40 of each). */
  cost?: boolean;
}
const looked = (p: NonNullable<Shot['place']>): Look =>
  typeof p === 'string' ? lookFor(p, { flame: 1 }) : 'environment' in p ? lookOf({ area: '', id: 0, kind: kindOf(p.environment), ...p }, p.light) : lookFor(p.kind, p);
const W0 = 1716;
const H0 = 1056;
function geometry(o: Shot): Geometry {
  const [W, H] = o.size ?? [W0, H0];
  const pane = (id: string, x: number, y: number, w: number, h: number, more: Partial<PaneGeom>): PaneGeom => ({ id, x, y, w, h, box: { x, y, w, h }, border: 6, label: id, floating: false, z: 0, clear: false, bg: null, ...more });
  const dock = pane('dock:right', W * 0.7023, 0, W * 0.2977, H, { border: 4, rims: [{ side: 'l', a0: 0, a1: H }] });
  const line = (id: string, y: number, y1: number): PaneGeom => pane(id, W * 0.7023 + 4, y * H, W * 0.2977 - 4, H * (y1 - y), { border: 0 });
  const f = (id: string, x: number, y: number, w: number, h: number, z: number): PaneGeom => pane(id, x * W, y * H, w * W, h * H, { floating: true, z, plate: { x: x * W + 30, w: 90, y1: y * H + 17, lip: 2, r: 4 } });
  const panes = o.panes === 'none' ? [] : o.panes === 'floats' ? [f('character', 0.68, 0.05, 0.3, 0.2, 1), f('map', 0.6, 0.32, 0.38, 0.42, 2), f('group', 0.44, 0.14, 0.18, 0.13, 3)] : [dock, line('character', 0, 0.171), line('group', 0.171, 0.291), line('map', 0.291, 0.7), line('comm', 0.7, 1)];
  return { W, H, dpr: 1, out: { x: 0, y: 0, w: W * 0.7, h: H - 32 }, panes, protect: { solidTop: H - 28, fadeTop: H - 74, left: 0 }, cell: { w: 10, h: 18, size: 17, font: '17px Hack' } };
}

let canvas: HTMLCanvasElement;
let overlay: WebGLTexture | null = null;
/** The text's rows in the picture of it: y, x of the end. */
let lines: number[] = [];
const words: number[] = [];
const out = { back: null as Target | null, front: null as Target | null };
let clock = 1.8e12;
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
    else {
      float a = p.x < 0.46 * uSize.x ? sat(max(t.r, max(t.g, t.b)) * 1.6) : 0.0; c = mix(c, t, a);
      for (int i = 0; i < 3; i++) { vec4 f = uFloat[i]; vec2 q = min(p - f.xy, f.xy + f.zw - p); if (min(q.x, q.y) > 0.0) c = min(q.x, q.y) < 6.0 ? vec3(0.17, 0.165, 0.16) : blurred(uv) * 0.45 + vec3(0.012); }
    }
  }
  vec4 f = texture(uFront, uv); c = c * (1.0 - f.a) + f.rgb;
  o = vec4(c, 1.0);
}`;
let show: Program;

/** Every kind of bird, a row each: eight moments of a beat from beside, two from below, one in a turn. */
function plate(sky: Sky2, to: Target): void {
  const { d, s } = sky as unknown as { d: Draw; s: Sky2['s'] };
  const [later, q] = [birdProgram(), birdQuads()];
  prepare(() => performance.now(), Infinity);
  const prog = later.get()!;
  const eye = eyeOf(s.geom.W, s.geom.H);
  const kinds = (Object.keys(SPECIES) as Kind[]).filter((k) => k !== 'greatEagle' && k !== 'raven' && k !== 'starling');
  kinds.forEach((k, row) => {
    const sp = SPECIES[k];
    for (let i = 0; i < 12; i++) {
      const z = (sp.span * eye.f) / 74;
      const p = at(eye, s.geom.W * 0.47 + 34 + i * 74, 40 + row * 74, z);
      const a = i < 8 ? 0.6 : i < 10 ? 1.57 : -0.5;
      putBird(q, { p, v: [Math.cos(a), i < 8 ? 0.1 : i < 10 ? 1 : 0.2, i < 10 ? Math.sin(a) * 0.4 : -1], up: i === 11 ? [0.7, 0.7, 0] : i < 8 || i > 9 ? [0, 1, 0] : [0, 0, -1], ph: (i / 8) * Math.PI * 2, amp: i < 8 ? 1 : 0, shut: k === 'finch' && i === 10 ? 1 : 0, hz: 1, size: 1, beating: true, turn: 0, seed: 0, slot: [0, 0, 0] }, sp, 1);
    }
  });
  d.into(to);
  d.blend('over');
  prog.use(d, { uEye: [eye.cx, eye.hy, eye.f, 0], uHide: [1e3, 1e4], uAir: [0, 0.01], uEdge: edgeOf(s) }, [d.noise]);
  q.draw();
}

/** The small things large, a row each: on the shot's sky, by its light. */
function smalls(sky: Sky2, to: Target): void {
  const { d, s } = sky as unknown as { d: Draw; s: Sky2['s'] };
  const pen = new Pen(birdProgram());
  prepare(() => performance.now(), Infinity);
  d.into(to);
  const O = [0, 0, 0, 0];
  const rows: [Drawing, number, number[][], number[][], (readonly [number, number])[]?, Record<string, Value>?][] = [
    ['snail', 70, [[1, 0, 0, 1], [1, 0.4, 0, 1], [0.5, 0.7, 0.4, 1], [0, 0, 1, 1]], [O]],
    ['beetle', 55, [[0, 1, 0, 1], [0.3, 1, 0, 1], [0.3, 0, 0.5, 1], [0, 0, 1, 1]], [O]],
    ['insect', 62, [[1.42, 0, 0, 1], [0.3, 0, 0, 1], [0.9, 0, 0, 1], [0.6, 0.5, 0, 1], [-0.2, 0.4, 0, 1]], [[0.26, 0, 0, 0], [0.26, 0, 0, 0], [0.26, 0, 0, 0], [0.5, 0.22, 0, 0], [0.5, 0.22, 0, 0]], undefined, { uCol: [0.86, 0.36, 0.09] }],
    ['insect', 62, [[0.06, 0, 1, 1], [-0.18, 0, 1, 1], [0.1, 1.1, 1, 1]], [[0.12, 0, 0, 0], [0.12, 0, 0, 0], [0.2, 0.22, 0, 0]], undefined, { uCol: [0.16, 0.42, 0.78] }],
    ['mouse', 62, [[0, 0, 0, 0], [0, 0.3, 0.1, 1], [0, 0, 0.6, 1], [1, 0, 0, 0], [1, 0.1, 0, 0]], [O, [0, 0, 0, 1], [0, 0, 0, 2], O, [0, 1, 1, 2]]],
    ['roost', 110, [[0, 0, 0, 1], [0, 1, 1, 1], [0.6, 0, 0, 1], [1, 1, 0, 1]], [O, [1, 0, 0, 0], O, O]],
    ['feather', 130, [[1, 0.42, 1, 0], [0.6, 0.5, 1, 0], [0.2, 0.3, 1, 0]], [O], undefined, { uCol: [0.86, 0.87, 0.9] }],
  ];
  rows.forEach(([what, size, a, b, , more], row) => a.forEach((p, i) => {
    const [x, y] = [s.geom.W * 0.5 + 90 + i * 170, 120 + row * 135];
    pen.put(d, what, x, what === 'roost' ? y - 90 : y, { size, seen: 1, along: [1, 0], out: [0, -1], a: p, b: b[i % b.length]!, more, box: [x - 120, y - 120, 240, 240] });
  }));
}

const api = {
  /** The next picture of the film that `shot` began, as a JPEG; null: it is over. */
  next: null as (() => Promise<string | null>) | null,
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
  async shot(o: Shot): Promise<{ png: string; errors: string[]; ms: number; mean: number[]; text: number; hidden: number }> {
    const g = gl();
    const errors: string[] = [];
    const geom = geometry(o);
    const scale = o.scale ?? 2;
    const after = o.after ?? 12;
    const end = clock + after * 1000;
    const full_ = (s: Partial<WeatherState> = {}): WeatherState => ({
      ...DEFAULT_STATE, weather: ' ', ...s,
      ...(o.rise !== undefined ? { clock: 'night', dayAt: end - o.rise * 1000 } : {}), ...(o.set !== undefined ? { clock: 'day', sunU: 0.98, nightAt: end - o.set * 1000 } : {}),
    });
    let seed = o.seed ?? 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let news: number[] | null = o.bare ? null : [...lines, ...(o.line ?? [])].flatMap((v, i, a) => (i % 2 ? [] : [(v * geom.H) / H0, a[i + 1]! > 0.46 * W0 && o.panes === 'floats' && !o.line ? 0 : a[i + 1]!]));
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
      { geom, cats: { ...ALL_CATEGORIES }, state: full_(o.from ?? o.state), place: o.place && { t: 'place', look: looked(o.fromPlace ?? o.place), seed: o.seed ?? 0 }, scale, world: { ...NO_WORLD, ...o.world } },
    );
    prepare(() => performance.now(), Infinity);
    if (o.panes === 'floats') sky.handle({ t: 'words', at: geom.panes.flatMap((p) => [p.x, p.y + 6, p.x + p.w, p.y + p.h]) });
    else if (words.length && !o.panes) sky.handle({ t: 'words', at: [...words, 0.7023 * geom.W, 0.291 * geom.H, geom.W, 0.7 * geom.H] });
    const n = Math.round(after * 30);
    const events = [...(o.events ?? [])].map(([t, name, data]) => [n - Math.round(t * 30), name, data] as const);
    pace.boxes = 1000;
    const change = o.from || o.fromPlace ? n - Math.round((o.change ?? after) * 30) : -1;
    for (let i = 0; i <= n; i++) {
      if (i === change) {
        sky.handle({ t: 'state', s: full_(o.state), instant: false, settle: true });
        if (o.fromPlace) sky.handle({ t: 'place', look: looked(o.place!), seed: o.seed ?? 0 });
      }
      // (What is worked out in pictures is there from the first on.)
      if (i === 1 || i === change + 2) sky.draw();
      for (const [at, name, data] of events) if (at === i) sky.handle(isLife(name) && name !== 'birds' && name !== 'shoot' ? { t: 'life', word: name } : { t: 'event', name: name as WeatherEvent, data });
      if (i === n) break;
      clock += 1000 / 30;
      sky.s.quality = o.quality ?? 1;
      sky.step(clock);
    }
    const [w, h] = [geom.W * scale, geom.H * scale];
    canvas.width = w;
    canvas.height = h;
    /** What was drawn, laid together with the window's own. */
    const lay = (): void => {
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
    this.next = null;
    if (o.film) {
      const [cx, cy, cw, ch] = o.film.crop;
      const cut = new OffscreenCanvas(cw * scale, ch * scale);
      let left = Math.round(o.film.secs * 30);
      const fires = events.filter(([at]) => at > n).map(([at, name, data]) => [at - n, name, data] as const);
      let i = 0;
      this.next = async () => {
        if (left-- <= 0) return null;
        i++;
        for (const [at, name, data] of fires) if (at === i) sky.handle(isLife(name) ? { t: 'life', word: name } : { t: 'event', name: name as WeatherEvent, data });
        clock += 1000 / 30;
        sky.step(clock);
        sky.draw();
        lay();
        cut.getContext('2d')!.drawImage(canvas, cx * scale, cy * scale, cw * scale, ch * scale, 0, 0, cw * scale, ch * scale);
        const b = new Uint8Array(await (await cut.convertToBlob({ type: 'image/jpeg', quality: 0.95 })).arrayBuffer());
        let bin = '';
        for (let k = 0; k < b.length; k += 32768) bin += String.fromCharCode(...b.subarray(k, k + 32768));
        return btoa(bin);
      };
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
      if (o.plate) plate(sky, out.back!);
      if (o.small) smalls(sky, out.back!);
      const err = g.getError();
      if (err) errors.push(`gl ${err}`);
      lay();
      if (st) film2!.drawImage(canvas, st.crop[0] * scale, st.crop[1] * scale, st.crop[2] * scale, st.crop[3] * scale, (k % cols) * (st.crop[2] * scale + 6) + 3, Math.floor(k / cols) * (st.crop[3] * scale + 6) + 3, st.crop[2] * scale, st.crop[3] * scale);
    }
    if (o.cost) {
      const inside = sky as unknown as { list: Pass[]; wants: Map<Pass, number> };
      const each = (): number => {
        const t0 = performance.now();
        for (let i = 0; i < 40; i++) sky.draw(30);
        g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
        return (performance.now() - t0) / 40;
      };
      each();
      const all = each();
      const said = inside.list.filter((p) => (inside.wants.get(p) ?? 0) > 0).map((p) => {
        const had = inside.wants.get(p)!;
        inside.wants.set(p, 0);
        const without = each();
        inside.wants.set(p, had);
        return `${p.id} ${(all - without).toFixed(2)}`;
      });
      console.log(`cost ${all.toFixed(2)} ms: ${said.join(', ')}`);
    }
    const blob = film ? await film.convertToBlob({ type: 'image/png' }) : await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/png'));
    const all = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < all.length; i += 32768) bin += String.fromCharCode(...all.subarray(i, i + 32768));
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
    const top = (v: number[]): number => v.sort((p, q) => p - q)[Math.floor(v.length * 0.998)] ?? 0;
    return { png: btoa(bin), errors, ms, text: top(behind), hidden: top(before), mean: [lum(0, 0.466), lum(0.466, 0.7), lum(0.7, 1)] };
  },
};
(globalThis as { sky?: typeof api }).sky = api;
