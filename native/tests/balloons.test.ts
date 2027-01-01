// The web's balloons on the app's small page: every passenger in every mood
// comes up, says what the web's sign says, and asks only for what page.ts
// and page-paint.ts know.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOODS, SAMPLE_BURST, sampleNotice } from '../../src/weather/balloons/feed';
import { PASSENGER_IDS } from '../../src/weather/balloons/passenger';

// Read and compiled here, once, and not in the first test: under the whole suite that took it past its limit. (Each test
// still makes the modules anew.)
(globalThis as Record<string, unknown>).host = {};
await import('../core/balloons');
await import('../core/page-paint');

const geom = { W: 1200, H: 900, dpr: 1, out: { x: 0, y: 0, w: 1200, h: 900 }, panes: [], protect: { solidTop: 880, fadeTop: 830, left: 80 }, cell: { w: 9, h: 18, size: 15, font: '15px Hack' } };
let now = 0;
let art: { id: number; svg: string; scale: number }[] = [];
let load: () => Promise<{ balloons: InstanceType<typeof import('../core/balloons').Balloons>; answer(): void }>;

beforeEach(() => {
  vi.resetModules();
  now = 1000;
  // (Which way one leaves is chance.)
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  art = [];
  (globalThis as Record<string, unknown>).host = {
    now: () => now,
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, text: string) => text.length * (size * 0.45 + track),
    skyPlay: () => {},
    skyPixels: () => {},
    skyArt: (id: number, svg: string, scale: number) => art.push({ id, svg, scale }),
  };
  load = async () => {
    const { Balloons } = await import('../core/balloons');
    const { drawn } = await import('../core/page-paint');
    const balloons = new Balloons(() => geom as never);
    return { balloons, answer: () => art.splice(0).forEach((a) => drawn(a.id, [0, 0, 1, 1, a.scale], new Uint8Array(4))) };
  };
});
/** Goes on for `ms`, a picture every 33 ms; gives all the SVG asked for. */
function fly(b: { step(): boolean }, answer: () => void, ms: number): string[] {
  const out: string[] = [];
  for (const end = now + ms; now < end; now += 33) {
    b.step();
    out.push(...art.map((a) => a.svg));
    answer();
  }
  return out;
}
const send = (b: { send(m: never): void }, passenger: string, notice: unknown): void => b.send({ t: 'balloon', notice, passenger, sky: 'day', dpr: 2 } as never);

// (A test each: all of a passenger's moods together were 5 s of work when the whole suite runs.)
describe.each(PASSENGER_IDS)('the %s flies', (id) => {
  it.each(MOODS)('%s', async (mood) => {
    const { balloons, answer } = await load();
    send(balloons, id, sampleNotice(mood));
    await new Promise<void>((ok) => balloons.ready(ok));
    const all = fly(balloons, answer, 4000);
    expect(balloons.places.length).toBe(10);
    expect([...balloons.places].every(Number.isFinite)).toBe(true);
    for (const svg of all) {
      expect(svg).not.toMatch(/NaN|undefined|var\(|calc\(/);
      for (const m of svg.matchAll(/url\(#([\w-]+)\)/g)) expect(svg).toContain(`id="${m[1]}"`);
    }
    balloons.destroy();
  });
});

it('comes over the text, leaves behind it, stands still far away and is gone', async () => {
  const { balloons, answer } = await load();
  send(balloons, 'hobbit', sampleNotice('good'));
  await new Promise<void>((ok) => balloons.ready(ok));
  const seen: { front: boolean; w: number; asked: number }[] = [];
  let steps = 0;
  while (balloons.step() || balloons.busy) {
    if (balloons.places.length) seen.push({ front: balloons.places[9] === 1, w: balloons.places[6]!, asked: art.length });
    answer();
    now += 33;
    if (++steps > 10_000) throw new Error('it never ends');
    // (The next picture comes after what the web's code promised itself.)
    await Promise.resolve();
  }
  expect(seen.some((s) => s.front)).toBe(true);
  expect(seen.at(-1)!.front).toBe(false);
  expect(seen.at(-1)!.w).toBeLessThan(seen[0]!.w / 2);
  // Far away nothing is painted.
  expect(seen.slice(-60).every((s) => s.asked === 0)).toBe(true);
  expect(balloons.sheet).toBeNull();
  expect(balloons.places.length).toBe(0);
});

it('several fly at once, and kills close together share a sign', async () => {
  const { balloons, answer } = await load();
  for (const k of SAMPLE_BURST) send(balloons, 'orc', k);
  send(balloons, 'orc', sampleNotice('levelup'));
  await new Promise<void>((ok) => balloons.ready(ok));
  const all = fly(balloons, answer, 6000);
  expect(balloons.places.length).toBe(20);
  expect(all.some((s) => s.includes('>4 kills<'))).toBe(true);
  for (const svg of all) for (const m of svg.matchAll(/url\(#([\w-]+)\)/g)) expect(svg).toContain(`id="${m[1]}"`);
});
