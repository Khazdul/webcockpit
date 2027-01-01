// The large map on a phone and a tablet (stage 109 session 8, ADR 0221): a
// page over the game with the whole flat map.
//
// The map in it is the cockpit's one map pane, the lens's: `MapPane.setLarge`
// gives it this page's place and all that a computer's map has (one finger
// moves it, two zoom, a tap opens the room's box, here a sheet from below;
// the search, the way, notes, pins, the plates of the group). Nothing is
// re-parented or loaded anew, and the cockpit's layout and MUME's window
// size do not hear of it. Under it the lens is as it was, and gets the pane
// back when the page closes.
//
// The page itself: the band of the phone's own pages with Back and the name,
// and the slot under it that the pane lies in. It has no stacking of its
// own: its ground is under the pane and the room's box, which lives in it,
// over it.
//
// Back (the key in the band, the phone's button or gesture, Esc) closes: the
// key the page, the others one thing at a time (back-steps.ts). Its text
// fields are typed in with the pages' keyboard (ADR 0139): the page says so
// with `data-okb-page` and ends above it.
//
// Cost: nothing runs while it is closed. Open: a ResizeObserver on the slot,
// and the fight's line as the game's state changes.

import type { MapLarge, MapPane } from '../panes/map';
import { BackSteps } from './back-steps';
import type { FightCard } from './fight-model';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON_BACK = 'M15 5l-7 7 7 7';
/** Its zoom as it opens: a room is 35 px, a dozen across a phone. */
export const LARGE_ZOOM = 0.8;
/** On a lower page than this the band gives its height to the map while the keyboard is up, and the room's box has only its name and the field, px. */
const LOW_PX = 300;

export interface MapPageDeps {
  /** The cockpit's element. */
  parent: HTMLElement;
  map: Pick<MapPane, 'el' | 'setLarge' | 'inner' | 'innerBack'>;
}

export class MapPage {
  private readonly el: HTMLDivElement;
  private readonly slot: HTMLDivElement;
  private readonly foe: HTMLSpanElement;
  private readonly watch: ResizeObserver | null;
  private readonly steps: BackSteps | null;
  private on = false;
  private at = '';

  constructor(private readonly deps: MapPageDeps) {
    const doc = deps.parent.ownerDocument;
    const win = doc.defaultView;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] => {
      const e = doc.createElement(tag);
      e.className = cls;
      return e;
    };
    this.el = make('div', 'wc-ph-map');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Map');
    this.el.setAttribute('data-okb-page', '');
    const ground = make('div', 'wc-ph-map-ground');
    const band = make('div', 'wc-ph-band wc-ph-map-band');
    const back = make('button', 'wc-ph-back');
    back.type = 'button';
    back.tabIndex = -1;
    back.setAttribute('aria-label', 'Back to the game');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'wc-ph-ico');
    svg.setAttribute('aria-hidden', 'true');
    const p = doc.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', ICON_BACK);
    svg.append(p);
    back.append(svg);
    // (The press keeps the focus where it is: what is written there is kept as the page closes.)
    back.addEventListener('mousedown', (e) => e.preventDefault());
    back.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    const title = make('span', 'wc-ph-map-title');
    title.textContent = 'Map';
    this.foe = make('span', 'wc-ph-map-foe');
    band.append(back, title, this.foe);
    this.slot = make('div', 'wc-ph-map-slot');
    ground.append(band, this.slot);
    this.el.append(ground);
    const RO = win?.ResizeObserver;
    this.watch = RO ? new RO(() => this.fit()) : null;
    this.steps = win ? new BackSteps(win, (to) => (to === 0 ? this.close() : deps.map.innerBack(to - 1))) : null;
  }

  get open(): boolean {
    return this.on;
  }

  show(): void {
    if (this.on) return;
    this.on = true;
    this.at = '';
    const { parent, map } = this.deps;
    parent.append(this.el);
    map.el.setAttribute('data-map-page', '');
    map.el.setAttribute('data-okb-page', '');
    parent.ownerDocument.defaultView?.addEventListener('keydown', this.onKey, true);
    this.fit();
    this.watch?.observe(this.slot);
    this.count();
  }

  /** The lens has the map again. A note that was being written is kept. */
  close(): void {
    if (!this.on) return;
    this.on = false;
    const { parent, map } = this.deps;
    this.watch?.disconnect();
    parent.ownerDocument.defaultView?.removeEventListener('keydown', this.onKey, true);
    map.setLarge(null);
    map.el.removeAttribute('data-map-page');
    map.el.removeAttribute('data-okb-page');
    this.el.remove();
    this.steps?.set(0);
  }

  dispose(): void {
    this.close();
    this.steps?.dispose();
  }

  /** The fight that is on, in the band; null: none. */
  setFight(c: FightCard | null): void {
    const text = c ? `${c.right.name}${c.left.pct === null ? '' : ` · ${c.left.name} ${c.left.pct}%`}` : '';
    if (this.foe.textContent !== text) this.foe.textContent = text;
  }

  private count(): void {
    this.steps?.set(this.on ? 1 + this.deps.map.inner : 0);
  }

  /** The pane gets the slot's place: as the page opens, the phone is turned, the keyboard comes and goes. */
  private fit(): void {
    if (!this.on) return;
    const { parent, map } = this.deps;
    const low = parent.ownerDocument.documentElement.classList.contains('wc-okb-pg') && this.el.firstElementChild!.clientHeight < LOW_PX;
    this.el.toggleAttribute('data-low', low);
    const [s, o] = [this.slot.getBoundingClientRect(), parent.getBoundingClientRect()];
    const [x, y] = [Math.round(s.left - o.left), Math.round(s.top - o.top)];
    const rect = { x, y, w: Math.round(s.right - o.left) - x, h: Math.round(s.bottom - o.top) - y };
    const at = JSON.stringify(rect);
    if (at === this.at) return;
    this.at = at;
    const large: MapLarge = { rect, host: this.el, zoom: LARGE_ZOOM, changed: () => this.count() };
    map.setLarge(large);
  }

  /**
   * A keyboard of its own on the phone: the game's line is not seen, so what
   * is typed does not go there. Esc closes the page when nothing is open in
   * it; the keys that are no letters (a macro's) are the game's as ever.
   */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target as Element | null;
    if (typeof t?.closest === 'function' && t.closest('.wc-rbox-field, .wc-ms-input')) return;
    if (e.key === 'Escape') {
      if (this.deps.map.inner > 0) return;
      this.close();
    } else if (!(e.key.length === 1 && !e.code.startsWith('Numpad')) && e.key !== 'Enter' && e.key !== 'Backspace' && e.key !== 'Tab') return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
}
