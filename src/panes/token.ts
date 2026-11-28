// A look drawn as a round token in the DOM, shared by the Group pane (stage
// 80 §8) and the Comm pane (stage 81 part C, ADR 0174), so the two cannot
// drift. What to draw is token-model.ts (pure) and src/looks/resolve.ts.
//
// - `paintToken` puts a look into a disc (`.wc-tkd`, token.css): a library
//   picture, an engraved drawing, an own image or the type icon, on the
//   disc's backing, with the R3 ring from the parent's `--c`. A picture that
//   cannot load falls to `alt`, then to the type icon (ADR 0169: one row
//   down, silently).
// - The engraved drawings are baked once per page per (portrait, sex) at
//   the largest token's size (`TOKEN_MAX`) (src/panes/portraits; a bake runs SVG
//   filters, so never per row, per message or per update) and kept as a
//   URL: a disc painted after the bake gets it at once, with no promise.
//   Library pictures are an <img> on the library's URL (the browser's cache
//   holds one copy); own images their `data:` URL; another player's shared
//   own image (stage 81 part E, `pub`) its public copy's URL, cut as an own
//   image is (`is-own`).
// - `clusterEl`: several tokens in one box (Comm's Group entry), placed by
//   `clusterLayout` (the map's fan); the whole one on top.
// - The HP arc is the Group pane's own (group.ts).

import './token.css';
import type { Look } from '../looks/resolve';
import { tokenUrl } from '../looks/library';
import { lookImageUrl } from '../../shared/cloud/api';
import { el } from './dom';
import { type IconName, iconSvg } from './icons';
import { bucketPx, portraitArt } from './portraits';
import { TOKEN_MAX } from './group-model';
import { type Spot, clusterLayout, lookKey } from './token-model';

/** The baked drawings by (portrait, sex, px), and the ones done. */
const tokenArt = new Map<string, Promise<string | null>>();
const tokenArtDone = new Map<string, string | null>();

function artKey(doc: Document, l: Extract<Look, { kind: 'drawn' }>): { key: string; px: number } {
  const px = bucketPx(Math.ceil(TOKEN_MAX * (doc.defaultView?.devicePixelRatio || 1)));
  return { key: `${l.portrait}|${l.portrait === 'neutral' ? '-' : l.sex}|${px}`, px };
}

/** The baked drawing for `l` (once per page). */
export function drawnSrc(doc: Document, l: Extract<Look, { kind: 'drawn' }>): Promise<string | null> {
  const { key, px } = artKey(doc, l);
  let p = tokenArt.get(key);
  if (!p) {
    p = portraitArt(doc, l.portrait, l.sex, 'medium', px).catch(() => null);
    tokenArt.set(key, p);
    void p.then((src) => tokenArtDone.set(key, src));
  }
  return p;
}

/** The baked drawing if it is done (a string, or null: it failed), else undefined. */
function drawnNow(doc: Document, l: Extract<Look, { kind: 'drawn' }>): string | null | undefined {
  return tokenArtDone.get(artKey(doc, l).key);
}

/** The type icon a disc shows (an NPC no picture matches). */
export interface TokenIcon {
  icon: IconName;
  color: string;
}

/** What a token draws: the look, where a failed picture falls to, the ring's colour, an own image's URL. */
export interface TokenFace {
  look: Look;
  alt: Look;
  ring: string;
  src?: string | null;
}

function picture(doc: Document, src: string, onFail: (() => void) | null): HTMLImageElement {
  const img = el(doc, 'img', '');
  img.alt = '';
  img.draggable = false;
  if (onFail) img.addEventListener('error', onFail, { once: true });
  img.src = src;
  return img;
}

/**
 * Paints `look` into `disc` (`.wc-tkd`, plus `cls`); a picture that cannot
 * load falls to `alt`, then to the type icon (`icon`; null: the bare disc).
 */
export function paintToken(doc: Document, disc: HTMLElement, look: Look, alt: Look | null, icon: TokenIcon | null, ownSrc: string | null = null, cls = ''): void {
  disc.replaceChildren();
  disc.className = cls ? `wc-tkd ${cls}` : 'wc-tkd';
  disc.style.removeProperty('color');
  const key = lookKey(look);
  disc.dataset.look = key;
  const fail = (): void => {
    if (disc.dataset.look !== key) return;
    paintToken(doc, disc, alt && lookKey(alt) !== key ? alt : { kind: 'icon', from: 'icon' }, null, icon, null, cls);
  };
  if (look.kind === 'lib') {
    disc.classList.add('is-lib');
    disc.append(picture(doc, tokenUrl(look.id, 't'), fail));
    return;
  }
  if (look.kind === 'drawn') {
    disc.classList.add('is-por');
    const now = drawnNow(doc, look);
    if (now !== undefined) {
      if (now) disc.append(picture(doc, now, null));
      else fail();
      return;
    }
    void drawnSrc(doc, look).then((src) => {
      if (disc.dataset.look !== key) return;
      if (!src) return fail();
      disc.append(picture(doc, src, null));
    });
    return;
  }
  if (look.kind === 'own') {
    // An own image (stage 80 part D): its `data:` URL, the whole square cut round.
    if (!ownSrc) return fail();
    disc.classList.add('is-own');
    disc.append(picture(doc, ownSrc, fail));
    return;
  }
  if (look.kind === 'pub') {
    // Another player's own image (stage 81 part E): its public copy, cut as an own image.
    disc.classList.add('is-own');
    disc.append(picture(doc, lookImageUrl(encodeURIComponent(look.id)), fail));
    return;
  }
  // The type icon (an NPC no picture matches).
  disc.classList.add('is-icon');
  if (!icon) return;
  disc.style.color = icon.color;
  disc.append(iconSvg(doc, icon.icon, 'wc-gp-i'));
}

/** How a disc gets its picture: `paintToken` (an <img>, Group) or a `TokenSheet` (a shared background, Comm). */
export type DiscPainter = (disc: HTMLElement, face: TokenFace, cls: string) => void;

/** A new disc with `face` painted (its ring from `--c` on it). */
export function faceDisc(doc: Document, face: TokenFace, paint: DiscPainter, cls = ''): HTMLElement {
  const disc = el(doc, 'span', '');
  paint(disc, face, cls);
  disc.style.setProperty('--c', face.ring);
  return disc;
}

// ------------------------------------------------------------------ the sheet

/** The backing and the picture's crop of each kind (token.css's `.wc-tkd.is-*` with their `img` scale, as a background). */
const SHEET_KIND = {
  lib: { pos: '50% 8%', size: '112%', back: 'radial-gradient(circle at 50% 38%, #6f685b, #2a2620 78%)' },
  drawn: { pos: '50% 12%', size: '120%', back: 'radial-gradient(circle at 50% 40%, #3a2222, #120c0c 72%)' },
  own: { pos: '50% 50%', size: 'cover', back: 'radial-gradient(circle at 50% 40%, #3a2222, #120c0c 72%)' },
} as const;

type Pic = { cls: string; state: 'ok' | 'wait' | 'fail' };

/** A URL as a CSS string's content (quotes, backslashes and line breaks escaped). */
const cssUrl = (url: string): string => url.replace(/["\\\n]/g, (c) => (c === '\n' ? '\\a ' : `\\${c}`));

/**
 * Pictures as shared CSS backgrounds (Comm, ADR 0174): one rule per picture
 * (`.wc-tkp-N`) in one <style>, so a disc is a single element whose class
 * names its picture; a hundred discs of one look share one image and cost
 * no <img> each (measured: 200 <img> cost Firefox about 5 ms to build and
 * lay out, 200 classed spans nothing over plain ones). A library picture
 * is probed once by an `Image` (a failure falls to `alt`); a drawing is
 * baked off the render path (after a `setTimeout`) and its disc shows the
 * bare backing until then; `subscribe` hears when a picture is ready or
 * failed, so the caller paints again. The crop is the <img>'s
 * `transform: scale(s)` about its origin as `background-size: s` at
 * `background-position` = that origin.
 */
export class TokenSheet {
  private readonly pics = new Map<string, Pic>();
  private readonly listeners = new Set<() => void>();
  private style: HTMLStyleElement | null = null;
  private next = 0;

  constructor(private readonly doc: Document) {}

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed(): void {
    for (const fn of [...this.listeners]) fn();
  }

  private rule(kind: keyof typeof SHEET_KIND, url: string): string {
    const k = SHEET_KIND[kind];
    const cls = `wc-tkp-${++this.next}`;
    if (!this.style) {
      this.style = this.doc.createElement('style');
      this.style.dataset.wc = 'token-sheet';
      this.doc.head.append(this.style);
    }
    this.style.append(this.doc.createTextNode(`.wc-tkd.${cls}[class]{background:url("${cssUrl(url)}") ${k.pos}/${k.size} no-repeat,${k.back}}\n`));
    return cls;
  }

  /** The picture of `look`, made on first ask (null: it has none, the type icon). */
  private pic(look: Look, ownSrc: string | null): Pic | null {
    if (look.kind === 'icon') return null;
    if (look.kind === 'own') {
      if (!ownSrc) return { cls: '', state: 'fail' };
      const key = `own:${look.id}:${ownSrc.length}:${ownSrc.slice(-16)}`;
      let p = this.pics.get(key);
      if (!p) {
        p = { cls: this.rule('own', ownSrc), state: 'ok' };
        this.pics.set(key, p);
      }
      return p;
    }
    if (look.kind === 'lib' || look.kind === 'pub') {
      const key = lookKey(look);
      let p = this.pics.get(key);
      if (!p) {
        const url = look.kind === 'lib' ? tokenUrl(look.id, 't') : lookImageUrl(encodeURIComponent(look.id));
        const pic: Pic = { cls: this.rule(look.kind === 'lib' ? 'lib' : 'own', url), state: 'ok' };
        p = pic;
        this.pics.set(key, pic);
        const Img = this.doc.defaultView?.Image;
        if (Img) {
          const probe = new Img();
          probe.addEventListener(
            'error',
            () => {
              pic.state = 'fail';
              this.changed();
            },
            { once: true },
          );
          probe.src = url;
        }
      }
      return p;
    }
    const { key } = artKey(this.doc, look);
    let p = this.pics.get(key);
    if (!p) {
      const pic: Pic = { cls: '', state: 'wait' };
      p = pic;
      this.pics.set(key, pic);
      const take = (src: string | null): void => {
        if (src) {
          pic.cls = this.rule('drawn', src);
          pic.state = 'ok';
        } else pic.state = 'fail';
      };
      const done = drawnNow(this.doc, look);
      if (done !== undefined) take(done);
      else {
        // Baked off the render path: the disc shows its backing until then.
        const win = this.doc.defaultView;
        const later = win ? win.setTimeout.bind(win) : setTimeout;
        later(() => {
          void drawnSrc(this.doc, look).then((src) => {
            take(src);
            this.changed();
          });
        }, 0);
      }
    }
    return p;
  }

  /**
   * Paints `face` on `disc` (`.wc-tkd`, the kind, the picture's class and
   * `cls`); a failed picture falls to `alt`, then the bare disc. Writes only
   * a change.
   */
  readonly paint: DiscPainter = (disc, face, cls) => {
    let look = face.look;
    let p = this.pic(look, face.src ?? null);
    if (p?.state === 'fail' && lookKey(face.alt) !== lookKey(look)) {
      look = face.alt;
      p = this.pic(look, null);
    }
    const kind = p === null ? 'is-icon' : `is-${look.kind === 'drawn' ? 'por' : look.kind === 'pub' ? 'own' : look.kind}`;
    const name = `wc-tkd ${kind}${p?.state === 'ok' ? ` ${p.cls}` : ''}${cls ? ` ${cls}` : ''}`;
    if (disc.className !== name) disc.className = name;
    const k = lookKey(face.look);
    if (disc.dataset.look !== k) disc.dataset.look = k;
  };

  /** What `paint` would draw for `face` now (a key: a picture that becomes ready or fails changes it). */
  state(face: TokenFace): string {
    const p = this.pic(face.look, face.src ?? null);
    if (p?.state !== 'fail') return p ? `${p.state}${p.cls}` : 'icon';
    const a = this.pic(face.alt, null);
    return a ? `alt:${a.state}${a.cls}` : 'alt:icon';
  }
}

const sheets = new WeakMap<Document, TokenSheet>();

/** The document's token sheet (one per document). */
export function tokenSheet(doc: Document): TokenSheet {
  let s = sheets.get(doc);
  if (!s) {
    s = new TokenSheet(doc);
    sheets.set(doc, s);
  }
  return s;
}

/** A disc at `s` in its box (percentages of the box, less `edge` px of ring and outline each side). */
function place(e: HTMLElement, s: Spot, edge: number): void {
  const st = e.style;
  st.left = `calc(${((s.x - s.d / 2) * 100).toFixed(2)}% + ${edge}px)`;
  st.top = `calc(${((s.y - s.d / 2) * 100).toFixed(2)}% + ${edge}px)`;
  st.width = st.height = `calc(${(s.d * 100).toFixed(2)}% - ${2 * edge}px)`;
}

/**
 * Several tokens in one box (`.wc-tkc`, filling its parent): `lead` whole,
 * `small` along the lower edge, `+more` after them; back to front the `+n`
 * disc, the small ones last to first, the whole one on top (the map's order).
 */
export function clusterEl(doc: Document, lead: TokenFace, small: readonly TokenFace[], more: number, paint: DiscPainter): HTMLElement {
  const box = el(doc, 'span', 'wc-tkc');
  const l = clusterLayout(1 + small.length + more);
  box.dataset.n = String(1 + small.length + more);
  if (l.more) {
    const m = el(doc, 'span', 'wc-tkc-more', `+${l.moreN}`);
    place(m, l.more, 1);
    box.append(m);
  }
  for (let i = small.length - 1; i >= 0; i--) {
    const d = faceDisc(doc, small[i]!, paint, 'is-small');
    place(d, l.small[i]!, 1.5);
    box.append(d);
  }
  const d = faceDisc(doc, lead, paint, 'is-lead');
  if (small.length > 0 || more > 0) place(d, l.lead, 2);
  box.append(d);
  return box;
}

/** A face's key: what its disc shows (signatures). */
export const faceKey = (f: TokenFace): string => `${lookKey(f.look)}/${lookKey(f.alt)}/${f.ring}${f.src ? `/${f.src.length}:${f.src.slice(-16)}` : ''}`;
