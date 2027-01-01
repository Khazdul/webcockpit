import { describe, expect, it } from 'vitest';
import { Beat } from '../core/map3d/beat';
import { Auto } from '../core/map3d/levels';

/** Draws for `s` seconds on a screen of `hz`, each picture `ms` long; which of the screen's pictures ours came on. */
function run(b: Beat, hz: number, ms: number, s: number, fps = 60, share = 0.4): number[] {
  const T = 1000 / hz, on: number[] = [];
  let now = 1000;
  for (const end = now + s * 1000; now < end; ) {
    b.began(now);
    const ready = now + ms;
    b.ended(ready);
    // (The compositor takes what lies there 3 ms before.)
    const n = Math.ceil((ready + 3) / T);
    on.push(n);
    b.screened(n * T, hz);
    b.settle(now, fps, share);
    // It asks when it is due and the last one has been seen; else at the next.
    let at = Math.max(ready, b.due(b.every * b.screen));
    while (at < n * T) at = b.next(at + 0.5 * T);
    now = at;
  }
  return on.slice(5);
}
const gaps = (on: number[]): number[] => [...new Set(on.slice(1).map((v, i) => v - on[i]!))];

describe('the beat of the map', () => {
  it('makes fewer pictures of a view on its way, and even ones, when too many come late; and more again later', () => {
    const b = new Beat();
    const screen = 1000 / 60;
    let shown = 1000;
    const go = (n: number, late: (i: number) => boolean): void => {
      for (let i = 0; i < n; i++) {
        b.screened((shown += screen * (b.stride + (late(i) ? 1 : 0))), 60);
        const at = b.next(shown + 1, true);
        b.began(at);
        b.ended(at + 6);
      }
    };
    go(200, (i) => i % 10 === 0);
    expect(b.stride).toBe(1);
    go(200, (i) => i % 2 === 0);
    expect(b.stride).toBe(2);
    // (Two of the screen's from one beginning to the next.)
    const at = b.next(shown + 1, true);
    b.began(at);
    expect(b.next(at + 7, true) - at).toBeGreaterThan(1.5 * screen);
    go(150, () => false);
    expect(b.stride).toBe(2);
    go(400, () => false);
    expect(b.stride).toBe(1);
  });
  it('says when what is begun now will be seen: by the screen, however uneven the beginnings are', () => {
    const b = new Beat();
    b.took = 5;
    b.screened(1000, 60);
    const at = [1003, 1019, 1034.5, 1052, 1068].map((t) => b.seen(t));
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeCloseTo(1000 / 60, 3);
    expect(at[0]!).toBeGreaterThan(1003);
  });
  it('draws for every picture of the screen where the card has time, and evenly', () => expect(gaps(run(new Beat(), 60, 4, 10))).toEqual([1]));
  it('draws for every other where it has not', () => {
    for (const ms of [9, 14, 24]) expect(gaps(run(new Beat(), 60, ms, 14).slice(60))).toEqual([2]);
  });
  it('goes on evenly, only slower, on a card that cannot', () => {
    expect(gaps(run(new Beat(), 60, 45, 14).slice(60))).toEqual([3]);
    // (And leaves the card free a good part of the time.)
    for (const g of gaps(run(new Beat(), 60, 220, 60).slice(20))) expect(Math.abs(g - 22.5)).toBeLessThan(2);
  });
  it('follows a quicker screen', () => {
    expect(gaps(run(new Beat(), 144, 1.5, 9, 1000, 1).slice(450))).toEqual([1]);
    expect(gaps(run(new Beat(), 144, 5, 5, 60, 0.8).slice(20))).toEqual([2]);
  });
  it('is not quick and slow by turns when the time is near the limit', () => {
    const b = new Beat();
    let turns = 0, was = 0;
    for (let i = 0, now = 0; i < 4000; i++, now += 33) {
      b.began(now);
      b.ended(now + 6.4 + 0.8 * Math.sin(i * 1.7));
      b.settle(now, 60, 0.4);
      if (b.every !== was) turns++, (was = b.every);
    }
    expect(turns).toBeLessThan(3);
  });
  it('lets a hand begin at once after a rest', () => {
    const b = new Beat();
    b.screened(500, 60);
    b.began(400);
    expect(b.next(5000)).toBe(5000);
  });
});

describe('auto', () => {
  const run = (a: Auto, ms: number, s: number, dots = 4.4e6, from = 0): number => {
    for (let t = from; t < from + s * 1000; t += 33) a.look(t, ms, dots);
    return a.fine;
  };
  it('stays where the card manages', () => {
    for (const ms of [6, 13, 25]) expect(run(new Auto(), ms, 60)).toBe(2);
  });
  it('goes down on a weak card, comes back once after a long quiet time, and then no more', () => {
    const a = new Auto();
    expect(run(a, 40, 9)).toBe(1);
    expect(run(a, 8, 50, 4.4e6, 1e5)).toBe(1);
    expect(run(a, 8, 30, 4.4e6, 1.5e5)).toBe(2);
    expect(run(a, 40, 9, 4.4e6, 2e5)).toBe(1);
    expect(run(a, 1, 200, 4.4e6, 3e5)).toBe(1);
  });
  it('goes down soon where pictures take far too long, to Low and no further', () => expect(run(new Auto(), 200, 8)).toBe(0));
  it('goes to Max on a strong card, never to Extreme', () => expect(run(new Auto(), 0.8, 60)).toBe(3));
  it('does not take a small picture for a strong card', () => expect(run(new Auto(), 2.6, 60, 0.83e6)).toBe(2));
});

it('keeps 30 a second though the time of the pictures wavers, as when the card clocks down', () => {
  const b = new Beat();
  const had = new Set<number>();
  for (let i = 0, x = 7; i < 3000; i++) {
    x = (x * 16807) % 2147483647;
    b.began(i * 33);
    b.ended(i * 33 + 22 + 9 * (x / 2147483647 - 0.5) * 2);
    const n = Math.round(b.settle(i * 33, 60, 0.75) / b.screen);
    if (i > 60) had.add(n);
  }
  expect([...had]).toEqual([2]);
});

it('leaves a weak card time for the text', () => {
  const b = new Beat();
  for (let t = 0; t < 20; t++) {
    b.began(t * 1000);
    b.ended(t * 1000 + 90);
  }
  expect(b.settle(20000, 1000, 1)).toBeGreaterThan(130);
});
