// A page just big enough for the web client's balloons (src/weather/balloons):
// the elements, CSS and animations that rig.ts, its passengers and
// balloons.ts use, so that they run here unchanged. Every markup string and
// style sheet is that code's own; what it does not use is not here.
// page-paint.ts draws it.

import { bezier } from './ease';

export type Values = Map<string, string>;
type Vars = Record<string, string>;

const kebab = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** `s` in parts at `sep`, but not inside brackets or quotes. */
export function parts(s: string, sep: RegExp): string[] {
  const out: string[] = [];
  let [from, deep, quote] = [0, 0, ''];
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') deep++;
    else if (c === ')') deep--;
    else if (!deep && sep.test(c)) {
      if (i > from) out.push(s.slice(from, i).trim());
      from = i + 1;
    }
  }
  if (from < s.length) out.push(s.slice(from).trim());
  return out.filter(Boolean);
}

// ------------------------------------------------------------------ selectors

interface Simple {
  tag: string;
  id: string;
  classes: string[];
  attrs: [string, string][];
  not: Simple[];
}
/** The last part first, each with what binds it to the one before (its left). */
type Selector = { of: Simple; by: '' | ' ' | '>' | '+' }[];

function simple(s: string): Simple {
  const out: Simple = { tag: '', id: '', classes: [], attrs: [], not: [] };
  const re = /:not\(([^)]*)\)|\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]|\.([\w-]+)|#([\w-]+)|(\*)|([\w-]+)/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m[1] !== undefined) out.not.push(simple(m[1]));
    else if (m[2]) out.attrs.push([m[2], m[3] ?? '']);
    else if (m[4]) out.classes.push(m[4]);
    else if (m[5]) out.id = m[5];
    else if (m[7]) out.tag = m[7].toLowerCase();
  }
  return out;
}
function selector(s: string): Selector {
  const out: Selector = [];
  let by: Selector[number]['by'] = '';
  for (const t of s.replace(/\s*([>+])\s*/g, ' $1 ').trim().split(/\s+/)) {
    if (t === '>' || t === '+') by = t;
    else {
      // (`by` binds the part before to this one: it is this one's.)
      out.unshift({ of: simple(t), by: out.length ? by || ' ' : '' });
      by = '';
    }
  }
  return out;
}
const is = (e: El, s: Simple): boolean =>
  (!s.tag || s.tag === e.tag) &&
  (!s.id || s.id === e.attrs.get('id')) &&
  s.classes.every((c) => e.classes.has(c)) &&
  s.attrs.every(([k, v]) => e.attrs.get(k) === v) &&
  !s.not.some((x) => is(e, x));
function fits(e: El, s: Selector, i = 0): boolean {
  if (!is(e, s[i]!.of)) return false;
  const by = s[i]!.by;
  if (!by) return true;
  if (by === '+') {
    const kids = e.parentNode?.elements ?? [];
    const before = kids[kids.indexOf(e) - 1];
    return !!before && fits(before, s, i + 1);
  }
  for (let p = e.parentNode; p; p = p.parentNode) {
    if (fits(p, s, i + 1)) return true;
    if (by === '>') return false;
  }
  return false;
}

// ------------------------------------------------------------------ style sheets

interface Rule {
  sel: Selector;
  weight: number;
  before: boolean;
  set: [name: string, value: string, important: boolean][];
}
interface Stage {
  at: number;
  set: Values;
  ease: string;
}
/** What nothing here looks at. */
const IGNORED = /^(will-change|box-sizing|transform-box|pointer-events|user-select|contain|position|overflow-wrap|text-overflow|font-variant.*|text-align|-webkit-box-orient|content)$/;

/** Shorthands in their parts. */
function long(name: string, v: string): [string, string][] {
  if (name === 'font') {
    const m = /^(italic\s+)?(\d+\s+)?([\d.]+px)(?:\/([\d.]+))?\s+(.*)$/.exec(v);
    if (!m) return [];
    return [['font-style', m[1] ? 'italic' : 'normal'], ['font-weight', (m[2] ?? '400').trim()], ['font-size', m[3]!], ['line-height', m[4] ?? '1.2'], ['font-family', m[5]!]];
  }
  if (name === 'margin' || name === 'padding') {
    const p = parts(v, /\s/);
    const at = [p[0]!, p[1] ?? p[0]!, p[2] ?? p[0]!, p[3] ?? p[1] ?? p[0]!];
    return ['top', 'right', 'bottom', 'left'].map((s, i) => [`${name}-${s}`, at[i]!]);
  }
  if (name === 'inset') return [['left', v], ['top', v], ['inset', v]];
  return [[name, v]];
}
function declarations(body: string): Rule['set'] {
  const out: Rule['set'] = [];
  for (const d of parts(body, /;/)) {
    const i = d.indexOf(':');
    if (i < 0) continue;
    const name = d.slice(0, i).trim();
    if (IGNORED.test(name)) continue;
    let v = d.slice(i + 1).trim();
    const important = /!important$/.test(v);
    if (important) v = v.replace(/\s*!important$/, '');
    for (const [n, x] of name.startsWith('--') ? [[name, v] as [string, string]] : long(name, v)) out.push([n, x, important]);
  }
  return out;
}

class Sheet {
  readonly rules: Rule[] = [];
  readonly frames = new Map<string, Stage[]>();
  constructor(text: string) {
    const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (let i = 0; i < css.length; ) {
      const open = css.indexOf('{', i);
      if (open < 0) break;
      let [deep, end] = [1, open + 1];
      for (; deep && end < css.length; end++) deep += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0;
      this.add(css.slice(i, open).trim(), css.slice(open + 1, end - 1));
      i = end;
    }
  }
  private add(head: string, body: string): void {
    const name = /^@keyframes\s+([\w-]+)/.exec(head)?.[1];
    if (name) {
      const all: Stage[] = [];
      for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const set: Values = new Map(declarations(m[2]!).map(([n, v]) => [n, v]));
        const ease = set.get('animation-timing-function') ?? '';
        for (const k of m[1]!.split(',')) all.push({ at: { from: 0, to: 1 }[k.trim()] ?? parseFloat(k) / 100, set, ease });
      }
      this.frames.set(name, all.sort((a, b) => a.at - b.at));
      return;
    }
    const set = declarations(body);
    if (!set.length || head.startsWith('@')) return;
    for (const one of parts(head, /,/)) {
      const before = one.endsWith('::before');
      if (/::/.test(one) && !before) continue;
      const sel = selector(before ? one.slice(0, -8) || '*' : one);
      const weight = sel.reduce((w, { of: s }) => w + (s.id ? 10000 : 0) + (s.classes.length + s.attrs.length + s.not.length) * 100 + (s.tag ? 1 : 0), 0);
      this.rules.push({ sel, weight, before, set });
    }
  }
}

// ------------------------------------------------------------------ values

/** A length, angle, time (ms) or plain number, `calc()` worked out; `whole`: what 100 % is. */
export function num(v: string | undefined, whole = 0): number {
  if (!v) return 0;
  let i = 0;
  const skip = (): void => {
    while (v[i] === ' ' || v[i] === '\n') i++;
  };
  const atom = (): number => {
    skip();
    if (v[i] === '-' && v[i + 1] === '(') {
      i++;
      return -atom();
    }
    if (v.startsWith('calc', i)) i += 4;
    if (v[i] === '(') {
      i++;
      const x = sum();
      skip();
      i++;
      return x;
    }
    const m = /^[+-]?(\d+\.?\d*|\.\d+)(e-?\d+)?([a-z%]*)/.exec(v.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    const x = parseFloat(m[0]);
    return m[3] === 's' ? x * 1000 : m[3] === '%' ? (x / 100) * whole : x;
  };
  const product = (): number => {
    let x = atom();
    for (;;) {
      skip();
      const c = v[i];
      if (c !== '*' && c !== '/') return x;
      i++;
      x = c === '*' ? x * atom() : x / atom();
    }
  };
  const sum = (): number => {
    let x = product();
    for (;;) {
      skip();
      const c = v[i];
      if (c !== '+' && c !== '-') return x;
      i++;
      x = c === '+' ? x + product() : x - product();
    }
  };
  const x = sum();
  return Number.isFinite(x) ? x : 0;
}

/** `transform` in steps: what to do, and its numbers. */
export type Step = [kind: 'translate' | 'scale' | 'rotate' | 'skew' | 'matrix', ...n: number[]];
const known = new Map<string, Step[]>();
export function steps(v: string | undefined): Step[] {
  if (!v || v === 'none') return [];
  let out = known.get(v);
  if (out) return out;
  out = [];
  for (const t of parts(v, /\s/)) {
    const at = t.indexOf('(');
    const a = parts(t.slice(at + 1, -1), /,/).map((x) => num(x));
    const [x = 0, y] = a;
    switch (t.slice(0, at)) {
      case 'translate':
      case 'translate3d': out.push(['translate', x, y ?? 0]); break;
      case 'translateX': out.push(['translate', x, 0]); break;
      case 'translateY': out.push(['translate', 0, x]); break;
      case 'scale': out.push(['scale', x, y ?? x]); break;
      case 'scaleX': out.push(['scale', x, 1]); break;
      case 'scaleY': out.push(['scale', 1, x]); break;
      case 'rotate': out.push(['rotate', x]); break;
      case 'skewX': out.push(['skew', x, 0]); break;
      case 'skewY': out.push(['skew', 0, x]); break;
      case 'matrix': out.push(['matrix', ...a]); break;
    }
  }
  if (known.size > 3000) known.clear();
  known.set(v, out);
  return out;
}
export type Matrix = readonly [number, number, number, number, number, number];
export const ONE: Matrix = [1, 0, 0, 1, 0, 0];
export const mul = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
const RAD = Math.PI / 180;
export function matrix(list: readonly Step[]): Matrix {
  let m = ONE;
  for (const [kind, a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] of list) {
    const t: Matrix =
      kind === 'translate' ? [1, 0, 0, 1, a, b]
      : kind === 'scale' ? [a, 0, 0, b, 0, 0]
      : kind === 'rotate' ? [Math.cos(a * RAD), Math.sin(a * RAD), -Math.sin(a * RAD), Math.cos(a * RAD), 0, 0]
      : kind === 'skew' ? [1, Math.tan(b * RAD), Math.tan(a * RAD), 1, 0, 0]
      : [a, b, c, d, e, f];
    m = mul(m, t);
  }
  return m;
}
/** Between two transforms: step by step where they are alike, else their matrices. */
function between(a: Step[], b: Step[], u: number): Step[] {
  const [long, short] = a.length >= b.length ? [a, b] : [b, a];
  if (short.every((s, i) => s[0] === long[i]![0])) {
    return long.map((_, i) => {
      const [p, q] = [a[i], b[i]];
      const kind = (p ?? q)![0];
      const none = kind === 'scale' ? 1 : 0;
      const n = Math.max(p?.length ?? 0, q?.length ?? 0) - 1;
      return [kind, ...Array.from({ length: n }, (_, j) => {
        const [x, y] = [(p?.[j + 1] as number | undefined) ?? none, (q?.[j + 1] as number | undefined) ?? none];
        return x + (y - x) * u;
      })] as Step;
    });
  }
  const [p, q] = [matrix(a), matrix(b)];
  return [['matrix', ...p.map((x, i) => x + (q[i]! - x) * u)]];
}

const eased = new Map<string, (u: number) => number>();
function ease(v: string): (u: number) => number {
  let f = eased.get(v);
  if (!f) {
    const m = /cubic-bezier\(([^)]*)\)/.exec(v);
    const at = m ? m[1]!.split(',').map(Number) : { linear: null, 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] }[v];
    f = at === null ? (u) => u : bezier(...((at ?? [0.25, 0.1, 0.25, 1]) as [number, number, number, number]));
    eased.set(v, f);
  }
  return f;
}

// ------------------------------------------------------------------ animations

/** What moves: the rest of the style stands still. */
type Moving = 'transform' | 'opacity';
type Value = Step[] | number;
const blend = (a: Value, b: Value, u: number): Value => (typeof a === 'number' ? a + ((b as number) - a) * u : between(a, b as Step[], u));

interface Timing {
  delay: number;
  length: number;
  times: number;
  /** alternate (1), and beginning at the end (2). */
  turn: number;
  fill: string;
  ease: string;
}
/** Where it is at `t` ms after its start, 0 to 1; null: it has no say. */
function progress(t: number, d: Timing): number | null {
  const at = t - d.delay;
  if (at < 0) return d.fill === 'backwards' || d.fill === 'both' ? 0 : null;
  const over = at >= d.length * d.times;
  if (over && d.fill !== 'forwards' && d.fill !== 'both') return null;
  const all = over ? d.times : at / d.length;
  const n = over ? Math.ceil(all) - 1 : Math.floor(all);
  const u = all - n;
  return ((d.turn & 1 ? n : 0) + (d.turn & 2 ? 1 : 0)) % 2 ? 1 - u : u;
}
function staged(list: readonly Stage[], prop: Moving, base: Value, u: number, each: string): Value | null {
  const mine = list.filter((s) => s.set.has(prop));
  if (!mine.length) return null;
  const read = (s: Stage | undefined): Value => (!s ? base : prop === 'opacity' ? num(s.set.get(prop)) : steps(s.set.get(prop)));
  let i = mine.findIndex((s) => s.at > u);
  if (i < 0) i = mine.length;
  const [a, b] = [mine[i - 1], mine[i]];
  if (a && a.at === 1) return read(a);
  const [from, to] = [a?.at ?? 0, b?.at ?? 1];
  return blend(read(a), read(b), ease(a?.ease || each)((u - from) / (to - from || 1)));
}

/** `Element.animate`'s. */
class Anim {
  onfinish: (() => void) | null = null;
  readonly finished = new Promise<void>(() => {});
  private readonly start: number;
  held: number | null = null;
  done = false;
  constructor(readonly of: El, readonly stages: Stage[], readonly d: Timing, readonly add: boolean) {
    this.start = of.doc.now();
  }
  get currentTime(): number {
    return this.held ?? this.of.doc.now() - this.start;
  }
  get end(): number {
    return this.d.delay + this.d.length * this.d.times;
  }
  get playState(): string {
    return this.done ? 'finished' : this.held === null ? 'running' : 'paused';
  }
  pause(): void {
    this.held ??= this.currentTime;
  }
  cancel(): void {
    this.of.anims = this.of.anims.filter((a) => a !== this);
    this.of.touch();
  }
}

interface Running {
  name: string;
  stages: readonly Stage[];
  d: Timing;
  start: number;
}
interface Turning {
  from: Value;
  to: Value;
  start: number;
  length: number;
  ease: string;
}

// ------------------------------------------------------------------ elements

interface Style extends Record<'transform' | 'opacity' | 'left' | 'top' | 'width' | 'height' | 'clipPath' | 'display' | 'color', string> {}
class Style {
  readonly set = new Map<string, string>();
  constructor(private readonly of: El) {}
  setProperty(name: string, v: string): void {
    if (this.set.get(name) === v) return;
    this.set.set(name, v);
    // (How it lies is read anew for every picture; the rest goes through the rules.)
    if (/^(transform|opacity)$/.test(name)) this.of.touch();
    else this.of.stale();
  }
  getPropertyValue(name: string): string {
    return this.set.get(name) ?? '';
  }
  set cssText(v: string) {
    this.set.clear();
    for (const [n, x] of declarations(v)) this.set.set(n, x);
    this.of.stale();
  }
}
for (const name of ['transform', 'opacity', 'left', 'top', 'width', 'height', 'clipPath', 'display', 'color'])
  Object.defineProperty(Style.prototype, name, {
    get(this: Style) {
      return this.getPropertyValue(kebab(name));
    },
    set(this: Style, v: string | number) {
      this.setProperty(kebab(name), String(v));
    },
  });

export class El {
  readonly ownerDocument: Doc;
  parentNode: El | null = null;
  kids: (El | string)[] = [];
  readonly attrs = new Map<string, string>();
  readonly classes = new Set<string>();
  readonly style: Style;
  /** The rules' say, worked out by `Doc.restyle`. */
  computed: { set: Values; vars: Vars } | null = null;
  /** `::before`, where a rule makes one. */
  before: El | null = null;
  /** The rules are to be asked again, here or somewhere below. */
  old = true;
  oldBelow = true;
  anims: Anim[] = [];
  running: Running[] = [];
  readonly turning = new Map<Moving, Turning>();
  /** Counts what has changed in it; of an outermost `<svg>`, in all of it. */
  rev = 0;
  /** page-paint.ts's own. */
  leaf: unknown;

  constructor(readonly doc: Doc, readonly tag: string) {
    this.ownerDocument = doc;
    this.style = new Style(this);
  }

  touch(): void {
    this.rev++;
    // The outermost `<svg>` it is in is one picture.
    let picture: El | null = null;
    for (let e = this.parentNode; e; e = e.parentNode) if (e.tag === 'svg') picture = e;
    if (picture) picture.rev++;
  }
  stale(): void {
    this.old = true;
    for (let e = this.parentNode; e && !e.oldBelow; e = e.parentNode) e.oldBelow = true;
    this.touch();
  }

  get elements(): El[] {
    return this.kids.filter((k): k is El => typeof k !== 'string');
  }
  get firstElementChild(): El | null {
    return this.elements[0] ?? null;
  }
  get nextSibling(): El | string | null {
    const all = this.parentNode?.kids;
    return all?.[all.indexOf(this) + 1] ?? null;
  }
  get isConnected(): boolean {
    for (let e: El | null = this; e; e = e.parentNode) if (e === this.doc.body) return true;
    return false;
  }
  private put(at: number, list: (El | string)[]): void {
    for (const k of list) if (typeof k !== 'string') k.remove();
    this.kids.splice(at, 0, ...list);
    for (const k of list)
      if (typeof k !== 'string') {
        k.parentNode = this;
        // (Moved whole, as from one layer to the other, it looks as it did.)
        if (k.old || k.oldBelow) {
          this.oldBelow = true;
          for (let e = this.parentNode; e; e = e.parentNode) e.oldBelow = true;
        }
      }
    this.touch();
  }
  append(...k: (El | string)[]): void {
    this.put(this.kids.length, k);
  }
  prepend(...k: (El | string)[]): void {
    this.put(0, k);
  }
  after(...k: (El | string)[]): void {
    const p = this.parentNode!;
    p.put(p.kids.indexOf(this) + 1, k);
  }
  insertBefore(k: El, at: El | string | null): void {
    const i = at === null ? -1 : this.kids.indexOf(at);
    this.put(i < 0 ? this.kids.length : i, [k]);
  }
  replaceChildren(...k: (El | string)[]): void {
    for (const e of this.elements) e.parentNode = null;
    this.kids = [];
    this.put(0, k);
  }
  remove(): void {
    const p = this.parentNode;
    if (!p) return;
    p.kids.splice(p.kids.indexOf(this), 1);
    this.parentNode = null;
    p.touch();
  }

  get className(): string {
    return [...this.classes].join(' ');
  }
  set className(v: string) {
    this.classes.clear();
    for (const c of v.split(/\s+/)) if (c) this.classes.add(c);
    this.stale();
  }
  readonly classList = {
    add: (...c: string[]): void => {
      const n = this.classes.size;
      for (const x of c) this.classes.add(x);
      if (this.classes.size !== n) this.stale();
    },
    remove: (...c: string[]): void => {
      const n = this.classes.size;
      for (const x of c) this.classes.delete(x);
      if (this.classes.size !== n) this.stale();
    },
    contains: (c: string): boolean => this.classes.has(c),
  };
  readonly dataset: Record<string, string> = new Proxy({} as Record<string, string>, {
    get: (_, k) => this.attrs.get(`data-${kebab(String(k))}`),
    set: (_, k, v) => {
      const name = `data-${kebab(String(k))}`;
      if (this.attrs.get(name) !== String(v)) {
        this.attrs.set(name, String(v));
        this.stale();
      }
      return true;
    },
  });
  setAttribute(k: string, v: string): void {
    if (k === 'class') return void (this.className = v);
    if (k === 'style') return void (this.style.cssText = v);
    if (this.attrs.get(k) === v) return;
    this.attrs.set(k, v);
    this.touch();
  }

  get textContent(): string {
    return this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join('');
  }
  set textContent(v: string) {
    this.replaceChildren(...(v ? [v] : []));
  }
  set innerHTML(v: string) {
    this.content.replaceChildren(...this.doc.parse(v));
  }
  private inside: El | null = null;
  /** A `<template>`'s. */
  get content(): El {
    return (this.inside ??= new El(this.doc, 'fragment'));
  }

  *below(): Generator<El> {
    for (const k of this.kids)
      if (typeof k !== 'string') {
        yield k;
        yield* k.below();
      }
  }
  querySelectorAll(s: string): El[] {
    // (`:scope > canvas`: the web's own layers, which are not here.)
    if (s.startsWith(':scope')) return [];
    const list = parts(s, /,/).map(selector);
    return [...this.below()].filter((e) => list.some((x) => fits(e, x)));
  }
  querySelector(s: string): El | null {
    return this.querySelectorAll(s)[0] ?? null;
  }
  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    return { left: 0, top: 0, width: 0, height: 0 };
  }
  /** Only the sign is asked (rig.ts `measure`), which holds nothing but its text. */
  get offsetHeight(): number {
    this.doc.restyle(this.doc.body);
    return this.style.height ? num(this.style.height) : this.doc.heightOf(this);
  }

  animate(frames: Record<string, unknown>[], o: number | Record<string, unknown> = {}): Anim {
    const d = typeof o === 'number' ? { duration: o } : o;
    const n = frames.length;
    // Those without a place share the room between their neighbours.
    const at = frames.map((f, i) => (typeof f.offset === 'number' ? f.offset : i === 0 ? 0 : i === n - 1 ? 1 : NaN));
    for (let i = 1; i < n; i++)
      if (Number.isNaN(at[i])) {
        let j = i;
        while (Number.isNaN(at[j])) j++;
        const [a, b] = [at[i - 1]!, at[j]!];
        for (let k = i; k < j; k++) at[k] = a + ((b - a) * (k - i + 1)) / (j - i + 1);
      }
    const stages = frames.map((f, i): Stage => ({
      at: at[i]!,
      ease: String(f.easing ?? 'linear'),
      set: new Map(['transform', 'opacity'].filter((p) => f[p] !== undefined).map((p) => [p, String(f[p])])),
    }));
    const a = new Anim(this, stages, { delay: Number(d.delay ?? 0), length: Math.max(1, Number(d.duration ?? 0)), times: Number(d.iterations ?? 1), turn: d.direction === 'alternate' ? 1 : 0, fill: String(d.fill ?? 'none'), ease: String(d.easing ?? 'linear') }, d.composite === 'add');
    this.anims.push(a);
    this.doc.playing.add(a);
    this.touch();
    return a;
  }
  getAnimations(o?: { subtree?: boolean }): Anim[] {
    return o?.subtree ? [this, ...this.below()].flatMap((e) => e.anims) : [...this.anims];
  }

  /** A property as the rules and the element's own style have it. */
  value(name: string): string | undefined {
    return this.computed?.set.get(name);
  }
  /** `v` with its `var()`s put in. */
  filled(v: string): string {
    const vars = this.computed?.vars ?? {};
    for (let i = 0; i < 8 && v.includes('var('); i++) v = v.replace(/var\((--[\w-]+)(?:,([^()]*))?\)/g, (_, n: string, other?: string) => vars[n] ?? other ?? '0');
    return v;
  }
  /** The same, else the nearest ancestor's. */
  inherited(name: string): string | undefined {
    for (let e: El | null = this; e; e = e.parentNode) {
      const v = e.value(name);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  /** Transform or opacity now, all that moves it taken in; null: nothing is said of it. `moves` is told when it will be another in a moment. */
  now(prop: Moving, t: number, moves?: () => void): Value | null {
    const v = this.style.set.get(prop) ?? this.value(prop);
    let out: Value | null = v === undefined ? null : prop === 'opacity' ? num(v) : steps(v);
    const none: Value = prop === 'opacity' ? 1 : [];
    const turn = this.turning.get(prop);
    if (turn) {
      const u = (t - turn.start) / turn.length;
      if (u >= 1) this.turning.delete(prop);
      else {
        out = u <= 0 ? turn.from : blend(turn.from, turn.to, ease(turn.ease)(u));
        moves?.();
      }
    }
    for (const r of this.running) {
      const u = progress(t - r.start, r.d);
      const x = u === null ? null : staged(r.stages, prop, out ?? none, u, r.d.ease);
      if (x !== null) {
        out = x;
        moves?.();
      }
    }
    for (const a of this.anims) {
      const u = progress(a.currentTime, a.d);
      if (a.currentTime < a.end) moves?.();
      if (u === null) continue;
      const x = staged(a.stages, prop, a.add ? none : (out ?? none), ease(a.d.ease)(u), 'linear');
      if (x === null) continue;
      out = !a.add ? x : typeof x === 'number' ? ((out as number | null) ?? 1) + x : [...((out as Step[] | null) ?? []), ...x];
    }
    return out;
  }
}

// ------------------------------------------------------------------ the page

export class Doc {
  readonly head = new El(this, 'head');
  readonly body = new El(this, 'body');
  readonly documentElement = new El(this, 'html');
  readonly hidden = false;
  private sheets = new Map<El, { text: string; sheet: Sheet }>();
  private asked: ((t: number) => void)[] = [];
  /** What `animate` began and has not ended. */
  readonly playing = new Set<Anim>();
  readonly defaultView: Record<string, unknown>;

  /** `heightOf`: how high the sign's text is. */
  constructor(readonly now: () => number, readonly heightOf: (sign: El) => number) {
    this.defaultView = {
      performance: { now },
      requestAnimationFrame: (f: (t: number) => void): number => this.asked.push(f),
      cancelAnimationFrame: (): void => void (this.asked = []),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  createElement(tag: string): El {
    return new El(this, tag);
  }
  /** Something flies. */
  get busy(): boolean {
    return this.asked.length > 0;
  }
  /** A picture is to be drawn: the page's own steps first. */
  frame(): void {
    for (const f of this.asked.splice(0)) f(this.now());
    for (const a of [...this.playing]) {
      if (a.held !== null || !a.of.anims.includes(a) || !a.of.isConnected) {
        this.playing.delete(a);
        continue;
      }
      if (a.currentTime < a.end) continue;
      this.playing.delete(a);
      a.done = true;
      a.onfinish?.();
      if (a.d.fill !== 'forwards' && a.d.fill !== 'both') a.cancel();
    }
    this.restyle(this.body);
  }

  parse(text: string): (El | string)[] {
    const top = new El(this, 'fragment');
    let at = top;
    const re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+/g;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (m[1]) at = at.parentNode ?? top;
      else if (m[2]) {
        const e = new El(this, m[2]);
        for (const a of m[3]!.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) e.setAttribute(a[1]!, a[2] ?? a[3] ?? a[4] ?? '');
        at.kids.push(e);
        e.parentNode = at;
        if (!m[4]) at = e;
      } else if (!m[0].startsWith('<!--') && m[0].trim()) at.kids.push(m[0]);
    }
    for (const e of top.elements) e.parentNode = null;
    return top.kids.splice(0);
  }

  /** The style sheets in the head, as they are now. */
  private rules(): Sheet[] {
    const out: Sheet[] = [];
    for (const e of this.head.elements) {
      if (e.tag !== 'style') continue;
      const text = e.textContent;
      let s = this.sheets.get(e);
      if (s?.text !== text) this.sheets.set(e, (s = { text, sheet: new Sheet(text) }));
      out.push(s!.sheet);
    }
    for (const e of this.sheets.keys()) if (e.parentNode !== this.head) this.sheets.delete(e);
    return out;
  }
  /** Asks the rules again where something has changed. */
  restyle(e: El): void {
    if (e.old || e.oldBelow) this.look(e, this.rules(), false, this.now());
  }
  private look(e: El, sheets: Sheet[], all: boolean, t: number): void {
    const mine = all || e.old || !e.computed;
    if (mine) this.compute(e, sheets, t);
    if (mine && e.before) this.compute(e.before, sheets, t, e);
    if (mine || e.oldBelow) for (const k of e.kids) if (typeof k !== 'string') this.look(k, sheets, mine, t);
    e.old = e.oldBelow = false;
  }
  /** `of`: `e` is its `::before`. */
  private compute(e: El, sheets: Sheet[], t: number, of: El | null = null): void {
    const found: Rule[] = [];
    for (const s of sheets)
      for (const r of s.rules) {
        if (r.before === !!of && fits(of ?? e, r.sel)) found.push(r);
        else if (r.before && !of && !e.before && fits(e, r.sel)) {
          e.before = new El(this, 'before');
          e.before.parentNode = e;
        }
      }
    found.sort((a, b) => a.weight - b.weight);
    const raw: Values = new Map();
    const important: Values = new Map();
    for (const { set } of found) for (const [n, v, i] of set) (i ? important : raw).set(n, v);
    for (const [n, v] of e.style.set) raw.set(n, v);
    for (const [n, v] of important) raw.set(n, v);
    const vars = Object.create(e.parentNode?.computed?.vars ?? null) as Vars;
    for (const [n, v] of raw) if (n.startsWith('--')) vars[n] = v;
    const set: Values = new Map();
    for (const [n, v] of raw) if (!n.startsWith('--')) set.set(n, v);

    const was = e.computed;
    e.computed = { set, vars };
    for (const [n, v] of set) set.set(n, e.filled(v));
    if (was) this.turn(e, was.set, set, t);
    this.run(e, set, sheets, t);
    if (!was || was.set.size !== set.size || [...set].some(([n, v]) => was.set.get(n) !== v)) e.touch();
  }
  /** `transition`: from where it is now to where it is to be. */
  private turn(e: El, was: Values, set: Values, t: number): void {
    for (const prop of ['transform', 'opacity'] as const) {
      const to = set.get(prop);
      if (to === was.get(prop) || e.style.set.has(prop)) continue;
      const how = parts(set.get('transition') ?? '', /,/).map((x) => parts(x, /\s/)).find((x) => x[0] === prop || x[0] === 'all') ?? [];
      const isTime = (x: string): boolean => /^(calc|[\d.])/.test(x);
      const times = how.slice(1).filter(isTime).map((x) => num(x));
      const none: Value = prop === 'opacity' ? 1 : [];
      const read = (v: string | undefined): Value => (v === undefined ? none : prop === 'opacity' ? num(v) : steps(v));
      const now = e.turning.get(prop);
      const from = now ? blend(now.from, now.to, ease(now.ease)((t - now.start) / now.length)) : read(was.get(prop));
      if (!times[0]) e.turning.delete(prop);
      else e.turning.set(prop, { from, to: read(to), start: t + (times[1] ?? num(set.get('transition-delay'))), length: times[0], ease: how.slice(1).find((x) => !isTime(x)) ?? 'ease' });
    }
  }
  /** `animation`: one that goes on under the same name does not begin again. */
  private run(e: El, set: Values, sheets: Sheet[], t: number): void {
    e.running = parts(set.get('animation') ?? '', /,/).flatMap((one): Running[] => {
      const words = parts(one, /\s/);
      const name = words.find((w) => sheets.some((s) => s.frames.has(w)));
      if (!name) return [];
      const times = words.filter((w) => /^(calc|-?[\d.]+m?s)/.test(w)).map((w) => num(w));
      const direction = set.get('animation-direction') ?? words.find((w) => /alternate|reverse/.test(w)) ?? '';
      const d: Timing = {
        length: num(set.get('animation-duration')) || times[0] || 1000,
        delay: set.has('animation-delay') ? num(set.get('animation-delay')) : (times[1] ?? 0),
        times: words.includes('infinite') ? Infinity : Number(words.find((w) => /^\d+$/.test(w)) ?? 1),
        turn: (direction.includes('alternate') ? 1 : 0) + (direction.includes('reverse') ? 2 : 0),
        fill: words.find((w) => /^(forwards|both|backwards)$/.test(w)) ?? 'none',
        ease: words.find((w) => /^(linear|ease|cubic-bezier)/.test(w)) ?? 'ease',
      };
      return [{ name, d, start: e.running.find((r) => r.name === name)?.start ?? t, stages: sheets.map((s) => s.frames.get(name)).find(Boolean)! }];
    });
  }
}
