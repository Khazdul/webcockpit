import { expect, it } from 'vitest';
import { DOOR_FLAG, EXIT_FLAG, LIGHT, LOAD_FLAGS, MOB_FLAGS, type MapData } from '../../src/map/model';
import { LAYER_GROUPS, TERRAIN_COLORS, TERRAIN_LAYER, TERRAIN_NAMES, bands, litRooms, roomLight, shownLayers, toggledLayer } from '../core/map-layers';
import { LEVELS, gridOf, lightSlices, rawGrid, softGrid } from '../core/map-render/light-grid';

const bit = (names: readonly string[], n: string): number => 1 << names.indexOf(n);
/** Three rooms in a row, one below: an orc by a well, herbs in the dark behind a hidden door, a road; a cellar. */
const map = {
  roomCount: 4,
  x: Int32Array.from([0, 1, 2, 0]),
  y: Int32Array.from([0, 0, 0, 0]),
  z: Int32Array.from([0, 0, 0, -1]),
  terrain: Uint8Array.from([3, 4, 11, 1]),
  light: Uint8Array.from([LIGHT.LIT, LIGHT.DARK, LIGHT.LIT, LIGHT.DARK]),
  ridable: new Uint8Array(4),
  sundeath: new Uint8Array(4),
  mobFlags: Uint32Array.from([bit(MOB_FLAGS, 'aggressive_mob'), 0, 0, 0]),
  loadFlags: Uint32Array.from([bit(LOAD_FLAGS, 'water'), bit(LOAD_FLAGS, 'herb'), 0, 0]),
  exitFlags: Uint32Array.from({ length: 28 }, (_, i) => (i === 7 ? EXIT_FLAG.EXIT | EXIT_FLAG.DOOR : 0)),
  doorFlags: Uint32Array.from({ length: 28 }, (_, i) => (i === 7 ? DOOR_FLAG.HIDDEN : 0)),
  bounds: { minX: 0, maxX: 2, minY: 0, maxY: 0, minZ: -1, maxZ: 0 },
} as unknown as MapData;

it('a layer lights its rooms, and what is not there lights nothing', () => {
  const l = litRooms(map, ['dark', 'nonsense', 'aggressive', 'hidden'])!;
  // In the menu's order, however they were lit.
  expect(l.lit.map((k) => [k.id, ...k.rooms].join())).toEqual(['aggressive,255,0,0,0', 'hidden,0,255,0,0', 'dark,0,255,0,255']);
  expect(l.ground).toBeNull();
  expect(litRooms(map, [])).toBeNull();
  expect(litRooms(map, ['nonsense'])).toBeNull();
  expect(litRooms(map, [TERRAIN_LAYER])!.ground![2]).toBe(TERRAIN_COLORS[TERRAIN_NAMES.indexOf('road')]);
});

it('a room has the colours of all that light it, or one of them mixed', () => {
  const l = litRooms(map, ['aggressive', 'water'])!;
  const [red, blue] = shownLayers(['water', 'aggressive']).map((k) => k.color);
  expect(bands(l, 0)).toEqual([red, blue]);
  expect(roomLight(l, 2)).toBeNull();
  const one = roomLight(l, 0)!;
  expect(one.strength).toBe(1);
  expect(one.color >> 16).toBe(Math.round(((red! >> 16) + (blue! >> 16)) / 2));
});

it('a layer is lit and put out, and each has a colour of its own', () => {
  expect(toggledLayer(['water'], 'herbs')).toEqual(['water', 'herbs']);
  expect(toggledLayer(['water', 'herbs'], 'water')).toEqual(['herbs']);
  const all = LAYER_GROUPS.flatMap((g) => g.layers);
  expect(new Set(all.map((k) => k.color)).size).toBe(all.length);
  expect(TERRAIN_COLORS).toHaveLength(TERRAIN_NAMES.length);
});

it('the grid holds a floor, and its soft ones a patch round each room', () => {
  const g = gridOf(map);
  const l = litRooms(map, ['aggressive', TERRAIN_LAYER])!;
  const at = (x: number, y: number): number => (y - g.y) * g.w + x - g.x;
  const raw = rawGrid(map, g, 0, l.lit[0]!.rooms);
  expect(raw[at(0, 0)]).toBe(255);
  expect(raw.reduce((a, b) => a + b)).toBe(255);
  const soft = softGrid(raw, g, 1.4);
  expect(soft[at(0, 0)]).toBe(Math.round(255 * (1 - 1 / Math.E)));
  expect(soft[at(2, 0)]).toBe(soft[at(0, 2)]);
  expect(soft[at(2, 0)]).toBeLessThan(soft[at(1, 0)]!);
  const slices = lightSlices(map, l, 0);
  expect(slices).toHaveLength(LEVELS + 1);
  // The cellar is on another floor.
  expect(lightSlices(map, litRooms(map, ['dark'])!, 0)[0]!.filter((v) => v).length).toBe(1);
});
