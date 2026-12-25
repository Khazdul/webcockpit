// What ready.mjs runs: a look made for a card that only counts.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readMm2 } from '../../../src/map/mm2';
import { STYLES } from '../../core/map3d/index';
import { clock, whole } from '../../core/map3d/slow';
import { worldSlowly } from '../../core/map3d/world';

const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
const print = createHash('sha256');
let bytes = 0;
const made: Record<string, unknown> = {
  build: () => ({}), built: () => '', drop: () => {}, checkFramebufferStatus: () => 1, getProgramParameter: () => true, getShaderParameter: () => true, getExtension: () => null, getError: () => 0, getParameter: () => 4096,
};
let n = 0;
const kinds = new Map<string, number>();
const gl = new Proxy({}, {
  has: (_, k) => k === 'build',
  get: (_, k: string) => (made[k] ??= /^[A-Z][A-Z0-9_]*$/.test(k) ? (k === 'FRAMEBUFFER_COMPLETE' ? 1 : ++n) : (...a: unknown[]) => {
    for (const v of a) if (ArrayBuffer.isView(v)) {
      bytes += v.byteLength;
      print.update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    }
    return /^(create|get)/.test(k) ? {} : undefined;
  }),
}) as unknown as WebGL2RenderingContext;
const name = process.argv[2] as Exclude<keyof typeof STYLES, 'flat'>;
let [was, at, all] = ['shaders asked for', performance.now(), 0];
clock.said = (next) => {
  const now = performance.now();
  kinds.set(was, (kinds.get(was) ?? 0) + now - at);
  all += now - at;
  [was, at] = [next, performance.now()];
};
const drawing = (_: string, width: number, height: number) => ({ width, height, data: new Uint8Array(width * height * 4) });
const style = STYLES[name]({ gl, drawing, tiles: () => null, changed: () => {} } as never);
clock.said('world');
const world = whole(worldSlowly(map));
clock.said(name);
style.setWorld(world);
let longest = 0;
for (let done = false; !done; ) {
  const a = performance.now();
  done = style.prepare();
  longest = Math.max(longest, performance.now() - a);
}
clock.said('');
console.log([...kinds].map(([k, ms]) => `${k} ${ms.toFixed(0)}`).join(', '));
console.log(`${name}: ${all.toFixed(0)} ms, the longest piece ${longest.toFixed(1)} (4 asked for); ${(bytes / 1048576).toFixed(1)} MB for the card, print ${print.digest('hex').slice(0, 16)}`);
process.exit();
