// Bakes a sign over the rooms (pins.ts) for the map's worker, which cannot
// turn SVG into a picture (worker/sign-images.ts asks for it).

import { signSvg } from './pins';

/** Null: this browser cannot. */
export async function bakeSign(doc: Document, name: string): Promise<ImageBitmap | null> {
  const win = doc.defaultView;
  if (!win || typeof win.createImageBitmap !== 'function') return null;
  try {
    const img = new win.Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(signSvg(name))}`;
    await img.decode();
    return await win.createImageBitmap(img, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
  } catch {
    return null;
  }
}
