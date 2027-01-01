// Shared helpers for the map tests: the bundled arda.mm2 (parsed once per
// file), a capture log turned into MapEvents the way the main thread's
// MapEventForwarder would forward them, and a stand-in for the worker's
// own canvas (ADR 0190).

import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { MapEventForwarder } from '../../src/map/client';
import { readMm2 } from '../../src/map/mm2';
import { type MapData, buildIndexes } from '../../src/map/model';
import type { MapEvent } from '../../src/map/protocol';

export const ARDA = new URL('../../public/map/arda.mm2', import.meta.url);
export const HAS_ARDA = existsSync(ARDA);

let arda: Promise<MapData> | null = null;
/** The bundled map (Node zlib inflate). */
export function loadArda(): Promise<MapData> {
  arda ??= readMm2(new Uint8Array(readFileSync(ARDA)), async (z) => new Uint8Array(inflateSync(z)));
  return arda;
}

/**
 * `map` with words for the descriptions that the bundled map has only the
 * hash of: made up, the same in the rooms where the real ones are. For tests
 * that play MUME's own text.
 */
export function worded(map: MapData): MapData {
  const descs = map.descs.map((d, r) => d || (map.textHash?.[r] ? `The room looks like number ${map.textHash[r]!.toString(36)},\nand no other.\n` : ''));
  const { textHash: _, ...rest } = map;
  const out: MapData = { ...rest, descs, byServerId: new Map(), byNameDesc: new Map(), layers: new Map() };
  buildIndexes(out);
  return out;
}

/** The rooms of Bree that keep their number in `withoutNumbers`. */
const NUMBERED = new Set([26432, 26433, 26434, 26435, 26445, 26446, 26447, 26963, 26964]);

/**
 * `map` with MUME's numbers in a few rooms of Bree only, as in a player's
 * own map: what the locator does without them (direction, text, learned
 * ids) is tried here. The bundled map has nearly all of them (ADR 0222).
 */
export function withoutNumbers(map: MapData): MapData {
  const serverId = map.serverId.map((id, r) => (NUMBERED.has(r) ? id : 0));
  return { ...map, serverId, byServerId: new Map([...map.byServerId].filter(([, r]) => NUMBERED.has(r))) };
}

const SGR = /\x1b\[[0-9;]*m/g;

/** A capture log's GMCP records, commands and lines as forwarded MapEvents (in order). */
export function logEvents(text: string): MapEvent[] {
  const out: MapEvent[] = [];
  const fwd = new MapEventForwarder((evs) => void out.push(...evs), (cb) => cb());
  for (const raw of text.split('\n')) {
    if (raw.length < 17) continue;
    const body = raw.slice(17);
    if (body.startsWith('> ')) fwd.onCmd({ text: body.slice(2), ts: 0 });
    else if (body.startsWith('\x1bGMCP ')) {
      const rest = body.slice(6);
      const sp = rest.indexOf(' ');
      const pkg = sp < 0 ? rest : rest.slice(0, sp);
      const data = sp < 0 ? undefined : (JSON.parse(rest.slice(sp + 1)) as unknown);
      fwd.onGmcp({ pkg, data });
    } else if (!body.startsWith('\x1b') || body.startsWith('\x1b[')) {
      const t = body.replace(SGR, '');
      fwd.onLine({ text: t, raw: body, runs: [], tags: [], prompt: false, ts: 0 });
    }
  }
  return out;
}

/** A frame of `fakeMapCanvas`. */
export interface FakeBitmap {
  width: number;
  height: number;
  closed: boolean;
  close(): void;
}

/**
 * The worker's canvas for a MapWorkerCore under test (`WorkerHost.createCanvas`):
 * `getContext` gives an empty object (the tests' renderers never touch it)
 * unless `extra` says otherwise, and `transferToImageBitmap` a FakeBitmap of
 * the canvas's size, listed in `bitmaps`.
 */
export function fakeMapCanvas(extra: object = {}): {
  canvas: OffscreenCanvas;
  createCanvas: (width: number, height: number) => OffscreenCanvas;
  bitmaps: FakeBitmap[];
} {
  const bitmaps: FakeBitmap[] = [];
  const c = {
    width: 0,
    height: 0,
    getContext: () => ({}) as WebGL2RenderingContext,
    transferToImageBitmap: () => {
      const b: FakeBitmap = { width: c.width, height: c.height, closed: false, close: () => void (b.closed = true) };
      bitmaps.push(b);
      return b;
    },
    ...extra,
  };
  const canvas = c as unknown as OffscreenCanvas;
  return {
    canvas,
    createCanvas: (width, height) => {
      c.width = width;
      c.height = height;
      return canvas;
    },
    bitmaps,
  };
}
