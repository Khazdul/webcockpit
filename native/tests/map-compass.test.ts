import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paneTheme } from '../../src/panes/pane-theme';
import { defaultSettings } from '../../src/settings/types';
import { defaultView, pxPerRoom } from '../../src/map/view';
import { LAB, type Lab, LabStore } from '../core/lab';
import { lab } from '../core/lab-now';
import { Camera, type Facing } from '../core/map3d/camera';
import { compassBox, compassUp, litAt, onRound, roseBox, turnedTo } from '../core/map3d/compass';
import { Scene } from '../core/scene';
import { CLOSES, type CompassAt, CompassRose, OPENS } from '../core/views/map-compass';
import { type FinderEnv, MapFinder } from '../core/views/map-finder';
import { homeBox } from '../core/views/map-home';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, _k: number, t: string) => t.length * size * 0.6 } });
const DEG = Math.PI / 180;
const view = { ...defaultView(), x: 400, y: -60, zoom: 0.7 };

describe('the camera from straight above', () => {
  /** Hills of up to 4 rooms. */
  const hills = (x: number, y: number): number => 2 + 2 * Math.sin(x * 0.7) * Math.cos(y * 0.5);
  const made = (ground = hills, tilt?: number): Camera => {
    const cam = new Camera(ground, 4);
    cam.setGround(ground, 4, tilt);
    cam.resize(850, 550, 2);
    cam.step(view, 0, true);
    return cam;
  };
  const rest = (cam: Camera, v = view): number => {
    let n = 0;
    while (cam.step(v, 1 / 60)) if (++n > 300) throw new Error('never at rest');
    return n / 60;
  };
  const top: Facing = { heading: 0, top: true };

  it('is 90 degrees exactly at every zoom, near and far', () => {
    for (const tilt of [undefined, 44]) {
      const cam = made(hills, tilt);
      cam.face(top);
      rest(cam);
      for (const zoom of [2, 0.7, 0.2, 0.05, 0.02]) {
        cam.step({ ...view, zoom }, 0, true);
        expect(cam.pitch).toBe(Math.PI / 2);
        expect(cam.ahead[2]).toBe(-1);
      }
      cam.face({ heading: 0, top: false });
      cam.step(view, 0, true);
      expect(cam.pitch).toBeCloseTo(50 * DEG, 10);
    }
  });
  it('goes there calmly, without turning back, and nothing grows where one looks', () => {
    const cam = made();
    cam.face(top);
    let was = cam.pitch;
    let t = 0;
    let near = 0;
    while (cam.step(view, 1 / 60)) {
      t += 1 / 60;
      expect(cam.pitch).toBeGreaterThanOrEqual(was);
      if (!near && cam.pitch > 87 * DEG) near = t;
      was = cam.pitch;
      expect(cam.scaleAt(cam.project(cam.x, cam.y, cam.z)!.d)).toBeCloseTo(pxPerRoom(0.7, 0), 3);
    }
    expect(near).toBeGreaterThan(0.25);
    expect(near).toBeLessThan(0.45);
  });
  it('turns to whole quarters the short way round, and keeps the slant or the top', () => {
    for (const isTop of [false, true]) {
      const cam = made();
      cam.face({ heading: 270, top: isTop });
      let least = 0;
      while (cam.step(view, 1 / 60)) least = Math.min(least, cam.yaw);
      // (West up is a quarter to the one side, not three to the other.)
      expect(Math.abs(cam.yaw)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
      expect(least).toBeGreaterThan(-0.01);
      const at = (x: number, y: number) => cam.project(400 + x, -60 + y, cam.z)!;
      expect(at(-1, 0).x).toBeCloseTo(425, 3);
      expect(at(-1, 0).y).toBeLessThan(275);
      expect(cam.facing).toEqual({ heading: 270, top: isTop });
      expect(cam.above).toBe(isTop ? 1 : 0);
      cam.face({ heading: 180, top: isTop });
      rest(cam);
      expect(at(0, -1).x).toBeCloseTo(425, 3);
      expect(at(0, -1).y).toBeLessThan(275);
    }
  });
  it('drags, zooms at the pointer and finds the ground as in the slant', () => {
    for (const heading of [0, 90, 180, 270]) {
      const cam = made(() => 0);
      cam.face({ heading, top: true });
      rest(cam);
      const g = cam.groundAt(600, 160)!;
      const v = cam.pan(view, 40, -25);
      cam.step(v, 0, true);
      let p = cam.project(g.x, g.y, 0)!;
      expect([p.x, p.y]).toEqual([expect.closeTo(640, 1), expect.closeTo(135, 1)]);
      cam.step(cam.zoomAt(v, 3, 640, 135), 0, true);
      p = cam.project(g.x, g.y, 0)!;
      expect([p.x, p.y]).toEqual([expect.closeTo(640, 1), expect.closeTo(135, 1)]);
      const q = cam.outside(g.x, g.y, 0);
      expect(q).toBe(null);
      // What is far to the east lies where east is.
      const o = cam.outside(cam.x + 500, cam.y, 0)!;
      const l = Math.hypot(o.u, o.v);
      expect([o.u / l, o.v / l].map(Math.round).map(Math.abs)).toEqual(heading % 180 ? [0, 1] : [1, 0]);
    }
  });
  it('has rooms in straight rows of one size, on hills too, and finds them', () => {
    const cam = made();
    cam.lift = 0.4;
    cam.face(top);
    rest(cam);
    const s = cam.scale;
    for (const [dx, dy] of [[4, 0], [-4, 2], [3, -2], [0, 2]] as const) {
      const [x, y] = [cam.x + dx, cam.y + dy];
      const p = cam.project(x, y, 0.4 * hills(x, y))!;
      expect(Math.hypot(p.x - 425 - dx * s, p.y - 275 + dy * s)).toBeLessThan(0.1 * s);
      const g = cam.groundAt(p.x, p.y)!;
      expect(Math.hypot(g.x - x, g.y - y)).toBeLessThan(0.02);
    }
  });
  it('sees all of it when it is far away', () => {
    const cam = made(() => 0);
    cam.resize(2560, 1440, 1);
    cam.face(top);
    cam.step({ ...view, zoom: 0.02 }, 0, true);
    expect(cam.far).toBeGreaterThan(cam.distance);
  });
  it('is left by a hand that tilts it, from where it is, and not by one that turns it', () => {
    const cam = made();
    cam.face(top);
    rest(cam);
    for (let i = 0; i < 60; i++) cam.turn(5, i % 2 ? -2 : 1);
    expect(cam.facing.top).toBe(true);
    expect(cam.facing.heading).not.toBe(0);
    let was = cam.pitch;
    for (let i = 0; i < 20; i++) {
      cam.turn(0, -5);
      cam.step(view, 1 / 60);
      expect(was - cam.pitch).toBeLessThan(0.03);
      was = cam.pitch;
    }
    expect(cam.facing.top).toBe(false);
    expect(cam.pitch).toBeLessThan(75 * DEG);
  });
  it('comes back to the slant that the hand gave it, but not to one as steep as the top itself', () => {
    const cam = made();
    cam.turn(0, -60);
    cam.step(view, 0, true);
    const own = cam.pitch;
    cam.face(top);
    rest(cam);
    cam.face({ heading: 0, top: false });
    rest(cam);
    expect(cam.pitch).toBeCloseTo(own, 6);
    cam.face({ heading: 0, top: false }, true);
    rest(cam);
    expect(cam.pitch).toBeCloseTo(50 * DEG, 6);
    cam.turn(0, 900);
    expect(cam.pitch).toBeCloseTo(Math.PI / 2, 9);
    // (A letter keeps it.)
    cam.face({ heading: 90, top: false });
    rest(cam);
    expect(cam.pitch).toBeCloseTo(Math.PI / 2, 9);
    cam.face({ heading: 90, top: true });
    cam.face({ heading: 90, top: false });
    rest(cam);
    expect(cam.pitch).toBeCloseTo(50 * DEG, 6);
  });
  it('north when all is as from the start does nothing', () => {
    const cam = made();
    cam.face({ heading: 0, top: false }, true);
    expect(cam.step(view, 1 / 60)).toBe(false);
    expect(cam.turned).toBe(false);
  });
});

describe('where it lies', () => {
  it('the rose is wholly in the pane, covers the coin where it can, and is left out where it would be too small', () => {
    for (const [w, h] of [[1300, 800], [300, 200], [130, 120], [90, 400], [400, 82]] as const) {
      const [c, r] = [compassBox(w, h), roseBox(w, h, 14)!];
      expect(r.x - r.r).toBeGreaterThanOrEqual(6);
      expect(r.y - r.r).toBeGreaterThanOrEqual(6);
      expect(r.x + r.r).toBeLessThanOrEqual(w - 6);
      expect(r.y + r.r).toBeLessThanOrEqual(h - 6);
      expect(onRound(r, c.x, c.y)).toBe(true);
    }
    expect(roseBox(70, 400, 14)).toBe(null);
  });
  it('the coin stands over what lies in its corner, and the way home over the coin', () => {
    expect(compassUp(500, 300, [null, { x: 5, y: 255, w: 200, h: 40 }])).toBe(0);
    const way = { x: 5, y: 255, w: 480, h: 40 };
    const up = compassUp(500, 300, [way]);
    const c = compassBox(500, 300, up);
    expect(c.y + c.r).toBeLessThan(255);
    expect(homeBox({ w: 500, h: 300, compass: c, place: c, taken: [way], key: true }, 24)!.y).toBe(c.y - 17 - 7 - 24);
    // (No room over it.)
    expect(compassUp(300, 60, [{ x: 5, y: 15, w: 290, h: 40 }])).toBe(0);
  });
  it('a letter keeps the top, and TOP the letter', () => {
    expect(turnedTo({ heading: 0, top: true }, 'w')).toEqual({ heading: 270, top: true });
    expect(turnedTo({ heading: 90, top: false }, 'top')).toEqual({ heading: 90, top: true });
    expect(turnedTo({ heading: 90, top: true }, 'top')).toEqual({ heading: 90, top: false });
    expect(litAt({ heading: 90, top: true })).toEqual(['e', 'top']);
    expect(litAt({ heading: 37, top: false })).toEqual([]);
  });
});

describe('the rose', () => {
  const st = defaultSettings();
  const t = paneTheme(st, 'map', true);
  const cell = { w: 8, h: 16, dpr: 1 };
  const setup = () => {
    let now = 1000;
    let facing: Facing = { heading: 0, top: false };
    const [turn, tell] = [vi.fn((to: Facing) => void (facing = to)), vi.fn()];
    const r = new CompassRose({ now: () => now, changed: () => {}, turn, tell, hush: () => {} });
    const at = (more: Partial<CompassAt> = {}): CompassAt => ({ w: 640, h: 480, taken: [], there: true, busy: false, ...more });
    /** After `ms`, with the pointer there (px). */
    const draw = (ms: number, p: [number, number] | null, more: Partial<CompassAt> = {}): Scene => {
      now += ms;
      const s = new Scene(cell, 'dock', null, false, true, p && { x: p[0] / cell.w, y: p[1] / cell.h });
      r.step(s, at(more));
      r.draw(s, at(more), facing, false, t, st);
      return s;
    };
    const press = (s: Scene, x: number, y: number): void => {
      const h = s.hots.findLast((q) => x >= q.x * cell.w && x < (q.x + q.w) * cell.w && y >= q.y * cell.h && y < (q.y + q.h) * cell.h);
      h?.go?.();
    };
    return { r, draw, press, turn, tell, facing: () => facing };
  };
  const [c, big] = [compassBox(640, 480), roseBox(640, 480, (0.88 * 8) / 0.60205)!];
  const on: [number, number] = [c.x, c.y];
  beforeEach(() => void vi.useFakeTimers());

  it('opens when the pointer has rested on the coin, not for a hand that passes by', () => {
    const { r, draw, tell } = setup();
    draw(0, on);
    draw(OPENS - 40, [300, 200]);
    draw(100, on);
    draw(OPENS - 10, on);
    expect(r.open).toBe(false);
    draw(20, on);
    expect(r.open).toBe(true);
    expect(tell).toHaveBeenLastCalledWith(true, 0);
    // (It stays while the pointer is on it, and for a moment after.)
    draw(5000, [big.x - 40, big.y]);
    draw(10, [200, 200]);
    draw(CLOSES - 20, [200, 200]);
    draw(0, [big.x, big.y]);
    draw(10, null);
    draw(CLOSES - 20, null);
    expect(r.open).toBe(true);
    draw(40, null);
    expect(r.open).toBe(false);
    for (let i = 0; i < 8; i++) draw(20, null);
    expect(draw(20, null).above).toEqual([]);
  });
  it('takes no press where a card lies over the coin in a low pane', () => {
    const { draw } = setup();
    for (const [w, h] of [[640, 100], [640, 70]] as const) {
      const k = compassBox(w, h);
      const card = { x: k.x - 60, y: 0, w: 120, h };
      expect(draw(0, null, { w, h, taken: [card] }).hots).toEqual([]);
      expect(draw(0, null, { w, h }).hots.length).toBe(1);
    }
  });
  it('a press on the coin opens it at once; those on the rose turn the map, and none goes through it', () => {
    const { r, draw, press, turn } = setup();
    press(draw(0, on), ...on);
    expect(r.open).toBe(true);
    const at = (u: number, v: number): [number, number] => [big.x + u * big.r, big.y + v * big.r];
    const go = (u: number, v: number): Scene => {
      const s = draw(20, at(u, v));
      press(s, ...at(u, v));
      return s;
    };
    go(0.7, 0);
    expect(turn).toHaveBeenLastCalledWith({ heading: 90, top: false }, false);
    go(0, 0);
    expect(turn).toHaveBeenLastCalledWith({ heading: 90, top: true }, false);
    go(-0.7, 0);
    expect(turn).toHaveBeenLastCalledWith({ heading: 270, top: true }, false);
    go(0, 0);
    expect(turn).toHaveBeenLastCalledWith({ heading: 270, top: false }, false);
    go(0, -0.7);
    go(0, -0.7);
    expect(turn).toHaveBeenLastCalledWith({ heading: 0, top: false }, true);
    const n = turn.mock.calls.length;
    const s = go(0.5, 0.5);
    expect(turn).toHaveBeenCalledTimes(n);
    // (Something of the rose's is there: the map does not get the press.)
    for (let a = 0; a < 6; a += 0.2) {
      const [x, y] = at(0.97 * Math.cos(a), 0.97 * Math.sin(a));
      expect(s.hots.some((q) => x >= q.x * cell.w && x < (q.x + q.w) * cell.w && y >= q.y * cell.h && y < (q.y + q.h) * cell.h)).toBe(true);
    }
  });
  it('is not there on the flat map, nor opened by a hand that drags the map over it', () => {
    const { r, draw } = setup();
    expect(draw(0, on, { there: false }).hots).toEqual([]);
    draw(0, on, { busy: true });
    draw(500, on, { busy: true });
    expect(r.open).toBe(false);
  });
  it('in a pane too small for it the coin is the TOP', () => {
    const { r, draw, press, facing } = setup();
    const small = { w: 70, h: 300 };
    const s = draw(0, [43, 273], small);
    press(s, 43, 273);
    expect(r.open).toBe(false);
    expect(facing()).toEqual({ heading: 0, top: true });
  });
});

describe('remembered, and by command', () => {
  beforeEach(() => lab.update(structuredClone(LAB) as Lab));
  it('an old file begins north up in the slant, and one with nonsense in it too', () => {
    expect(new LabStore('{"map":{"style":"board"}}', () => {}).get().map).toMatchObject({ style: 'board', view: { heading: 0, top: false } });
    expect(new LabStore('{"map":{"view":{"heading":"east"}}}', () => {}).get().map.view).toEqual({ heading: 0, top: false });
    let kept = '';
    new LabStore(null, (text) => (kept = text)).update({ map: { view: { heading: 90, top: true } } });
    expect(new LabStore(kept, () => {}).get().map.view).toEqual({ heading: 90, top: true });
  });
  it('#map view says how it is and sets it', () => {
    let now: Facing = { heading: 0, top: false };
    const [said, looked, usual]: [string[], string[], unknown[]] = [[], [], []];
    const f = new MapFinder({ sys: (x: string) => said.push(x), view: (to?: Facing, u?: boolean) => (to && ((now = to), usual.push(u)), now) } as unknown as FinderEnv);
    f.look = (x) => void looked.push(x);
    f.command('view');
    expect(said.at(-1)).toBe('The maps in 3D are seen at a slant, north up. #map view top | slant | north | east | south | west changes it.');
    f.command('view top');
    expect(now).toEqual({ heading: 0, top: true });
    f.command('view East');
    expect(now).toEqual({ heading: 90, top: true });
    expect(said.at(-1)).toBe('The maps in 3D are seen from straight above, east up.');
    f.command('view slant west');
    expect([now, usual.at(-1)]).toEqual([{ heading: 270, top: false }, true]);
    f.command('view point');
    expect(looked).toEqual(['view point']);
    now = { heading: 37, top: false };
    f.command('view');
    expect(said.at(-1)).toContain('37 degrees up');
  });
});
