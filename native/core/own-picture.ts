// The player's own picture for a look: the file dialog, and squares of a file
// (app/src/image.rs, where the web has a file input and a canvas).

import { type CropState, cropScale } from '../../src/looks/crop';

const utf8 = (b: ArrayBuffer): string => host.decode(new Uint8Array(b));

/** The path picked in the desktop's dialog; null: none was; `undefined`: this desktop has no such dialog. */
export async function pickPicture(): Promise<string | null | undefined> {
  const r = await answered((id) => host.pickImage(id));
  return r.status === 200 ? utf8(r.body) : r.status === 204 ? null : undefined;
}
/** Opens a file to crop, shown as `held:crop`; its size, or null when it is no picture. */
export async function openPicture(path: string): Promise<{ w: number; h: number } | null> {
  const r = await answered((id) => host.openImage(id, path));
  if (r.status !== 200) return null;
  const [w, h] = utf8(r.body).split(' ').map(Number) as [number, number];
  return { w, h };
}
export const shutPicture = (): void => host.openImage(0);
/** A square `px` wide of the open picture as `crop` has it, or the middle of `file`: a JPEG of at most `most` bytes. */
export async function cutPicture(file: Uint8Array | null, crop: CropState | null, px: number, most: number): Promise<Uint8Array<ArrayBuffer> | 'big' | 'failed'> {
  const k = crop ? cropScale(crop) : 1;
  const side = crop ? crop.view / k : 0;
  const at = crop ? [crop.w / 2 - crop.x / k - side / 2, crop.h / 2 - crop.y / k - side / 2] as const : ([0, 0] as const);
  const r = await answered((id) => host.cutImage(id, file, at[0], at[1], side, px, most));
  return r.status === 200 ? new Uint8Array(r.body) : r.status === 413 ? 'big' : 'failed';
}
