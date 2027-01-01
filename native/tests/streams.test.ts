// The streams of core/cloud-shim.js: what is read from a file or the
// account comes a piece at a time and whole.

import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { streamLines } from '../../src/runs/lines';
import shim from '../core/cloud-shim.js?raw';

const answer = (id: number, make: () => Uint8Array): void => {
  setTimeout(() => {
    try {
      const b = make();
      coreDone(id, 200, '', b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    } catch {
      coreDone(id, 0, '', new TextEncoder().encode('not gzip').buffer as ArrayBuffer);
    }
  });
};
declare const coreDone: (id: number, status: number, cookie: string, body: ArrayBuffer) => void;
Object.assign(globalThis, {
  Response: undefined,
  host: {
    decode: (b: Uint8Array) => Buffer.from(b).toString('utf8'),
    gzip: (id: number, all: Uint8Array[]) => answer(id, () => gzipSync(Buffer.concat(all))),
    gunzip: (id: number, all: Uint8Array[]) => answer(id, () => gunzipSync(Buffer.concat(all))),
  },
});
(0, eval)(shim);

const lines = async (s: ReadableStream<string>): Promise<string[]> => {
  const out: string[] = [];
  for await (const l of streamLines(s)) out.push(l);
  return out;
};

it('packs many texts and reads them back line by line, no letter cut', async () => {
  const text = Array.from({ length: 30_000 }, (_, i) => `${i} Lórien é ö ★ ${'x'.repeat(i % 50)}`);
  const packed = await new Response(new Blob(text.map((l) => `${l}\n`)).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  expect(packed.size).toBeLessThan(400_000);
  let n = 0;
  const seen = new TransformStream<Uint8Array, Uint8Array>({
    transform(b, to) {
      n++;
      to.enqueue(b);
    },
  });
  // Read twice, as a restore does.
  for (let i = 0; i < 2; i++) expect(await lines(packed.stream().pipeThrough(new DecompressionStream('gzip')).pipeThrough(seen).pipeThrough(new TextDecoderStream()))).toEqual(text);
  expect(n).toBeGreaterThan(8);
});

it('gives a source that waits, and what goes wrong on the way', async () => {
  const from = ['a', 'b\nc'];
  const slow = (): ReadableStream<Uint8Array> => {
    const left = [...from];
    return new ReadableStream({
      async pull(to) {
        await new Promise((r) => setTimeout(r));
        const t = left.shift();
        if (t === undefined) to.close();
        else to.enqueue(new TextEncoder().encode(t));
      },
    });
  };
  expect(await lines(slow().pipeThrough(new TextDecoderStream()))).toEqual(['ab', 'c']);
  await expect(lines(slow().pipeThrough(new DecompressionStream('gzip') as never).pipeThrough(new TextDecoderStream()))).rejects.toThrow('not gzip');
  const most = new TransformStream<Uint8Array, Uint8Array>({
    transform() {
      throw new Error('too large');
    },
  });
  await expect(lines(slow().pipeThrough(most).pipeThrough(new TextDecoderStream()))).rejects.toThrow('too large');
});
