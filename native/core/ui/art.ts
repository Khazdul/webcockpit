// The engraved portraits as SVG, for the Character card's frame and the
// round tokens: drawn once each and kept.

import { type PortraitId, type PortraitSize, type Sex, loadDraw } from '../../../src/panes/portraits';

const art = new Map<string, string>();

/** What fills a 200 × 200 box, or null while it is made: `ready` is called when it is there. */
export function engraving(id: PortraitId, sex: Sex, size: PortraitSize, ready: () => void): string | null {
  const key = `${id}|${sex}|${size}`;
  const have = art.get(key);
  if (have) return have;
  void drawn(id, sex, size).then((svg) => svg && ready());
  return null;
}
/** The same, waited for; null: there is none. */
export async function drawn(id: PortraitId, sex: Sex, size: PortraitSize): Promise<string | null> {
  const key = `${id}|${sex}|${size}`;
  const draw = await loadDraw(id);
  if (draw && !art.has(key)) art.set(key, draw({ sex, size, uid: 'face' }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''));
  return art.get(key) ?? null;
}
