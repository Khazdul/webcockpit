// One frame clock for a scene with parallel tracks (film 3 since owner round
// 6: every take frame-stepped). The scene's tracks (the game, the pointer,
// the sky) each wait in film time with `until` / `sleep`; the driver steps a
// frame only when every track is waiting, so whatever a track does between
// two waits (a key, a server send, a pointer move) lands in one frame, and
// the page's time never runs on while a track is busy.
//
//   const d = new Driver(clock);
//   await d.run([trackA, trackB]);        // each a () => Promise<void> using d.until / d.sleep
import type { Locator } from '@playwright/test';
import type { FrameClock } from './frame-clock.ts';

const FRAME_MS = 1000 / 60;

export class Driver {
  private readonly clock: FrameClock;
  private running = 0;
  private waiters: { at: number; res: () => void }[] = [];
  private wake: (() => void) | null = null;

  constructor(clock: FrameClock) {
    this.clock = clock;
  }

  now = (): number => this.clock.now();

  /** Film time `at` (epoch ms, the page's). */
  until = (at: number): Promise<void> => {
    if (this.clock.now() >= at - 0.01) return Promise.resolve();
    return new Promise<void>((res) => {
      this.waiters.push({ at, res });
      this.running--;
      this.poke();
    });
  };

  sleep = (ms: number): Promise<void> => this.until(this.clock.now() + ms);

  /** The next frame. */
  frame = (): Promise<void> => this.until(this.clock.now() + FRAME_MS);

  /** Frames until `fn` holds (or `maxMs` of film time); true when it did. */
  async waitFor(fn: () => Promise<boolean> | boolean, maxMs = 20_000): Promise<boolean> {
    const end = this.now() + maxMs;
    for (;;) {
      if (await fn()) return true;
      if (this.now() > end) return false;
      await this.frame();
    }
  }

  /** Frames until the locator is visible. */
  visible = (l: Locator, maxMs = 20_000): Promise<boolean> => this.waitFor(() => l.first().isVisible().catch(() => false), maxMs);

  private poke(): void {
    const w = this.wake;
    this.wake = null;
    w?.();
  }

  /** Runs the tracks to their end on the clock. */
  async run(tracks: (() => Promise<void>)[]): Promise<void> {
    let done = false;
    let failed: unknown = null;
    this.running = tracks.length;
    const all = Promise.all(
      tracks.map((t) =>
        t()
          .catch((e) => {
            failed ??= e;
          })
          .finally(() => {
            this.running--;
            this.poke();
          }),
      ),
    ).then(() => {
      done = true;
      this.poke();
    });
    const t0 = this.clock.now();
    let lastLog = t0;
    const dog = setInterval(() => {
      if (process.env.FILM3_DEBUG) console.log(`  driver: film ${((this.clock.now() - t0) / 1000).toFixed(1)} s, ${this.running} running, ${this.waiters.length} waiting`);
    }, 15_000);
    for (;;) {
      if (this.clock.now() - lastLog > 10_000) {
        lastLog = this.clock.now();
        console.log(`  … film ${((lastLog - t0) / 1000).toFixed(0)} s`);
      }
      if (failed) break;
      if (this.running > 0) {
        await new Promise<void>((r) => (this.wake = r));
        continue;
      }
      if (!this.waiters.length) {
        if (done) break;
        await new Promise<void>((r) => (this.wake = r));
        continue;
      }
      const next = Math.min(...this.waiters.map((w) => w.at));
      while (this.clock.now() < next - 0.01) await this.clock.frame();
      const now = this.clock.now();
      const due = this.waiters.filter((w) => w.at <= now + 0.01);
      this.waiters = this.waiters.filter((w) => w.at > now + 0.01);
      this.running += due.length;
      for (const w of due) w.res();
      // let the woken tracks start their work before the loop looks at `running`
      await new Promise((r) => setImmediate(r));
    }
    clearInterval(dog);
    // a failed track: the others are left waiting on the clock (they never resume)
    if (failed) throw failed;
    await all.catch(() => {});
  }
}

/**
 * A pointer whose moves onto an element first wait, in frames, until it is
 * there: Playwright's own wait (for a box) would wait in real time with the
 * clock standing still, and nothing would ever come.
 */
export function guardPointer<P extends { hoverAt(el: Locator, at: number, o?: never): Promise<void>; clickAt(el: Locator, at: number, o?: never): Promise<number> }>(p: P, d: Driver): P {
  const hover = p.hoverAt.bind(p);
  const click = p.clickAt.bind(p);
  p.hoverAt = (async (el: Locator, at: number, o?: never) => {
    if (!(await d.visible(el, 10_000))) console.warn(`  not there: ${el.toString()}`);
    return hover(el, at, o);
  }) as P['hoverAt'];
  p.clickAt = (async (el: Locator, at: number, o?: never) => {
    if (!(await d.visible(el, 10_000))) console.warn(`  not there: ${el.toString()}`);
    return click(el, at, o);
  }) as P['clickAt'];
  return p;
}
