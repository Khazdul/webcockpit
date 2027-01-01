import fs from 'node:fs';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { FONT_STRIDE, parseFnt } from '../../src/map/render/font';
import { pxPerRoom } from '../../src/map/view';
import { calm, crowds } from '../core/map-render/crowd';
import { type Eye, FlatNames, flatNames } from '../core/map-render/names';

const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), async (b: Uint8Array) => new Uint8Array(zlib.inflateSync(b)));
const fm = parseFnt(fs.readFileSync('public/map/fonts/Cantarell36.fnt', 'utf8'));
const bree = map.names.findIndex((n) => n.includes('Prancing Pony'));
const eye = (px: number, o: Partial<Eye> = {}): Eye => ({
  view: { x: map.x[bree]! + 0.5, y: map.y[bree]! + 0.5, layer: 0, zoom: px / pxPerRoom(1, 0) }, w: 1200, h: 800, dpr: 2, light: false, tokens: [bree], fog: null, ...o,
});
/** The names' boxes in the picture, device px: each name's letters share an anchor and stand together. */
function drawn(verts: Float32Array): Set<string> {
  const at = new Set<string>();
  for (let i = 0; i < verts.length; i += FONT_STRIDE) at.add(`${verts[i]!.toFixed(3)},${verts[i + 1]!.toFixed(3)}`);
  return at;
}

describe('the flat map\'s names', () => {
  it('has the lands from afar, the towns nearer, and the signs and doors where they always were', () => {
    const at = (px: number): number => {
      const n = new FlatNames();
      n.setMap(map, []);
      return drawn(n.step(fm, eye(px), 0.02, true).verts!).size;
    };
    expect(at(2)).toBeGreaterThan(8);
    expect(at(2)).toBeLessThan(40);
    expect(at(7)).toBeGreaterThan(20);
    expect(at(30)).toBeGreaterThan(5);
  });
  it('is not laid out again while the map is dragged a little, and asks for nothing at rest', () => {
    const n = new FlatNames();
    n.setMap(map, []);
    const e = eye(20);
    expect(n.step(fm, e, 0.02, true).verts).not.toBeNull();
    expect(n.step(fm, { ...e, view: { ...e.view, x: e.view.x + 1 } }, 0.02, false)).toEqual({ verts: null, on: false });
    expect(n.step(fm, { ...e, view: { ...e.view, x: e.view.x + 90 } }, 0.02, true).verts).not.toBeNull();
  });
  it('comes softly', () => {
    const n = new FlatNames();
    n.setMap(map, []);
    expect(n.step(fm, eye(20), 0.02, false).on).toBe(true);
    for (let i = 0; i < 20; i++) n.step(fm, eye(20), 0.02, false);
    expect(n.step(fm, eye(20), 0.02, false)).toEqual({ verts: null, on: false });
  });
  it('tells nothing that is in the fog', () => {
    const n = new FlatNames();
    n.setMap(map, []);
    expect(n.step(fm, eye(7, { fog: { turn: 1, at: () => 0.5 } }), 0.02, true).verts?.length ?? 0).toBe(0);
  });
  it('says a land and its sign once', () => {
    const all = flatNames(map, []).filter((n) => n.text.text === 'Old Forest').sort((p, q) => p.from - q.from);
    expect(all.map((n) => n.kind)).toEqual(['realm', 'land', 'sign']);
    expect(all.slice(1).map((n) => n.from)).toEqual(all.slice(0, 2).map((n) => n.to));
  });
});

describe('the flat map\'s mazes', () => {
  it('thins the Old Forest and leaves Bree as it was', () => {
    const much = crowds(map);
    expect(calm(much[bree]!)).toEqual({ alpha: 1, middle: 0, wide: 1 });
    expect(calm(much[29000]!).alpha).toBeLessThan(0.4);
    expect(calm(100).alpha).toBeGreaterThan(0.2);
    // (Nearly all are nothing out of the common.)
    expect([...much].filter((v) => calm(v).alpha < 1).length / map.roomCount).toBeLessThan(0.08);
  });
});
