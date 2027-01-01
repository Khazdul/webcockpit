// The app's own sky (core/sky2), what of it needs no graphics card: the eased
// state, the room the text gets, the ledges, a bolt's way.

import { describe, expect, it } from 'vitest';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type PaneGeom, type WeatherState } from '../../src/weather/protocol';
import { ledges, seen, sides } from '../core/sky2/ledges';
import { crooked } from '../core/sky2/passes/storm';
import { stepped } from '../core/sky2/engine';
import { Pace } from '../core/sky2/pace';
import { Lately } from '../core/sky2/lately';
import { Later, prepare, prepared } from '../core/sky2/gl';
import { openSky, spot } from '../core/sky2/clear';
import { Flock, eyeOf, seenAt } from '../core/sky2/life/flocks';
import { ACROSS, Reach } from '../core/sky2/reach';
import { SkyState } from '../core/sky2/state';
import { lookFor } from '../core/place-look';

const pane = (id: string, x: number, y: number, w: number, h: number, o: Partial<PaneGeom> = {}): PaneGeom => ({ id, x, y, w, h, box: { x, y, w, h }, border: 6, label: id, floating: true, z: 1, clear: false, bg: null, ...o });
const geom = (panes: PaneGeom[] = []): Geometry => ({ W: 1700, H: 1000, dpr: 1, out: { x: 0, y: 0, w: 1200, h: 970 }, panes, protect: { solidTop: 970, fadeTop: 930, left: 0 }, cell: { w: 10, h: 18, size: 17, font: '17px Hack' } });
const T0 = 1_800_000_000_000;
function sky(s: Partial<WeatherState>, panes?: PaneGeom[]) {
  let now = T0;
  const state = new SkyState({ ...DEFAULT_STATE, weather: ' ', clock: 'day', sunU: 0.5, ...s }, { ...ALL_CATEGORIES }, geom(panes), () => now);
  return { state, skip: (seconds: number) => void (now += seconds * 1000), run: (seconds: number) => { for (let i = 0; i < seconds * 30; i++) state.step((now += 1000 / 30), 1 / 30); } };
}

describe('the open sky', () => {
  const docked = (id: string, x: number, y: number, w: number, h: number): PaneGeom => pane(id, x, y, w, h, { floating: false, z: 0 });
  const at = (W: number, H: number, x: number) => {
    const { state } = sky({ clock: 'night' });
    const g = [docked('character', x, 0, W - x, H * 0.2), docked('group', x, H * 0.2, W - x, H * 0.13), docked('map', x, H * 0.33, W - x, H * 0.39), docked('comm', x, H * 0.72, W - x, H * 0.28)];
    state.lay({ ...geom(g), W, H, out: { x: 0, y: 0, w: x, h: H } });
    return state;
  };
  it('is the strip beside the dock, however narrow', () => {
    for (const [W, H, x] of [[1558, 958, 1050], [1700, 1000, 1200], [1300, 800, 830], [2560, 1440, 1900]] as const) {
      const [from, to] = openSky(at(W, H, x));
      expect(to).toBe(x);
      expect(from).toBeLessThan(x - 40);
    }
  });
  it('is over the half-clear panes when a dock leaves none, and nothing is placed behind the map', () => {
    const s = at(1300, 800, 660);
    expect(openSky(s)[1]).toBe(1300);
    for (let u = 0; u <= 1; u += 0.1) for (const y of [0.1, 0.3, 0.4, 0.5]) {
      const [x, h] = spot(s, u, y * 800, 20)!;
      expect(x > 660 && h > 0.33 * 800 - 20 && h < 0.72 * 800 + 20).toBe(false);
    }
    // Where it is free already nothing moves it; a map over all of the sky leaves no place.
    expect(spot(s, 0.5, 80)![1]).toBe(80);
    s.lay({ ...s.geom, panes: [docked('map', 0, 0, 1300, 800)] });
    expect(spot(s, 0.5, 80)).toBeNull();
  });
  it('keeps those that hunt in a narrow strip', () => {
    const eye = eyeOf(1558, 958);
    let [inside, all] = [0, 0];
    for (let n = 0; n < 40; n++) {
      const f = new Flock('bat', 'dart', 3, eye, Math.random, { over: [894, 1050], x: 0.62, y: 0.28, z: 10, radius: 3, life: 20 });
      while (!f.done) {
        f.step(1 / 30);
        for (const b of f.birds) all++, (inside += +(Math.abs(seenAt(eye, b.p)[0] - 972) < 100));
      }
    }
    expect(inside / all).toBeGreaterThan(0.7);
  });
});

describe('the state', () => {
  it('is there at once, and goes softly to what the game says next', () => {
    const { state: s, run } = sky({ weather: '~' });
    run(0.1);
    expect([s.out, s.day]).toEqual([1, 1]);
    const cover = s.cover;
    expect(cover).toBeGreaterThan(0.5);
    s.set({ weather: '"' }, false, false);
    run(1);
    expect(s.cover - cover).toBeLessThan(0.1);
    run(90);
    expect(s.cover).toBeCloseTo(1, 1);
    expect(s.grey).toBeGreaterThan(0.9);
  });
  it('is dark indoors and keeps the sky it had', () => {
    const { state: s, run } = sky({ weather: '~' });
    run(1);
    const cover = s.cover;
    s.set({ weather: null }, false, false);
    run(12);
    expect(s.out).toBe(0);
    expect(s.light.k).toBe(0);
    expect(s.cover).toBeCloseTo(cover, 5);
  });
  it('with only what befalls the character has no sky, wherever one is, and gets it back softly', () => {
    const { state: s, run } = sky({ weather: '"', fog: '=' });
    s.bare = true;
    run(2.5);
    expect([s.roof, s.out]).toEqual([1, 0]);
    s.go(lookFor('city'), true);
    run(1);
    expect([s.roof, s.out]).toEqual([1, 0]);
    s.bare = false;
    run(1);
    expect(s.out).toBeGreaterThan(0.1);
    expect(s.out).toBeLessThan(0.9);
    run(2);
    expect(s.out).toBe(1);
  });
  it('has a sunset in the minute before its second, and its light is gold on the way', () => {
    const { state: s, run } = sky({ dayAt: T0 - 1e6, nightAt: T0 + 60_000 });
    run(30);
    expect(s.turn?.kind).toBe('set');
    const [r, g, b] = s.sun.color;
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b * 1.4);
    expect(s.turn!.glow).toBeGreaterThan(0.3);
  });
  it('shows a darkness spell for a while each time the game says that it comes or grows, and lets it go by itself', () => {
    const { state: s, run, skip } = sky({ weather: '~' });
    const at = (name: string, seconds: number) => { s.event(name); run(seconds); return s.spell; };
    expect(at('darkness.start', 0.1)).toBeLessThan(0.02);
    run(6);
    expect(s.spell).toBeGreaterThan(0.8);
    run(8.5);
    expect(s.spell).toBeCloseTo(0.92, 1);
    run(4);
    expect(s.spell).toBeGreaterThan(0.3);
    expect(s.spell).toBeLessThan(0.85);
    run(24);
    expect(s.spell).toBe(0);
    // Growing it is there again, wholly, and as long.
    expect(at('darkness.grow', 14)).toBeCloseTo(1, 1);
    run(28);
    expect(s.spell).toBe(0);
    // It ends sooner when the game says so, never faster than it lifts by itself.
    at('darkness.start', 7);
    expect(at('darkness.shrink', 1)).toBeGreaterThan(0.7);
    expect(at('darkness.end', 12)).toBeLessThan(0.05);
    // In a house, where hardly a picture is drawn: it is gone when one comes out.
    at('darkness.start', 7);
    skip(600);
    run(0.1);
    expect(s.spell).toBe(0);
  });
  it.each(['darkness.shrink', 'darkness.end-soon', 'darkness.end'])('never shows a darkness spell because of %s', (name) => {
    const { state: s, run } = sky({ weather: '~' });
    run(1);
    s.event(name);
    for (let i = 0; i < 20; i++) run(1), expect(s.spell).toBe(0);
  });
  it('hides the moon when clouds cover all', () => {
    const { state: s, run } = sky({ clock: 'night', moonUp: true, moonPhase: 0.9, moonU: 0.6 });
    run(3);
    expect(s.moon.show).toBeGreaterThan(0.5);
    expect(s.moon.veil).toBe(0);
    s.set({ weather: '*' }, false, false);
    run(90);
    expect(s.moon.veil).toBeGreaterThan(0.95);
  });
  it('has its dark band by the window, and by the lines of 80 in a very wide one', () => {
    const { state: s } = sky({});
    expect(s.band).toBeCloseTo(1700 * 0.7, 5);
    s.lay({ ...geom(), W: 3440 });
    expect(s.band).toBeLessThan(3440 * 0.7 - 500);
    expect(s.bandK(s.band)).toBe(1);
    expect(s.bandK(s.band * 0.5)).toBe(0);
  });
  it('has the place as shares that change softly and are one together', () => {
    const { state: s, run } = sky({});
    s.placeTo = 'cave';
    run(0.5);
    expect(s.place.cave).toBeGreaterThan(0.1);
    expect(s.place.cave).toBeLessThan(0.6);
    run(12);
    expect(s.place.cave).toBeCloseTo(1, 2);
  });
  it('looks the same number while nothing happens', () => {
    const { state: s, run } = sky({});
    run(20);
    const a = s.still();
    run(1);
    expect(s.still()).toBe(a);
  });
});

describe('the room for the text', () => {
  const H = 1000;
  it('gives way at once and comes back slowly', () => {
    const r = new Reach();
    r.rows([500, 400], H);
    r.step(0.03, H);
    expect(r.k(300, 500)).toBe(1);
    expect(r.k(900, 500)).toBe(0);
    r.rows([500, 1100], H);
    for (let i = 0; i < 12; i++) r.step(1 / 30, H);
    expect(r.k(1040, 500)).toBeGreaterThan(0.95);
    r.rows([500, 400], H);
    for (let i = 0; i < 12; i++) r.step(1 / 30, H);
    expect(r.at(500)).toBeGreaterThan(950);
    // (Not before it has been so for a while, or it would breathe with the lines.)
    for (let i = 0; i < 30 * 10; i++) r.step(1 / 30, H);
    expect(r.at(500)).toBeGreaterThan(1090);
    for (let i = 0; i < 30 * 80; i++) r.step(1 / 30, H);
    expect(r.at(500)).toBeCloseTo(400, 0);
  });
  it('comes slowly to what is by itself in the sky, and goes over minutes', () => {
    const r = new Reach();
    r.rows([500, 400], H);
    r.step(0.1, H);
    r.rows([500, 1100], H);
    let was = r.far(500);
    for (let i = 0; i < 100; i++) {
      r.step(0.1, H);
      expect(r.far(500) - was).toBeLessThan(8);
      was = r.far(500);
    }
    r.rows([500, 400], H);
    for (let i = 0; i < 1500; i++) r.step(0.1, H);
    expect(r.far(500)).toBeGreaterThan(was);
    for (let i = 0; i < 9000; i++) r.step(0.1, H);
    expect(r.far(500)).toBeCloseTo(400, 0);
  });
  it('darkens under a line, there alone, and never in a hurry', () => {
    const r = new Reach(), W = 1600;
    const at = (x: number, y: number): number => r.under[Math.floor((y - r.lines[0]) / r.lines[1]) * ACROSS + Math.floor((x / W) * ACROSS)]!;
    const rows = (long: number): number[] => Array.from({ length: 50 }, (_, i) => [i * 20 + 10, i === long ? 1200 : 400]).flat();
    r.rows(rows(-1), H, W, 20);
    r.step(0.1, H);
    expect([at(300, 210), at(1000, 210)]).toEqual([255, 0]);
    // A long line goes by, a row every half second: no row of the moon in its way loses much at once.
    let was = r.under.slice();
    for (let t = 0; t < 400; t++) {
      if (t % 5 === 0) r.rows(rows(40 - Math.floor(t / 5)), H, W, 20);
      r.step(0.1, H);
      if (t % 10 !== 9) continue;
      expect(r.under.every((v, i) => Math.abs(v - was[i]!) <= 0.19 * 255)).toBe(true);
      was = r.under.slice();
    }
    // One that stays has it dark there, not above it, below it or past its end.
    r.rows(rows(20), H, W, 20);
    for (let t = 0; t < 600; t++) r.step(0.1, H);
    expect([at(1000, 410), at(1000, 370), at(1000, 450), at(1300, 410)]).toEqual([255, 0, 0, 0]);
  });
  it('asks for fewer pictures the slower its edge goes, and for none when it stands', () => {
    const r = new Reach();
    r.rows([500, 900], H);
    r.rows([500, 300], H);
    r.step(0.05, H);
    expect(r.fps).toBeGreaterThan(20);
    let asked = 0;
    const last = r.fps;
    let most = 0;
    for (let i = 0; i < 20000; i++) {
      r.step(0.05, H);
      most = Math.max(most, r.fps);
      asked += r.moving ? Math.min(20, Math.max(0.5, r.fps)) * 0.05 : 0;
    }
    expect(last).toBeGreaterThan(20);
    expect(most).toBeLessThanOrEqual(60);
    expect(r.fps).toBe(0);
    // (Twenty a second for as long as it moves, some minutes, were many thousands.)
    expect(asked).toBeLessThan(700);
  });

  it('covers every line whole, and slopes to the short ones beside it', () => {
    const r = new Reach();
    const rows = Array.from({ length: 50 }, (_, i) => [i * 20 + 10, i === 25 ? 1150 : 500]).flat();
    r.rows(rows, H);
    r.step(0.03, H);
    for (let i = 0; i < 50; i++) expect(r.at(i * 20 + 10)).toBeGreaterThanOrEqual(i === 25 ? 1149 : 499);
    const [a, b] = [r.at(390), r.at(360)];
    expect(a).toBeLessThan(1150);
    expect(Math.abs(a - b)).toBeLessThan(260);
  });
  it('is nowhere without text', () => expect(new Reach().k(10, 10)).toBe(0));
});

it('a flake is as much there when it lands as when it came in, however the snow begins, thickens and stops', () => {
  const past = new Lately();
  const flakes: { t: number; has: number }[] = [];
  let [much, seed, seen, off] = [0, 5, 0, 0];
  for (let i = 0; i < 6000; i++) {
    // (Uneven steps, as a window has them.)
    const dt = [1 / 60, 1 / 30, 1 / 24, 0.25][(seed = (seed * 16807) % 2147483647) % (i % 50 ? 3 : 4)]!;
    const to = i % 2000 > 300 && i % 2000 < 1100 ? 1 : 0;
    much += (to - much) * (1 - Math.exp(-dt / 1.5));
    past.step(dt, much);
    for (const f of flakes) off = Math.max(off, Math.abs(past.at((f.t += dt)) - f.has));
    if (i % 7 === 0) flakes.push({ t: 0, has: past.at(0) });
    if (flakes.length > 300) flakes.shift();
    seen = Math.max(seen, past.at(0));
  }
  expect(seen).toBeGreaterThan(0.99);
  expect(off).toBeLessThan(1e-5);
  // And when what is older than the last snow is put away, the later ones keep theirs.
  past.kept.fill(1);
  const old = [0, 1, 5, 9.99].map((t) => past.at(t));
  past.forget(10);
  expect([0, 1, 5, 9.99].map((t) => past.at(t))).toEqual(old);
  expect(past.at(10.5)).toBe(0);
});

describe('ledges', () => {
  it('are the upper edges with room above, without what lies before them', () => {
    const low = pane('low', 100, 300, 400, 200);
    expect(ledges([low, pane('top', 0, 2, 300, 100)])).toEqual([{ id: 'low 0', x0: 103, x1: 497, y: 300 }]);
    expect(ledges([low, pane('over', 200, 250, 100, 100, { z: 2 })]).filter((l) => l.id.startsWith('low')).map((l) => [l.x0, l.x1])).toEqual([[103, 200], [300, 497]]);
    expect(ledges([low, pane('under', 200, 250, 100, 100, { z: 0 })]).filter((l) => l.id.startsWith('low'))).toHaveLength(1);
  });
  it('of a dock are its sides, but for where a pane hangs over them', () => {
    const dock = pane('dock', 1200, 0, 500, 1000, { floating: false, border: 4, rims: [{ side: 'l', a0: 0, a1: 1000 }] });
    expect(ledges([dock])).toEqual([]);
    expect(sides([dock, pane('p', 1100, 200, 200, 100)]).map((s) => [s.y0, s.y1, s.x, s.out])).toEqual([[0, 200, 1200, -1], [300, 1000, 1200, -1]]);
    expect(seen(dock, 0, 1000, 1200, true, [dock])).toEqual([[0, 1000]]);
  });
});

it('a bolt goes from the cloud to the ground in short steps', () => {
  let n = 1;
  const way = crooked(0, 0, 40, 600, 0.36, () => (n = (n * 16807) % 2147483647) / 2147483647);
  expect([way[0], way[1], way.at(-2), way.at(-1)]).toEqual([0, 0, 40, 600]);
  expect(way.length / 2).toBeGreaterThan(40);
  for (let i = 2; i < way.length; i += 2) expect(Math.hypot(way[i]! - way[i - 2]!, way[i + 1]! - way[i - 1]!)).toBeLessThan(13);
});

it('what is drawn as large as the card can does not follow each picture of a slow card', () => {
  let at = 1;
  const seen = new Set<number>();
  for (let q = 1; q > 0.72; q -= 0.02) seen.add((at = stepped(q, at)));
  expect([...seen]).toEqual([1]);
  for (const [q, is] of [[0.69, 0.6], [0.9, 0.6], [0.96, 1], [0.6, 0.6], [0.5, 0.6], [0.44, 0.35], [0.5, 0.35], [0.6, 0.6]] as const) expect((at = stepped(q, at)), `${q}`).toBe(is);
});

it('a program that the driver is not done with holds up nothing', () => {
  let asked = 0;
  const one = new Later((function* (): Generator<true | void, string> { while (asked < 3) yield true; yield; return 'made'; })());
  for (; asked < 3; asked++) {
    prepare(() => 0, 4);
    expect([one.get(), prepared()]).toEqual([null, false]);
  }
  prepare(() => 0, 4);
  expect([one.get(), prepared()]).toEqual(['made', true]);
});

/**
 * Draws for `s` seconds on a screen of 60, each picture `ms(i)` long: on which of the screen's pictures ours came. `idle`: as a
 * compositor does it that waits for the screen only where the picture before is still on its way, and else answers at once.
 */
function drawn(need: number, ms: (i: number) => number, s = 20, how: 'screen' | 'idle' | 'never' = 'idle', from = 1000): number[] {
  const T = 1000 / 60, on: number[] = [];
  let again = false;
  const pace = new Pace(() => (again = true));
  for (let now = from, i = 0; now < from + s * 1000; i++) {
    const every = pace.every(now, need);
    pace.beat.began(now);
    const ready = now + ms(i);
    pace.beat.ended(ready);
    const last = on.at(-1) ?? 0, n = Math.max(last + 1, Math.ceil((ready + 1) / T));
    on.push(n);
    const free = last * T;
    const shown = how === 'never' ? ready : how === 'screen' || free > ready || n === last + 1 ? n * T : ready + 0.5;
    pace.screened(shown, 60);
    now = Math.max(ready, shown, pace.due(now, every));
    // (The one after it is answered when the screen has taken this.)
    if (again && how !== 'never') pace.screened(n * T, 60, true);
    again = false;
  }
  return on;
}
const steps = (on: number[]): number[] => [...new Set(on.slice(1).map((v, i) => v - on[i]!))].sort();

describe('the pace of what falls', () => {
  it('is every picture of the screen, or every other on the battery', () => {
    expect(steps(drawn(60, () => 4).slice(9))).toEqual([1]);
    expect(steps(drawn(30, () => 4).slice(9))).toEqual([2]);
    // (Uneven work is not seen.)
    expect(steps(drawn(60, (i) => 2 + (i % 3) * 2).slice(9))).toEqual([1]);
    // (Wherever in the screen's time it begins.)
    for (let from = 1000; from < 1017; from++) {
      expect(steps(drawn(30, (i) => 5 + (i % 4) * 3, 20, 'idle', from).slice(9))).toEqual([2]);
      expect(steps(drawn(30, (i) => 5 + (i % 4) * 3, 20, 'screen', from).slice(9))).toEqual([2]);
    }
  });
  it('falls to an even 30 where the card is slow, and stays there', () => {
    for (const ms of [13, 16, 22]) expect(steps(drawn(60, () => ms).slice(120))).toEqual([2]);
  });
  it('never runs ahead of the screen where the window does not wait for it', () => {
    const on = drawn(60, () => 2, 20, 'never');
    expect(on.length).toBeLessThan(20 * 60 * 1.15);
  });
});
