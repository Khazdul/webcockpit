import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { OverLayer, ribbon, threadOf } from '../../src/map/render/over';
import { EMPTY_SCENE } from '../../src/map/scene';
import { SignImages } from '../../src/map/worker/sign-images';

it('draws a line through the rooms, its corners rounded', () => {
  const line = threadOf([[0, 0, 0], [0, 1, 0], [1, 1, 0], [9, 1, 0]]);
  expect(line[0]!.p).toEqual([0, 0, 0]);
  expect(line.at(-1)).toEqual({ p: [9, 1, 0], s: 10 });
  expect(line.some((q) => q.p[0] === 0 && q.p[1] === 1)).toBe(false);
  const v = ribbon(line);
  expect(v).toHaveLength((line.length - 1) * 6 * 8);
  expect(v.every(Number.isFinite)).toBe(true);
  // Straight up: no length on the map, and no holes in the numbers.
  expect(ribbon(threadOf([[0, 0, 0], [0, 0, 1], [0, 1, 1]])).every(Number.isFinite)).toBe(true);
});

/** A context that takes everything and counts what matters here. */
function fakeGl() {
  const calls: Record<string, number> = {};
  const uploads: unknown[] = [];
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, k: string) => {
      if (/^[A-Z][A-Z0-9_]*$/.test(k)) return k.length;
      return (...a: unknown[]) => {
        calls[k] = (calls[k] ?? 0) + 1;
        if (k === 'texImage2D') uploads.push(a.at(-1));
        return k === 'getError' ? 0 : k.startsWith('get') && k.endsWith('Parameter') ? true : k.endsWith('InfoLog') ? '' : {};
      };
    },
  });
  return { gl: gl as unknown as WebGL2RenderingContext, calls, uploads };
}

it('a sign that is not here yet is not drawn, is asked for again at the next draw, and once it has come stays on the card', async () => {
  const map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
  const { gl, uploads } = fakeGl();
  const asked: string[] = [];
  const changed = vi.fn();
  const images = new SignImages({ ask: (n) => asked.push(n), onChange: changed });
  let looked = 0;
  const layer = new OverLayer(gl, (n) => (looked++, images.picture(n)));
  layer.setMap(map);
  layer.resize(400, 300, 1);
  const room = map.names.indexOf('Sign of the Prancing Pony Inn');
  layer.setScene({ ...EMPTY_SCENE, spot: { room, grown: 1 } });
  const view = { x: map.x[room]!, y: map.y[room]!, layer: map.z[room]!, zoom: 0.2 };
  layer.draw(view);
  layer.draw(view);
  expect(looked).toBe(2);
  expect(asked).toEqual(['lit']);
  expect(uploads).toEqual([]);
  const bitmap = { width: 128, height: 128, close: vi.fn() } as unknown as ImageBitmap;
  images.receive('lit', bitmap);
  expect(changed).toHaveBeenCalledOnce();
  layer.draw(view);
  layer.draw(view);
  expect(uploads).toEqual([bitmap]);
  expect(looked).toBe(3);
  // A second one of the same name is not kept, and one that cannot be had is not asked for again.
  images.receive('lit', bitmap);
  expect(bitmap.close).toHaveBeenCalledOnce();
  images.picture('goal');
  images.receive('goal');
  expect(images.picture('goal')).toBeNull();
  expect(asked).toEqual(['lit', 'goal']);
});
