// The layers' legend on the map (core/ui/legend.ts).
import { expect, it } from 'vitest';
import { surfaceColors } from '../../src/theme/surface';
import { LAYER_GROUPS } from '../core/map-layers';
import { legend } from '../core/ui/legend';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, _k: number, t: string) => t.length * size * 0.6 } });

it('has the cross for all on a row of its own, over the layers', () => {
  const ids = LAYER_GROUPS.flatMap((g) => g.layers).slice(0, 2).map((l) => l.id);
  const { parts } = legend(ids, surfaceColors('#000000'), 900, 600, 14, 1, null)!;
  const all = parts.find((p) => p.id === 'all')!.rect;
  const rows = ids.map((id) => parts.find((p) => p.id === id)!.rect);
  expect(rows).toHaveLength(2);
  for (const r of rows) expect(r.y).toBeGreaterThan(all.y + all.h - 1);
});
