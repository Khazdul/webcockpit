// The body module's content rate. Resting and sleeping draw nothing and
// answer as standing (ADR 0202, superseding ADR 0201's 3 Hz resting
// vignette); a stun, fresh blood and the heartbeat wash ask FPS_FAST, dried
// blood FPS_SLOW, in both env.cpu modes.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { themeInfo } from '../../src/weather/palette';
import { bodyModule } from '../../src/weather/worker/body';
import { type Env, FPS_FAST, FPS_SLOW } from '../../src/weather/worker/env';

/** A canvas whose context accepts every call. */
class Cv {
  constructor(
    public width: number,
    public height: number,
  ) {}
  getContext() {
    const canvas = this, grad = { addColorStop() {} };
    return new Proxy({ canvas } as Record<string, unknown>, {
      get(t, k) {
        if (k in t) return t[k as string];
        if (k === 'getImageData' || k === 'createImageData') return (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) });
        if (k.toString().startsWith('create')) return () => grad;
        return () => {};
      },
      set(t, k, v) {
        t[k as string] = v;
        return true;
      },
    });
  }
}

let saved: unknown;
beforeEach(() => {
  saved = (globalThis as Record<string, unknown>).OffscreenCanvas;
  (globalThis as Record<string, unknown>).OffscreenCanvas = Cv;
});
afterEach(() => {
  (globalThis as Record<string, unknown>).OffscreenCanvas = saved;
});

type Mix = { down: number };

function setup(position: string, mix: Mix, cpu: boolean) {
  const ctx = new Cv(800, 500).getContext();
  const env = {
    W: 800,
    H: 500,
    dpr: 1,
    cpu,
    front: ctx,
    back: ctx,
    cats: { body: true },
    settled: { position },
    mix,
    protect: { solidTop: 500, fadeTop: 500, left: 0 },
    textPanes: [],
    panes: [],
    rims: [],
    speed: 1,
    theme: themeInfo('#14161a'),
  } as unknown as Env;
  const m = bodyModule();
  m.init?.(env);
  m.resize?.(env);
  /** Runs `n` frames of `dt` s and gives the module's rate after the last. */
  const run = (n = 1, dt = 1 / 3): number => {
    for (let i = 0; i < n; i++) m.frame(env, dt, 0);
    return m.fps!(env);
  };
  return { m, env, run };
}

describe('the body module\'s rate: resting and sleeping as standing (ADR 0202)', () => {
  for (const cpu of [true, false]) {
    it(`standing, resting, sleeping: nothing drawn, FPS_SLOW (cpu ${cpu})`, () => {
      for (const position of ['standing', 'resting', 'sleeping']) {
        const { m, env, run } = setup(position, { down: 0 }, cpu);
        expect(run(4), position).toBe(FPS_SLOW);
        expect(m.frame(env, 1 / 3, 0), position).toBe(false);
      }
    });

    it(`a stun while resting or sleeping: as while standing, FPS_FAST until the flash is over (cpu ${cpu})`, () => {
      const seq = (position: string): number[] => {
        const { m, env, run } = setup(position, { down: 0 }, cpu);
        const out = [run(4)];
        m.onEvent?.(env, 'position', { to: 'stunned' });
        (env.settled as { position: string }).position = 'stunned';
        out.push(run(1, 1 / 30));
        (env.settled as { position: string }).position = position;
        out.push(run(30, 1 / 30), run(30, 1 / 3));
        return out;
      };
      const stand = seq('standing');
      expect(stand).toEqual([FPS_SLOW, FPS_FAST, FPS_FAST, FPS_SLOW]);
      expect(seq('resting')).toEqual(stand);
      expect(seq('sleeping')).toEqual(stand);
    });

    it(`blood and the heartbeat: FPS_FAST; recovered, the drying spatters FPS_SLOW (cpu ${cpu})`, () => {
      const mix = { down: 0.6 };
      const { env, run } = setup('incapacitated', mix, cpu);
      expect(run(1, 1 / 30)).toBe(FPS_FAST);
      (env.settled as { position: string }).position = 'resting';
      mix.down = 0;
      expect(run(3, 1 / 3)).toBe(FPS_SLOW);
    });
  }
});
