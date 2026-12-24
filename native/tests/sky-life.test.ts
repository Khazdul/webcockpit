import { describe, expect, it } from 'vitest';
import { TRY_PLACES } from '../core/place-look';
import { seats } from '../core/sky2/life/clear';
import type { SkyState } from '../core/sky2/state';
import { LIFE_STEPS } from '../core/sky2/life/demo';
import { Flock, eyeOf, unit } from '../core/sky2/life/flocks';
import { growFrost } from '../core/sky2/life/frost';
import { LIFE, Plan, type Seen, THINGS, isLife } from '../core/sky2/life/plan';
import { NO_WORLD, shower, within, yearOf } from '../core/sky2/life/world';

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const seen = (o: Partial<Seen> & { month?: number } = {}): Seen => ({
  out: 1, day: 1, night: 0, dawn: 0, dusk: 0, clear: 1, clouds: 0, rain: 0, snow: 0, fog: 0, moon: 0, place: 'open', year: yearOf({ ...NO_WORLD, month: o.month ?? 7 }, 0),
  north: false, dragon: false, shire: false, shadow: false, eagles: false, swans: false, shower: 0, ledge: true, seat: true, wall: true, wet: 0, still: 0.3, cosy: 1, ...o,
});
const play = (s: Seen, minutes: number): string[] => {
  const plan = new Plan(rng(7));
  const came: string[] = [];
  for (let t = 0; t < minutes * 60; t += 0.1) {
    plan.step(0.1, () => s);
    came.push(...plan.due);
  }
  return came;
};

describe('the living things of the sky', () => {
  it('knows the seasons from the calendar', () => {
    const at = (month: number) => yearOf({ ...NO_WORLD, month }, 0);
    expect(at(10).leaves).toBeGreaterThan(0.9);
    expect(at(7).leaves).toBe(0);
    expect(at(7).warm).toBeGreaterThan(0.9);
    expect(at(0).cold).toBeGreaterThan(0.9);
    expect(at(11.9).cold).toBeCloseTo(at(-0.1).cold, 1);
    expect(at(4).bloom).toBeGreaterThan(0.9);
    // (A MUME year is six days.)
    expect(yearOf({ ...NO_WORLD, epoch: 0 }, 3 * 86400_000).m).toBeCloseTo(6);
  });
  it('knows a region by the area or the name of the room', () => {
    expect(within({ ...NO_WORLD, area: 'The Shire' }, 'shire')).toBe(true);
    expect(within({ ...NO_WORLD, name: 'Quays of the Grey Havens' }, 'coast')).toBe(true);
    expect(within(NO_WORLD, 'dragon')).toBe(false);
    expect(shower(221)).toBeGreaterThan(0.9);
    expect(shower(100)).toBe(0);
  });
  it('is quiet most of the time, and gives nothing indoors', () => {
    const came = play(seen(), 60);
    expect(came.length).toBeGreaterThan(8);
    expect(came.length).toBeLessThan(65);
    expect(play(seen({ out: 0, place: 'city' }), 30)).toEqual([]);
    expect(new Set(play(seen({ out: 0, place: 'building' }), 240))).toEqual(new Set(['mouse', 'rings']));
    expect(new Set(play(seen({ out: 0, place: 'cave' }), 240))).toEqual(new Set(['roost']));
  });
  it('gives each thing where it belongs only', () => {
    const summer = new Set(play(seen(), 240));
    for (const w of ['aurora', 'leaves', 'dragon', 'fireworks', 'shadow', 'owl', 'shoot']) expect(summer.has(w)).toBe(false);
    const winter = new Set(play(seen({ day: 0, night: 1, north: true, month: 0 }), 240));
    expect(winter.has('aurora')).toBe(true);
    expect(winter.has('shoot')).toBe(true);
    for (const w of ['fireflies', 'birds', 'geese', 'dragon']) expect(winter.has(w)).toBe(false);
    expect(play(seen({ rain: 1, clear: 0, clouds: 1 }), 120).filter((w) => w === 'birds' || w === 'dust')).toEqual([]);
  });
  it('comes at once when asked for, whatever the weather', () => {
    const plan = new Plan(rng(1));
    plan.ask('dragon');
    plan.step(0.03, () => seen({ out: 0 }));
    expect([...plan.due]).toEqual(['dragon']);
    plan.step(0.03, () => seen({ out: 0 }));
    expect(plan.due.size).toBe(0);
  });
  it('lets one thing be alone, and one follow another', () => {
    const plan = new Plan(rng(3));
    for (let t = 0; t < 3600; t += 0.1) {
      plan.step(0.1, () => seen());
      plan.wait(14);
      expect(plan.due.size).toBe(0);
    }
    plan.after('feather', 1);
    plan.step(0.1, () => seen());
    expect([...plan.due]).toEqual(['feather']);
    plan.after('feather', 1);
    plan.step(0.1, () => seen());
    expect(plan.due.size).toBe(0);
  });
  it('has words for all that is planned and shown', () => {
    for (const x of THINGS) expect(isLife(x.word)).toBe(true);
    for (const s of LIFE_STEPS) for (const [, a] of s.acts) if ('life' in a) expect(Object.keys(LIFE)).toContain(a.life);
    for (const s of LIFE_STEPS) for (const [, a] of s.acts) if ('place' in a) expect(Object.keys(TRY_PLACES)).toContain(a.place);
  });
  it('flies every kind in and out again, and nothing is lost on the way', () => {
    const eye = eyeOf(1728, 1080);
    for (const [kind, mode] of [['goose', 'wedge'], ['crow', 'flock'], ['starling', 'flock'], ['eagle', 'soar'], ['swallow', 'dart'], ['owl', 'pass']] as const) {
      const f = new Flock(kind, mode, 12, eye, rng(5), {});
      let t = 0;
      let turned = 0;
      const was = f.birds.map((b) => unit([...b.v]));
      for (; t < 240 && !f.done; t += 1 / 30) {
        f.step(1 / 30);
        // (No bird turns on the spot: radians from one picture to the next.)
        f.birds.forEach((b, i) => {
          const v = unit([...b.v]);
          if (t > 0.1) turned = Math.max(turned, Math.acos(Math.min(1, v[0] * was[i]![0] + v[1] * was[i]![1] + v[2] * was[i]![2])));
          was[i] = v;
        });
      }
      expect(f.done, kind).toBe(true);
      expect(turned, kind).toBeLessThan(0.5);
      expect(t).toBeGreaterThan(3);
      for (const b of f.birds) expect([...b.p, ...b.v, ...b.up].every(Number.isFinite)).toBe(true);
    }
  });
  it('finds an edge with nothing written over it, and none before the map', () => {
    const pane = (id: string, y: number, h: number) => ({ id, floating: true, border: 6, x: 1000, y, w: 600, h });
    const at = (words: number[]) => ({ words, reach: { at: () => 400 }, geom: { W: 1728, H: 1080, protect: { solidTop: 1000, fadeTop: 900 }, panes: [pane('character', 100, 200), pane('comm', 600, 200)] } }) as unknown as SkyState;
    const free = seats(at([]), 20, 30);
    expect(free.map((a) => a.y)).toContain(600);
    // (A bar right above the lower one's left half; then a map over all of it.)
    const half = seats(at([1000, 560, 1300, 590]), 20, 30).filter((a) => a.y === 600);
    expect(half.length).toBeGreaterThan(0);
    expect(half.every((a) => a.x0 - 20 >= 1300)).toBe(true);
    expect(seats(at([990, 300, 1610, 599]), 20, 30).filter((a) => a.y === 600)).toEqual([]);
  });
  it('grows frost from its corner outwards', () => {
    const { n, data } = growFrost(96, 31);
    const mean = (d: number): number => {
      let [s, c] = [0, 0];
      for (let i = 0; i < n * n; i++) if (Math.abs(Math.hypot(i % n, Math.floor(i / n)) - d) < 4) [s, c] = [s + data[i * 4]!, c + 1];
      return s / c;
    };
    expect(mean(8)).toBeLessThan(mean(50));
    expect(mean(125)).toBeGreaterThan(200);
  });
});
