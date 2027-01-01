import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SceneLabel } from '../../src/map/render/characters';
import { FONT_STRIDE, FontVerts, parseFnt } from '../../src/map/render/font';
import { type Around, GroupNames } from '../core/map-render/group-names';

const fm = parseFnt(fs.readFileSync(`public/map/fonts/${fs.readdirSync('public/map/fonts').find((f) => f.endsWith('.fnt'))}`, 'utf8'));
const s = 44;
const label = (text: string, x: number, y: number, mark = false): SceneLabel => ({ text, color: [0.3, 0.6, 1, 1], x, y, up: s / 2 + 2, edge: false, room: [x, y, 0], mark });
const around = (at: readonly (readonly [number, number])[]): Around => ({ w: 900, h: 600, dpr: 1, s, tokens: at.map(([x, y]) => [x, y, s * 0.42] as const) });
type Box = ReturnType<GroupNames['lay']>[number];
const meet = (a: Box, b: { l: number; t: number; r: number; b: number }): boolean => a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5;

describe('the group\'s names on the flat map', () => {
  it('lie on no token, no label and no other name when the group walks in a row', () => {
    for (const [dx, dy] of [[0, -s], [s, 0], [s, s]] as const) {
      const at = [0, 1, 2, 3, 4].map((i) => [400 + i * dx, 300 + i * dy] as const);
      const labels = [label('Beren', ...at[1]!), label('Ithiliel', ...at[1]!), label('Grimbold', ...at[2]!), label('Halla', ...at[3]!), label('Oin', ...at[4]!), label('Orc patrol', ...at[1]!, true)];
      const out = new FontVerts();
      const e = around(at);
      const said = new GroupNames().lay(fm, labels, e, out);
      expect(said.map((q) => q.text).sort()).toEqual(['Beren', 'Grimbold', 'Halla', 'Ithiliel', 'Oin', 'Orc patrol']);
      said.forEach((a, i) => {
        for (const b of said.slice(i + 1)) expect(meet(a, b), `${a.text} ${b.text}`).toBe(false);
        for (const [x, y, q] of e.tokens) expect(meet(a, { l: x - q, t: y - q, r: x + q, b: y + q }), a.text).toBe(false);
      });
      expect(out.data.length % FONT_STRIDE).toBe(0);
    }
  });
  it('stay on their side while it is free, and stand over their token when all is free', () => {
    const names = new GroupNames();
    const lay = (at: readonly (readonly [number, number])[], x: number): Box => names.lay(fm, [label('Beren', x, 300)], around(at), new FontVerts())[0]!;
    expect(lay([[400, 300]], 400).b).toBeLessThan(300 - s / 2);
    const aside = lay([[400, 300], [400, 256]], 400);
    expect(aside.l).toBeGreaterThan(400);
    expect(lay([[500, 300]], 500).l).toBeGreaterThan(500);
  });
});
