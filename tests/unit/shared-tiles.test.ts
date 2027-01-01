// ADR 0154 addendum: a shared run's map is drawn in the shared runs' tileset
// (`SHARED_TILESET`). A link stores the default tiles; the watch page retiles
// every payload (`withSharedTiles`).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SHARED_TILESET, TILESET_IDS, overlayFor, overlayPath, sharedOverlay } from '../../src/map/tilesets';
import type { MapToolRequest, MapToolResponse } from '../../src/map/tools';
import { validatePayload } from '../../src/replay/validate';
import { defaultSettings } from '../../src/settings';
import { defaultExportDoc } from '../../src/share/edits';
import { prepareLinkPayload } from '../../src/share/link-payload';
import { sealLinkPayload } from '../../src/share/link-seal';
import type { ReplayPayload } from '../../src/share/payload';
import { needsSharedTiles, retileMap, withSharedTiles, withoutTiles } from '../../src/share/shared-tiles';
import type { ChainRun } from '../../src/player/timeline';
import { retiledWire } from '../../src/watch/frame-host';

const ROOT = join(import.meta.dirname, '../..');
const BASE = 'http://wc.test/';
const ASSETS = ['pixmaps/terrain-field.png', 'pixmaps/wall-north.png', 'pixmaps/stream-in-east.png', 'fonts/Cantarell18.fnt', 'fonts/Cantarell18_0.png'];

const fileUri = (rel: string, mime = 'image/png'): string => `data:${mime};base64,${readFileSync(join(ROOT, 'public', rel)).toString('base64')}`;

/** Serves `public/` and records the paths asked for. */
function publicFetch(asked: string[] = []): (url: string) => Promise<Response> {
  return async (url) => {
    const rel = url.slice(BASE.length);
    asked.push(rel);
    try {
      return new Response(readFileSync(join(ROOT, 'public', rel)));
    } catch {
      return new Response('', { status: 404 });
    }
  };
}

/** The map tool's subset answer: these assets, a tiny `.mm2`. */
const fakeTool = async (_req: MapToolRequest): Promise<MapToolResponse> => ({
  ok: true,
  t: 'subset',
  result: { mm2: new Uint8Array([1, 2, 3, 4]), rooms: 3, visited: 2, assets: ASSETS, name: 'arda.mm2' },
});

function chain(): ChainRun[] {
  const text = readFileSync(join(ROOT, 'tests/fixtures/map-demo.log'), 'utf8');
  const us = Number(/^(\d{16}) /.exec(text)?.[1] ?? 1_790_000_000_000_000);
  return [{ meta: { runId: 'Rasta/x', character: 'Rasta', startedUs: us, endedUs: null, sealed: true, bytes: text.length, lines: 0 }, text }];
}

/** The file a shared run draws for a pixmap. */
const shared = (key: string): string => fileUri(`map/${overlayPath(sharedOverlay(), key)}`);

/** A tile of a set that is not in the catalogue (the bytes of another picture). */
const OLD_TILE = fileUri('map/pixmaps/terrain-undefined.png');

/** An old link's payload: the map with some other set's tiles, its untinted flow and tints. */
function oldPayload(): ReplayPayload {
  return {
    schema: 1,
    title: 't',
    character: 'Rasta',
    level: 1,
    startUs: 1,
    settings: {},
    runs: [],
    comments: [],
    cuts: [],
    markers: [],
    map: {
      name: 'map.mm2',
      rooms: 3,
      visited: 2,
      mm2: 'AQIDBA==',
      files: {
        'pixmaps/terrain-field.png': OLD_TILE,
        'pixmaps/wall-north.png': fileUri('map/pixmaps/wall-north.png'),
        'fonts/Cantarell18.fnt': fileUri('map/fonts/Cantarell18.fnt', 'text/plain'),
      },
      streamsAsIs: true,
      tints: { dark: '#e3dcdc', noSundeath: '#f1eded' },
    },
  } as unknown as ReplayPayload;
}

describe('the shared tileset', () => {
  it('is a set of the catalogue; the default is no overlay (the pixmaps)', () => {
    expect(TILESET_IDS).toContain(SHARED_TILESET);
    expect(sharedOverlay()).toEqual(overlayFor(SHARED_TILESET));
    expect(overlayFor('default')).toBeUndefined();
  });

  it('is needed by a payload whose map has tiles', () => {
    const p = oldPayload();
    expect(needsSharedTiles(p)).toBe(true);
    const { map: _m, ...noMap } = p;
    expect(needsSharedTiles(noMap as ReplayPayload)).toBe(false);
    expect(needsSharedTiles({ ...p, map: { ...p.map!, files: { 'fonts/Cantarell18.fnt': p.map!.files['fonts/Cantarell18.fnt']! } } })).toBe(false);
  });

  it.each(TILESET_IDS)('retiles an old payload to %s: the set where it has the file, the default where it lacks it, fonts and the rest untouched', async (id) => {
    const p = oldPayload();
    const o = overlayFor(id);
    const asked: string[] = [];
    const out = await retileMap(p, o, { assetBase: `${BASE}map/`, fetch: publicFetch(asked) });
    const field = id === 'default' ? 'map/pixmaps/terrain-field.png' : `map/tilesets/${id}/terrain-field.png`;
    const wall = id === 'gefe-rik' ? 'map/tilesets/gefe-rik/wall-north.png' : 'map/pixmaps/wall-north.png';
    expect(asked.sort()).toEqual([field, wall].sort());
    expect(out.map!.files['pixmaps/terrain-field.png']).toBe(fileUri(field));
    expect(out.map!.files['pixmaps/wall-north.png']).toBe(fileUri(wall));
    expect(out.map!.files['fonts/Cantarell18.fnt']).toBe(p.map!.files['fonts/Cantarell18.fnt']);
    // The old set's flow and tints go with its tiles: these are the new set's (the default: MMapper's).
    expect(out.map!.streamsAsIs).toBe(o?.streamsAsIs);
    expect(out.map!.tints).toEqual(o?.tints);
    expect(out.map!.mm2).toBe(p.map!.mm2);
    expect(out.runs).toBe(p.runs);
    // The result is a payload the frame takes (it validates it again).
    expect(validatePayload(JSON.parse(JSON.stringify(out))).map!.files['pixmaps/terrain-field.png']).toBe(fileUri(field));
    // The input is not changed.
    expect(p.map!.files['pixmaps/terrain-field.png']).toBe(OLD_TILE);
  });

  it('`withSharedTiles` leaves no tile of the set a payload was made with', async () => {
    const out = await withSharedTiles(oldPayload(), { assetBase: `${BASE}map/`, fetch: publicFetch() });
    expect(out.map!.files['pixmaps/terrain-field.png']).toBe(shared('pixmaps/terrain-field.png'));
    expect(out.map!.files['pixmaps/wall-north.png']).toBe(shared('pixmaps/wall-north.png'));
  });

  it('rejects when a tile cannot be fetched', async () => {
    await expect(withSharedTiles(oldPayload(), { assetBase: `${BASE}map/`, fetch: async () => new Response('', { status: 503 }) })).rejects.toThrow(/503/);
  });
});

describe('a new link', () => {
  it('stores the default tiles (small), and the watch page draws it in the shared set', async () => {
    const asked: string[] = [];
    const prepared = await prepareLinkPayload(chain(), [], defaultExportDoc('Rasta/x'), defaultSettings(), { kind: 'url', url: 'arda.mm2' } as never, {
      base: BASE,
      fetch: publicFetch(asked),
      runMapTool: fakeTool,
    });
    const link = await sealLinkPayload(prepared);
    const stored = JSON.parse(gunzipSync(link.bytes).toString('utf8')) as ReplayPayload;
    expect(stored.map!.files['pixmaps/terrain-field.png']).toBe(fileUri('map/pixmaps/terrain-field.png'));
    expect(asked.some((a) => a.includes('tilesets/'))).toBe(false);
    const shown = await withSharedTiles(stored, { assetBase: `${BASE}map/`, fetch: publicFetch() });
    expect(shown.map!.files['pixmaps/terrain-field.png']).toBe(shared('pixmaps/terrain-field.png'));
    expect(shown.map!.files['pixmaps/stream-in-east.png']).toBe(shared('pixmaps/stream-in-east.png'));
    expect(shown.map!.files['pixmaps/wall-north.png']).toBe(shared('pixmaps/wall-north.png'));
  });
});

describe('the watch page posts the retiled payload only when the frame takes it (stage 73 review fix)', () => {
  const original = oldPayload();
  const read = (b: ArrayBuffer): ReplayPayload => JSON.parse(gunzipSync(new Uint8Array(b)).toString('utf8')) as ReplayPayload;

  /** No picture of any set, and the rest of the run as it was. */
  const expectTileless = (p: ReplayPayload): void => {
    expect(Object.keys(p.map!.files)).toEqual(['fonts/Cantarell18.fnt']);
    expect(p.map!.streamsAsIs).toBeUndefined();
    expect(p.map!.tints).toBeUndefined();
    expect(p.map!.mm2).toBe(original.map!.mm2);
    expect({ ...p, map: undefined }).toEqual({ ...original, map: undefined });
  };

  it('`withoutTiles` takes the tiles only, and leaves a run that has none alone', () => {
    expectTileless(withoutTiles(original));
    const { map: _m, ...noMap } = original;
    expect(withoutTiles(noMap as ReplayPayload)).toBe(noMap);
  });

  it('posts the retiled bytes when they are valid and within the limit', async () => {
    const out = await withSharedTiles(oldPayload(), { assetBase: `${BASE}map/`, fetch: publicFetch() });
    const wire = await retiledWire(out, original);
    expect(read(wire).map!.files['pixmaps/terrain-field.png']).toBe(shared('pixmaps/terrain-field.png'));
  });

  it('plays without tiles when the retiled JSON is over the limit', async () => {
    const out = await withSharedTiles(oldPayload(), { assetBase: `${BASE}map/`, fetch: publicFetch() });
    const size = new TextEncoder().encode(JSON.stringify(out)).byteLength;
    const wire = await retiledWire(out, original, size - 1);
    expectTileless(read(wire));
    expect(read(await retiledWire(out, original, size)).map).toBeDefined();
  });

  it('plays without tiles when the retiled payload fails the validation', async () => {
    const p = oldPayload();
    const bad = { ...p, map: { ...p.map!, files: { ...p.map!.files, 'pixmaps/terrain-field.png': 'javascript:alert(1)' } } } as ReplayPayload;
    expect(() => validatePayload(JSON.parse(JSON.stringify(bad)))).toThrow();
    const wire = await retiledWire(bad, original);
    expectTileless(read(wire));
  });
});
