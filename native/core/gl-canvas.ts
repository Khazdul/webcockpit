// Canvas2D as far as the web's weather and start page's sky use it
// (src/weather/worker, src/start/sky), for the graphics card: what is drawn
// is a list of numbers that app/src/sky.rs plays in the thread's GL context.
// Nothing is ever read back.

import { parseColor } from './ui/color';

type Matrix = [number, number, number, number, number, number];

/** What app/src/sky.rs knows. */
const OP = { size: 0, free: 1, target: 2, blend: 3, clip: 4, solid: 5, image: 6, linear: 7, radial: 8, pattern: 9, quad: 10, fill: 11, stroke: 12, clear: 13, blur: 14 } as const;
const BLEND = ['source-over', 'lighter', 'destination-out', 'destination-in', 'destination-over', 'source-atop', 'source-in', 'copy', 'multiply'];
const CAPS = ['butt', 'round', 'square'];
const JOINS = ['miter', 'round', 'bevel'];

let list = new Float32Array(1 << 15);
let n = 0;
/** What the player has now, so that only a change is said. */
let now = { target: 0, blend: '', clip: '', source: '' as unknown };
const forget = (): void => void (now = { target: 0, blend: '', clip: '', source: '' });

const put = (...v: number[]): void => {
  if (n + v.length > list.length) {
    const more = new Float32Array(list.length * 2 + v.length);
    more.set(list.subarray(0, n));
    list = more;
  }
  for (let i = 0; i < v.length; i++) list[n++] = v[i]!;
};
/** What is drawn so far goes to the card. */
export function play(): void {
  if (n) host.skyPlay(list.subarray(0, n));
  n = 0;
  forget();
}
/** The list as it stands: two pictures drawn alike need only one. */
export const drawn = (): Float32Array => list.subarray(0, n);
export const drop = (): void => {
  n = 0;
  forget();
};
/** Bytes went to a texture since the last question: the list alone does not tell the picture. */
let sent = false;
export const wrote = (): boolean => {
  const was = sent;
  sent = false;
  return was;
};

const colors = new Map<string, readonly [number, number, number, number]>();
const color = (s: string): readonly [number, number, number, number] => {
  let c = colors.get(s);
  if (!c) {
    if (colors.size > 4000) colors.clear();
    colors.set(s, (c = parseColor(s)));
  }
  return c;
};

const mul = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
const inverse = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const k = 1 / (a * d - b * c || 1e-12);
  return [d * k, -b * k, -c * k, a * k, (c * f - d * e) * k, (b * e - a * f) * k];
};

/** Path parts: 0 move, 1 line, 2 cubic, 3 close, each with its points. */
class Path {
  readonly d: number[] = [];
  /** How many boxes, and lines of two points: a path of nothing else goes as quads. */
  private boxes = 0;
  private lines = 0;
  private at = [0, 0];
  private from = [0, 0];
  moveTo(x: number, y: number): void {
    this.d.push(0, x, y);
    this.at = this.from = [x, y];
  }
  lineTo(x: number, y: number): void {
    if (!this.d.length) return this.moveTo(x, y);
    if (this.d.length === 6 * this.lines + 3) this.lines++;
    this.d.push(1, x, y);
    this.at = [x, y];
  }
  /** Many small boxes, or many short lines (stars, rain): no cover is worked out for each. */
  get bits(): 'boxes' | 'lines' | null {
    return this.boxes > 8 && this.d.length === 13 * this.boxes ? 'boxes' : this.lines > 8 && this.d.length === 6 * this.lines ? 'lines' : null;
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void {
    if (!this.d.length) this.moveTo(a, b);
    this.d.push(2, a, b, c, d, x, y);
    this.at = [x, y];
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void {
    if (!this.d.length) this.moveTo(a, b);
    const [p, q] = this.at as [number, number];
    this.bezierCurveTo(p + ((a - p) * 2) / 3, q + ((b - q) * 2) / 3, x + ((a - x) * 2) / 3, y + ((b - y) * 2) / 3, x, y);
  }
  closePath(): void {
    if (!this.d.length) return;
    this.d.push(3);
    this.at = this.from;
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.boxes++;
    this.d.push(0, x, y, 1, x + w, y, 1, x + w, y + h, 1, x, y + h, 3);
    this.at = this.from = [x, y];
  }
  arc(x: number, y: number, r: number, from: number, to: number, back = false): void {
    this.ellipse(x, y, r, r, 0, from, to, back);
  }
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, from: number, to: number, back = false): void {
    const all = Math.PI * 2;
    let sweep = to - from;
    if (back) sweep = sweep <= -all ? -all : -((((from - to) % all) + all) % all);
    else sweep = sweep >= all ? all : ((sweep % all) + all) % all;
    const parts = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
    const d = sweep / parts;
    const k = (4 / 3) * Math.tan(d / 4);
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    const p = (c: number, s: number): [number, number] => [x + rx * c * ct - ry * s * st, y + rx * c * st + ry * s * ct];
    let a = from;
    this.lineTo(...p(Math.cos(a), Math.sin(a)));
    for (let i = 0; i < parts; i++) {
      const [c0, s0, c1, s1] = [Math.cos(a), Math.sin(a), Math.cos(a + d), Math.sin(a + d)];
      this.bezierCurveTo(...p(c0 - k * s0, s0 + k * c0), ...p(c1 + k * s1, s1 - k * c1), ...p(c1, s1));
      a += d;
    }
  }
}

class Gradient {
  readonly stops: number[][] = [];
  constructor(readonly at: number[]) {}
  addColorStop(at: number, c: string): void {
    this.stops.push([at, ...color(c)]);
    this.stops.sort((a, b) => a[0]! - b[0]!);
  }
}
class Pattern {
  matrix: Matrix = [1, 0, 0, 1, 0, 0];
  constructor(readonly canvas: GlCanvas, readonly repeat: boolean) {}
  setTransform(m: { m: Matrix }): void {
    this.matrix = m.m;
  }
}
type Style = string | Gradient | Pattern;

interface State {
  m: Matrix;
  fillStyle: Style;
  strokeStyle: Style;
  globalAlpha: number;
  globalCompositeOperation: string;
  imageSmoothingEnabled: boolean;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  filter: string;
  /** Left, top, right, bottom in the canvas's own px. */
  box: [number, number, number, number] | null;
}
const start = (): State => ({ m: [1, 0, 0, 1, 0, 0], fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', filter: 'none', box: null });

interface Context extends State {}
class Context {
  private saved: State[] = [];
  private path = new Path();
  constructor(readonly canvas: GlCanvas) {
    this.reset();
  }
  reset(): void {
    Object.assign(this, start());
    this.saved = [];
  }
  save(): void {
    const { m, fillStyle, strokeStyle, globalAlpha, globalCompositeOperation, imageSmoothingEnabled, lineWidth, lineCap, lineJoin, filter, box } = this;
    this.saved.push({ m, fillStyle, strokeStyle, globalAlpha, globalCompositeOperation, imageSmoothingEnabled, lineWidth, lineCap, lineJoin, filter, box });
  }
  restore(): void {
    const s = this.saved.pop();
    if (s) Object.assign(this, s);
  }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.m = [a, b, c, d, e, f];
  }
  translate(x: number, y: number): void {
    this.m = mul(this.m, [1, 0, 0, 1, x, y]);
  }
  scale(x: number, y: number): void {
    this.m = mul(this.m, [x, 0, 0, y, 0, 0]);
  }
  rotate(a: number): void {
    this.m = mul(this.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);
  }
  createLinearGradient = (x0: number, y0: number, x1: number, y1: number): Gradient => new Gradient([x0, y0, x1, y1]);
  createRadialGradient = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): Gradient => new Gradient([x0, y0, r0, x1, y1, r1]);
  createPattern = (c: GlCanvas, how: string): Pattern => new Pattern(c, how === 'repeat');

  beginPath(): void {
    this.path = new Path();
  }
  moveTo = (x: number, y: number): void => this.path.moveTo(x, y);
  lineTo = (x: number, y: number): void => this.path.lineTo(x, y);
  quadraticCurveTo = (a: number, b: number, x: number, y: number): void => this.path.quadraticCurveTo(a, b, x, y);
  bezierCurveTo = (a: number, b: number, c: number, d: number, x: number, y: number): void => this.path.bezierCurveTo(a, b, c, d, x, y);
  closePath = (): void => this.path.closePath();
  rect = (x: number, y: number, w: number, h: number): void => this.path.rect(x, y, w, h);
  arc = (x: number, y: number, r: number, from: number, to: number, back = false): void => this.path.arc(x, y, r, from, to, back);
  ellipse = (x: number, y: number, rx: number, ry: number, turn: number, from: number, to: number, back = false): void => this.path.ellipse(x, y, rx, ry, turn, from, to, back);

  /** (To the box round the path: the weather clips to upright boxes only.) */
  clip(): void {
    const [a, b, c, d, e, f] = this.m;
    let [l, t, r, q] = [Infinity, Infinity, -Infinity, -Infinity];
    const p = this.path.d;
    for (let i = 0; i < p.length; ) {
      for (let k = [1, 1, 3, 0][p[i++]!]!; k > 0; k--) {
        const [x, y] = [p[i++]!, p[i++]!];
        const [X, Y] = [a * x + c * y + e, b * x + d * y + f];
        [l, t, r, q] = [Math.min(l, X), Math.min(t, Y), Math.max(r, X), Math.max(q, Y)];
      }
    }
    const o = this.box ?? [0, 0, this.canvas.width, this.canvas.height];
    this.box = [Math.max(o[0], Math.round(l)), Math.max(o[1], Math.round(t)), Math.min(o[2], Math.round(r)), Math.min(o[3], Math.round(q))];
  }
  /** Where and how; false when nothing can be seen of it. */
  private begin(style: Style | null): boolean {
    const { canvas: cv, box: c } = this;
    if (!cv.width || !cv.height || (c && (c[2] <= c[0] || c[3] <= c[1]))) return false;
    cv.empty = false;
    if (now.target !== cv.id) {
      put(OP.target, cv.id);
      now = { ...now, target: cv.id, clip: '-' };
    }
    if (now.blend !== this.globalCompositeOperation) {
      now.blend = this.globalCompositeOperation;
      const b = BLEND.indexOf(now.blend);
      if (b < 0) throw new Error(`globalCompositeOperation ${now.blend}`);
      put(OP.blend, b);
    }
    const clip = c ? c.join() : '';
    if (now.clip !== clip) {
      now.clip = clip;
      put(OP.clip, ...(c ?? [0, 0, cv.width, cv.height]));
    }
    if (style === null) return true;
    if (typeof style === 'string') {
      if (now.source !== 'solid') put(OP.solid);
      now.source = 'solid';
      return true;
    }
    // (A gradient or a pattern lies as the canvas is turned now.)
    now.source = style;
    if (style instanceof Pattern) put(OP.pattern, style.canvas.id, Number(style.repeat), Number(this.imageSmoothingEnabled), ...inverse(mul(this.m, style.matrix)));
    else put(style.at.length === 4 ? OP.linear : OP.radial, ...inverse(this.m), ...style.at, style.stops.length, ...style.stops.flat());
    return true;
  }
  private tint(style: Style): [number, number, number, number] {
    const a = this.globalAlpha;
    if (typeof style !== 'string') return [a, a, a, a];
    const [r, g, b, k] = color(style);
    return [r * k * a, g * k * a, b * k * a, k * a];
  }
  private quad(x: number, y: number, w: number, h: number, uv: readonly [number, number, number, number], c: readonly [number, number, number, number]): void {
    const [a, b, cc, d, e, f] = this.m;
    put(OP.quad, a * x + cc * y + e, b * x + d * y + f, a * w, b * w, cc * h, d * h, ...uv, ...c);
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    if (!w || !h || !this.begin(this.fillStyle)) return;
    this.quad(x, y, w, h, NO_PART, this.tint(this.fillStyle));
  }
  clearRect(x: number, y: number, w: number, h: number): void {
    const cv = this.canvas;
    const was = cv.empty;
    if (!this.begin(null)) return;
    cv.empty = was;
    const [a, , , d, e, f] = this.m;
    put(OP.clear, a * x + e, d * y + f, a * w, d * h);
    if (!this.box && a * x + e <= 0 && d * y + f <= 0 && a * (x + w) + e >= cv.width && d * (y + h) + f >= cv.height) cv.empty = true;
  }
  drawImage(img: GlCanvas, ...v: number[]): void {
    let [sx, sy, sw, sh] = [0, 0, img.width, img.height];
    let [x, y, w, h] = [v[0]!, v[1]!, v[2] ?? sw, v[3] ?? sh];
    if (v.length === 8) [sx, sy, sw, sh, x, y, w, h] = v as [number, number, number, number, number, number, number, number];
    if (!w || !h || !sw || !sh || !img.width || !this.begin(null)) return;
    const soft = /^blur\(([\d.]+)px\)$/.exec(this.filter);
    if (soft) {
      now.source = '';
      put(OP.blur, img.id, Number(soft[1]), this.globalAlpha);
      return;
    }
    const key = `${img.id}|${this.imageSmoothingEnabled}`;
    if (now.source !== key) put(OP.image, img.id, Number(this.imageSmoothingEnabled));
    now.source = key;
    const a = this.globalAlpha;
    this.quad(x, y, w, h, [sx, sy, sw, sh], [a, a, a, a]);
  }
  fill(p: Path | string = this.path): void {
    const path = typeof p === 'string' ? this.path : p;
    const { d } = path;
    if (!d.length || !this.begin(this.fillStyle)) return;
    if (path.bits === 'boxes') {
      const c = this.tint(this.fillStyle);
      for (let i = 0; i < d.length; i += 13) this.quad(d[i + 1]!, d[i + 2]!, d[i + 4]! - d[i + 1]!, d[i + 8]! - d[i + 2]!, NO_PART, c);
      return;
    }
    put(OP.fill, ...this.tint(this.fillStyle), ...this.m, d.length);
    for (const v of d) put(v);
  }
  stroke(p: Path = this.path): void {
    if (!p.d.length || !this.begin(this.strokeStyle)) return;
    if (p.bits === 'lines' && this.lineCap === 'butt') {
      const [c, m, w] = [this.tint(this.strokeStyle), this.m, this.lineWidth];
      for (let i = 0; i < p.d.length; i += 6) {
        const [x0, y0, x1, y1] = [p.d[i + 1]!, p.d[i + 2]!, p.d[i + 4]!, p.d[i + 5]!];
        const n = Math.hypot(x1 - x0, y1 - y0);
        if (!n) continue;
        const [ux, uy] = [(x1 - x0) / n, (y1 - y0) / n];
        this.m = mul(m, [ux, uy, -uy, ux, x0, y0]);
        this.quad(0, -w / 2, n, w, NO_PART, c);
      }
      this.m = m;
      return;
    }
    put(OP.stroke, ...this.tint(this.strokeStyle), ...this.m, this.lineWidth, CAPS.indexOf(this.lineCap), JOINS.indexOf(this.lineJoin), p.d.length);
    for (const v of p.d) put(v);
  }
  createImageData = (width: number, height: number): { width: number; height: number; data: Uint8ClampedArray } => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
  putImageData(im: { width: number; height: number; data: Uint8ClampedArray }, x: number, y: number, dx = 0, dy = 0, dw = im.width, dh = im.height): void {
    this.canvas.empty = false;
    play();
    sent = true;
    const rows = im.data.subarray(dy * im.width * 4, (dy + dh) * im.width * 4);
    if (dx || dw !== im.width) throw new Error('putImageData: whole rows only');
    host.skyPixels(this.canvas.id, x, y + dy, im.width, dh, new Uint8Array(rows.buffer, rows.byteOffset, rows.byteLength));
  }
}
const NO_PART = [0, 0, 0, 0] as const;
let seq = 0;
/** What nothing holds any more lets go of its texture. */
const gone = new FinalizationRegistry<number>((id) => put(OP.free, id));

export class GlCanvas {
  readonly id = ++seq;
  /** Nothing has been drawn since it was cleared whole. */
  empty = true;
  private w: number;
  private h: number;
  private ctx: Context | null = null;
  constructor(w = 0, h = 0) {
    [this.w, this.h] = [w, h];
    this.size();
    gone.register(this, this.id);
  }
  get width(): number {
    return this.w;
  }
  set width(v: number) {
    this.w = Math.max(0, Math.floor(v));
    this.size();
  }
  get height(): number {
    return this.h;
  }
  set height(v: number) {
    this.h = Math.max(0, Math.floor(v));
    this.size();
  }
  private size(): void {
    this.ctx?.reset();
    this.empty = true;
    if (this.w && this.h) put(OP.size, this.id, this.w, this.h);
    forget();
  }
  getContext(): Context {
    return (this.ctx ??= new Context(this));
  }
}

/** The web's code finds these by their names in a browser. */
export function install(): void {
  Object.assign(globalThis, {
    OffscreenCanvas: GlCanvas,
    // (src/start/sky makes its canvases of the page.)
    document: { createElement: () => new GlCanvas(300, 150) },
    Path2D: Path,
    DOMMatrix: class {
      constructor(readonly m: Matrix) {}
    },
  });
}
