import { describe, expect, it } from 'vitest';
import { Camera } from '../core/map3d/camera';
import { Stride } from '../core/map3d/stride';
import { defaultView } from '../../src/map/view';

/** Steps to the east at these times (s); what is seen in every picture. */
const walk = (at: readonly number[], fps: number, more = 1.5): { t: number; room: number; icon: number; view: number; on: boolean }[] => {
  const s = new Stride();
  const cam = new Camera();
  cam.resize(500, 415, 2);
  const out = [];
  for (let i = 0; i / fps < at[at.length - 1]! + more; i++) {
    const t = i / fps;
    const room = at.filter((a) => a <= t).length;
    const goes = s.step(room, room + 0.5, 0.5, 1 / fps);
    const on = cam.step({ ...defaultView(), x: room + 0.5, y: 0.5, zoom: 1 }, 1 / fps, i === 0, s) || goes;
    out.push({ t, room: room + 0.5, icon: s.x, view: cam.x, on });
  }
  return out;
};
const uneven = (rate: number, n = 60): number[] => {
  let t = 0.5;
  return Array.from({ length: n }, (_, i) => (t += (1 / rate) * (1 + 0.3 * Math.sin(i * 12.9 + 1))));
};
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

describe("one's own icon", () => {
  it('is through a single step within 90 ms, never past the room, and the view comes after', () => {
    for (const fps of [30, 60]) {
      const p = walk([0.5], fps);
      const there = p.find((q) => q.icon > 1.45)!.t - 0.5;
      expect(there).toBeLessThan(0.091);
      expect(Math.max(...p.map((q) => q.icon))).toBeLessThanOrEqual(1.5);
      expect(Math.max(...p.map((q) => q.view))).toBeLessThanOrEqual(1.52);
      expect(p.find((q) => q.t > 0.58)!.view).toBeLessThan(1.1);
      expect(p[p.length - 1]!.on).toBe(false);
      expect(p[p.length - 1]!.view).toBeCloseTo(1.5, 5);
    }
  });
  it('trails little in a run, all but stands still on the screen, and stops in its room', () => {
    for (const [rate, fps] of [[4, 60], [8, 60], [8, 30]] as const) {
      const at = uneven(rate);
      const p = walk(at, fps);
      const run = p.filter((q) => q.t > at[8]! && q.t < at[59]!);
      expect(mean(run.map((q) => q.room - q.icon))).toBeLessThan(0.85);
      // (Not nothing: the view does not hang on the icon, or the land would jerk. These steps are always 30 % off at the most uneven.)
      const ahead = run.map((q) => (q.icon - q.view) * 44);
      const shake = ahead.slice(1).map((a, i) => Math.abs(a - ahead[i]!)).sort((a, b) => a - b);
      expect(shake[shake.length >> 1]!).toBeLessThan(fps === 60 ? 0.4 : 0.8);
      expect(Math.max(...p.map((q) => q.icon - q.room))).toBeLessThan(0.051);
      const end = p[p.length - 1]!;
      expect([end.icon, end.on]).toEqual([end.room, false]);
    }
  });
  it('moves the land softly: at the end of a run, where it never goes back, and at a walk by hand', () => {
    const hand = (from: number, to: number): number[] => {
      let t = 0.5;
      return Array.from({ length: 24 }, (_, i) => (t += from + (to - from) * (0.5 + 0.5 * Math.sin(i * 12.9 + 1))));
    };
    for (const [at, most] of [[uneven(8, 30), 2], [uneven(4, 30), 1], [hand(0.4, 0.7), 0.5], [hand(0.33, 0.45), 0.5], [hand(0.25, 0.55), 0.7]] as const) {
      // (From the second step: the first, out of rest, the view follows in 0.18 s.)
      const p = walk(at, 60, 2).filter((q) => q.t > at[1]!);
      const by = p.slice(1).map((q, i) => (q.view - p[i]!.view) * 60);
      expect(Math.min(...by)).toBeGreaterThan(-0.15);
      expect(Math.max(...by.slice(1).map((v, i) => Math.abs(v - by[i]!)))).toBeLessThan(most);
    }
  });
  it('is in the room at once at every step of a walk by hand', () => {
    const at = Array.from({ length: 12 }, (_, i) => 0.5 + i * 0.41 + (i % 2 ? 0.02 : 0));
    const p = walk(at, 60);
    for (const a of at) {
      const q = p.find((r) => r.t > a + 0.09)!;
      expect(q.room - q.icon).toBeLessThan(0.05);
    }
  });
  it('comes back softly to the icon after a drag, with a step in between', () => {
    const s = new Stride();
    const cam = new Camera();
    cam.resize(500, 415, 2);
    const go = (room: number): number => {
      const was = cam.x;
      s.step(room, room + 0.5, 0.5, 1 / 60);
      cam.step({ ...defaultView(), x: room + 0.5, y: 0.5, zoom: 1 }, 1 / 60, false, s);
      return cam.x - was;
    };
    for (let i = 0; i < 10; i++) go(0);
    cam.pan({ ...defaultView(), x: 0.5, y: 0.5, zoom: 1 }, 200, 0);
    const by = [...Array.from({ length: 20 }, () => go(0)), ...Array.from({ length: 200 }, () => go(1))];
    expect(Math.max(...by.slice(1).map((v, i) => Math.abs(v - by[i]!) * 60))).toBeLessThan(6.5); // (6.2, as when the view went by itself.)
    expect(cam.x).toBeCloseTo(1.5, 5);
  });
});
