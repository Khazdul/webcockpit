import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { FOLK, HOMES, ROOFS, folkAt, homeOf, lands, roofOf } from '../core/map3d/land/dusk/folk';
import { PIECES, hallPiece, pieceFor, porch } from '../core/map3d/land/dusk/halls';
import { homeModel } from '../core/map3d/land/dusk/houses';
import { INNER, innerModel } from '../core/map3d/land/dusk/insides';
import { CORNER, type Model } from '../core/map3d/land/dusk/kit';
import { EACH, Placing, covered } from '../core/map3d/land/dusk/place';
import { YARD, yardModel } from '../core/map3d/land/dusk/yards';
import { Grown } from '../core/map3d/land/grow';
import { whole } from '../core/map3d/slow';
import { worldOf } from '../core/map3d/world';

const sound = (m: Model): void => {
  expect(m.data.length).toBeGreaterThan(0);
  expect(m.data.length % (CORNER * 3)).toBe(0);
  expect(m.data.every(Number.isFinite)).toBe(true);
};

describe('the near view, the film at dusk', () => {
  it('makes every shape, near and far', () => {
    for (const h of HOMES) for (const fine of [true, false]) sound(homeModel(h, fine)!);
    for (const r of ROOFS) for (const p of PIECES) for (const fine of [true, false]) sound(hallPiece(r, p, fine));
    for (const r of ROOFS) for (const inn of [true, false]) sound(porch(r, inn));
    for (const i of INNER) sound(innerModel(i));
    for (const y of YARD) for (const fine of [true, false]) sound(yardModel(y, fine));
  });
  it('has a piece of roof for every way a room can go on', () => {
    for (let k = 1; k < 16; k++) expect(pieceFor([0, 1, 2, 3].map((d) => (k >> d & 1) === 1))).not.toBeNull();
    expect(pieceFor([true, false, false, false])).toEqual({ piece: 'end', turn: 0 });
    expect(pieceFor([false, true, false, true])!.piece).toBe('along');
  });
  it('builds as the people do', () => {
    expect(homeOf('A Hobbit Hole', FOLK.HOBBIT, 0.9)).toBe('smial');
    expect(homeOf('A Hobbit Hole', FOLK.MEN, 0.9)).toBe('smial');
    expect(homeOf('A Quiet Room', FOLK.ELF, 0.1)).toBe('elven');
    expect(homeOf('A Watchtower', FOLK.MEN, 0.1)).toBe('tower');
    expect(homeOf('A Farmhouse', FOLK.NORTH, 0.1)).toBe('thatched');
    expect(roofOf(['Prancing Pony Inn', 'The Lounge', 'Kitchen'], FOLK.MEN)).toBe('tiled');
    expect(roofOf(['Hall of Fire', 'A Hall'], FOLK.ELF)).toBe('leafed');
    expect(roofOf(['Bag End', 'A Study'], FOLK.HOBBIT)).toBe('turf');
  });

  it('knows who lives where on the real map, and leaves ways and middles free', async () => {
    const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
    const o = worldOf(map);
    const l = whole(lands(o));
    expect(folkAt(o, l, 237, -97)).toBe(FOLK.MEN);
    expect(folkAt(o, l, 153, -58)).toBe(FOLK.HOBBIT);
    expect(folkAt(o, l, 388, -20)).toBe(FOLK.ELF);
    expect(folkAt(o, l, 22, -47)).toBe(FOLK.DWARF);
    expect(folkAt(o, l, 338, -245)).toBe(FOLK.NORTH);
    expect(folkAt(o, l, 463, -82)).toBe(FOLK.ORC);

    const grown = new Grown(o, false, covered(o));
    whole(grown.grow());
    const placing = new Placing(o, grown, l);
    whole(placing.all());
    let things = 0;
    for (const [key, of] of placing.out.lists) for (const list of of.values()) for (let i = 0; i < list.n; i += EACH) {
      things++;
      const [x, y] = [list.data[i]!, list.data[i + 1]!];
      expect(Number.isFinite(x + y)).toBe(true);
      if (/^yard:(well|fountain|crates|cart|stall|logs|bales|bench|signpost|statue|lamp|flowers)/.test(key)) {
        const mid = Math.max(Math.abs(x - Math.floor(x) - 0.5), Math.abs(y - Math.floor(y) - 0.5));
        expect(mid).toBeGreaterThan(0.25);
      }
    }
    expect(things).toBeGreaterThan(5000);
  }, 60000);
});
