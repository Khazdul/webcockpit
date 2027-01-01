import { expect, it } from 'vitest';
import { paneTheme } from '../../src/panes/pane-theme';
import { defaultSettings } from '../../src/settings/types';
import { Scene } from '../core/scene';
import { type SideAt, SideButton, sideBox, sideWord } from '../core/views/map-side';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, _k: number, t: string) => t.length * size * 0.6 } });
const [wide, d] = [100, 24];
const at = (w: number, taken: SideAt['taken'] = [], h = 300): SideAt => ({ w, h, taken, key: true });
const [less, low] = [80, 19];
const put = (a: SideAt) => sideBox(a, [{ w: wide, h: d }, { w: less, h: low }]);

it('says where a press leads', () => {
  expect(sideWord({ shows: 'moria', owns: 'moria' })).toBe('World map');
  // (Looked at from the land, by the search or a press on a gate.)
  expect(sideWord({ shows: 'moria', owns: 'land' })).toBe('World map');
  expect(sideWord({ shows: 'land', owns: 'rivendell' })).toBe('Rivendell');
});
it('stands in the lower left corner', () => {
  expect(put(at(500))).toEqual({ box: { x: 8, y: 268, w: wide, h: d }, size: 0 });
});
it('goes over what lies there, and beside what is tall', () => {
  const way = { x: 4, y: 256, w: 480, h: 40 };
  expect(put(at(500, [null, way]))).toEqual({ box: { x: 8, y: 226, w: wide, h: d }, size: 0 });
  // (Two, one over the other, whichever is told first.)
  const legend = { x: 8, y: 200, w: 90, h: 50 };
  for (const q of [[way, legend], [legend, way]]) expect(put(at(500, q))!.box).toMatchObject({ x: 8, y: 170 });
  expect(put(at(500, [{ x: 6, y: 6, w: 200, h: 290 }]))).toEqual({ box: { x: 212, y: 268, w: wide, h: d }, size: 0 });
});
it('has smaller words where there is less room, then none, and covers nothing', () => {
  const tall = (x: number) => ({ x, y: 60, w: 60, h: 240 });
  expect(put(at(200, [tall(100)]))).toEqual({ box: { x: 8, y: 273, w: less, h: low }, size: 1 });
  expect(put(at(120, [tall(60)]))).toBe(null);
  expect(put(at(120, [{ x: 60, y: 200, w: 60, h: 100 }]))!.box.y).toBe(170);
  expect(put(at(312, [{ x: 6, y: 6, w: 300, h: 290 }]))).toBe(null);
});
it('is seen and takes a press only while the pointer is over the map, and keeps its place', () => {
  const st = defaultSettings();
  const t = paneTheme(st, 'map', true);
  const view = { w: 8, h: 16, dpr: 1 };
  const b = new SideButton({ wake: () => {}, press: () => {}, hush: () => {} });
  b.sides = { shows: 'moria', owns: 'moria' };
  const draw = (pointer: { x: number; y: number } | null): { s: Scene; box: unknown } => {
    const s = new Scene(view, 'dock', null, false, true, pointer);
    return { s, box: b.render(s, at(500), t, st) };
  };
  const away = draw(null);
  expect([away.s.above.length, away.s.hots.length]).toEqual([0, 0]);
  const over = draw({ x: 40, y: 3 });
  expect([over.s.above.length, over.s.hots.length]).toEqual([1, 1]);
  expect(over.box).toEqual(away.box);
  for (let i = 0; i < 8; i++) draw({ x: 40, y: 3 });
  // (It fades, and takes nothing while it does.)
  const gone = draw(null);
  expect([gone.s.above.length, gone.s.hots.length]).toEqual([1, 0]);
  for (let i = 0; i < 8; i++) draw(null);
  expect(draw(null).s.above.length).toBe(0);
});
