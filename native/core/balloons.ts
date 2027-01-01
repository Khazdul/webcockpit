// The web client's balloons (src/weather/balloons), unchanged, in the
// weather's thread: a small page (page.ts) stands in for the browser's, and
// each balloon is drawn on a place of its own in one sheet, which the
// window lays under the text or over it.

import type { Balloons as WebBalloons } from '../../src/weather/balloons/balloons';
import { startBalloons } from '../../src/weather/balloons/balloons';
import type { Notice } from '../../src/weather/balloons/feed';
import type { PassengerId } from '../../src/weather/balloons/passenger';
import { K, type SkyMode } from '../../src/weather/balloons/rig';
import type { Geometry } from '../../src/weather/protocol';
import { GlCanvas } from './gl-canvas';
import { Doc, type El } from './page';
import { Painter, heightOf, placeOf } from './page-paint';

/** To send one up. */
export interface SendUp {
  t: 'balloon';
  notice: Notice;
  passenger: PassengerId;
  /** The sky behind it, for its glow. */
  sky: SkyMode;
  /** Device px a logical px. */
  dpr: number;
  /** The layout, where no weather has told it. */
  geom?: Geometry;
}

/** Room round the rig for what sticks out: a rocket, a pennon, a lantern; logical px. */
const ROOM = { x: 46, top: 34, bottom: 14 };
const [W, H] = [K.W + 2 * ROOM.x, K.MAXH + ROOM.top + ROOM.bottom];
/** Five fly at once, and one that fades (balloons.ts `MAX_BALLOONS`). */
const CELLS = 6;
/** Numbers a balloon in `places`: its part of the sheet, its place in the window, how clear, over the text. */
export const PLACE = 10;

interface Up {
  cell: number;
  /** Device px a logical px in the sheet. */
  k: number;
  /** At rest its picture stands; how many times it is halved, for one that is far away. */
  still: GlCanvas | null;
  halves: number;
}

export class Balloons {
  private readonly doc = new Doc(() => host.now(), heightOf);
  private readonly root = this.doc.createElement('div');
  private readonly web: WebBalloons;
  private readonly painter = new Painter();
  private readonly up = new Map<El, Up>();
  private sky: SkyMode = 'night';
  private dpr = 1;
  sheet: GlCanvas | null = null;
  places = new Float32Array(0);

  constructor(private readonly geometry: () => Geometry) {
    const { root } = this;
    this.doc.body.append(root);
    this.web = startBalloons({
      root: root as unknown as HTMLElement,
      geometry: () => this.geometry(),
      sky: () => this.sky,
      reducedMotion: () => false,
      compositor: false,
      frameRate: 'vsync',
    });
  }
  send(m: SendUp): void {
    [this.sky, this.dpr] = [m.sky, m.dpr];
    this.web.show(m.notice, { passenger: m.passenger });
  }
  /** Its pictures are being asked for (sky.ts). */
  flying = false;
  /** When all that was sent has its passenger and is up. */
  ready(fn: () => void): void {
    void this.web.idle().then(fn);
  }
  /** Px of the sheet, from the left, that hold something. */
  get used(): number {
    return Math.max(0, ...[...this.up.values()].map((u) => u.cell + 1)) * ((this.sheet?.width ?? 0) / CELLS);
  }
  /** Something is up, or on its way there. */
  get busy(): boolean {
    return this.doc.busy;
  }

  /** Draws the next picture; false: nothing is up. */
  step(): boolean {
    this.doc.frame();
    const t = host.now();
    const all = this.root.elements.flatMap((layer) => layer.elements).filter((e) => e.classes.has('wc-balloon'));
    for (const e of this.up.keys()) if (!all.includes(e)) this.up.delete(e);
    if (!all.length) {
      this.sheet = null;
      this.places = new Float32Array(0);
      return false;
    }
    const cw = Math.ceil(W * this.dpr), ch = Math.ceil(H * this.dpr);
    if (this.sheet?.width !== cw * CELLS || this.sheet.height !== ch) {
      this.sheet = new GlCanvas(cw * CELLS, ch);
      for (const u of this.up.values()) u.halves = -1;
    }
    const x = this.sheet.getContext();
    const places: number[] = [];
    for (const e of all) {
      const at = placeOf(e);
      let u = this.up.get(e);
      if (!u) {
        const used = [...this.up.values()].map((o) => o.cell);
        const cell = Array.from({ length: CELLS }, (_, i) => i).find((i) => !used.includes(i));
        if (cell === undefined) continue;
        this.up.set(e, (u = { cell, k: Math.min(1, at.scale) * this.dpr, still: null, halves: -1 }));
      }
      const [w, h] = [Math.min(cw, Math.ceil(W * u.k)), Math.min(ch, Math.ceil(H * u.k))];
      const left = u.cell * cw;
      const halves = Math.max(0, Math.min(3, Math.floor(Math.log2(u.k / (at.scale * this.dpr)) + 0.01)));
      const rests = !!e.firstElementChild?.classes.has('rig-far');
      const [sw, sh] = [w >> (rests ? halves : 0), h >> (rests ? halves : 0)];
      if (!rests || u.halves !== halves) {
        x.save();
        x.beginPath();
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.rect(left, 0, cw, ch);
        x.clip();
        x.clearRect(left, 0, cw, ch);
        if (rests) {
          u.still ??= this.portrait(e, w, h, u.k, t);
          x.drawImage(halved(u.still, halves), left, 0, sw, sh);
          // (A part of it that is not made yet: once more for the next picture.)
          if (this.painter.waits) u.still = null;
          else u.halves = halves;
        } else this.painter.paint(e.firstElementChild!, x, [u.k, 0, 0, u.k, left + ROOM.x * u.k, ROOM.top * u.k], t);
        x.restore();
      }
      // (The flight moves the rig's top middle, and shrinks it about that.)
      const [s, d] = [at.scale, this.dpr];
      const middle = at.x + K.W / 2;
      places.push(left, 0, sw, sh, (middle - (W / 2) * s) * d, (at.y - ROOM.top * s) * d, W * s * d, H * s * d, at.alpha, e.parentNode!.classes.has('wc-balloons-front') ? 1 : 0);
    }
    this.places = new Float32Array(places);
    return true;
  }
  private portrait(e: El, w: number, h: number, k: number, t: number): GlCanvas {
    const c = new GlCanvas(w, h);
    this.painter.paint(e.firstElementChild!, c.getContext(), [k, 0, 0, k, ROOM.x * k, ROOM.top * k], t);
    return c;
  }
  destroy(): void {
    this.web.destroy();
  }
}
/** `c` made half as large `n` times: one step at a time, so that no detail is skipped. */
function halved(c: GlCanvas, n: number): GlCanvas {
  for (; n > 0; n--) {
    const d = new GlCanvas(c.width >> 1, c.height >> 1);
    d.getContext().drawImage(c, 0, 0, d.width, d.height);
    c = d;
  }
  return c;
}
