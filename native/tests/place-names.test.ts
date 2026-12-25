import fs from 'node:fs';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { type Name, namesOf } from '../core/map3d/labels';
import { type Used, parted, placeKind, usedOf } from '../core/map3d/place-names';
import { whole } from '../core/map3d/slow';
import { buildWorld } from '../core/map3d/world';

const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), async (b: Uint8Array) => new Uint8Array(zlib.inflateSync(b)));
const names = whole(namesOf(buildWorld(map)));
const said = (text: string): Name[] => names.filter((n) => n.text.toLowerCase() === text.toLowerCase());

describe('what a mark of a place is', () => {
  const none: Used = new Map();
  it('is told by how it is written', () => {
    for (const t of ['OERMG', 'OER by Rock', 'to Southern Bluffs', "West Moria gates (say 'friend' to enter)", 'spider area', 'PANEL', 'Room 12']) expect(placeKind(t, none), t).toBe('note');
    for (const t of ["DURIN'S BRIDGE", 'WEST GATE MORIA']) expect(placeKind(t, none), t).toBe('spot');
    for (const t of ['Bree', 'Ost-in-Edhil', 'Halls of the Morruhk', 'Zaugurz Orc Caves (ZOC)']) expect(placeKind(t, none), t).toBe('town');
    expect(parted('Zaugurz Orc Caves (ZOC)')).toEqual(['Zaugurz Orc Caves', '(ZOC)']);
  });
  it('and by how the rooms use its words', () => {
    const descs = ['You sit on a ledge, and Stock lies below. Stock it is.', 'A narrow ledge above Stock, where all of Stock may stock up.'];
    const small = { roomCount: 2, descs } as unknown as MapData;
    const used = whole(usedOf(small, ['Ledge', 'Stock']));
    expect(used.get('stock')).toEqual([1, 3]);
    expect(placeKind('Ledge', used)).toBe('spot');
    expect(placeKind('Stock', used)).toBe('town');
    expect(placeKind('Oak Hill', new Map([['oak', [9, 0]], ['hill', [9, 0]]]), { homes: 1, streets: 0.4 })).toBe('town');
    expect(placeKind('Oak Hill', new Map([['oak', [9, 0]], ['hill', [9, 0]]]))).toBe('spot');
  });
});

describe('the names from afar', () => {
  it('has no name twice within a distance at any scale, but on the way there', () => {
    for (const px of [2, 5.2, 5.49, 5.5, 5.51, 7, 10, 14, 20, 30, 60]) {
      const at = names.filter((n) => (n.hand === 'town' && n.rank < 100 || n.hand === 'land' || n.hand === 'realm') && px >= n.from && px < n.to);
      for (const a of at) for (const b of at) if (a !== b && a.floor === b.floor && a.text.toLowerCase() === b.text.toLowerCase()) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.text} ${px}`).toBeGreaterThan(39);
    }
  });
  it('sets a town where its houses are, and keeps the mark by the road as a note', () => {
    for (const [text, x] of [['Archet', 228], ['Staddle', 234], ['Combe', 239], ['Bucklebury', 190], ['Stock', 193]] as const) {
      const [town, ...rest] = said(text);
      expect(town!.hand).toBe('town');
      expect(Math.abs(town!.x - x)).toBeLessThan(2);
      expect(rest.map((n) => [n.hand, n.twin === town]), text).toEqual([['note', true]]);
    }
  });
  it('goes on with a land\'s name where the land is', () => {
    const bree = said('Bree').sort((a, b) => a.from - b.from);
    expect(bree.map((n) => n.hand)).toEqual(['realm', 'land', 'town', 'note']);
    expect(bree[2]!.from).toBe(bree[1]!.to);
    expect([bree[2]!.x, bree[3]!.twin]).toEqual([bree[1]!.x, bree[2]]);
  });
  it('keep a note in the square it is written in', () => {
    for (const t of ['4s', '7s', '10s', '13s', '17s']) {
      const n = names.find((q) => q.text === t && q.hand === 'note')!;
      expect([n.cell![0], map.x.some((x, r) => x === n.cell![0] && map.y[r] === n.cell![1] && map.z[r] === n.floor)], t).toEqual([111, true]);
    }
    expect(names.filter((n) => n.hand === 'mob').every((n) => n.cell)).toBe(true);
    expect(names.filter((n) => n.hand === 'town').some((n) => n.cell)).toBe(false);
  });
});
