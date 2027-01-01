// Walking: the view goes at an even pace while room comes after room (core/map3d/camera.ts).
import { describe, expect, it } from 'vitest';
import { Camera } from '../core/map3d/camera';

describe('the view while one walks', () => {
  const walk = (apart: number, rooms: number): number[] => {
    const c = new Camera();
    c.resize?.(500, 400, 2);
    let x = 0, last = 0;
    const v = { x: 0, y: 0, zoom: 1 };
    c.step(v, 0);
    const went: number[] = [];
    for (let t = 0, next = 0; t < rooms * apart; t += 1 / 60) {
      if (t >= next) [x, next] = [x + 1, next + apart];
      c.step({ ...v, x }, 1 / 60);
      const at = (c as unknown as { sx: { at: number } }).sx.at;
      went.push(at - last);
      last = at;
    }
    return went;
  };
  it('goes evenly when the rooms come evenly', () => {
    for (const apart of [0.25, 0.45]) {
      const late = walk(apart, 14).slice(-Math.round((4 * apart) / (1 / 60)));
      expect(Math.max(...late) / Math.min(...late)).toBeLessThan(2.2);
    }
  });
  it('is as quick as ever at a single step', () => {
    const w = walk(1.5, 1);
    expect(w.slice(0, 30).reduce((a, b) => a + b, 0)).toBeGreaterThan(0.94);
  });
});
