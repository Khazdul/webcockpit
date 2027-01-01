// "Entering Moria" over the map (views/map-title.ts), and the fog on a place's own map.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { Field } from '../core/fog/field';
import { areasOf, mapOf } from '../core/map3d/areas';
import { MapTitle, titleAt, titleBox } from '../core/views/map-title';

const make = () => {
  let now = 1000;
  const title = new MapTitle({ now: () => now, wake: () => {}, fights: () => false, clear: () => {} });
  const of = title as unknown as { now: { at: number } | null; made: { name: string; till: number } | null; seen(at: number): number };
  return { title, of, wait: (ms: number) => (now += ms), seen: () => of.seen(now), now: () => now };
};
const [RIVENDELL, OUT] = [['rivendell', 'Rivendell', true], [null, '', false]] as const;

it('comes slowly after a moment, stands, and goes more slowly yet', () => {
  expect([0, 400, 500].map(titleAt)).toEqual([0, 0, 0]);
  expect(titleAt(1100)).toBeCloseTo(0.5, 5);
  expect([1700, 3000, 4700].map(titleAt)).toEqual([1, 1, 1]);
  expect(titleAt(5450)).toBeCloseTo(0.5, 5);
  expect(titleAt(6200)).toBe(0);
});
it('comes every time one enters', () => {
  const w = make();
  for (let i = 0; i < 3; i++) {
    w.title.entered(...RIVENDELL);
    expect(w.seen()).toBe(0);
    w.wait(2000);
    expect(w.seen()).toBe(1);
    w.title.entered(...OUT);
    w.wait(1400);
    expect(w.seen()).toBe(0);
  }
  // (Not in a fight, nor when one only looks: the thread says so.)
  w.title.entered('rivendell', 'Rivendell', false);
  w.wait(2000);
  expect(w.seen()).toBe(0);
});
it('stands still for who hops over the gate, and never leaps', () => {
  for (const pace of [120, 250, 500, 690, 900, 1200]) {
    const w = make();
    w.title.entered(...RIVENDELL);
    let was = 0;
    let most = 0;
    let least = 1;
    for (let t = 0, inside = true; t < 9000; t += 10) {
      if (t && t % pace < 10) w.title.entered(...((inside = !inside) ? RIVENDELL : OUT));
      w.wait(10);
      most = Math.max(most, Math.abs(w.seen() - was));
      was = w.seen();
      if (t > 2500 && t < 4500) least = Math.min(least, was);
    }
    expect(most, String(pace)).toBeLessThan(0.03);
    // (So quick that it has not begun: nothing at all; else it stands.)
    if (pace === 690) expect(least, String(pace)).toBe(1);
  }
});
it('is gone soon with the character, sooner when they only look out, and names what is being made only when it is looked at', () => {
  const w = make();
  w.title.entered('moria', 'Moria', true);
  w.title.sides({ shows: 'moria', owns: 'moria', making: '' });
  w.wait(2000);
  expect(w.seen()).toBe(1);
  // Out by the button: they are there still.
  w.title.entered(...OUT);
  w.title.sides({ shows: 'land', owns: 'moria', making: '' });
  w.wait(300);
  expect(w.seen()).toBeCloseTo(0.5, 5);
  w.wait(1000);
  w.title.entered('moria', 'Moria', true);
  w.wait(2000);
  w.title.sides({ shows: 'moria', owns: 'rivendell', making: 'rivendell' });
  w.wait(690);
  expect(w.seen()).toBe(1);
  w.wait(700);
  expect(w.seen()).toBe(0);
  expect(w.of.made).toBe(null); // (They are there: the title says so.)
  w.title.sides({ shows: 'land', owns: 'land', making: 'bree' });
  expect(w.of.made?.name).toBe('Bree');
  w.title.sides({ shows: 'bree', owns: 'land', making: '' });
  expect(w.of.made?.till).toBe(w.now());
});
it('stands at the top in the middle, under what lies there', () => {
  expect(titleBox(600, 10, 200, 24, [null, { x: 6, y: 12, w: 50, h: 24 }])).toEqual({ x: 200, y: 18, w: 200, h: 24 });
  expect(titleBox(260, 10, 200, 24, [{ x: 6, y: 12, w: 50, h: 24 }])).toEqual({ x: 30, y: 44, w: 200, h: 24 });
});

it("the fog of a place's map knows nothing of the rooms that are not on it", async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  const areas = areasOf(map);
  const moria = areas.list.find((a) => a.place.id === 'moria')!;
  const own = mapOf(map, areas, moria);
  const all = new Set<number>(moria.rooms);
  const field = new Field(own, 0, (r) => (all.has(r) ? 1 : 0));
  while (field.step(1, true)) {}
  const r = moria.rooms.find((q) => own.z[q] === 0)!;
  expect(field.at(own.x[r]! + 0.5, own.y[r]! + 0.5)).toBeGreaterThan(0.5);
  field.changed(Array.from({ length: map.roomCount }, (_, i) => i));
  expect(field.w * field.h).toBeLessThan(400_000);
});
