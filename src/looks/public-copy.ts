// The public copy of an own image (stage 81 part E, ADR 0176): what other
// players get when you choose an own image for your character. Made on the
// device from the shelf's picture: decoded and drawn again on a canvas at
// the largest size a token draws it (LOOK_SHARED_IMAGE_PX, the map's 128 px
// texture), then encoded anew (WebP, else JPEG on the token's dark ground),
// so nothing of the file it came from (EXIF, a location, a name) goes with
// it. At most LOOK_SHARED_IMAGE_MAX_BYTES; the shelf's private, encrypted
// copy is not touched.

import { LOOK_SHARED_IMAGE_MAX_BYTES, LOOK_SHARED_IMAGE_PX } from '../../shared/cloud/api';
import { type CanvasLike, cropStart, encodeSquare } from './crop';

export interface CopyHost {
  createImageBitmap?: (b: Blob) => Promise<ImageBitmap>;
  /** A canvas to draw on (absent: none can be made here). */
  canvas?: () => CanvasLike | null;
}

function pageHost(): CopyHost {
  const g = globalThis as { createImageBitmap?: typeof createImageBitmap; document?: Document };
  return {
    ...(typeof g.createImageBitmap === 'function' ? { createImageBitmap: (b: Blob) => g.createImageBitmap!(b) } : {}),
    canvas: () => (g.document ? (g.document.createElement('canvas') as unknown as CanvasLike) : null),
  };
}

/** The copy of the picture `bytes`, or null when it cannot be made here. */
export async function publicCopy(bytes: ArrayBuffer | Uint8Array | null, host: CopyHost = pageHost()): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  if (!bytes || !host.createImageBitmap) return null;
  const canvas = host.canvas?.() ?? null;
  if (!canvas) return null;
  let bmp: ImageBitmap;
  try {
    bmp = await host.createImageBitmap(new Blob([bytes as BlobPart]));
  } catch {
    return null;
  }
  try {
    if (!bmp.width || !bmp.height) return null;
    const side = LOOK_SHARED_IMAGE_PX;
    const r = await encodeSquare(bmp, cropStart(bmp.width, bmp.height, side), canvas, LOOK_SHARED_IMAGE_MAX_BYTES, side);
    return r.ok ? { type: r.type, bytes: r.bytes } : null;
  } finally {
    bmp.close?.();
  }
}
