import { describe, expect, it } from 'vitest';
import { LightNow, NOON, type SkyNow, lightOf } from '../core/map3d/light';
import { boardLight } from '../core/map3d/board';
import { BoardWeather } from '../core/map3d/board-weather';
import { SheetWeather } from '../core/map3d/parchment/weather';
import { valley } from '../core/map3d/land/weather';
import { hollows } from '../core/map3d/land/weather/hollows';
import { boltAfter } from '../core/lightning';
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
  it('lies as the game says, without a flake falling, and the ground is not wet under it', () => {
    const w = new Weather();
    w.step(sky({}), 0);
    run(w, sky({ snowLies: 0.5 }), 60);
    const some = w.lying;
    expect(some).toBeGreaterThan(0.3);
    expect(some).toBeLessThan(0.6);
    expect(w.wet).toBe(0);
    run(w, sky({ snowLies: 1, ice: 1 }), 60);
    expect([w.lying, w.ice, w.wet]).toEqual([1, 1, 0]);
    // Rain does not take what the game says is there.
    run(w, sky({ snowLies: 0.5, weather: "'" }), 60);
    expect(w.lying).toBe(some);
    // Gone: it thaws, and leaves the ground wet.
    run(w, sky({}), 20);
    expect(w.lying).toBeLessThan(some);
    expect(w.wet).toBeGreaterThan(0.2);
    run(w, sky({ frost: 1 }), 200);
    expect(w.lying).toBeGreaterThan(0.15);
    expect(w.lying).toBeLessThan(some);
    const open = new Weather();
    open.step(sky({ snowLies: 0.5 }), 0);
    expect(open.lying).toBe(some);
  });
  it('keeps what lies out there while one is under a roof', () => {
    const w = new Weather();
    w.step(sky({ weather: '"' }), 0);
    run(w, sky({ weather: null, place: 'building' }), 60);
    expect(w.wet).toBe(1);
    expect(w.airy).toBe(false);
  });
  it('has long been so for one who comes out of a mine for the first time, or back to the map', () => {
    const w = new Weather();
    run(w, sky({ weather: null, place: 'cave' }), 10);
    w.step(sky({ snowLies: 1 }), 0.02);
    expect(w.lying).toBe(1);
    run(w, sky({}), 5);
    expect(w.lying).toBeGreaterThan(0.9);
    w.anew();
    w.step(sky({}), 0.02);
    expect(w.lying).toBe(0);
  });
  it('flashes in a storm the game has told of, when the sky behind the text does, never often', () => {
    const from = 1_798_000_000_000;
    let now = from;
    const w = new Weather(() => 0.5, () => now);
    w.step(sky({ weather: '"' }), 0);
    const starts: number[] = [];
    let was = 0;
    const go = (strikes: number, s: number): void => {
      for (let t = 0; t < s; t += 0.05) {
        now += 50;
        w.step(sky({ weather: '"', strikes }), 0.05);
        if (w.flash > 0 && was === 0) starts.push(now);
        was = w.flash;
      }
    };
    go(0, 60);
    expect(starts).toEqual([]); // (Heavy rain alone is no thunderstorm.)
    const since = now + 50;
    go(1, 120);
    expect(starts.length).toBeGreaterThan(5);
    expect(starts.length).toBeLessThan(11);
    // The same, one by one, that the clock gives to all who ask.
    const all: number[] = [];
    for (let b = boltAfter(since, since); b; b = boltAfter(since, b.at)) all.push(b.at);
    expect(starts.length).toBe(1 + all.length);
    starts.slice(1).forEach((at, i) => expect(Math.abs(at - all[i]!)).toBeLessThan(101));
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThan(2500);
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
    for (let t = 0.01; t < 2; t += 0.01) if (flashAt(t) > flashAt(t - 0.01) && flashAt(t) >= flashAt(t + 0.01)) beats++;
    expect(beats).toBe(2);
    expect(flashAt(2)).toBe(0);
    // Up in some pictures and down in many: never in one step.
    for (let t = 0; t < 2; t += 1 / 30) expect(Math.abs(flashAt(t + 1 / 30) - flashAt(t))).toBeLessThan(0.1);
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
    expect(thick({ fog: '=' })).toBeGreaterThan(0.5);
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

describe('the light between day and night', () => {
  const night = { sun: -1, day: 0, late: 0.4 };
  it('has a road of the moon only for a moon that is up, and by how full it is', () => {
    expect(sky({ ...night, moon: 0 }).moon).toBe(0);
    expect(sky({ ...night, moon: 0.5 }).moon).toBe(0.5);
    // (At dusk the low light is the sun's.)
    expect(sky({ sun: 1, day: 0.1, moon: 1 }).moon).toBe(0);
  });
  it('is pale, with faint shadows, in dense fog', () => {
    const [clear, fog] = [sky({}), sky({ fog: '=' })];
    const warm = (l: typeof clear) => l.sun[0] / l.sun[2];
    expect(fog.sun[1]).toBeLessThan(0.45 * clear.sun[1]);
    expect(warm(fog) - 1).toBeLessThan(0.4 * (warm(clear) - 1));
    expect(fog.sky[1]).toBeGreaterThan(clear.sky[1]);
  });
  it('has no light left from the sun when the night takes over, and none at first when the day comes', () => {
    expect(Math.max(...sky({ sun: 1, day: 0.02 }).sun)).toBeLessThan(0.05);
    expect(Math.max(...sky({ sun: 0, day: 0.06 }).sun)).toBeLessThan(0.2);
  });
  it.each([
    ['sunrise', { ...night, moon: 1, moonU: 0.9 }, { sun: 0, day: 0.3 }],
    ['sunset', { sun: 1, day: 0.3 }, { ...night, moon: 1, moonU: 0.1 }],
  ])('turns no shadow round at %s: the light goes out before it comes from the other side', (_, from, to) => {
    const l = new LightNow();
    l.set({ ...NOON, ...from });
    l.set({ ...NOON, ...to });
    const end = sky(to);
    let steps = 0;
    let was = [...l.now.dir];
    for (let more = true; more && steps < 1000; steps++) {
      const lit = Math.max(...l.now.sun);
      more = l.step(1 / 60);
      const turned = was[0]! * l.now.dir[0] + was[1]! * l.now.dir[1] + was[2]! * l.now.dir[2];
      if (turned < 0.99) expect(lit).toBeLessThan(0.05);
      was = [...l.now.dir];
    }
    expect(steps / 60).toBeLessThan(8); // (Softly: it is the hour that changes, no switch.)
    l.now.dir.forEach((x, i) => expect(x).toBeCloseTo(end.dir[i]!));
    l.now.sun.forEach((x, i) => expect(x).toBeCloseTo(end.sun[i]!));
  });
});

describe('the weather on the parchment', () => {
  const run = (s: Partial<SkyNow>, live = true) => {
    const w = new SheetWeather();
    const l = { ...sky({ live, ...s }), time: 0 };
    for (let i = 0; i < 40 * 60; i++) w.step({ ...l, time: i / 60 }, 1 / 60, false);
    return w;
  };
  it('asks for no pictures at rest: not when dry, not in fog, not when the snow lies', () => {
    for (const s of [{}, { fog: '=' }, { weather: '*' }]) {
      const w = run(s);
      w.wait(1); // (Once after what has changed.)
      expect(w.wait(1)).toBe(Infinity);
    }
  });
  it('asks for few in the rain, and none on the battery', () => {
    expect(run({ weather: "'" }).wait(1)).toBeGreaterThanOrEqual(100);
    const calm = run({ weather: "'" });
    calm.wait(0.5);
    expect(calm.wait(0.5)).toBe(Infinity);
  });
  it('bows the light in a storm only', () => {
    expect(run({ weather: "'" }).bow.left).toBe(1);
    const w = new SheetWeather();
    let least = 1;
    for (let i = 0; i < 1200; i++) { w.step({ ...sky({ weather: '"' }), time: i / 30 }, 1 / 30, false); least = Math.min(least, w.bow.left); }
    expect(least).toBeLessThan(0.98);
    expect(least).toBeGreaterThan(0.85);
  });
});

describe('the weather on the board', () => {
  const run = (s: Partial<SkyNow>) => {
    const w = new BoardWeather();
    for (let i = 0; i < 40 * 60; i++) w.step({ ...sky(s), time: i / 60 }, 1 / 60, false);
    w.wait(60); // (Once after what has changed.)
    return w;
  };
  it('asks for pictures only for the rings of falling rain, from near by', () => {
    for (const s of [{}, { fog: '=' }, { weather: '*' }]) expect(run(s).wait(60)).toBe(Infinity);
    expect(run({ weather: "'" }).wait(60)).toBeGreaterThanOrEqual(60);
    expect(run({ weather: "'" }).wait(12)).toBe(Infinity);
    expect(run({ weather: "'", live: false }).wait(60)).toBe(Infinity);
  });
  it('tells day from night in rain and storm', () => {
    const sees = (o: object) => { const l = boardLight(sky(o)); return l.sun[1] * l.dir[2] + l.sky[1]; };
    for (const weather of ["'", '"']) expect(sees({ weather })).toBeGreaterThan(1.25 * sees({ weather, sun: -1, day: 0 }));
  });
  it('is no darker in fog by day than under a grey sky', () => {
    const all = (o: object) => { const l = boardLight(sky(o)); return l.sun[1] * l.dir[2] + l.sky[1]; };
    expect(all({ fog: '=' })).toBeGreaterThan(all({ weather: '~' }));
    expect(all({ fog: '=', sun: -1, day: 0 })).toBeCloseTo(all({ sun: -1, day: 0 }), 1);
  });
});
