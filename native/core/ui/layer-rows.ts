// The map's layers in its settings: a page of their own,
// for they are not for the daily play. Each is a row that lights it; the
// map shows a legend while any is lit (ui/legend.ts).

import { LAYER_GROUPS, type LayerKind, TERRAIN_LAYER, shownLayers, toggledLayer } from '../map-layers';
import { lab } from '../lab-now';
import { alpha, type Pen } from './popup';
import type { Rect } from './svg';

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const put = (p: Pen, layers: string[]): void => (lab.update({ map: { layers } }), p.p.ui.changed());

export function layersPage(p: Pen): void {
  const { e, sf, at, s } = p;
  const { layers } = lab.get().map;
  const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  const end = p.button('layers-none', right, p.y, 'Put all out', () => put(p, []), { off: layers.length === 0 });
  p.text(left, p.y, e(1.69), 'Lit over the map, each in its colour', sf.faint, { k: 0.846, max: end - left - e(0.46) });
  p.y += e(2);

  const cols = 2;
  const w = (right - left + e(0.62)) / cols;
  const cell = (k: LayerKind, r: Rect, swatch: string[]): void => {
    const on = layers.includes(k.id);
    const id = `layer-${k.id}`;
    const over = p.hot(id) || p.p.ringed(id);
    s.box(r, { r: 4, border: on ? alpha(swatch[0]!, 0.75) : over ? sf.borderHot : sf.line, fill: [on ? alpha(swatch[0]!, 0.13) : over ? sf.hover : sf.field] });
    // Its colour: full when it is lit, a ring when not.
    const d = e(0.95);
    const b = { x: r.x + e(0.7), y: r.y + (r.h - d) / 2, w: d, h: d };
    if (!on) s.box(b, { r: 2, border: alpha(swatch[0]!, 0.85) });
    else if (swatch.length === 1) s.box(b, { r: 2, fill: [swatch[0]!] });
    if (swatch.length > 1) swatch.forEach((c, i) => s.box({ x: b.x + ((i % 2) * d) / 2, y: b.y + (Math.floor(i / 2) * d) / 2, w: d / 2, h: d / 2 }, { fill: [on ? c : alpha(c, 0.45)] }));
    const x = b.x + d + e(0.62);
    const max = r.x + r.w - e(0.5) - x;
    p.text(x, r.y + e(0.38), e(1.23), k.label, on || over ? sf.hot : sf.fg, { max });
    p.text(x, r.y + e(1.66), e(1.07), k.help, sf.faint, { k: 0.8, max });
    p.control({ id, rect: r, press: () => put(p, toggledLayer(layers, k.id)), plain: true });
  };
  const h = e(3.1);
  const gap = e(0.38);
  const list = (all: readonly [LayerKind, string[]][]): void => {
    all.forEach(([k, c], i) => cell(k, { x: left + (i % cols) * w, y: p.y + Math.floor(i / cols) * (h + gap), w: w - e(0.62), h }, c));
    p.y += Math.ceil(all.length / cols) * (h + gap);
  };
  const terrain: LayerKind = { id: TERRAIN_LAYER, label: 'Terrain', help: 'Flat colours, no tiles', color: 0x93ad6a };
  LAYER_GROUPS.forEach((g, i) => {
    p.sub(g.title, i ? 0.5 : 0);
    const own = g.layers.map((k): [LayerKind, string[]] => [k, [css(k.color)]]);
    list(i === LAYER_GROUPS.length - 1 ? [...own, [terrain, ['#93ad6a', '#4583b0', '#a9905c', '#4b7546']]] : own);
  });
}
