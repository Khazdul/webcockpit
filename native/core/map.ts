// The map's own V8 thread (app/src/map.rs): the web client's map worker
// with its WebGL2 renderer, unchanged, drawing into textures that the
// window shows. Messages are the worker's protocol (src/map/protocol.ts),
// and a few of ours for the learned ids, which the core's thread stores.

import type { LearnedIdStore } from '../../src/map/worker/ids';
import type { MainToWorker, WorkerToMain } from '../../src/map/protocol';
import { MapWorkerCore } from '../../src/map/worker/core';

export type ToMap = MainToWorker | { t: 'ids'; n: number; rows: [number, number][] };
export type FromMap = WorkerToMain | { t: 'idsLoad'; n: number; hash: string } | { t: 'idsSave'; hash: string; ids: readonly (readonly [number, number])[] };

declare const mapGl: WebGL2RenderingContext;
const post = (m: FromMap): void => host.post(host.pack(m));

/** Least time between two pictures, ms. */
const FRAME_MS = 15;
let last = -FRAME_MS;

const asked = new Map<number, (rows: [number, number][]) => void>();
let seq = 0;
const ids: LearnedIdStore = {
  load: (hash) =>
    new Promise((done) => {
      asked.set(++seq, done);
      post({ t: 'idsLoad', n: seq, hash });
    }),
  save: async (hash, list) => post({ t: 'idsSave', hash, ids: list }),
};

const core = new MapWorkerCore({
  post: (m) => {
    if (m.t !== 'frame') post(m);
  },
  createCanvas: (width, height) => ({ width, height, getContext: () => mapGl, transferToImageBitmap: () => host.glPresent() }) as unknown as OffscreenCanvas,
  requestFrame: (cb) =>
    void setTimeout(() => {
      last = host.now();
      const c = (core as unknown as { canvas: OffscreenCanvas | null }).canvas;
      if (c) host.glBegin(c.width, c.height);
      cb();
    }, last + FRAME_MS - host.now()),
  fetch: (input) => fetch(input),
  inflate: async (z, max) => new Uint8Array(host.inflate(z, max ?? 0)),
  now: () => host.now(),
  ids,
});

Object.assign(globalThis, {
  mapMessage(b: ArrayBuffer): void {
    const m = host.unpack(b) as ToMap;
    if (m.t !== 'ids') return core.handle(m);
    asked.get(m.n)?.(m.rows);
    asked.delete(m.n);
  },
});
