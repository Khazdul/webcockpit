// Golden draw logs of the body module's stun, flash, blood and heartbeat
// wash (`down`, `dying`), stage 101 goal 2 (ADR 0202). Recorded from main's
// code before the resting and sleeping vignette was removed: the removal
// must leave every one of them byte-identical. Each scenario plays a fight
// on a fixed clock (seeded Math.random) and logs every call and property
// set on every canvas the module makes or draws on (numbers at nine
// significant digits, pixel data hashed), the frame's answer and the module's rate
// after it; the log's SHA-256 is the golden. Both `env.cpu` modes.

import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mixTargets, zeroMix } from '../../src/weather/director';
import { themeInfo } from '../../src/weather/palette';
import { ALL_CATEGORIES, DEFAULT_STATE, type WeatherState } from '../../src/weather/protocol';
import { bodyModule } from '../../src/weather/worker/body';
import type { Env } from '../../src/weather/worker/env';

let log: string[] = [];
let ids = 0;
const objId = new WeakMap<object, string>();
const idOf = (o: object, p: string): string => {
  let id = objId.get(o);
  if (!id) objId.set(o, (id = `${p}${ids++}`));
  return id;
};
const hash = (d: ArrayLike<number>): string => createHash('sha256').update(Uint8Array.from(d as ArrayLike<number>)).digest('hex').slice(0, 16);
// Nine significant digits, in numbers and in the numbers inside strings
// (a colour's alpha): the last bits of Math.exp, pow and the like differ
// between machines (this laptop against GitHub's runner, the same Node),
// and a log at full precision failed the staging build of 0.32.0.
const rnd = (x: number): string => String(Number(x.toPrecision(9)));
const fmt = (v: unknown): string => {
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : rnd(v);
  if (typeof v === 'string') return JSON.stringify(v.replace(/-?\d+\.\d+(?:e[-+]?\d+)?/g, (m) => rnd(Number(m))));
  if (v instanceof Rec) return idOf(v, 'cv');
  if (v && typeof v === 'object' && 'data' in v) {
    const i = v as unknown as { width: number; height: number; data: Uint8ClampedArray };
    return `img(${i.width}x${i.height}:${hash(i.data)})`;
  }
  if (v && typeof v === 'object') return idOf(v, 'o');
  return String(v);
};

/** A canvas whose 2d context logs every call and property set. */
class Rec {
  private ctx: unknown = null;
  constructor(
    public width: number,
    public height: number,
  ) {
    log.push(`new ${idOf(this, 'cv')} ${width}x${height}`);
  }
  getContext() {
    if (this.ctx) return this.ctx;
    const canvas = this, me = idOf(this, 'cv');
    this.ctx = new Proxy({ canvas } as Record<string, unknown>, {
      get(t, k) {
        if (k in t) return t[k as string];
        const name = String(k);
        return (...a: unknown[]) => {
          log.push(`${me}.${name}(${a.map(fmt).join(',')})`);
          if (name === 'createImageData' || name === 'getImageData') {
            const w = a[name === 'createImageData' ? 0 : 2] as number, h = a[name === 'createImageData' ? 1 : 3] as number;
            return { width: w, height: h, data: new Uint8ClampedArray(4 * w * h) };
          }
          if (name.startsWith('create')) {
            const g = {} as Record<string, unknown>, gid = idOf(g, 'gr');
            log.push(`  -> ${gid}`);
            g.addColorStop = (...s: unknown[]) => void log.push(`${gid}.addColorStop(${s.map(fmt).join(',')})`);
            return g;
          }
          return undefined;
        };
      },
      set(t, k, v) {
        log.push(`${me}.${String(k)}=${fmt(v)}`);
        t[k as string] = v;
        return true;
      },
    });
    return this.ctx;
  }
}

let saved: unknown;
beforeEach(() => {
  saved = (globalThis as Record<string, unknown>).OffscreenCanvas;
  (globalThis as Record<string, unknown>).OffscreenCanvas = Rec;
  log = [];
  ids = 0;
});
afterEach(() => {
  (globalThis as Record<string, unknown>).OffscreenCanvas = saved;
  vi.restoreAllMocks();
});

/** A fight: positions from their second on, frames of `dt` s until `end`. */
interface Scenario {
  steps: [number, string][];
  end: number;
  dt: number;
  body?: boolean;
}
const SCENARIOS: Record<string, Scenario> = {
  stun: { steps: [[0, 'standing'], [0.5, 'stunned'], [2.5, 'standing']], end: 6, dt: 1 / 30 },
  'stun, slow frames': { steps: [[0, 'standing'], [0.3, 'stunned'], [3, 'standing']], end: 6, dt: 1 / 12 },
  'flash only': { steps: [[0, 'standing'], [0.4, 'stunned'], [0.6, 'standing']], end: 4.5, dt: 1 / 30 },
  incapacitated: { steps: [[0, 'incapacitated'], [4, 'standing']], end: 15, dt: 1 / 30 },
  dying: { steps: [[0, 'dying'], [5, 'standing']], end: 16, dt: 1 / 30 },
  'incapacitated then dying': { steps: [[0, 'standing'], [0.5, 'incapacitated'], [3, 'dying'], [5.5, 'standing']], end: 17, dt: 1 / 30 },
  'stun and blood': { steps: [[0, 'incapacitated'], [2, 'stunned'], [4, 'standing']], end: 15, dt: 1 / 30 },
  'blood, dying, stun': { steps: [[0, 'dying'], [3, 'stunned'], [5, 'incapacitated'], [7, 'standing']], end: 18, dt: 1 / 30 },
  'body off': { steps: [[0, 'dying'], [2, 'stunned']], end: 3, dt: 1 / 30, body: false },
};

/** A seeded Math.random (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Plays `sc` and gives the log's hash, its length and the rates. `as`
 * replaces a position by another everywhere (the same fight while
 * resting, say).
 */
function play(sc: Scenario, cpu: boolean, dpr = 1, as: Record<string, string> = {}): { hash: string; lines: number; rates: string } {
  vi.spyOn(Math, 'random').mockImplementation(seeded(101));
  const W = 800, H = 500;
  const front = new Rec(W * dpr, H * dpr).getContext(), back = new Rec(W * dpr, H * dpr).getContext();
  const cats = { ...ALL_CATEGORIES, body: sc.body ?? true };
  const settled: WeatherState = { ...DEFAULT_STATE, position: 'standing' };
  const mix = zeroMix();
  const env = {
    W, H, dpr, cpu, front, back, cats, settled, mix,
    protect: { solidTop: H, fadeTop: H * 0.8, left: 40 },
    textPanes: [{ x: 300, y: 120, w: 260, h: 200 }],
    panes: [], rims: [], speed: 1,
    theme: themeInfo('#14161a'),
  } as unknown as Env;
  const m = bodyModule();
  m.init?.(env);
  m.resize?.(env);
  const rates: number[] = [];
  let si = 0, t = 0;
  const n = Math.round(sc.end / sc.dt);
  for (let i = 0; i < n; i++) {
    while (si < sc.steps.length && sc.steps[si]![0] <= t + 1e-9) {
      const p = sc.steps[si]![1], pos = as[p] ?? p;
      if (pos !== settled.position) {
        settled.position = pos;
        m.onEvent?.(env, 'position', { from: 'x', to: pos });
      }
      si++;
    }
    // the director's ease (MIX_TAU 0.9 s) towards the position's targets, on the test's own clock
    const tgt = mixTargets(settled, cats);
    for (const k of Object.keys(mix) as (keyof typeof mix)[]) mix[k] += (tgt[k] - mix[k]) * (1 - Math.exp(-sc.dt / 0.9));
    log.push(`frame ${i} -> ${m.frame(env, sc.dt, 1000 + i * sc.dt * 1000)}`);
    rates.push(m.fps!(env));
    log.push(`fps ${rates.at(-1)}`);
    t += sc.dt;
  }
  return { hash: createHash('sha256').update(log.join('\n')).digest('hex').slice(0, 24), lines: log.length, rates: rle(rates) };
}
const rle = (a: number[]): string => {
  const out: string[] = [];
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(`${a[i]}x${j - i}`);
    i = j;
  }
  return out.join(' ');
};

// Recorded on main d100c99f (before ADR 0202). Never update these in the change that removes the vignette.
const GOLDEN: Record<string, { hash: string; lines: number; rates: string }> = {
  "stun | cpu true": {"hash":"c3a82838d47c3240d98ee4da","lines":2989,"rates":"12x15 30x165"},
  "stun, slow frames | cpu true": {"hash":"8371501c85d1074bafe24caa","lines":2179,"rates":"12x4 30x68"},
  "flash only | cpu true": {"hash":"9b447be75e40bd718f28d7f8","lines":2499,"rates":"12x12 30x90 12x33"},
  "incapacitated | cpu true": {"hash":"0324d338a197010cd27b5928","lines":14154,"rates":"30x254 12x196"},
  "dying | cpu true": {"hash":"803b877ec31e803ab47d8a2c","lines":24831,"rates":"30x298 12x182"},
  "incapacitated then dying | cpu true": {"hash":"192eefb251118cb855a1f12b","lines":23527,"rates":"12x15 30x298 12x197"},
  "stun and blood | cpu true": {"hash":"24c2982ff0166d455e587af6","lines":12933,"rates":"30x228 12x222"},
  "blood, dying, stun | cpu true": {"hash":"256014e88088213356d4082f","lines":31431,"rates":"30x342 12x198"},
  "body off | cpu true": {"hash":"efac03ad92396f90f198a056","lines":1781,"rates":"12x90"},
  "stun and blood dpr 2 | cpu true": {"hash":"fa59407b4e6b395f8c023e01","lines":12933,"rates":"30x228 12x222"},
  "stun | cpu false": {"hash":"c3a82838d47c3240d98ee4da","lines":2989,"rates":"12x15 30x165"},
  "stun, slow frames | cpu false": {"hash":"8371501c85d1074bafe24caa","lines":2179,"rates":"12x4 30x68"},
  "flash only | cpu false": {"hash":"9b447be75e40bd718f28d7f8","lines":2499,"rates":"12x12 30x90 12x33"},
  "incapacitated | cpu false": {"hash":"8ae3e106125bb626a6139db3","lines":13082,"rates":"30x254 12x196"},
  "dying | cpu false": {"hash":"67f9b78dfc0ff36909029edb","lines":23583,"rates":"30x298 12x182"},
  "incapacitated then dying | cpu false": {"hash":"1720afd9dfe9fc432e760261","lines":22279,"rates":"12x15 30x298 12x197"},
  "stun and blood | cpu false": {"hash":"0858f756b640ed57242919b9","lines":12113,"rates":"30x228 12x222"},
  "blood, dying, stun | cpu false": {"hash":"08e6702b985431eb37349ad0","lines":30007,"rates":"30x342 12x198"},
  "body off | cpu false": {"hash":"efac03ad92396f90f198a056","lines":1781,"rates":"12x90"},
  "stun and blood dpr 2 | cpu false": {"hash":"ca23e49490f5de969dd8cbb9","lines":12113,"rates":"30x228 12x222"},
};

describe('the body module: stun, flash, blood and the heartbeat wash byte-identical (golden, ADR 0202)', () => {
  for (const cpu of [true, false]) {
    for (const [name, sc] of Object.entries(SCENARIOS)) {
      it(`${name}, cpu ${cpu}`, () => {
        const key = `${name} | cpu ${cpu}`;
        const got = play(sc, cpu);
        if (process.env.WC_GOLDEN_PRINT) console.log(`  ${JSON.stringify(key)}: ${JSON.stringify(got)},`);
        expect(got).toEqual(GOLDEN[key]);
      });
    }
    it(`stun and blood at dpr 2, cpu ${cpu}`, () => {
      const key = `stun and blood dpr 2 | cpu ${cpu}`;
      const got = play(SCENARIOS['stun and blood']!, cpu, 2);
      if (process.env.WC_GOLDEN_PRINT) console.log(`  ${JSON.stringify(key)}: ${JSON.stringify(got)},`);
      expect(got).toEqual(GOLDEN[key]);
    });
  }
});

describe('resting and sleeping draw as standing (ADR 0202)', () => {
  const still: Scenario = { steps: [[0, 'standing']], end: 12, dt: 1 / 3 };
  for (const cpu of [true, false]) {
    for (const p of ['resting', 'sleeping']) {
      it(`${p}: the same log and rates as standing, alone and in every fight (cpu ${cpu})`, () => {
        const reset = () => {
          log = [];
          ids = 0;
        };
        reset();
        const stand = play(still, cpu);
        reset();
        expect(play(still, cpu, 1, { standing: p })).toEqual(stand);
        expect(stand.rates).toBe('12x36');
        for (const [name, sc] of Object.entries(SCENARIOS)) {
          reset();
          // the same fight with the character resting (or asleep) between its blows: the standing golden
          expect(play(sc, cpu, 1, { standing: p }), name).toEqual(GOLDEN[`${name} | cpu ${cpu}`]);
        }
      });
    }
  }
});
