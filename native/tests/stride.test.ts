import { describe, expect, it } from 'vitest';
import { Camera } from '../core/map3d/camera';
import { Lamp, Stride } from '../core/map3d/stride';
import { defaultView } from '../../src/map/view';

/** Steps to the east this far apart (s), from 0.5 s on; what is seen in every picture. */
const walk = (apart: readonly number[], fps: number, zoom = 1): { t: number; since: number; room: number; icon: number; view: number; on: boolean }[] => {
  const s = new Stride();
  const cam = new Camera();
  cam.resize(500, 415, 2);
  let t0 = 0.5;
  const at = apart.map((d) => (t0 += d));
  const out = [];
  for (let i = 0; i / fps < t0 + 2; i++) {
    const t = i / fps;
    const k = at.filter((a) => a <= t).length;
    const goes = s.step(k, k + 0.5, 0.5, 1 / fps);
    const on = cam.step({ ...defaultView(), x: k + 0.5, y: 0.5, zoom }, 1 / fps, i === 0) || goes;
    out.push({ t, since: t - (at[k - 1] ?? 0), room: k + 0.5, icon: s.x, view: cam.x, on });
  }
  return out;
};
/** As they come in the game: every quarter or half second, now and then one more (notes/lab/walking.md). */
const RIDE = [0, 0.5, 0.49, 0.51, 0.5, 0.75, 0.5, 0.5, 0.48, 0.52, 0.5, 0.25, 0.5, 0.5];
const TUNNEL = [0, 0.25, 0.25, 0.24, 0.26, 0.5, 0.25, 0.25, 0.25, 0.75, 0.25, 0.24, 0.26, 0.25];
const FAST = Array.from({ length: 20 }, () => 0.125);

describe("one's own icon", () => {
  it('is in its room within 90 ms of every step, at every pace, and stands there', () => {
    for (const apart of [RIDE, TUNNEL, FAST]) for (const fps of [30, 60]) for (const p of walk(apart, fps)) {
      expect(p.icon).toBeLessThanOrEqual(p.room);
      if (p.since >= 0.09) expect(p.icon).toBe(p.room);
    }
  });
  it('has the land glide after it: evenly, never back, and to rest', () => {
    for (const apart of [RIDE, TUNNEL]) {
      const p = walk(apart, 60);
      const by = p.slice(1).map((q, i) => (q.view - p[i]!.view) * 44);
      expect(Math.min(...by)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...by.slice(1).map((v, i) => Math.abs(v - by[i]!)))).toBeLessThan(1.1);
      const end = p[p.length - 1]!;
      expect([end.view, end.on]).toEqual([end.room, false]);
    }
  });
  it('stays inside the picture, however large the rooms are', () => {
    for (const zoom of [0.5, 1, 2.5, 5]) for (const apart of [RIDE, TUNNEL]) {
      const most = Math.max(...walk(apart, 60, zoom).map((q) => (q.icon - q.view) * 44 * zoom));
      expect(most).toBeLessThan(0.85 * (415 / 2));
    }
  });
  it('is there at once when it is far, and where nobody was', () => {
    const s = new Stride();
    expect(s.step(1, 5.5, 5.5, 0.016)).toBe(false);
    expect(s.x).toBe(5.5);
    expect(s.step(2, 25.5, 5.5, 0.016)).toBe(false);
    expect(s.x).toBe(25.5);
  });
});

describe('the lantern', () => {
  it('is with who runs within an eighth of a second, never past them, and seen to go there', () => {
    for (const fps of [30, 60, 144]) {
      const l = new Lamp();
      l.step(0.5, 0.5, 1 / fps);
      expect(l.x).toBe(0.5);
      let [t, last] = [0, 0.5];
      while (t < 0.125) {
        l.step(1.5, 0.5, 1 / fps);
        t += 1 / fps;
        expect(l.x).toBeGreaterThan(last), expect(l.x).toBeLessThanOrEqual(1.5);
        last = l.x;
      }
      expect(1.5 - l.x).toBeLessThan(0.06);
    }
  });
  it('is at once where one is after a leap, and after nobody was there', () => {
    const l = new Lamp();
    l.step(0.5, 0.5, 0.01);
    expect(l.step(40.5, 0.5, 0.01)).toBe(false);
    expect(l.x).toBe(40.5);
    l.out();
    l.step(41.5, 0.5, 0.01);
    expect(l.x).toBe(41.5);
  });
});
