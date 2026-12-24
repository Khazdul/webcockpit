// The map's own V8 thread (app/src/map.rs): the web client's map worker
// with its WebGL2 renderer, unchanged, drawing into textures that the
// window shows. Messages are the worker's protocol (src/map/protocol.ts),
// and a few of ours for the learned ids, which the core's thread stores.

import type { LearnedIdStore } from '../../src/map/worker/ids';
import type { MainToWorker, WorkerToMain } from '../../src/map/protocol';
import { LOOK_IMAGE_URL_PREFIX } from '../../shared/cloud/api';
import { type MapToolResponse, runMapToolRequest } from '../../src/map/tools';
import { MapWorkerCore } from '../../src/map/worker/core';
import { roomAt } from '../../src/map/hover';
import { type FromGuide, MapGuide, type ToGuide } from './map-guide';
import { OverMap } from './map-over';

/** Another player's shared image (`shared`), which the core fetches, and a drawing as SVG to make a token's picture of. */
type TokenArt = { t: 'shared'; id: string; bytes: Uint8Array | null } | { t: 'drawing'; key: string; svg: string };
/** A file to look at before it becomes the map. */
type Check = { t: 'check'; n: number; bytes: ArrayBuffer };
export type ToMap = MainToWorker | ToGuide | TokenArt | Check | { t: 'ids'; n: number; rows: [number, number][] };
export type FromMap = WorkerToMain | FromGuide | { t: 'checked'; n: number; answer: MapToolResponse } | { t: 'shared'; id: string } | { t: 'idsLoad'; n: number; hash: string } | { t: 'idsSave'; hash: string; ids: readonly (readonly [number, number])[] };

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

const pictures = new Map<string, (b: Uint8Array | null) => void>();
/** The map asks for a shared image by its address: this thread has no net, the core has. */
const shared = async (id: string): Promise<Response> => {
  const b = await new Promise<Uint8Array | null>((done) => {
    pictures.set(id, done);
    post({ t: 'shared', id });
  });
  return { ok: b !== null, status: b ? 200 : 404, blob: async () => new Blob([b as BlobPart]) } as Response;
};

const inflate = async (z: Uint8Array, max?: number): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(host.inflate(z, max ?? 0));

const core = new MapWorkerCore({
  post: (m) => {
    if (m.t === 'frame') return;
    post(m);
    guide.said(m);
  },
  createCanvas: (width, height) => ({ width, height, getContext: () => mapGl, transferToImageBitmap: () => host.glPresent() }) as unknown as OffscreenCanvas,
  requestFrame: (cb) =>
    void setTimeout(() => {
      last = host.now();
      const c = (core as unknown as { canvas: OffscreenCanvas | null }).canvas;
      if (c) host.glBegin(c.width, c.height);
      cb();
    }, last + FRAME_MS - host.now()),
  fetch: (input) => (typeof input === 'string' && input.startsWith(LOOK_IMAGE_URL_PREFIX) ? shared(input.slice(LOOK_IMAGE_URL_PREFIX.length)) : fetch(input)),
  inflate,
  now: () => host.now(),
  ids,
  createRenderer: (gl, assets, onChange, style) => new OverMap(gl, assets, onChange, style),
});
/** The search, the way to a room and the player's own notes (map-guide.ts). */
const guide = new MapGuide(core, post, () => host.now());
guide.under = (x, y, w, h) => (core.map ? (roomAt(core.map, core.view, w, h, x, y)?.room ?? null) : null);

const bitmap = (svg: string): ImageBitmap => {
  const [width, height, data] = host.drawing(svg, 128, 128);
  return { width, height, data: new Uint8Array(data), close() {} } as unknown as ImageBitmap;
};
// How many more stand in a room (the worker writes it on a 2D canvas; Hack is 0.602 em wide).
const more = new Map<number, ImageBitmap>();
core.tokenImages.plus = (n) => {
  const text = `+${n}`;
  if (!more.has(n)) more.set(n, bitmap(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><text x="64" y="94" text-anchor="middle" font-family="Hack" font-weight="700" font-size="${Math.min(74, 115 / (0.602 * text.length))}" fill="#fbe7c2">${text}</text></svg>`));
  return more.get(n)!;
};

Object.assign(globalThis, {
  mapMessage(b: ArrayBuffer): void {
    const m = host.unpack(b) as ToMap;
    if (m.t === 'shared') {
      pictures.get(m.id)?.(m.bytes);
      return void pictures.delete(m.id);
    }
    if (m.t === 'drawing') return core.handle({ t: 'tokenImage', key: m.key, bitmap: bitmap(m.svg) });
    if (m.t === 'check') {
      const { n } = m;
      return void runMapToolRequest({ t: 'validate', bytes: m.bytes }, { fetch, inflate }).then((answer) => post({ t: 'checked', n, answer }));
    }
    if (m.t === 'seek' || m.t === 'spot' || m.t === 'way' || m.t === 'own' || m.t === 'about') return guide.handle(m);
    if (m.t !== 'ids') {
      guide.told(m);
      return core.handle(m);
    }
    asked.get(m.n)?.(m.rows);
    asked.delete(m.n);
  },
});
