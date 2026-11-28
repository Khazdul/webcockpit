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
//   holds one copy); own images their `data:` URL.
// - `clusterEl`: several tokens in one box (Comm's Group entry), placed by
//   `clusterLayout` (the map's fan); the whole one on top.
// - The HP arc is the Group pane's own (group.ts).

import './token.css';
import type { Look } from '../looks/resolve';
import { tokenUrl } from '../looks/library';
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
  // The type icon (an NPC no picture matches).
  disc.classList.add('is-icon');
  if (!icon) return;
  disc.style.color = icon.color;
  disc.append(iconSvg(doc, icon.icon, 'wc-gp-i'));
}

/** A new disc with `face` painted (its ring from `--c` on it). */
export function faceDisc(doc: Document, face: TokenFace, icon: TokenIcon | null, cls = ''): HTMLElement {
  const disc = el(doc, 'span', '');
  paintToken(doc, disc, face.look, face.alt, icon, face.src ?? null, cls);
  disc.style.setProperty('--c', face.ring);
  return disc;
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
export function clusterEl(doc: Document, lead: TokenFace, small: readonly TokenFace[], more: number): HTMLElement {
  const box = el(doc, 'span', 'wc-tkc');
  const l = clusterLayout(1 + small.length + more);
  box.dataset.n = String(1 + small.length + more);
  if (l.more) {
    const m = el(doc, 'span', 'wc-tkc-more', `+${l.moreN}`);
    place(m, l.more, 1);
    box.append(m);
  }
  for (let i = small.length - 1; i >= 0; i--) {
    const d = faceDisc(doc, small[i]!, null, 'is-small');
    place(d, l.small[i]!, 1.5);
    box.append(d);
  }
  const d = faceDisc(doc, lead, null, 'is-lead');
  if (small.length > 0 || more > 0) place(d, l.lead, 2);
  box.append(d);
  return box;
}

/** A face's key: what its disc shows (signatures). */
export const faceKey = (f: TokenFace): string => `${lookKey(f.look)}/${lookKey(f.alt)}/${f.ring}${f.src ? `/${f.src.length}:${f.src.slice(-16)}` : ''}`;
