// What says that one dies there, over the whole map: no name lies on its sign, at three zooms, in each look in 3D; and the arrow that leads there is
// another than the rest.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { Stride } from '../core/map3d/stride';
import { DIR_COUNT, EXIT_FLAG, type MapData } from '../../src/map/model';
import { EMPTY_SCENE, type Scene } from '../../src/map/scene';
import { defaultView, pxPerRoom } from '../../src/map/view';
import { FLAGS, badgesOf } from '../core/map3d/badges';
import { Camera } from '../core/map3d/camera';
import { STYLES } from '../core/map3d/index';
import { Taken } from '../core/map3d/labels';
import { Overlay, warningOf } from '../core/map3d/overlay';
import { whole } from '../core/map3d/slow';
import { type World, heightAt, worldOf } from '../core/map3d/world';

/** A card that does nothing. */
function noCard(): WebGL2RenderingContext {
  let n = 0;
  const made: Record<string, unknown> = {
    build: () => ({}), built: () => '', drop: () => {}, checkFramebufferStatus: () => 1, getProgramParameter: () => true, getShaderParameter: () => true, getExtension: () => null, getError: () => 0, getParameter: () => 4096,
  };
  return new Proxy({}, {
    has: (_, k) => k === 'build',
    get: (_, k: string) => (made[k] ??= /^[A-Z][A-Z0-9_]*$/.test(k) ? (k === 'FRAMEBUFFER_COMPLETE' ? 1 : ++n) : () => (/^(create|get)/.test(k) ? {} : undefined)),
  }) as unknown as WebGL2RenderingContext;
}
/** Letters as wide as they are, more or less: a bar. */
const drawing = (svg: string, width: number, height: number): { width: number; height: number; data: Uint8Array } => {
  const data = new Uint8Array(width * height * 4);
  const [size, gap] = [/font-size="([\d.]+)"/, /letter-spacing="([\d.]+)"/].map((q) => Number(q.exec(svg)?.[1] ?? 0)) as [number, number];
  const text = />([^<]*)<\/text>/.exec(svg)?.[1] ?? '';
  const half = Math.min(width / 2, (text.length * (size * (svg.includes('Hack') ? 0.6 : 0.78) + gap)) / 2);
  for (let i = Math.floor(width / 2 - half); i < width / 2 + half; i++) data[((height >> 1) * width + i) * 4 + 3] = 255;
  return { width, height, data };
};

const standing = (on: MapData, room: number): Stride => {
  const s = new Stride();
  s.step(room, on.x[room]! + 0.5, on.y[room]! + 0.5, 1, true);
  return s;
};
let map: MapData;
let o: World;
let deadly: number[];
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  o = worldOf(map);
  const death = FLAGS.indexOf('deathtrap');
  deadly = [...map.names.keys()].filter((r) => badgesOf(map.mobFlags[r]!, map.loadFlags[r]!).includes(death));
}, 60_000);

type Box = [number, number, number, number];
/** The boxes of the names in the last picture, CSS px; from the letters' corners, six a name. */
const written = (labels: unknown, dpr: number): Box[] => {
  const { verts, tagVerts } = labels as Record<'verts' | 'tagVerts', { data: Float32Array }>;
  return [verts, tagVerts].flatMap(({ data }) => Array.from({ length: data.length / 30 }, (_, i): Box => [data[i * 30]! / dpr, data[i * 30 + 1]! / dpr, data[i * 30 + 10]! / dpr, data[i * 30 + 11]! / dpr]));
};

it.each(['land', 'parchment', 'board'] as const)('%s: no name lies on a death trap', async (name) => {
  const gl = noCard();
  const style = STYLES[name]({ gl, drawing, tiles: () => null, changed: () => {}, shelf: null } as never);
  style.setWorld(o);
  // (What is drawn elsewhere, a step at a time, comes meanwhile.)
  while (!style.prepare()) await new Promise((f) => setTimeout(f));
  const overlay = new Overlay(gl, drawing, () => {});
  whole(overlay.setWorld(o, style));
  await overlay.symbols.load();
  for (let i = 0; i < 400 && name === 'board' && !(style as unknown as { sheet: unknown }).sheet; i++) await new Promise((f) => setTimeout(f, 20));

  const rounds: [number, number, number][] = [];
  const round = Taken.prototype.round;
  Taken.prototype.round = function (x, y, r) {
    rounds.push([x, y, r]);
    round.call(this, x, y, r);
  };
  const faults: string[] = [];
  let [looked, names] = [0, 0];
  try {
    const cam = new Camera(style.height ?? ((x, y) => heightAt(o, x, y)), style.top);
    const [w, h, dpr] = [1100, 700, 2];
    cam.resize(w, h, dpr);
    for (const px of [24, 38, 64]) for (const r of deadly) {
      const [x, y, layer] = [map.x[r]! + 0.5, map.y[r]! + 0.5, map.z[r]!];
      // (Stood in by nobody: a token may cover the sign of the room it is in. Somebody stands in the next one, with a name over them.)
      const by = map.names.findIndex((_, q) => map.z[q] === layer && map.y[q] === map.y[r]! - 1 && Math.abs(map.x[q]! - map.x[r]!) < 2);
      const scene: Scene = { ...EMPTY_SCENE, members: by < 0 ? [] : [{ id: 1, room: by, text: 'Somebody', color: 0x88ccff, npc: false }] };
      cam.lift = style.lift?.(px) ?? 1;
      cam.step({ ...defaultView(), x, y, zoom: px / pxPerRoom(1, 0), layer }, 0, true);
      Object.assign(style, name === 'board' ? { layer } : name === 'parchment' ? { onto: { now: layer, was: layer, much: 1 } } : {});
      overlay.walk(scene, 1, cam.lift, new Stride());
      for (let i = 0; i < 30; i++) {
        rounds.length = 0;
        if (!overlay.top(cam, scene, 1, 1, layer)) break;
      }
      // Its signs are among those that were told of: near the middle of the room.
      const at = cam.project(x, y, style.heightOf?.(r, x, y) ?? cam.z)!;
      const near = rounds.filter(([u, v]) => Math.hypot(u - at.x, v - at.y) < cam.scaleAt(at.d) * 0.7);
      const say = `${px} px, #${r} ${map.names[r]}`;
      if (!near.length) faults.push(`${say}: its sign is not told of`);
      looked++;
      const all = written((overlay as unknown as { labels: unknown }).labels, dpr);
      names += all.length;
      for (const [u, v, half] of near) for (const [x0, y0, x1, y1] of all) {
        // (The letters' box has 5 px of air above and below.)
        if (x0 < u + half - 3 && x1 > u - half + 3 && y0 + 5 < v + half - 3 && y1 - 5 > v - half + 3) faults.push(`${say}: a name at ${[x0, y0, x1, y1].map(Math.round).join()} on ${[u, v, half].map(Math.round).join()}`);
      }
    }
  } finally {
    Taken.prototype.round = round;
  }
  expect(deadly.length).toBeGreaterThan(20);
  expect(names).toBeGreaterThan(looked);
  expect(faults.slice(0, 60), `${faults.length} of ${looked}`).toEqual([]);
}, 240_000);

it('the arrow at the token warns of every way to a death trap, of no other, and not of one in the fog', () => {
  const overlay = new Overlay(noCard(), drawing, () => {});
  whole(overlay.setWorld(o));
  const cam = new Camera((x, y) => heightAt(o, x, y), o.top);
  cam.resize(800, 600, 1);
  const fatal = new Set(deadly);
  const [DEATH, FALL] = [5, 6];
  /** The arrows round the token, by their form. */
  const arrows = (room: number, fog: { at(): number; hides(room: number): boolean } | null): Record<number, number> => {
    const scene: Scene = { ...EMPTY_SCENE, room, located: true };
    cam.step({ ...defaultView(), x: map.x[room]! + 0.5, y: map.y[room]! + 0.5, zoom: 0.7, layer: map.z[room]! }, 0, true);
    overlay.walk(scene, 1, 1, standing(map, room));
    overlay.top(cam, scene, 1, 1, map.z[room]!, fog);
    const { data } = (overlay as unknown as { signV: { data: Float32Array } }).signV;
    const n: Record<number, number> = {};
    for (let i = 3; i < data.length; i += 10) n[data[i]!] = (n[data[i]!] ?? 0) + 1;
    return n;
  };
  let [ways, falls] = [0, 0];
  for (let r = 0; r < map.roomCount; r++) {
    const to = [0, 1, 2, 3, 4, 5].map((d) => [...map.outTo.subarray(map.outStart[r * DIR_COUNT + d]!, map.outStart[r * DIR_COUNT + d + 1]!)]);
    const open = to.map((_, d) => (map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.EXIT) !== 0);
    const dies = to.map((q, d) => open[d]! && q.some((t) => fatal.has(t)));
    const drops = open.map((is, d) => is && !dies[d] && (map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.FALL) !== 0);
    open.forEach((is, d) => is && (warningOf(map, r, d) === (dies[d] ? 'death' : drops[d] ? 'fall' : null) || expect.fail(`#${r} ${d}`)));
    if (!dies.includes(true) && !drops.includes(true)) continue;
    const n = arrows(r, null);
    expect([n[DEATH] ?? 0, n[FALL] ?? 0], `#${r} ${map.names[r]}`).toEqual([dies.filter(Boolean).length, drops.filter(Boolean).length]);
    ways += n[DEATH] ?? 0;
    falls += n[FALL] ?? 0;
    // (Under the fog the way there is as any other; what is seen is still told.)
    expect(arrows(r, { at: () => 1, hides: (q) => fatal.has(q) })[DEATH] ?? 0).toBe(0);
    expect(arrows(r, { at: () => 1, hides: () => false })[DEATH] ?? 0).toBe(n[DEATH] ?? 0);
  }
  expect(ways).toBeGreaterThan(deadly.length / 2);
  expect(falls).toBeGreaterThan(20);
}, 120_000);
