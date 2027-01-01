// Ice on the map's water: heard, kept, and out of the shader when there is none.
import { expect, it } from 'vitest';
import { Damp, dampOf, only, WEATHER_GLSL } from '../core/map3d/land/weather/glsl';

const COLD = dampOf(false, false, false, true);
import { Weather } from '../core/map3d/land/weather/state';

const winter = { wet: 0, snow: 0, outside: 1, strikes: 0, snowLies: 0, frost: 1, ice: 1 };
it('costs nothing where there is none', () => {
  expect(WEATHER_GLSL).toMatch(/^uniform vec4 uIce;/m);
  for (const damp of [Damp.NONE, Damp.WET, Damp.ANY]) expect(only(damp, WEATHER_GLSL)).toMatch(/^const vec4 uIce = vec4\(0\.0\);/m);
  for (const damp of [COLD, Damp.ALL]) expect(only(damp, WEATHER_GLSL)).toMatch(/^uniform vec4 uIce;/m);
  // (Ice alone brings no flash or mist.)
  expect(only(COLD, WEATHER_GLSL)).not.toMatch(/^uniform vec4 (uFlash|uValley)/m);
});
it('comes and goes slowly, the land drawn again meanwhile', () => {
  const w = new Weather(() => 0.5, () => 0);
  w.step({ ...winter, ice: 0 }, 0.1);
  w.step(winter, 1);
  expect(w.ice).toBeGreaterThan(0);
  expect(w.ice).toBeLessThan(0.2);
  void w.wait;
  w.step(winter, 1);
  expect(w.wait).toBeLessThan(1000);
  // (Under a roof nothing is told of the land.)
  const was = w.ice;
  w.step({ ...winter, outside: 0, ice: 0 }, 5);
  expect(w.ice).toBe(was);
});
