// The app's own sky (core/sky2), what of it needs no graphics card: the eased
// state, the room the text gets, the ledges, a bolt's way.

import { describe, expect, it } from 'vitest';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type PaneGeom, type WeatherState } from '../../src/weather/protocol';
import { ledges, seen, sides } from '../core/sky2/ledges';
import { crooked } from '../core/sky2/passes/storm';
import { Reach } from '../core/sky2/reach';
import { SkyState } from '../core/sky2/state';
import { lookFor } from '../core/place-look';

const pane = (id: string, x: number, y: number, w: number, h: number, o: Partial<PaneGeom> = {}): PaneGeom => ({ id, x, y, w, h, box: { x, y, w, h }, border: 6, label: id, floating: true, z: 1, clear: false, bg: null, ...o });
const geom = (panes: PaneGeom[] = []): Geometry => ({ W: 1700, H: 1000, dpr: 1, out: { x: 0, y: 0, w: 1200, h: 970 }, panes, protect: { solidTop: 970, fadeTop: 930, left: 0 }, cell: { w: 10, h: 18, size: 17, font: '17px Hack' } });
const T0 = 1_800_000_000_000;
function sky(s: Partial<WeatherState>, panes?: PaneGeom[]) {
  let now = T0;
  const state = new SkyState({ ...DEFAULT_STATE, weather: ' ', clock: 'day', sunU: 0.5, ...s }, { ...ALL_CATEGORIES }, geom(panes), () => now);
  return { state, run: (seconds: number) => { for (let i = 0; i < seconds * 30; i++) state.step((now += 1000 / 30), 1 / 30); } };
}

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
    for (let i = 0; i < 30 * 30; i++) r.step(1 / 30, H);
    expect(r.at(500)).toBeCloseTo(400, 0);
    expect(r.moving).toBe(false);
  });
  it('asks for fewer pictures the slower its edge goes, and for none when it stands', () => {
    const r = new Reach();
    r.rows([500, 900], H);
    r.rows([500, 300], H);
    r.step(0.05, H);
    expect(r.fps).toBeGreaterThan(20);
    let [asked, last] = [0, r.fps];
    for (let i = 0; i < 2000 && r.moving; i++) {
      r.step(0.05, H);
      expect(r.fps).toBeLessThanOrEqual(last);
      last = r.fps;
      asked += Math.min(20, Math.max(2, r.fps)) * 0.05;
    }
    r.step(0.05, H);
    expect(r.fps).toBe(0);
    // (Twenty a second for as long as it moves were over 400.)
    expect(asked).toBeLessThan(220);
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
