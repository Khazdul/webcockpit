import { expect, it } from 'vitest';
import { homeBox } from '../core/views/map-home';

const place = { x: 473, y: 273, r: 17 };
const at = { w: 500, h: 300, compass: null, place, taken: [], key: true };

it('the way back to the character stands in the place of the compass, or over it, and over what lies there', () => {
  expect(homeBox(at, 24)).toEqual({ x: 461, y: 261, w: 24, h: 24 });
  expect(homeBox({ ...at, compass: place }, 24)!.y).toBe(273 - 17 - 7 - 24);
  // The way's card reaches so far in a narrow pane only.
  expect(homeBox({ ...at, taken: [{ x: 5, y: 255, w: 400, h: 40 }] }, 24)!.y).toBe(261);
  expect(homeBox({ ...at, taken: [null, { x: 5, y: 255, w: 480, h: 40 }] }, 24)!.y).toBe(255 - 7 - 24);
  expect(homeBox({ ...at, h: 60, place: { ...place, y: 33 }, taken: [{ x: 5, y: 15, w: 480, h: 40 }] }, 24)).toBe(null);
});
