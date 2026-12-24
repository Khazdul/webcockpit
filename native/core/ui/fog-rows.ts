// The fog of war's rows among the map's settings (mapper-rows.ts): the look,
// how much has been seen, all of it for the moment, and forgetting.

import { mix } from '../../../src/theme/color';
import { roomsText, theFog } from '../fog/keeper';
import { lab } from '../lab-now';
import type { Pen } from './popup';

/** Whose memory the player was asked about; it is asked anew for another. */
let asking: string | null = null;

export function fogRows(p: Pen): void {
  const { fog } = lab.get().map;
  const it = theFog.it;
  const name = fog ? (it?.name ?? null) : null;
  const ask = name !== null && asking === name;
  const help = ask ? `Forget the ${roomsText(it!.count)} ${name} has seen?` : (it?.line ?? '');
  p.setting('Fog of war', (x, y) => {
    p.toggle('fog', x, y, fog, (on) => (lab.update({ map: { fog: on } }), p.p.ui.changed()));
    if (!fog) return;
    const [top, gap] = [y - p.e(0.845), p.e(0.46)];
    const end = x - p.e(2) - p.e(0.92);
    if (ask) {
      const from = p.button('fog-keep', end, top, 'Keep', () => (asking = null));
      p.button('fog-forget', from - gap, top, 'Forget', () => ((asking = null), it!.forget()), { danger: true });
    } else {
      const from = p.button('fog-ask', end, top, 'Forget…', () => (asking = name), { off: name === null || !it!.count });
      p.button('fog-all', from - gap, top, it?.all ? 'Fog again' : 'Show all', () => it!.showAll(!it!.all));
    }
  }, { help, ...(ask ? { helpColor: mix(p.sf.dim, p.sf.fg, 0.6) } : {}) });
}
