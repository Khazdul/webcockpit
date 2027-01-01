// The small life of the landscape's towns and its birds (core/map3d/land/small.ts, live.ts).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CLOTHES, FLOCKS, LEAVES, PIGEON, PIGEONS, SPARKS, flockAt, hangs, pigeonAt, pigeonsFrom, washing, weathercock } from '../core/map3d/land/small';
import { company } from '../core/map3d/land/live';
import { ridgeOf } from '../core/map3d/land/dusk/index';
import { homeModel } from '../core/map3d/land/dusk/houses';

it('has birds smaller than a crown, each beside the others as it is', () => {
  // (A bird reaches 0.95 of its size to each side.)
  for (const f of Object.values(FLOCKS)) expect(1.9 * f.size).toBeLessThan(0.45);
  const { prey, goose, gull, crow } = FLOCKS;
  const by = [prey.size, goose.size, gull.size, crow.size, PIGEONS.size];
  expect([...by].sort((a, b) => b - a)).toEqual(by);
  expect(new Set([...Object.values(FLOCKS).map((f) => f.kind as number), 1, PIGEON]).size).toBe(6);
});
it('has gulls by water, birds of prey over mountains, geese and crows elsewhere', () => {
  const who = (water: number, rock: number): Set<string> => new Set(Array.from({ length: 40 }, (_, i) => flockAt(water, rock, (i + 0.5) / 40)));
  expect(who(0, 0)).toEqual(new Set(['goose', 'crow']));
  expect(who(0.4, 0)).toContain('gull');
  expect(who(0, 0.6)).toContain('prey');
  expect(who(0, 0.6)).not.toContain('gull');
});
it('lets pigeons up from a roof seldom, and all come back to it', () => {
  for (let turn = 0; turn < 50; turn++) {
    const from = pigeonsFrom(turn);
    expect(from).toBeGreaterThan(0);
    expect(from + PIGEONS.last).toBeLessThan(PIGEONS.every);
    for (let i = 0; i < 12; i++) {
      expect(pigeonAt(turn, i, 0)).toBeNull();
      expect(pigeonAt(turn, i, PIGEONS.last + 0.8)).toBeNull();
      const seen = Array.from({ length: 200 }, (_, k) => pigeonAt(turn, i, (k / 200) * (PIGEONS.last + 0.8))).filter((p) => p !== null);
      for (const p of [seen[0]!, seen.at(-1)!]) expect(Math.hypot(p[0], p[1])).toBeLessThan(0.45);
      for (const p of seen) expect(Math.hypot(p[0], p[1])).toBeLessThan(3.6), expect(p[2]).toBeGreaterThan(-0.1);
    }
  }
  expect(PIGEONS.last / PIGEONS.every).toBeLessThan(0.25);
});
it('is rare: leaves and sparks are away most of the time', () => {
  for (const q of [LEAVES, SPARKS]) expect(Number(q.last) / (q.every + q.more / 2)).toBeLessThan(0.15);
});
it('has almost no triangles', () => {
  const [w, c] = [washing(), weathercock()];
  expect(w.length % 9).toBe(0);
  expect(w.length / 9).toBeLessThan(45);
  expect(c.length / 9).toBeLessThan(15);
  // Every cloth hangs from its line.
  for (const [x, wide, long] of CLOTHES) expect(hangs(x) - long).toBeGreaterThan(0.08), expect(Math.abs(x) + wide / 2).toBeLessThan(0.17);
});
it('puts a weathercock on the ridge, clear of the chimney', () => {
  for (const home of ['timber', 'gabled', 'cottage', 'shop'] as const) {
    const m = homeModel(home, true)!;
    const p = ridgeOf(m)!;
    expect(p[2], home).toBeGreaterThan(0.4);
    if (m.smoke) expect(Math.hypot(p[0] - m.smoke[0], p[1] - m.smoke[1]), home).toBeGreaterThan(0.08);
  }
});
it('asks for no picture of its own', () => {
  const live = readFileSync(new URL('../core/map3d/land/live.ts', import.meta.url), 'utf8');
  expect(live).toContain('if (!now.asks) return flies || Infinity;');
  expect(live).toMatch(/what === Puff\.LEAF \|\| what === Puff\.SMITH \|\| what === Puff\.MIST\) along\+\+;/);
  expect(live).toMatch(/Thing\.WASH \|\| s\[i\] === Thing\.COCK\) stands = true;/);
});

it('lets fireflies keep company: some together, many where it is good, seldom one alone', () => {
  const lots = Array.from({ length: 1000 }, (_, i) => i / 1000);
  const usual = lots.map((l) => company(l, false, false));
  expect(usual.filter((n) => n === 1).length).toBeLessThan(50);
  expect(new Set(usual)).toEqual(new Set([1, 5, 6, 7, 8, 9]));
  const good = lots.map((l) => company(l, true, false));
  expect(Math.max(...good)).toBe(16);
  expect(good.filter((n) => n > 10).length).toBeGreaterThan(400);
  expect(new Set(lots.map((l) => company(l, true, true)))).toEqual(new Set([2, 3, 4]));
});
