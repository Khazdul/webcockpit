// The body module's content rate (stage 100 M56, ADR 0201): the resting
// vignette alone, settled, runs at FPS_STILL where the canvases draw on the
// CPU (Gecko); everywhere else and in every other state it keeps its rate.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { themeInfo } from '../../src/weather/palette';
import { REST_SETTLED, bodyModule } from '../../src/weather/worker/body';
import { type Env, FPS_FAST, FPS_SLOW, FPS_STILL } from '../../src/weather/worker/env';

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

type Mix = { resting: number; sleeping: number; down: number };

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

describe('the resting vignette at FPS_STILL in Gecko only (ADR 0201)', () => {
  it('resting, settled, in Gecko (cpu): FPS_STILL', () => {
    const { run } = setup('resting', { resting: 1, sleeping: 0, down: 0 }, true);
    expect(run(4)).toBe(FPS_STILL);
  });

  it('resting, settled, in Blink (gpu): FPS_SLOW as before', () => {
    const { run } = setup('resting', { resting: 1, sleeping: 0, down: 0 }, false);
    expect(run(4)).toBe(FPS_SLOW);
  });

  it('sleeping: FPS_SLOW in Gecko too (≈ 4 levels a 3 Hz step)', () => {
    const { run } = setup('sleeping', { resting: 0, sleeping: 1, down: 0 }, true);
    expect(run(4)).toBe(FPS_SLOW);
  });

  it('while sitting down (the mix easing in) or still waking: FPS_SLOW until settled', () => {
    const mix = { resting: 0.9, sleeping: 0, down: 0 };
    const { run } = setup('resting', mix, true);
    expect(run(2)).toBe(FPS_SLOW);
    mix.resting = 1 - REST_SETTLED * 1.5;
    expect(run()).toBe(FPS_SLOW);
    mix.resting = 1 - REST_SETTLED * 0.5;
    expect(run()).toBe(FPS_STILL);
    // standing up: the value leaves 1
    mix.resting = 0.97;
    expect(run()).toBe(FPS_SLOW);
    // waking to rest: the sleep still fading
    mix.resting = 1;
    mix.sleeping = 0.002;
    expect(run()).toBe(FPS_SLOW);
    mix.sleeping = 0;
    expect(run()).toBe(FPS_STILL);
  });

  it('a stun while resting: FPS_FAST, and not FPS_STILL again until the flash is over', () => {
    const { m, env, run } = setup('resting', { resting: 1, sleeping: 0, down: 0 }, true);
    expect(run(4)).toBe(FPS_STILL);
    m.onEvent?.(env, 'position', { to: 'stunned' });
    expect(run(1, 1 / 30)).toBe(FPS_FAST);
    // back to resting: the stun eases out and the flash ends within 3 s
    (env.settled as { position: string }).position = 'resting';
    expect(run(30, 1 / 30)).toBe(FPS_FAST);
    expect(run(30, 1 / 3)).toBe(FPS_STILL);
  });

  it('blood or the heartbeat while resting: never FPS_STILL', () => {
    const mix = { resting: 1, sleeping: 0, down: 0.6 };
    const { env, run } = setup('incapacitated', mix, true);
    expect(run(1, 1 / 30)).toBe(FPS_FAST);
    // recovered to resting: the wash gone, the spatters drying
    (env.settled as { position: string }).position = 'resting';
    mix.down = 0;
    expect(run(3, 1 / 3)).toBe(FPS_SLOW);
  });
});
