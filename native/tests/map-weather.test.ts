import { describe, expect, it } from 'vitest';
import { NOON, lightOf } from '../core/map3d/light';
import { valley } from '../core/map3d/land/weather';
import { hollows } from '../core/map3d/land/weather/hollows';
import { Fall, Weather, flashAt } from '../core/map3d/land/weather/state';
import { whole } from '../core/map3d/slow';
import { T } from '../core/map3d/world';

const sky = (o: object) => lightOf({ ...NOON, ...o });
const run = (w: Weather, l: ReturnType<typeof sky>, seconds: number, each: (t: number) => void = () => {}) => {
  for (let t = 0; t < seconds; t += 0.05) {
    w.step(l, 0.05);
    each(t);
  }
};

describe('the weather on the Landscape', () => {
  it('is there at once when the map is opened in it', () => {
    const w = new Weather();
    w.step(sky({ weather: '"' }), 0);
    expect([w.wet, w.rain.now]).toEqual([1, 1]);
    const s = new Weather();
    s.step(sky({ weather: '*' }), 0);
    expect(s.lying).toBe(1);
    expect(s.wait).toBeLessThan(Infinity);
    s.step(sky({ weather: '*' }), 0.1);
    expect(s.wait).toBe(Infinity);
  });
  it('comes over the picture, soaks the ground and is long in drying', () => {
    const w = new Weather();
    w.step(sky({}), 0);
    const rain = sky({ weather: '"' });
    run(w, rain, 2);
    expect(w.rain.now).toBeGreaterThan(0.1);
    expect(w.rain.now).toBeLessThan(0.5);
    run(w, rain, 28);
    expect(w.wet).toBe(1);
    run(w, sky({}), 30);
    expect(w.airy).toBe(false);
    expect(w.wet).toBeGreaterThan(0.4);
    run(w, sky({}), 80);
    expect(w.wet).toBe(0);
  });
  it('settles snow slowly, which thaws and leaves it wet, and goes sooner in rain', () => {
    const w = new Weather();
    w.step(sky({}), 0);
    run(w, sky({ weather: '*' }), 20);
    expect(w.lying).toBeGreaterThan(0.15);
    expect(w.lying).toBeLessThan(0.5);
    run(w, sky({ weather: '*' }), 60);
    expect(w.lying).toBe(1);
    run(w, sky({}), 20);
    expect(w.lying).toBeGreaterThan(0.6);
    expect(w.wet).toBeGreaterThan(0.2);
    run(w, sky({ weather: "'" }), 25);
    expect(w.lying).toBe(0);
  });
  it('keeps what lies out there while one is under a roof', () => {
    const w = new Weather();
    w.step(sky({ weather: '"' }), 0);
    run(w, sky({ weather: null, place: 'building' }), 60);
    expect(w.wet).toBe(1);
    expect(w.airy).toBe(false);
  });
  it('flashes now and then in a storm, and when the game tells of it, never often', () => {
    const w = new Weather(() => 0.5);
    w.step(sky({ weather: '"' }), 0);
    const starts: number[] = [];
    let was = 0;
    run(w, sky({ weather: '"' }), 120, (t) => {
      if (w.flash > 0 && was === 0) starts.push(t);
      was = w.flash;
    });
    expect(starts.length).toBeGreaterThan(4);
    expect(starts.length).toBeLessThan(14);
    // Told of in clear weather, five times in a second: one flash.
    const told = new Weather();
    told.step(sky({}), 0);
    let n = 0;
    was = 0;
    for (let i = 1; i <= 20; i++) {
      told.step(sky({ strikes: Math.min(5, i) }), 0.05);
      if (told.flash > 0 && was === 0) n++;
      was = told.flash;
    }
    expect(n).toBe(1);
    // Two beats, and it is over.
    let beats = 0;
    for (let t = 0.01; t < 1; t += 0.01) if (flashAt(t) > flashAt(t - 0.01) && flashAt(t) >= flashAt(t + 0.01)) beats++;
    expect(beats).toBe(2);
    expect(flashAt(1)).toBe(0);
  });
  it('asks for no pictures when nothing falls, dries or flashes', () => {
    const w = new Weather();
    w.step(sky({}), 0);
    void w.wait;
    w.step(sky({}), 1);
    expect(w.wait).toBe(Infinity);
    expect(new Fall().any).toBe(false);
  });
  it('has mist in fog and on a fair dawn, none at noon, in the evening or at night', () => {
    const thick = (o: object) => valley(sky(o)).thick;
    expect(thick({ fog: '=' })).toBeGreaterThan(0.8);
    expect(valley(sky({ fog: '=' })).high).toBeGreaterThan(valley(sky({ fog: '-' })).high);
    expect(thick({ sun: 0.03 })).toBeGreaterThan(0.15);
    for (const o of [{}, { sun: 0.96 }, { sun: -1, day: 0, moon: 1, moonU: 0.05 }, { sun: 0.03, weather: '"' }]) expect(thick(o)).toBeLessThan(0.02);
  });
  it('lies over hollows and rivers, not over mountains', () => {
    const [w, h] = [40, 40];
    const corner = new Float32Array((w + 1) * (h + 1)).map((_, i) => (Math.abs((i % (w + 1)) - 20) < 4 ? 0 : 1.5));
    const kind = new Uint8Array(w * h).fill(T.FIELD);
    for (let y = 0; y < h; y++) kind[y * w + 5] = T.WATER;
    const high = whole(hollows({ w, h, corner, kind }));
    const at = (x: number) => high[20 * w + x]!;
    expect(at(20)).toBeGreaterThan(0.3); // the valley: over its floor
    expect(at(36)).toBeCloseTo(1.5, 1); // the plain: at the ground
    expect(at(5)).toBeGreaterThan(1.6); // the river
  });
});
