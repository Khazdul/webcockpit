// The weather's page path, main thread side (ADR 0194; made in Gecko only,
// index.ts: elsewhere the placeholders are shown always). The cockpit holds
// two pairs of weather canvases: the page's own (2d contexts, drawn here)
// and the placeholders transferred to the worker. While the sky is quiet or
// drifts slowly (night, clouds: ADR 0195) the worker posts each frame as
// bitmaps (`frame`, in the order drawn) and they are drawn here
// in the message handler, with no rAF of their own (as the map's frames,
// ADR 0190); while it is busy the worker draws on the placeholders and
// says so once (`placeholders`). The pair not in use is `hidden`
// (display: none), which costs the text nothing (stage 95, M24).
//
// A switch shows no blank frame: the worker draws the first frame on the
// new pair before the visibility swaps, and the swap is one task (the
// placeholders' first frame is committed with the worker's frame; the
// page pair's first frame is drawn in the same task as the swap).

import type { WorkerToMain } from './protocol';

export interface CanvasPair {
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
}

/** The pair the page shows. */
export type ShownPath = 'page' | 'placeholder';

export class PageFrames {
  /** Frames drawn. */
  shown = 0;
  path: ShownPath = 'page';
  private disposed = false;
  private warned = false;
  private readonly ctx: {
    back: CanvasRenderingContext2D | null;
    front: CanvasRenderingContext2D | null;
  };

  /**
   * `onLost`: a page canvas got its 2d context back (`contextrestored`)
   * and its picture is gone; the owner asks the worker for a whole frame.
   */
  constructor(
    private readonly page: CanvasPair,
    private readonly ph: CanvasPair,
    onLost: () => void,
  ) {
    this.ctx = {
      back: page.back.getContext('2d'),
      front: page.front.getContext('2d'),
    };
    ph.back.hidden = ph.front.hidden = true;
    page.back.hidden = page.front.hidden = false;
    for (const el of [page.back, page.front]) el.addEventListener('contextrestored', () => !this.disposed && onLost());
  }

  /** True when the page's canvases have 2d contexts (else the page path is off). */
  get usable(): boolean {
    return !!this.ctx.back && !!this.ctx.front;
  }

  /** Handles the page path's messages; false for any other. Bitmaps are closed whatever happens. */
  handle(m: WorkerToMain): boolean {
    if (m.t === 'placeholders') {
      if (!this.disposed) this.show('placeholder');
      return true;
    }
    if (m.t !== 'frame') return false;
    try {
      if (this.disposed) return true;
      this.draw(this.page.back, this.ctx.back, m.back);
      if (m.front) this.draw(this.page.front, this.ctx.front, m.front);
      else if (m.clearFront) this.ctx.front?.clearRect(0, 0, this.page.front.width, this.page.front.height);
      if (m.show) this.show('page');
      this.shown++;
    } catch (e) {
      if (!this.warned) {
        this.warned = true;
        console.warn('weather: a frame could not be shown:', e);
      }
    } finally {
      m.back.close();
      m.front?.close();
    }
    return true;
  }

  /** No more frames are drawn (they are still closed). */
  dispose(): void {
    this.disposed = true;
  }

  /** The canvas takes the frame's size when it differs (which clears it), else it is cleared; then the frame. */
  private draw(el: HTMLCanvasElement, ctx: CanvasRenderingContext2D | null, b: ImageBitmap): void {
    if (!ctx) return;
    if (el.width !== b.width || el.height !== b.height) {
      el.width = b.width;
      el.height = b.height;
    } else ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(b, 0, 0);
  }

  /** Shows one pair and hides the other, in one task. */
  private show(path: ShownPath): void {
    if (this.path === path) return;
    const page = path === 'page';
    this.page.back.hidden = this.page.front.hidden = !page;
    this.ph.back.hidden = this.ph.front.hidden = page;
    this.path = path;
  }
}
