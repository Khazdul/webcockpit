// @vitest-environment happy-dom
// The menu bar's clock (stage 31a): the ghost sun in a time-left ring.
import { describe, expect, it, vi } from 'vitest';
import { momentSeconds } from '../../src/gmcp/clock';
import { GameState } from '../../src/gmcp/state';
import { BarClock, CLOCK_APPROX_CELLS, CLOCK_CELLS, GHOST_MOON, GHOST_SUN, RING_STEPS, barClockView, crescent, nextRingStepAt, ringPath, ringStep } from '../../src/menubar/bar-clock';

const T = 1_790_449_200_000;

/** The numbers in a path string. */
const nums = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('ringPath', () => {
  it('is a whole circle when the period begins and nothing at the change', () => {
    expect(ringPath(1)).toBe('M12 1A11 11 0 1 1 12 23A11 11 0 1 1 12 1');
    expect(ringPath(0)).toBe('');
    expect(ringPath(-0.1)).toBe('');
    expect(ringPath(Number.NaN)).toBe('');
  });

  it('runs from the current point clockwise up to 12 o’clock', () => {
    // Half left: from 6 o'clock, a small-arc flag of 0 (exactly a half turn).
    expect(ringPath(0.5)).toBe('M12 23A11 11 0 0 1 12 1');
    // A quarter left: from 9 o'clock.
    expect(ringPath(0.25)).toBe('M1 12A11 11 0 0 1 12 1');
    // Three quarters left: from 3 o'clock, the large arc.
    expect(ringPath(0.75)).toBe('M23 12A11 11 0 1 1 12 1');
    // Almost all gone: a short arc just left of 12 o'clock.
    const [x, y] = nums(ringPath(0.02));
    expect(x).toBeLessThan(12);
    expect(x).toBeGreaterThan(10);
    expect(y).toBeLessThan(1.2);
  });
});

describe('glyphs', () => {
  it('the crescent’s two corners lie on both circles', () => {
    const d = crescent(11.4, 12.6, 6.4, 14.6, 9.4, 5.2);
    expect(d).toBe(GHOST_MOON);
    const n = nums(d);
    for (const [x, y] of [
      [n[0]!, n[1]!],
      [n[7]!, n[8]!],
    ] as const) {
      expect(Math.hypot(x - 11.4, y - 12.6)).toBeCloseTo(6.4, 1);
      expect(Math.hypot(x - 14.6, y - 9.4)).toBeCloseTo(5.2, 1);
    }
  });

  it('the sun is a circle and 8 rays from 12 o’clock', () => {
    expect(GHOST_SUN.startsWith('M12 8.6a3.4 3.4 0 1 1 0 6.8')).toBe(true);
    expect(GHOST_SUN.match(/L/g)).toHaveLength(8);
    // The first ray points up: 12 4.1 → 12 6.1.
    expect(GHOST_SUN).toContain('M12 6.1L12 4.1');
  });
});

describe('the ring’s coarse steps (ADR 0191)', () => {
  // A day of 11 game hours (660 s): a step is 5.5 s.
  const day = { period: 'day' as const, at: T + 660_000, from: T, precision: 'minute' as const };

  it('a step is about half a CSS px of the rim at the default size', () => {
    // The ring's box is 19 px (the cell's height at the default 17 px font): radius 11/24 of it.
    const rim = 2 * Math.PI * (11 / 24) * 19;
    expect(rim / RING_STEPS).toBeGreaterThan(0.4);
    expect(rim / RING_STEPS).toBeLessThan(0.6);
  });

  it('full as the period begins, rounded up to a step, nothing at the change', () => {
    expect(ringStep(day, T)).toBe(RING_STEPS);
    expect(ringStep(day, T + 999)).toBe(RING_STEPS);
    expect(ringStep(day, T + 5000)).toBe(RING_STEPS);
    // 6 s in: 5.5 s, one step, has gone.
    expect(ringStep(day, T + 6000)).toBe(RING_STEPS - 1);
    expect(ringStep(day, T + 330_000)).toBe(RING_STEPS / 2);
    expect(ringStep(day, T + 330_999)).toBe(RING_STEPS / 2);
    expect(ringStep(day, T + 335_999)).toBe(RING_STEPS / 2);
    expect(ringStep(day, T + 336_000)).toBe(RING_STEPS / 2 - 1);
    expect(ringStep(day, T + 659_999)).toBe(1);
    expect(ringStep(day, T + 660_000)).toBe(0);
    expect(ringStep(day, T + 700_000)).toBe(0);
    expect(ringStep({ ...day, from: day.at }, T)).toBe(0);
  });

  it('the next step is the first whole second with a lower step; the last one is the change', () => {
    expect(nextRingStepAt(day, T)).toBe(T + 6000);
    expect(nextRingStepAt(day, T + 5999)).toBe(T + 6000);
    expect(nextRingStepAt(day, T + 6000)).toBe(T + 11_000);
    expect(nextRingStepAt(day, T + 11_000)).toBe(T + 17_000);
    expect(nextRingStepAt(day, T + 655_000)).toBe(T + 660_000);
    expect(nextRingStepAt(day, T + 660_000)).toBeNull();
    // Every step on the way: the step shown is lower at that second and not before.
    for (let now = T, n = 0; ; n++) {
      const at = nextRingStepAt(day, now);
      if (at === null) {
        expect(n).toBe(RING_STEPS);
        break;
      }
      expect(at).toBeGreaterThan(now);
      expect(ringStep(day, at - 1)).toBe(ringStep(day, now));
      expect(ringStep(day, at)).toBe(ringStep(day, now) - 1);
      now = at;
    }
  });
});

describe('barClockView', () => {
  it('draws the ring and glyph for the period, nothing while not synced', () => {
    const day = { period: 'day' as const, at: T + 300_000, from: T - 300_000, precision: 'minute' as const };
    expect(barClockView(day, T)).toEqual({ sync: 'minute', period: 'day', ring: ringPath(0.5), glyph: GHOST_SUN });
    const night = { ...day, period: 'night' as const, precision: 'hour' as const };
    expect(barClockView(night, T)).toMatchObject({ sync: 'hour', period: 'night', glyph: GHOST_MOON });
    expect(barClockView(null, T)).toEqual({ sync: 'none', period: '', ring: '', glyph: '' });
  });
});

function setup() {
  let now = T + 300;
  const timers: { fn: () => void; ms: number }[] = [];
  const game = new GameState({ now: () => now });
  const el = document.createElement('span');
  const cells: number[] = [];
  let updates = 0;
  const clock = new BarClock(el, {
    game,
    now: () => now,
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimer: () => {},
    onUpdate: () => updates++,
    onCells: (n) => cells.push(n),
  });
  const set = (h: number, mi: number, precision: 'day' | 'hour' | 'minute', mo = 3, d = 12) => {
    game.clock.state = { epoch: Math.floor(now / 1000) - momentSeconds(2973, mo, d, h, mi), precision, lastSync: now / 1000, reason: 't' };
    clock.update();
  };
  const arc = () => el.querySelector('.wc-mb-ring-arc')!.getAttribute('d');
  const glyph = () => el.querySelector('.wc-mb-ring-glyph')!.getAttribute('d');
  const tilde = () => el.querySelector<HTMLElement>('.wc-mb-tilde')!;
  const tick = (ms: number) => {
    now += ms;
    timers.splice(0).at(-1)?.fn();
  };
  /** Runs the clock's timer for `ms` of wall time; the number of wake-ups. */
  const run = (ms: number): number => {
    const end = now + ms;
    let wakes = 0;
    for (;;) {
      const next = timers.at(-1);
      if (!next || now + next.ms > end) break;
      tick(next.ms);
      wakes++;
    }
    for (const t of timers) t.ms -= end - now;
    now = end;
    return wakes;
  };
  /** The DOM writes under the clock since the last call (attributes, children, text). */
  const mo = new MutationObserver(() => {});
  mo.observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
  const writes = (): string[] => mo.takeRecords().map((r) => `${(r.target as Element).getAttribute?.('class') ?? ''}@${r.attributeName ?? r.type}`);
  return { game, el, clock, cells, timers, set, arc, glyph, tilde, tick, run, writes, now: () => now, updates: () => updates };
}

describe('BarClock', () => {
  it('not synced: no icon, the slot keeps its width, no timer', () => {
    const t = setup();
    expect(t.el.dataset.sync).toBe('none');
    expect(t.arc()).toBe('');
    expect(t.glyph()).toBe('');
    expect(t.tilde().hidden).toBe(true);
    expect(t.el.querySelector('svg.wc-mb-ring')).not.toBeNull();
    expect(t.el.style.width).toBe(`calc(${CLOCK_CELLS} * var(--cell-w))`);
    expect(t.clock.cells).toBe(CLOCK_CELLS);
    expect(t.timers).toHaveLength(0);
    expect(t.el.getAttribute('aria-label')).toBe('Game clock');
    // `day` precision has no countdown either.
    t.set(14, 0, 'day');
    expect(t.el.dataset.sync).toBe('none');
    expect(t.timers).toHaveLength(0);
    expect(t.cells).toEqual([]);
  });

  it('minute precision: the sun in a ring of the part of the day left, moving a step at a time', () => {
    const t = setup();
    // Astron: day 8:00 (dawn + 1) → 19:00 (the dusk hour); at 13:30, 5.5 of 11 h are left.
    t.set(13, 30, 'minute');
    expect(t.el.dataset.sync).toBe('minute');
    expect(t.el.dataset.period).toBe('day');
    expect(t.glyph()).toBe(GHOST_SUN);
    expect(t.arc()).toBe(ringPath(0.5));
    expect(t.tilde().hidden).toBe(true);
    expect(t.clock.cells).toBe(CLOCK_CELLS);
    // A step is 5.5 s: the next is at the 6th second from the start of this one (300 ms in), 5 ms after it.
    expect(t.timers.at(-1)!.ms).toBe(5705);
    t.tick(5705);
    expect(t.arc()).toBe(ringPath(59 / RING_STEPS));
    expect(t.timers.at(-1)!.ms).toBe(5000);
    expect(t.cells).toEqual([]);
  });

  it('a page at rest: over a minute the ring is written once per step and nothing else is', () => {
    const t = setup();
    t.set(13, 30, 'minute');
    t.writes();
    const before = t.arc();
    const wakes = t.run(60_000);
    const writes = t.writes();
    // 60 s of 5.5 s steps: 10 or 11 of them, each one wake-up and one write of the arc's path.
    expect(wakes).toBeGreaterThanOrEqual(10);
    expect(wakes).toBeLessThanOrEqual(11);
    expect(writes).toHaveLength(wakes);
    expect(new Set(writes)).toEqual(new Set(['wc-mb-ring-arc@d']));
    expect(t.arc()).not.toBe(before);
    // Rendering again with nothing changed writes nothing.
    t.clock.update();
    t.clock.update();
    expect(t.writes()).toEqual([]);
  });

  it('the period changes on time: the last step ends at sunset', () => {
    const t = setup();
    // 18:30, 30 s before the dusk hour.
    t.set(18, 30, 'minute');
    const at = t.clock.transition()!.at;
    expect(at - t.now()).toBe(30_000 - 300);
    t.writes();
    // Up to 1 ms before the change: still day, a few steps on.
    const wakes = t.run(at - 1 - t.now());
    expect(wakes).toBe(5);
    expect(t.el.dataset.period).toBe('day');
    expect(t.arc()).toBe(ringPath(1 / RING_STEPS));
    expect(t.writes().every((w) => w === 'wc-mb-ring-arc@d')).toBe(true);
    // The timer is set for the change itself (5 ms after it).
    expect(t.now() + t.timers.at(-1)!.ms).toBe(at + 5);
    t.tick(t.timers.at(-1)!.ms);
    expect(t.el.dataset.period).toBe('night');
    expect(t.glyph()).toBe(GHOST_MOON);
    expect(t.arc()).toBe(ringPath(1));
    expect(new Set(t.writes())).toEqual(new Set(['wc-mb-ring-arc@d', 'wc-mb-ring-glyph@d', '@data-period']));
  });

  it('while the pointer is over the clock it wakes each second (the tooltip counts down), writing nothing more', () => {
    const t = setup();
    t.set(13, 30, 'minute');
    t.writes();
    const before = t.updates();
    t.el.dispatchEvent(new Event('pointerenter'));
    expect(t.updates()).toBe(before + 1);
    expect(t.timers.at(-1)!.ms).toBe(705);
    expect(t.run(5000)).toBe(5);
    expect(t.updates()).toBe(before + 6);
    expect(t.writes()).toEqual([]);
    t.el.dispatchEvent(new Event('pointerleave'));
    // The wake-up already set fires at the next second, then it is back to the steps.
    t.tick(t.timers.at(-1)!.ms);
    expect(t.timers.at(-1)!.ms).toBeGreaterThan(1005);
  });

  it('a hidden page ends the hover: back to the steps without a pointerleave', () => {
    const t = setup();
    t.set(13, 30, 'minute');
    t.el.dispatchEvent(new Event('pointerenter'));
    expect(t.timers.at(-1)!.ms).toBe(705);
    const state = vi.spyOn(document, 'visibilityState', 'get');
    try {
      state.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      // The wake-up already set fires at the next second, then it is back to the steps.
      t.tick(t.timers.at(-1)!.ms);
      expect(t.timers.at(-1)!.ms).toBeGreaterThan(1005);
      // Shown again: rendered at once, still by the steps (the pointer says so itself when it is there).
      state.mockReturnValue('visible');
      const before = t.updates();
      document.dispatchEvent(new Event('visibilitychange'));
      expect(t.updates()).toBe(before + 1);
      expect(t.timers.at(-1)!.ms).toBeGreaterThan(1005);
    } finally {
      state.mockRestore();
    }
  });

  it('renders at once when the page shows again (a timer that slept)', () => {
    const t = setup();
    t.set(13, 30, 'minute');
    const before = t.updates();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(t.updates()).toBe(before + 1);
    t.clock.dispose();
    document.dispatchEvent(new Event('visibilitychange'));
    t.el.dispatchEvent(new Event('pointerenter'));
    expect(t.updates()).toBe(before + 1);
  });

  it('turns to the moon at the change with a full ring', () => {
    const t = setup();
    t.set(18, 59, 'minute');
    expect(t.el.dataset.period).toBe('day');
    t.tick(705);
    expect(t.el.dataset.period).toBe('night');
    expect(t.glyph()).toBe(GHOST_MOON);
    expect(t.arc()).toBe(ringPath((780_000 - 5) / 780_000));
  });

  it('hour precision: the ring and a grey ~, one cell wider; back to minute narrows it', () => {
    const t = setup();
    t.set(23, 0, 'hour');
    expect(t.el.dataset.sync).toBe('hour');
    expect(t.el.dataset.period).toBe('night');
    // Night 19:00 (the dusk hour) → 8:00 (dawn + 1): 4 of 13 game hours gone.
    expect(t.arc()).toBe(ringPath(Math.ceil((540 / 780) * RING_STEPS) / RING_STEPS));
    // The hour's end is not known to the second: a wake-up each second, a write when the game hour turns (60 s).
    expect(t.timers.at(-1)!.ms).toBe(705);
    t.writes();
    expect(t.run(59_000)).toBe(59);
    expect(t.writes()).toEqual([]);
    expect(t.run(1000)).toBe(1);
    expect(t.writes()).toEqual(['wc-mb-ring-arc@d']);
    expect(t.arc()).toBe(ringPath(Math.ceil((480 / 780) * RING_STEPS) / RING_STEPS));
    t.set(23, 0, 'hour');
    expect(t.tilde().hidden).toBe(false);
    expect(t.tilde().textContent).toBe('~');
    expect(t.clock.cells).toBe(CLOCK_APPROX_CELLS);
    expect(t.el.style.width).toBe(`calc(${CLOCK_APPROX_CELLS} * var(--cell-w))`);
    expect(t.cells).toEqual([CLOCK_APPROX_CELLS]);
    t.set(23, 0, 'minute');
    expect(t.tilde().hidden).toBe(true);
    expect(t.cells).toEqual([CLOCK_APPROX_CELLS, CLOCK_CELLS]);
  });

  it('follows a sync and stops after dispose', () => {
    const t = setup();
    const before = t.updates();
    t.game.timeLine('4 pm on Sterday, the 12th of Astron, year 2973 of the Third Age.');
    expect(t.el.dataset.sync).toBe('hour');
    expect(t.updates()).toBeGreaterThan(before);
    t.clock.dispose();
    t.game.timeLine('Sterday, the 12th of Astron, year 2973 of the Third Age.');
    expect(t.updates()).toBe(before + 1);
  });
});
