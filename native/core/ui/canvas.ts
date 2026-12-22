// The part of Canvas2D the web's sky uses (src/start/sky), played on the
// painting thread (app/src/paint.rs `Canvases`): what is drawn is a list of
// steps, and nothing is ever read back.

import { parseColor } from './color';

type Step = [string, number, ...unknown[]];
type Matrix = [number, number, number, number, number, number];

let seq = 0;
let steps: Step[] = [];

/** Path parts: 0 move, 1 line, 2 cubic, 3 close, each with its points. */
type Path = number[];

class Gradient {
  readonly stops: number[] = [];
  constructor(readonly at: number[]) {}
  addColorStop(at: number, color: string): void {
    this.stops.push(at, ...parseColor(color));
  }
}
type Style = string | Gradient;
const paint = (s: Style): unknown => (typeof s === 'string' ? parseColor(s) : [s.at, s.stops]);

const box = (x: number, y: number, w: number, h: number): Path => [0, x, y, 1, x + w, y, 1, x + w, y + h, 1, x, y + h, 3];
const mul = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

interface State {
  matrix: Matrix;
  fillStyle: Style;
  globalAlpha: number;
  globalCompositeOperation: string;
  clip: Path | null;
}
const start = (): State => ({ matrix: [1, 0, 0, 1, 0, 0], fillStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', clip: null });

class Context {
  private s = start();
  private readonly saved: State[] = [];
  private path: Path = [];
  constructor(readonly canvas: Canvas) {}

  get fillStyle(): Style {
    return this.s.fillStyle;
  }
  set fillStyle(v: Style) {
    this.s.fillStyle = v;
  }
  get globalAlpha(): number {
    return this.s.globalAlpha;
  }
  set globalAlpha(v: number) {
    this.s.globalAlpha = v;
  }
  get globalCompositeOperation(): string {
    return this.s.globalCompositeOperation;
  }
  set globalCompositeOperation(v: string) {
    this.s.globalCompositeOperation = v;
  }

  reset(): void {
    this.s = start();
    this.saved.length = 0;
  }
  save(): void {
    this.saved.push({ ...this.s });
  }
  restore(): void {
    this.s = this.saved.pop() ?? this.s;
  }
  setTransform(...m: Matrix): void {
    this.s.matrix = m;
  }
  translate(x: number, y: number): void {
    this.s.matrix = mul(this.s.matrix, [1, 0, 0, 1, x, y]);
  }
  scale(x: number, y: number): void {
    this.s.matrix = mul(this.s.matrix, [x, 0, 0, y, 0, 0]);
  }

  createLinearGradient = (x0: number, y0: number, x1: number, y1: number): Gradient => new Gradient([x0, y0, x1, y1]);
  createRadialGradient = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): Gradient => new Gradient([x0, y0, r0, x1, y1, r1]);

  beginPath(): void {
    this.path = [];
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.path.push(...box(x, y, w, h));
  }
  arc(x: number, y: number, r: number, from: number, to: number, back = false): void {
    this.ellipse(x, y, r, r, 0, from, to, back);
  }
  /** (Never turned: the sky has no other.) */
  ellipse(x: number, y: number, rx: number, ry: number, _turn: number, from: number, to: number, back = false): void {
    const all = Math.PI * 2;
    let sweep = to - from;
    if (back) sweep = sweep <= -all ? -all : -((((from - to) % all) + all) % all);
    else sweep = sweep >= all ? all : ((sweep % all) + all) % all;
    const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
    const d = sweep / n;
    const k = (4 / 3) * Math.tan(d / 4);
    let a = from;
    this.path.push(this.path.length ? 1 : 0, x + rx * Math.cos(a), y + ry * Math.sin(a));
    for (let i = 0; i < n; i++) {
      const [c0, s0, c1, s1] = [Math.cos(a), Math.sin(a), Math.cos(a + d), Math.sin(a + d)];
      this.path.push(2, x + rx * (c0 - k * s0), y + ry * (s0 + k * c0), x + rx * (c1 + k * s1), y + ry * (s1 - k * c1), x + rx * c1, y + ry * s1);
      a += d;
    }
  }
  /** (The sky clips to one circle, once.) */
  clip(): void {
    const [a, b, c, d, e, f] = this.s.matrix;
    const out: Path = [];
    for (let i = 0; i < this.path.length; ) {
      const op = this.path[i++]!;
      out.push(op);
      for (let n = [1, 1, 3, 0][op]!; n > 0; n--) {
        const [x, y] = [this.path[i++]!, this.path[i++]!];
        out.push(a * x + c * y + e, b * x + d * y + f);
      }
    }
    this.s.clip = out;
  }
  fill(): void {
    this.put(this.path, this.s.globalCompositeOperation);
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    this.put(box(x, y, w, h), this.s.globalCompositeOperation);
  }
  clearRect(x: number, y: number, w: number, h: number): void {
    steps.push(['fill', this.canvas.id, this.s.matrix, box(x, y, w, h), [0, 0, 0, 1], 1, 'clear', null]);
  }
  private put(path: Path, how: string): void {
    if (path.length) steps.push(['fill', this.canvas.id, this.s.matrix, [...path], paint(this.s.fillStyle), this.s.globalAlpha, how, this.s.clip]);
  }
  drawImage(c: Canvas, x: number, y: number, w = c.width, h = c.height): void {
    steps.push(['image', this.canvas.id, this.s.matrix, c.id, [x, y, w, h], this.s.globalAlpha, this.s.globalCompositeOperation]);
  }
}

export class Canvas {
  readonly id = ++seq;
  private w = 0;
  private h = 0;
  private readonly ctx = new Context(this);
  get width(): number {
    return this.w;
  }
  set width(v: number) {
    this.size(v, this.h);
  }
  get height(): number {
    return this.h;
  }
  set height(v: number) {
    this.size(this.w, v);
  }
  size(w: number, h: number): void {
    [this.w, this.h] = [w, h];
    this.ctx.reset();
    if (w > 0 && h > 0) steps.push(['size', this.id, w, h]);
  }
  getContext(): CanvasRenderingContext2D {
    return this.ctx as unknown as CanvasRenderingContext2D;
  }
  /** Lays it in the window as the sheet `id`: a place in logical px. */
  show(id: string, z: number, rect: [number, number, number, number], opacity = 1): void {
    steps.push(['show', this.id, id, z, rect, opacity]);
  }
  free(): void {
    steps.push(['free', this.id]);
  }
}

/** Runs `draw`, in which the web's code finds a `document` that makes canvases, and sends what it drew. */
export function drawing<T>(draw: () => T): T {
  const g = globalThis as { document?: unknown };
  const had = 'document' in g ? { v: g.document } : null;
  g.document = { createElement: () => new Canvas() };
  try {
    return draw();
  } finally {
    if (had) g.document = had.v;
    else delete g.document;
    if (steps.length) host.canvas(JSON.stringify(steps));
    steps = [];
  }
}
