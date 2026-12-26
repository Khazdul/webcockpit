// A room under a point of the flat map, and what MMapper's room preview says of it (src/map/hover.ts): a room's box is made of it.
import { describe, expect, it } from 'vitest';
import { DIR, DIR_COUNT, EXIT_FLAG, LOAD_FLAGS, MOB_FLAGS, SUNDEATH, TERRAIN, TERRAIN_ROAD } from '../../src/map/model';
import { exitsText, hoverInfo, roomAt } from '../../src/map/hover';
import { defaultView, pxPerRoom } from '../../src/map/view';
import { gridMap } from './map-grid';

describe('hit test and content', () => {
  const map = gridMap(3, 3, { note: (i) => (i === 4 ? 'Herb: thyme\nHerb: rosemary\n' : '') });

  it('finds the room under a point on the current layer, with its square', () => {
    // Centre on room 4 (1, 1); 44 px per room at zoom 1 on layer 0.
    const v = { ...defaultView(), x: 1.5, y: 1.5 };
    const s = pxPerRoom(1, 0);
    const hit = roomAt(map, v, 200, 100, 100, 50);
    expect(hit?.room).toBe(4);
    expect(hit?.rect).toEqual({ x: 100 - s / 2, y: 50 - s / 2, w: s, h: s });
    // One room east (x + s) and one north (y - s, +y is up).
    expect(roomAt(map, v, 200, 100, 100 + s, 50)?.room).toBe(5);
    expect(roomAt(map, v, 200, 100, 100, 50 - s)?.room).toBe(7);
    expect(roomAt(map, v, 200, 100, 100 + 3 * s, 50)).toBeNull();
    expect(roomAt(map, { ...v, layer: 1 }, 200, 100, 100, 50)).toBeNull();
  });

  it('Minimal: name and note; Full: MMapper preview (desc, contents, exits, note); no flags, area or terrain', () => {
    const m = gridMap(3, 3, { note: (i) => (i === 4 ? 'Herb: thyme\n' : '') });
    m.areas[4] = 'Bree';
    m.contents[4] = 'A small dog is here.\nA lantern lies here.\n';
    m.descs[4] = 'The plain room\nnumber 4.\n';
    const door = 4 * DIR_COUNT + DIR.S;
    m.exitFlags[door] = m.exitFlags[door]! | EXIT_FLAG.DOOR;
    m.mobFlags[4] = 1 << MOB_FLAGS.indexOf('aggressive_mob');
    m.loadFlags[4] = (1 << LOAD_FLAGS.indexOf('herb')) | (1 << LOAD_FLAGS.indexOf('water'));
    expect(hoverInfo(m, 4, false)).toEqual({ name: 'Room 4', note: 'Herb: thyme\n' });
    const full = hoverInfo(m, 4, true);
    expect(full).toEqual({
      name: 'Room 4',
      note: 'Herb: thyme\n',
      desc: 'The plain room\nnumber 4.\n',
      contents: 'A small dog is here.\nA lantern lies here.\n',
      exits: 'Exits: north, {south}, east, west.',
    });
    expect(JSON.stringify(full)).not.toMatch(/Bree|field|aggressive|herb,|emulated/);
    expect(exitsText(m, 0)).toBe('Exits: north, east.');
  });

  it("writes the exits line as MMapper's displayExits: doors, climbs, roads, trails, water, sun", () => {
    // Room 4 in a 3 × 3 grid: north 7, south 1, east 5, west 3; up and down added.
    const m = gridMap(3, 3, { terrain: (i) => (i === 4 || i === 5 ? TERRAIN_ROAD : i === 3 ? TERRAIN.indexOf('water') : 3) });
    const slot = (d: number) => 4 * DIR_COUNT + d;
    m.exitFlags[slot(DIR.N)]! |= EXIT_FLAG.DOOR;
    m.exitFlags[slot(DIR.S)]! |= EXIT_FLAG.CLIMB;
    m.sundeath[1] = SUNDEATH.SUNDEATH;
    // East 5 is a road between roads (the grid sets the ROAD flag too); west into water.
    expect(exitsText(m, 4)).toBe('Exits: {north}, *|south|*, =east=, ~west~.');
    // A road exit from a non-road room is a trail.
    expect(exitsText(m, 1)).toBe('Exits: north, east, west.');
    m.exitFlags[1 * DIR_COUNT + DIR.E]! |= EXIT_FLAG.ROAD;
    expect(exitsText(m, 1)).toBe('Exits: north, -east-, west.');
    // No exits at all.
    const lone = gridMap(1, 1);
    expect(exitsText(lone, 0)).toBe('Exits: none.');
  });
});
