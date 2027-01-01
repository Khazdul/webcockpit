// Draws page.ts's elements on the weather's canvases. Each `<svg>`, each box
// with a background and the sign's text is one picture, made off this
// thread by the app's SVG painter (app/src/sky.rs `art`) and made again only
// when something in it has changed; how the pictures lie and how clear they
// are is the graphics card's work for every frame.

import { GlCanvas, play } from './gl-canvas';
import { type El, type Matrix, ONE, matrix, mul, num, parts, steps } from './page';
import { parseColor } from './ui/color';
import { type Font, baseline, fit, width, wrap } from './ui/svg';

/** One picture of an element. */
class Leaf {
  canvas: GlCanvas | null = null;
  /** Where its corner is from the element's own, and px a logical px. */
  x = 0;
  y = 0;
  k = 0;
  /** What it was made of, and the scale asked for. */
  of = '';
  text = '';
  asked = 0;
  pending = false;
  /** Something in it moves: it is looked at again for every frame. */
  moves = false;
  group: GlCanvas | null = null;
  mask: Leaf | null = null;
}
const leafOf = (e: El): Leaf => (e.leaf ??= new Leaf()) as Leaf;

const waiting = new Map<number, Leaf>();
let seq = 0;
/** A picture is there: `head` is where its corner is and its size, device px, then the scale. */
export function drawn(id: number, head: ArrayLike<number>, px: Uint8Array): void {
  const l = waiting.get(id);
  waiting.delete(id);
  if (!l) return;
  l.pending = false;
  const [x, y, w, h, k] = [head[0]!, head[1]!, head[2]!, head[3]!, head[4]!];
  if (!w || !h) return void (l.canvas = null);
  if (l.canvas?.width !== w || l.canvas.height !== h) l.canvas = new GlCanvas(w, h);
  [l.x, l.y, l.k] = [x / k, y / k, k];
  play();
  l.canvas.empty = false;
  host.skyPixels(l.canvas.id, 0, 0, w, h, px, true);
}
function ask(l: Leaf, of: string, k: number, svg: () => string): void {
  // (A scale a little off is good enough: what grows and shrinks is not made anew for it.)
  const near = k <= l.asked * 1.25 && k >= l.asked * 0.4;
  if (l.pending || (of === l.of && near)) return;
  if (!near) l.asked = Math.ceil(k * 4) / 4;
  l.of = of;
  const text = svg();
  if (near && text === l.text) return;
  l.text = text;
  l.pending = true;
  waiting.set(++seq, l);
  host.skyArt(seq, text, l.asked);
}

const f3 = (v: number): string => String(+v.toFixed(3));
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const NS = 'xmlns="http://www.w3.org/2000/svg"';
const rgb = (c: string): [string, number] => {
  const [r, g, b, a] = parseColor(c);
  return [`rgb(${[r, g, b].map((v) => Math.round(v * 255)).join()})`, a];
};

// ------------------------------------------------------------------ SVG

/** The rules' say where an attribute has the same name. */
const SAID = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap'];
/** `transform-origin`, px. */
function origin(e: El, w: number, h: number, usual: string): [number, number] {
  const [x, y] = parts(e.value('transform-origin') ?? usual, /\s/);
  return [num(x, w), num(y ?? '50%', h)];
}
const turned = (list: Matrix, [x, y]: [number, number]): Matrix => mul(mul([1, 0, 0, 1, x, y], list), [1, 0, 0, 1, -x, -y]);

function markup(e: El, t: number, moves: () => void): string {
  if (e.value('display') === 'none') return '';
  const attrs = new Map(e.attrs);
  for (const [k, v] of attrs) if (v.includes('var(')) attrs.set(k, e.filled(v));
  for (const name of SAID) {
    const v = e.value(name);
    if (v !== undefined) attrs.set(name, name === 'stroke-width' ? f3(num(v)) : v.replace(/px/g, ''));
  }
  const alpha = e.now('opacity', t, moves) as number | null;
  if (alpha !== null) attrs.set('opacity', f3(Math.max(0, Math.min(1, alpha))));
  const turn = e.now('transform', t, moves);
  if (turn !== null) attrs.set('transform', `matrix(${turned(matrix(turn as never), origin(e, 0, 0, '0 0')).map(f3).join()})`);
  if (Number(attrs.get('opacity') ?? 1) === 0) return '';
  const mix = e.value('mix-blend-mode');
  if (mix) attrs.set('style', `mix-blend-mode:${mix}`);
  const own = [...attrs].map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  return e.kids.length ? `<${e.tag}${own}>${inside(e, t, moves)}</${e.tag}>` : `<${e.tag}${own}/>`;
}
const inside = (e: El, t: number, moves: () => void): string => e.kids.map((k) => (typeof k === 'string' ? esc(k) : markup(k, t, moves))).join('');

/** By rig: its parts by name. */
const named = new WeakMap<El, Map<string, El>>();
/** The parts (`url(#…)`) that `text` uses and has not itself: they may be in any of the rig's pictures. */
function shared(root: El, text: string): string {
  let all = named.get(root);
  if (!all) {
    named.set(root, (all = new Map()));
    for (const e of root.below()) if (e.attrs.has('id')) all.set(e.attrs.get('id')!, e);
  }
  const out = new Map<string, string>();
  const look = (s: string): void => {
    for (const m of s.matchAll(/url\(#([\w-]+)\)/g)) {
      const id = m[1]!;
      if (out.has(id) || text.includes(`id="${id}"`)) continue;
      const e = all.get(id);
      if (!e) continue;
      out.set(id, markup(e, 0, () => {}));
      look(out.get(id)!);
    }
  };
  look(text);
  return out.size ? `<defs>${[...out.values()].join('')}</defs>` : '';
}
/** `filter: drop-shadow(…) …` round `body`, the picture `box`. */
function shaded(list: readonly string[], body: string, [x, y, w, h]: readonly number[]): string {
  let [out, i] = [body, 0];
  for (const f of list)
    for (const one of parts(f, /\s/)) {
      const a = parts(one.slice(one.indexOf('(') + 1, -1), /\s/);
      const c = a.findIndex((v) => /^(#|rgb)/.test(v));
      const [color, alpha] = rgb(a.splice(c, 1)[0]!);
      const [dx, dy, blur] = a.map((v) => num(v));
      const id = `wcs${i++}`;
      out = `<filter id="${id}" filterUnits="userSpaceOnUse" x="${f3(x! - 24)}" y="${f3(y! - 24)}" width="${f3(w! + 48)}" height="${f3(h! + 48)}" color-interpolation-filters="sRGB"><feDropShadow dx="${dx}" dy="${dy}" stdDeviation="${blur ?? 0}" flood-color="${color}" flood-opacity="${f3(alpha)}"/></filter><g filter="url(#${id})">${out}</g>`;
    }
  return out;
}

// ------------------------------------------------------------------ boxes

function gradient(id: string, v: string, w: number, h: number): string {
  const a = parts(v.slice(v.indexOf('(') + 1, -1), /,/);
  const round = v.startsWith('radial');
  const shape = round && /^(closest|circle|ellipse|[\d.])/.test(a[0]!) ? a.shift()! : '';
  const stops = a.map((s, i) => {
    const [c, at] = parts(s, /\s/);
    const [color, alpha] = rgb(c!);
    return `<stop offset="${f3(at ? num(at, 1) : i / (a.length - 1))}" stop-color="${color}" stop-opacity="${f3(alpha)}"/>`;
  }).join('');
  if (!round) return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>`;
  const [size, at] = shape.split(/\s*\bat\b\s*/);
  const place = at ? parts(at, /\s/) : ['50%', '50%'];
  const [cx, cy] = [num(place[0], w), num(place[1], h)];
  let [rx, ry] = [w / 2, h / 2];
  if (size === 'circle') rx = ry = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
  else if (/^[\d.]/.test(size ?? '')) [rx, ry] = parts(size!, /\s/).map((x) => num(x)) as [number, number];
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${f3(cx)} ${f3(cy)}) scale(${f3(rx)} ${f3(ry)})">${stops}</radialGradient>`;
}
/** A box's background, border and shadow ring, cut by its `clip-path`. */
function box(e: El, w: number, h: number): string {
  const back = e.value('background');
  const r = e.value('border-radius') ?? '0';
  const [rx, ry] = r.includes('%') ? [w / 2, h / 2] : [num(r), num(r)];
  const rect = (d: number, rest: string): string => `<rect x="${f3(-d)}" y="${f3(-d)}" width="${f3(w + 2 * d)}" height="${f3(h + 2 * d)}" rx="${f3(Math.max(0, rx + d))}" ry="${f3(Math.max(0, ry + d))}" ${rest}/>`;
  const line = (d: number, wide: number, c: string): string => {
    const [color, alpha] = rgb(c);
    return rect(d, `fill="none" stroke="${color}" stroke-opacity="${f3(alpha)}" stroke-width="${f3(wide)}"`);
  };
  let out = '';
  const ring = parts(e.value('box-shadow') ?? '', /\s/);
  if (ring.length === 5) out += line(num(ring[3]) / 2, num(ring[3]), ring[4]!);
  if (back) out += /gradient/.test(back) ? `<defs>${gradient('b', back, w, h)}</defs>${rect(0, 'fill="url(#b)"')}` : rect(0, `fill="${rgb(back)[0]}" fill-opacity="${f3(rgb(back)[1])}"`);
  const border = parts(e.value('border') ?? '', /\s/);
  if (border.length === 3) out += line(-num(border[0]) / 2, num(border[0]), border[2]!);
  const left = parts(e.value('border-left') ?? '', /\s/);
  if (left.length === 3) {
    const [b, [color, alpha]] = [num(left[0]), rgb(left[2]!)];
    out += `<path d="M${f3(w / 2)},${f3(b / 4)}A${f3(w / 2 - b / 2)},${f3(h / 2 - b / 4)} 0 0 0 ${f3(w / 2)},${f3(h - b / 4)}" fill="none" stroke="${color}" stroke-opacity="${f3(alpha)}" stroke-width="${f3(b)}"/>`;
  }
  const cut = /^path\(["'](.*)["']\)$/.exec(e.value('clip-path') ?? '')?.[1];
  if (cut) out = `<clipPath id="c"><path d="${cut}"/></clipPath><g clip-path="url(#c)">${out}</g>`;
  return `<svg ${NS} width="${f3(w)}" height="${f3(h)}">${out}</svg>`;
}

// ------------------------------------------------------------------ the sign's text

/** The faces' names in the app's files; the sign's figures are lining ones. */
const FAMILY: Readonly<Record<string, string>> = { 'WCB Cinzel': 'Cinzel', 'WCB Cormorant': 'Cormorant Garamond', 'WCB Engraved': 'WCB Engraved', 'WCB Engraved SC': 'WCB Engraved SC' };
const em = (v: string | undefined, size: number): number => (v?.endsWith('em') ? num(v) * size : num(v));

interface Laid {
  svg: string;
  h: number;
}
function layout(text: El, t: number): Laid {
  const W = num(text.parentNode?.value('width')) || 158;
  const side = (s: string): number => num(text.value(`padding-${s}`));
  let y = side('top');
  let out = '';
  const fontOf = (e: El): Font & { line: number } => {
    const size = num(e.inherited('font-size') ?? '15px');
    const name = parts(e.inherited('font-family') ?? '', /,/)[0]?.replace(/"/g, '') ?? '';
    const family = FAMILY[name] ?? 'Cormorant Garamond';
    const italic = e.inherited('font-style') === 'italic';
    const lining = family === 'Cormorant Garamond' && !italic && e.classes.has('rig-fig');
    return { family: lining ? 'Cormorant Lining' : family, size, italic, bold: num(e.inherited('font-weight')) >= 600, track: em(e.value('letter-spacing'), size) / size, line: num(e.inherited('line-height') ?? '1.1') * size };
  };
  const words = (e: El, f: Font, s: string, x: number, base: number): void => {
    const put = (c: string, dx: number, dy: number): string => {
      const [color, alpha] = rgb(c);
      return `<text x="${f3(x + dx)}" y="${f3(base + dy)}" font-family="${f.family}" font-size="${f.size}"${f.bold ? ' font-weight="700"' : ''}${f.italic ? ' font-style="italic"' : ''}${f.track ? ` letter-spacing="${f3(f.track * f.size)}"` : ''} fill="${color}" fill-opacity="${f3(alpha)}" xml:space="preserve">${esc(s)}</text>`;
    };
    const shadow = parts(e.inherited('text-shadow') ?? '', /\s/);
    if (shadow.length === 4) out += put(shadow[3]!, num(shadow[0]), num(shadow[1]));
    out += put(e.inherited('color') ?? '#ece5d2', 0, 0);
  };
  const cased = (e: El, s: string): string => {
    const how = e.inherited('text-transform');
    return how === 'uppercase' ? s.toUpperCase() : how === 'lowercase' ? s.toLowerCase() : s;
  };
  for (const e of text.elements) {
    if (!e.kids.length || e.value('display') === 'none') continue;
    const f = fontOf(e);
    y += em(e.value('margin-top'), f.size);
    const room = W - side('left') - side('right') - em(e.value('margin-right'), f.size);
    const middle = side('left') + room / 2;
    if (e.classes.has('rig-rate')) {
      const gap = 6;
      const all = e.elements.map((k) => {
        if (k.tag === 'svg') return { k, f, w: num(k.attrs.get('width')), h: num(k.attrs.get('height')), own: 0 };
        const g = fontOf(k);
        const w = width(g, cased(k, k.textContent));
        return { k, f: g, w: w + em(k.value('margin-right'), g.size), h: g.line, own: w };
      });
      const h = Math.max(num(e.value('min-height')), ...all.map((a) => a.h));
      let x = middle - (all.reduce((s, a) => s + a.w, 0) + gap * (all.length - 1)) / 2;
      for (const a of all) {
        const top = y + (h - a.h) / 2;
        if (a.k.tag === 'svg') out += `<g transform="translate(${f3(x)},${f3(top)})">${inside(a.k, t, () => {})}</g>`;
        else words(a.k, a.f, cased(a.k, a.k.textContent), x, baseline(a.f, top, a.h));
        x += a.w + gap;
      }
      y += h;
      continue;
    }
    // (Its unit, small after it, is the only element within a line.)
    const unit = e.elements[0];
    const own = cased(e, e.kids.filter((k) => typeof k === 'string').join(''));
    const lines = e.classes.has('rig-more') ? [fit(f, own, room)] : e.classes.has('rig-title') ? wrap(f, own, room, e.value('text-wrap') === 'balance', true) : [own];
    const all = num(e.value('-webkit-line-clamp')) || Infinity;
    const most = lines.length > all ? [...lines.slice(0, all - 1), fit(f, `${lines[all - 1]!} ${lines[all]!}`, room)] : lines;
    for (const line of most) {
      const u = unit && fontOf(unit);
      const [w, more] = [width(f, line), u ? num(unit.value('margin-left')) + width(u, unit.textContent) : 0];
      const [x, base] = [middle - (w + more) / 2, baseline(f, y, f.line)];
      words(e, f, line, x, base);
      if (u) words(unit, u, unit.textContent, x + w + num(unit.value('margin-left')), base);
      y += f.line;
    }
  }
  y += side('bottom');
  return { svg: `<svg ${NS} width="${W}" height="${f3(y)}">${out}</svg>`, h: y };
}
export function heightOf(sign: El): number {
  const text = sign.querySelector('.rig-text');
  return text ? Math.ceil(layout(text, 0).h) : 0;
}

// ------------------------------------------------------------------ the picture

type Ctx = ReturnType<GlCanvas['getContext']>;

/** The longest a rope is, px. */
const ROPE = 240;

export class Painter {
  private root!: El;
  private t = 0;
  /** Something of the last picture is not made yet. */
  waits = false;

  /** `e` and all in it, on `x` by way of `m`. */
  paint(root: El, x: Ctx, m: Matrix, t: number): void {
    [this.root, this.t, this.waits] = [root, t, false];
    this.element(root, x, m, 1, []);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
  }

  private show(l: Leaf, x: Ctx, m: Matrix, alpha: number): void {
    if (l.canvas) {
      x.setTransform(...(m as [number, number, number, number, number, number]));
      x.globalAlpha = alpha;
      x.drawImage(l.canvas, l.x, l.y, l.canvas.width / l.k, l.canvas.height / l.k);
    } else if (l.pending) this.waits = true;
  }

  private element(e: El, x: Ctx, up: Matrix, alpha: number, shades: readonly string[]): void {
    if (e.value('display') === 'none' || e.classes.has('rig-defs')) return;
    const { t } = this;
    alpha *= Math.max(0, Math.min(1, (e.now('opacity', t) as number | null) ?? 1));
    if (alpha < 0.004) return;
    const svg = e.tag === 'svg';
    const inset = e.value('inset') !== undefined;
    const size = (name: 'width' | 'height'): number => (inset ? num(e.parentNode?.value(name)) : num(e.value(name) ?? (svg ? e.attrs.get(name) : undefined)));
    const [w, h] = [size('width'), size('height')];
    const [left, top] = [num(e.value('left')) + num(e.value('margin-left')), num(e.value('top')) + num(e.value('margin-top'))];
    let m = left || top ? mul(up, [1, 0, 0, 1, left, top]) : up;
    const turn = e.now('transform', t) as Parameters<typeof matrix>[0] | null;
    if (turn?.length) m = mul(m, turned(matrix(turn), origin(e, w, h, '50% 50%')));
    const filter = e.value('filter');
    if (filter) shades = [...shades, filter];
    const k = Math.max(0.25, Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));

    if (e.classes.has('rig-lines')) return this.ropes(e, x, m, alpha, k);
    if (svg) return this.svg(e, x, m, alpha, shades, w, h, k);
    if (e.classes.has('rig-text')) {
      const l = leafOf(e);
      let rev = `${e.rev}`;
      for (const b of e.below()) rev += `,${b.rev}`;
      ask(l, rev, k, () => layout(e, t).svg);
      return this.show(l, x, m, alpha);
    }
    if (w && h && (e.value('background') || e.value('border') || e.value('border-left'))) {
      const l = leafOf(e);
      ask(l, `${w},${h},${e.value('background')},${e.value('clip-path')}`, k, () => box(e, w, h));
      this.show(l, x, m, alpha);
    }
    if (!e.kids.length && !e.before) return;
    const cut = /^path\(["'](.*)["']\)$/.exec(e.value('clip-path') ?? '')?.[1];
    if (cut || e.value('overflow') === 'hidden') return this.cut(e, x, m, alpha, shades, w, h, k, cut);
    this.below(e, x, m, alpha, shades);
  }
  private below(e: El, x: Ctx, m: Matrix, alpha: number, shades: readonly string[]): void {
    if (e.before) this.element(e.before, x, m, alpha, shades);
    for (const c of e.kids) if (typeof c !== 'string') this.element(c, x, m, alpha, shades);
  }

  private svg(e: El, x: Ctx, m: Matrix, alpha: number, shades: readonly string[], w: number, h: number, k: number): void {
    const l = leafOf(e);
    if (l.moves || !l.of || l.of !== `${e.rev}`) {
      if (!l.pending) {
        let moves = false;
        const { t, root } = this;
        const v = (e.attrs.get('viewBox') ?? `0 0 ${w} ${h}`).split(/[\s,]+/).map(Number);
        const said = SAID.flatMap((name) => (e.value(name) === undefined ? [] : [` ${name}="${esc(e.value(name)!)}"`])).join('');
        const body = inside(e, t, () => (moves = true));
        // (What moves by itself is made again when it is no longer the same.)
        l.of = '';
        ask(l, `${e.rev}`, k, () => `<svg ${NS} width="${f3(w)}" height="${f3(h)}" viewBox="${v.join(' ')}"${said}>${shared(root, body)}${shaded(shades, body, v)}</svg>`);
        l.moves = moves;
      }
    } else if (k > l.asked * 1.25 || k < l.asked * 0.4) l.of = '';
    this.show(l, x, m, alpha);
  }

  /** Ropes move all the time, but each is a straight line: a piece of one that is painted once. */
  private ropes(e: El, x: Ctx, m: Matrix, alpha: number, k: number): void {
    for (const cord of e.elements) {
      const l = leafOf(cord);
      ask(l, [cord, ...cord.elements].map((c) => c.rev).join(), k, () => `<svg ${NS} width="12" height="${ROPE + 12}">${markup(cord, this.t, () => {}).replace(/ d="[^"]*"/, '').replace('<path', `<path d="M6,6V${6 + ROPE}"`)}</svg>`);
      if (!l.canvas) {
        this.waits = true;
        continue;
      }
      const d = cord.querySelector('path')?.attrs.get('d') ?? '';
      for (const p of d.matchAll(/M([^,]+),([^L]+)L([^,]+),([^M]+)/g)) {
        const [x1, y1, x2, y2] = p.slice(1).map(Number) as [number, number, number, number];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (!len) continue;
        const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
        const h = Math.min(l.canvas.height, (6 + len - l.y) * l.k);
        x.setTransform(...(mul(m, [uy, -ux, ux, uy, x1, y1]) as [number, number, number, number, number, number]));
        x.globalAlpha = alpha;
        x.drawImage(l.canvas, 0, 0, l.canvas.width, h, l.x - 6, l.y - 6, l.canvas.width / l.k, h / l.k);
      }
    }
  }

  /** What is in `e` on a canvas of its own, which ends where `e` does. */
  private cut(e: El, x: Ctx, m: Matrix, alpha: number, shades: readonly string[], w: number, h: number, k: number, path?: string): void {
    const l = leafOf(e);
    const [W, H] = [Math.ceil(w * k), Math.ceil(h * k)];
    if (!W || !H) return;
    if (l.group?.width !== W || l.group.height !== H) l.group = new GlCanvas(W, H);
    const g = l.group.getContext();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    this.below(e, g, mul([W / w, 0, 0, H / h, 0, 0], ONE), 1, shades);
    if (path && !l.group.empty) {
      const mask = (l.mask ??= new Leaf());
      ask(mask, path, k, () => `<svg ${NS} width="${w}" height="${h}"><path d="${path}" fill="#fff"/></svg>`);
      if (!mask.canvas) return void (this.waits = true);
      g.globalCompositeOperation = 'destination-in';
      this.show(mask, g, [W / w, 0, 0, H / h, 0, 0], 1);
      g.globalCompositeOperation = 'source-over';
    }
    if (l.group.empty) return;
    x.setTransform(...(m as [number, number, number, number, number, number]));
    x.globalAlpha = alpha;
    x.drawImage(l.group, 0, 0, w, h);
  }
}
/** Where the flight has a balloon: its corner, its scale and how clear it is. */
export function placeOf(e: El): { x: number; y: number; scale: number; alpha: number } {
  const [move, size] = steps(e.style.transform);
  return { x: move?.[1] ?? 0, y: move?.[2] ?? 0, scale: size?.[1] ?? 1, alpha: Number(e.style.opacity || 0) };
}
