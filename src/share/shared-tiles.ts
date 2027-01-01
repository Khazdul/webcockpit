// The tiles of a shared run (ADR 0154 addendum): a run shared by a link or
// published in the Community draws its map with `SHARED_TILESET`, whatever
// set the sender draws.
//
// A link stores MMapper's default tiles, as the HTML file does. The watch
// page gives every payload the shared set's tiles before it goes to the
// frame (src/watch/frame-host.ts): the frame may fetch nothing
// (`connect-src 'none'`), the page fetches the files from its own origin
// (cached across runs), and the frame validates the result as any payload.
// So a run whose payload embeds another set's tiles is drawn in the shared
// one too.
//
// `retileMap` swaps the `pixmaps/` files the payload already carries (the
// subset's `neededAssets`) for a tileset's (each from the set when it has
// the file, else the default `pixmaps/`, as `embedReplayMap` does); the
// fonts, the subset and everything else stay.

import { overlayPath } from '../map/assets';
import type { TilesetOverlay } from '../map/protocol';
import { sharedOverlay } from '../map/tilesets';
import { toBase64 } from '../replay/codec';
import type { ReplayMap, ReplayPayload } from './payload';

export interface RetileOptions {
  /** Asset root URL (`…/map/`). */
  assetBase: string;
  fetch?: (url: string) => Promise<Response>;
}

/** Whether `p` has map tiles to draw in the shared set (false: no map, or no tiles in it). */
export function needsSharedTiles(p: ReplayPayload): boolean {
  return p.map !== undefined && Object.keys(p.map.files).some((k) => k.startsWith('pixmaps/'));
}

/**
 * `p` with its map's tiles from `overlay` (undefined: MMapper's default
 * pixmaps), with the set's flow and room tints. A new object; `p` itself
 * when it has no map. Rejects when a file cannot be fetched.
 */
export async function retileMap(p: ReplayPayload, overlay: TilesetOverlay | undefined, o: RetileOptions): Promise<ReplayPayload> {
  if (!p.map) return p;
  const f = o.fetch ?? ((url: string) => fetch(url));
  const base = o.assetBase.endsWith('/') ? o.assetBase : `${o.assetBase}/`;
  const files: Record<string, string> = { ...p.map.files };
  await Promise.all(
    Object.keys(files)
      .filter((k) => k.startsWith('pixmaps/'))
      .map(async (k) => {
        const resp = await f(base + overlayPath(overlay, k));
        if (!resp.ok) throw new Error(`${k}: HTTP ${resp.status}`);
        files[k] = `data:image/png;base64,${toBase64(new Uint8Array(await resp.arrayBuffer()))}`;
      }),
  );
  const { streamsAsIs: _s, tints: _t, ...rest } = p.map;
  const map: ReplayMap = {
    ...rest,
    files,
    ...(overlay?.streamsAsIs ? { streamsAsIs: true } : {}),
    ...(overlay?.tints ? { tints: { ...overlay.tints } } : {}),
  };
  return { ...p, map };
}

/**
 * `p` without its map's tiles, for when the shared set's cannot be had: the
 * map is drawn with its walls, lines and labels alone (an absent pixmap is
 * an empty one: `EMPTY_PNG`, src/replay/map-host.ts). `p` itself when it has none.
 */
export function withoutTiles(p: ReplayPayload): ReplayPayload {
  if (!p.map || !needsSharedTiles(p)) return p;
  const { streamsAsIs: _s, tints: _t, ...rest } = p.map;
  const files = Object.fromEntries(Object.entries(p.map.files).filter(([k]) => !k.startsWith('pixmaps/')));
  return { ...p, map: { ...rest, files } };
}

/** `p` drawn with the shared set's tiles (`p` itself when it has none to draw). */
export async function withSharedTiles(p: ReplayPayload, o: RetileOptions): Promise<ReplayPayload> {
  return needsSharedTiles(p) ? retileMap(p, sharedOverlay(), o) : p;
}
