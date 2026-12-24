// The fog of war's rows among the map's settings (mapper-rows.ts): the look,
// how much has been seen, all of it for the moment, and forgetting.

import { mix } from '../../../src/theme/color';
import { roomsText, theFog } from '../fog/keeper';
import type { FogLook } from '../lab';
import { lab } from '../lab-now';
import type { Option, Pen } from './popup';

const LOOKS: readonly Option<'off' | FogLook>[] = [
  { value: 'off', label: 'Off' },
  { value: 'mist', label: 'Mist' },
  { value: 'ink', label: 'Ink' },
];
/** Whose memory the player was asked about; it is asked anew for another. */
let asking: string | null = null;

export function fogRows(p: Pen): void {
  const { e, sf, at } = p;
  const { fog, fogLook } = lab.get().map;
  const it = theFog.it;
  p.setting('Fog of war', (x, y) => p.segmented('fog', x, y, LOOKS, fog ? fogLook : 'off', (v) => (lab.update({ map: v === 'off' ? { fog: false } : { fog: true, fogLook: v } }), p.p.ui.changed())));
  // One line, there also when it is off: the page keeps its height.
  const [left, right, k, h] = [at.x + e(1.077), at.x + at.w - e(1.077), 0.846, e(1.69)];
  const name = fog ? (it?.name ?? null) : null;
  const ask = name !== null && asking === name;
  let end = right;
  if (ask) {
    end = p.button('fog-keep', right, p.y, 'Keep', () => (asking = null)) - e(0.46);
    end = p.button('fog-forget', end, p.y, 'Forget', () => ((asking = null), it!.forget()), { danger: true }) - e(0.46);
  } else {
    end = p.button('fog-ask', right, p.y, 'Forget…', () => (asking = name), { off: name === null || !it!.count }) - e(0.46);
    end = p.button('fog-all', end, p.y, it?.all ? 'Fog again' : 'Show all', () => it!.showAll(!it!.all), { off: !fog }) - e(0.46);
  }
  const text = ask ? `Forget the ${roomsText(it!.count)} ${name} has seen?` : (it?.line ?? '');
  // (Two lines at most, in the height of the buttons.)
  const lines = text.split(/(?<=\.) (?=Reading)/);
  lines.forEach((t, i) => p.text(left, p.y + h / 2 + (i - lines.length / 2) * e(1.2 * k), e(1.2 * k), t, ask ? mix(sf.dim, sf.fg, 0.6) : sf.faint, { k, max: end - left }));
  p.y += h + e(0.5);
}
