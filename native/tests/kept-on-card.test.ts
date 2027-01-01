// What the sky has on the graphics card: the app's GL gives plain numbers, and what is not deleted stays for as long as the
// program runs. A stand-in for the card counts what is made and what is deleted; no picture is drawn.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry } from '../../src/weather/protocol';
import { TRY_PLACES } from '../core/place-look';
import { Sky2, type SkyHost } from '../core/sky2/engine';
import { Kept, prepare, prepared } from '../core/sky2/gl';
import { ALL_SHOWN } from '../core/sky2/shows';
import { drawnFor } from '../core/sky2/passes/land/zones';
import { isWood, sceneFor } from '../core/sky2/passes/land/zones/zone';
import { ZONE_PLACES } from '../core/zone-try';

vi.setConfig({ testTimeout: 60_000 });

type Counts = Record<string, number>;
/** `broken`: a program whose source has this is not compiled. `slow`: programs are built beside, as in the app, and each is asked for so often before it is there. */
function card(broken = '\0', slow = -1) {
  const live = new Map<number, string>(), sources = new Map<number, string>();
  /** Deleted twice, or never made. */
  const wrong: string[] = [];
  let last = 0;
  const asked = new Map<number, number>();
  const beside: Record<string, unknown> = slow < 0 ? { build: undefined } : {
    build: () => (live.set(++last, 'Aside'), asked.set(last, 0), last),
    built(p: number) {
      const n = asked.get(p)! + 1;
      return asked.set(p, n), n > slow ? '' : null;
    },
    drop: (p: number) => void ((live.get(p) !== 'Aside' || !live.delete(p)) && wrong.push(`drop ${p}`)),
  };
  vi.stubGlobal('mapGl', new Proxy({}, {
    get: (_, name: string) => name in beside ? beside[name] : /^[A-Z][A-Z_0-9]+$/.test(name) ? name : (...a: unknown[]) => {
      if (name.startsWith('create')) return live.set(++last, name.slice(6)), last;
      if (name.startsWith('delete') && (live.get(a[0] as number) !== name.slice(6) || !live.delete(a[0] as number))) wrong.push(`${name} ${a[0]}`);
      if (name === 'shaderSource') sources.set(a[0] as number, String(a[1]));
      if (name === 'getShaderParameter') return !sources.get(a[0] as number)!.includes(broken);
      return name === 'linking' ? false : name.startsWith('get') ? 1 : undefined;
    },
  }));
  /** Those that are being built. */
  const half = (): number[] => [...live].filter(([p, k]) => k === 'Aside' && asked.get(p)! <= slow).map(([p]) => p);
  return { live, wrong, half, count: (): Counts => [...live.values()].reduce<Counts>((n, k) => ({ ...n, [k]: (n[k] ?? 0) + 1 }), {}) };
}

const geom: Geometry = { W: 1200, H: 700, dpr: 1, out: { x: 0, y: 0, w: 900, h: 680 }, panes: [], protect: { solidTop: 680, fadeTop: 640, left: 0 }, cell: { w: 9, h: 18, size: 14, font: '' } };
let clock = 0;
let errors: string[];
const host = { begin: () => [1e9, 1e9 + 1], mains: () => true, date: () => 1.8e12 + clock, error: (w: string, e: unknown) => errors.push(`${w} ${e}`) } as unknown as SkyHost;
type Look = (typeof ZONE_PLACES)[number]['look'];
const engine = (look: Look, kept?: Kept): Sky2 =>
  new Sky2(host, { geom, cats: { ...ALL_CATEGORIES }, state: { ...DEFAULT_STATE, weather: ' ', clock: 'day', sunU: 0.5 }, place: { t: 'place', look }, shows: ALL_SHOWN, scale: 1 } as never, undefined, kept);
/** So long it goes, ms; the time it asks for between two pictures at the end of it. */
function go(sky: Sky2, ms: number, step = 100): number {
  let wait = 0;
  for (const end = clock + ms; clock < end; clock += step) {
    const f = sky.frame(clock);
    sky.prepare(() => 0, f.drew);
    while (!prepared()) prepare(() => 0, 1);
    wait = f.wait;
  }
  return wait;
}
/** One picture of each zone, and the woods, that are drawn otherwise. */
const looks = ZONE_PLACES.filter((z) => z.first).map((z) => z.look);

beforeEach(() => {
  [clock, errors] = [1000, []];
  // (A meteor or a cloud by itself has things of its own: each comes when it does in every run.)
  let seed = 7;
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
});
afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));

it('takes all of it away with the engine, and nothing of another', () => {
  const c = card();
  const one = engine(looks[0]!);
  go(one, 8000);
  const its = new Set(c.live.keys());
  const other = engine(looks[1]!);
  go(other, 8000);
  const others = [...c.live.keys()].filter((t) => !its.has(t));
  // (Both draw by turns: what each makes is its own all the same.)
  one.handle({ t: 'place', look: looks[2]! } as never), go(one, 5000);
  one.dispose();
  expect([...its].filter((t) => c.live.has(t))).toEqual([]);
  expect(others.length).toBeGreaterThan(50);
  expect(others.filter((t) => !c.live.has(t))).toEqual([]);
  go(other, 3000);
  other.dispose();
  expect([c.live.size, c.wrong, errors]).toEqual([0, [], []]);
});
it('has no more on the card after any number of zones, at leisure or in a hurry', () => {
  const c = card();
  const sky = engine(looks[0]!);
  const round = (ms: number): Counts => {
    for (const look of [...looks, looks[0]!]) sky.handle({ t: 'place', look } as never), go(sky, ms);
    // (A picture nobody asks for goes after a while.)
    go(sky, 120_000);
    return c.count();
  };
  // (Each picture by its name is made when it is first asked for.)
  const first = (round(6000), round(300));
  expect(round(6000)).toEqual(first);
  expect(round(300)).toEqual(first);
  expect([c.wrong, errors]).toEqual([[], []]);
});
it('goes on without a zone whose program the driver cannot make', () => {
  const at = ZONE_PLACES.find(({ look }) => { const z = drawnFor(look.land), is = z?.shapes && sceneFor(z, look); return !!is && 'key' in is && !isWood(is.scene); })!, zone = drawnFor(at.look.land)!;
  const c = card(zone.shapes![0]!.glsl);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const sky = engine(TRY_PLACES.town!());
  go(sky, 8000);
  sky.handle({ t: 'place', look: at.look } as never);
  go(sky, 1000);
  expect(sky.s.placeTo).toBe(at.look.kind);
  go(sky, 20_000, 33);
  const ground = (sky as unknown as { list: { id: string; wants(s: unknown): number }[] }).list.find((p) => p.id === 'ground')!;
  // (45: something is still on its way.)
  expect(ground.wants(sky.s)).toBeLessThan(45);
  expect(log.mock.calls.map((l) => l.join(' '))).toEqual([expect.stringContaining(`land ${zone.id}`)]);
  expect(errors).toEqual([]);
  // The next zone is there as ever.
  sky.handle({ t: 'place', look: looks.find((l) => l.land !== zone.id)! } as never);
  go(sky, 12_000);
  sky.dispose();
  expect([c.live.size, c.wrong, errors]).toEqual([0, [], []]);
});
it('counts what is built beside it, and lets it go through who builds it, half built or whole', () => {
  const c = card('\0', 3);
  const other = engine(looks[1]!);
  go(other, 8000);
  const others = [...c.live.keys()];
  expect(c.count().Aside).toBeGreaterThan(5);
  // Replaced over and over, and each zone left at once.
  let half = 0;
  for (let i = 0; i < 12; i++) {
    const one = engine(looks[i % looks.length]!);
    for (let k = 0; k < 9 + i; k++) {
      one.handle({ t: 'place', look: looks[(i + k) % looks.length]! } as never);
      clock += 1000;
      one.prepare(() => 0, one.frame(clock).drew);
    }
    half += c.half().length;
    one.dispose();
    expect([...c.live.keys()]).toEqual(others);
  }
  expect(half).toBeGreaterThan(0);
  go(other, 3000);
  other.dispose();
  expect([c.live.size, c.wrong, errors]).toEqual([0, [], []]);
});
