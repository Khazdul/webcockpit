import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { FOLK, HOMES, ROOFS, USES, folkAt, homeOf, roofOf, useOf } from '../core/map3d/land/dusk/folk';
import { farHome, farYard } from '../core/map3d/land/dusk/far';
import { PIECES, fill, hallPiece, pieceFor, porch, tip, valley } from '../core/map3d/land/dusk/halls';
import { ROUND } from '../core/map3d/land/dusk/glsl';
import { FILLS, homeModel, shapesOf } from '../core/map3d/land/dusk/houses';
import { HOLES, holeModel } from '../core/map3d/land/dusk/hobbits';
import { FURNISH, INNER, innerModel, instead } from '../core/map3d/land/dusk/insides';
import { CORNER, M, type Model } from '../core/map3d/land/dusk/kit';
import { SHELLS, shellModel } from '../core/map3d/land/dusk/shells';
import { DIR_COUNT, MOB_FLAGS } from '../../src/map/model';
import { Opening, Passing, openCells } from '../core/map3d/land/dusk/sight';
import { hours, hoursOf } from '../core/map3d/land/dusk/touch';
import { EACH, Placing, shapeAt } from '../core/map3d/land/dusk/place';
import { YARD, yardModel } from '../core/map3d/land/dusk/yards';
import { shapeOf } from '../core/map3d/land/dusk/index';
import { Grown, KINDS, TREES, saysOf } from '../core/map3d/land/grow';
import { Blocks, STEPS, shareAt } from '../core/map3d/land/rank';
import { shapes as landShapes } from '../core/map3d/land/shapes';
import { woodShapes } from '../core/map3d/land/woods';
import { Camera } from '../core/map3d/camera';
import { ZOOM_STEP, defaultView, pxPerRoom } from '../../src/map/view';
import { MOUND } from '../core/map3d/earth';
import { onStairs, stairsOf } from '../core/map3d/stairs';
import { whole } from '../core/map3d/slow';
import { heightAt, worldOf } from '../core/map3d/world';

const sound = (m: Model): void => {
  expect(m.data.length).toBeGreaterThan(0);
  expect(m.data.length % (CORNER * 3)).toBe(0);
  expect(m.data.every(Number.isFinite)).toBe(true);
};

describe('the near view, the film at dusk', () => {
  it('has every house keep one of the hours, and never reads between dots whose light it is', () => {
    const n = [0, 0, 0, 0];
    for (let k = 0; k < 250; k++) n[hoursOf(k / 255)]!++;
    expect(Math.min(...n)).toBeGreaterThan(40);
    expect(hoursOf(1)).toBe(0); // street lamps, hearths
    expect(hours(0, 0)).toEqual([0, 0, 0, 0]);
    expect(hours(1, 0)).toEqual([1, 1, 1, 1]);
    expect(hours(1, 1)).toEqual([1, 0, 0, 0]);
    // The shaders say the same of a seed, and give `awake` only a seed that is the same all over a shape.
    const dir = 'native/core/map3d/land/';
    const code = ['dusk/glsl.ts', 'dusk/ground.ts', 'stairs.ts'].map((f) => fs.readFileSync(dir + f, 'utf8')).join('\n');
    expect(code).toContain('int k = int(seed * 255.0 + 0.5), h = (k * 7) % 15;');
    expect(code).toContain('uHours[k > 250 || h < 3 ? 0 : 1 + h % 3]');
    expect(new Set([...code.matchAll(/awake\(([^)]*)\)/g)].map((m) => m[1]))).toEqual(new Set(['float seed', 'vSeed.x', 'vS.x']));
  });
  it('makes every shape, near and far', () => {
    const houses = HOMES.filter((h) => h !== 'smial'); // (hobbits.ts)
    for (const h of houses) for (const fine of [true, false]) for (let i = 0; i < shapesOf(h); i++) sound(homeModel(h, fine, i)!);
    for (const r of ROOFS) sound(valley(r));
    for (const r of ROOFS) for (const p of PIECES) for (const fine of [true, false]) sound(hallPiece(r, p, fine));
    for (const r of ROOFS) for (const inn of [true, false]) sound(porch(r, inn));
    // From high up: some twenty triangles a house, a handful a wall.
    const small = (m: Model, most: number): void => (sound(m), expect(m.data.length / CORNER / 3).toBeLessThanOrEqual(most));
    for (const h of houses) small(farHome(h), 24);
    for (const r of ROOFS) sound(valley(r));
    for (const r of ROOFS) for (const p of PIECES) small(hallPiece(r, p, false, true), 40);
    for (const y of YARD) if (farYard(y)) small(farYard(y)!, 6);
    for (const i of INNER) sound(innerModel(i));
    for (const y of YARD) for (const fine of [true, false]) sound(yardModel(y, fine));
  });
  it('fills a room with a house, and no more, near and from afar', () => {
    for (const h of HOMES) if (h !== 'smial' && h !== 'flet') for (let i = 0; i < shapesOf(h); i++) {
      const [near, far] = [true, false].map((fine) => {
        const { data } = homeModel(h, fine, i)!, most = [0, 0];
        for (let k = 0; k < data.length; k += CORNER) if (data[k + 2]! > 0.12 && data[k + 6] !== M.STONE) for (const q of [0, 1]) most[q] = Math.max(most[q]!, Math.abs(data[k + q]!));
        return most;
      });
      for (const q of [0, 1]) expect(Math.max(near![q]!, far![q]!), `${h} ${i}`).toBeLessThan(FILLS + 0.09);
      if (['timber', 'gabled', 'cottage', 'shop', 'thatched', 'barn', 'dwarven'].includes(h)) for (const q of [0, 1]) expect(near![q]!, `${h} ${i}`).toBeGreaterThan(FILLS - 0.03);
    }
  });
  it('says with its turn on which sides a house goes on', () => {
    // (As glsl.ts `goesOf` reads it, with 32 bits.)
    const goes = (turn: number): number => Math.floor(Math.fround(Math.fround(turn + 12) / Math.fround(ROUND))) - 1;
    for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      expect(goes(Math.fround(turn))).toBe(-1);
      for (let bits = 0; bits < 256; bits++) expect(goes(Math.fround(turn + ROUND * (1 + bits)))).toBe(bits);
    }
  });
  it('gives no two houses side by side the same shape', () => {
    for (const n of [2, 3, 5, 6]) for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) {
      const mine = shapeAt(x, y, n);
      expect(mine).toBeLessThan(n);
      for (const [i, j] of [[1, 0], [0, 1]] as const) expect(shapeAt(x + i, y + j, n)).not.toBe(mine);
    }
  });
  it("makes hobbits' holes, and leaves the way to their doors free", () => {
    for (const h of HOLES) for (const d of [0, 1, 2] as const) sound(holeModel(h, d));
    for (const h of HOLES) if (h !== 'garden') expect(holeModel(h, 2).data.length / CORNER / 3, h).toBeLessThanOrEqual(24);
    /** Corners of what stands before the door: how far to the side, how far out, how high. */
    const before = (m: Model, out: number): [number, number, number][] => {
      const l: [number, number, number][] = [];
      for (let i = 0; i < m.data.length; i += CORNER) if (m.data[i + 6] !== M.TURF && m.data[i + 1]! * out > 0.32) l.push([Math.abs(m.data[i]!), m.data[i + 1]! * out, m.data[i + 2]!]);
      return l;
    };
    for (const [x, y, z] of before(holeModel('garden', 0), -1)) {
      expect(y).toBeLessThan(0.5); // in its own square
      if (y > 0.4) expect(x > 0.08 || z < 0.02).toBe(true);
    }
    // Open, they stand in the square before it: not in the way through that.
    for (const [x, y, z] of before(holeModel('bankWay', 0), 1)) expect(y < 0.36 && (x > 0.2 || z < 0.02)).toBe(true);
  });
  it('sets a door out of doors in something, from side to side', () => {
    for (const y of YARD) if (y.startsWith('gate')) for (const fine of [true, false]) {
      const m = yardModel(y, fine);
      const at = [-1, 1].map((s) => Math.max(...Array.from({ length: m.data.length / CORNER }, (_, i) => m.data[i * CORNER]! * s)));
      expect(Math.min(...at), y).toBeGreaterThan(0.45);
      // Not out over the middles of the rooms beside.
      for (let i = 0; i < m.data.length; i += CORNER) expect(Math.abs(m.data[i + 1]!)).toBeLessThan(0.25);
    }
  });
  it('gives a tent, a wagon, a floor in a tree, a mill and a hovel their own insides, with ways in that are free', () => {
    for (const w of SHELLS) for (const p of ['Floor', 'Wall', 'Gap'] as const) {
      const m = shellModel(w, p);
      sound(m);
      if (p === 'Gap') for (let i = 0; i < m.data.length; i += CORNER) expect(Math.abs(m.data[i]!) > 0.12 && m.data[i + 1]! > 0.25, w).toBe(true);
    }
  });
  it('has no other stuff than its own in the middle of a roof', () => {
    for (const r of ROOFS) {
      sound(tip(r));
      const m = fill(r);
      sound(m);
      for (let i = 0; i < m.data.length; i += CORNER) expect(m.data[i + 6]).toBe(M.ROOF);
    }
  });
  it('gives every picture of its own a unit of its own', () => {
    const dir = 'native/core/map3d/land/dusk/';
    const units = new Map<string, string>();
    for (const f of fs.readdirSync(dir)) for (const [, name, unit] of fs.readFileSync(dir + f, 'utf8').matchAll(/tex\('(\w+)', (\d+)/g)) expect(units.get(unit!) ?? name, unit).toBe(name), units.set(unit!, name!);
    expect(units.size).toBeGreaterThan(3);
  });
  it('opens a house softly, and closes the one before it', () => {
    const o = new Opening();
    expect(o.turn(-1)).toBe(false);
    expect(o.turn(7)).toBe(true);
    expect(o.now.share).toBe(0);
    expect(o.step(0.1)).toBe(true);
    const half = o.now.share;
    // Into the next one, and back again before it is closed: from where it was.
    o.turn(9);
    expect([o.now.share, o.was.id, o.was.share]).toEqual([0, 7, half]);
    o.step(0.05);
    const left = o.was.share;
    o.turn(7);
    expect([o.now.share, o.was.id]).toEqual([left, 9]);
    for (let i = 0; i < 20; i++) o.step(0.05);
    expect([o.now.share, o.was.id]).toEqual([1, -1]);
    o.turn(-1);
    expect([o.was.id, o.was.share, o.shut]).toEqual([7, 1, false]);
    for (let i = 0; i < 20; i++) o.step(0.05);
    expect([o.step(0.05), o.shut]).toEqual([false, true]);
  });
  it('takes a roof away in a glance, and lets nobody run it out of its way', () => {
    const o = new Opening();
    o.turn(7);
    let s = 0;
    for (; o.now.gone < 1; s += 1 / 60) o.step(1 / 60);
    expect(s).toBeGreaterThan(0.14);
    expect(s).toBeLessThan(0.21);
    // Straight from house to house: the third waits until the first is closed, so that no roof comes at once.
    o.turn(8);
    o.step(0.05);
    expect(o.was.gone).toBeGreaterThan(0);
    expect(o.turn(9)).toBe(false);
    for (let i = 0; i < 20 && !o.turn(9); i++) o.step(1 / 60);
    expect([o.now.id, o.was.id]).toEqual([9, 8]);
  });
  it('leaves the roof on a house that one only runs through', () => {
    const p = new Passing();
    const walk = (rooms: readonly number[], pace: number): number[] => {
      const out: number[] = [];
      for (const r of rooms) for (let s = 0; s < pace; s += 1 / 60) out.push(p.step(r % 10 === 5 ? r : -1, r, 1 / 60));
      return out;
    };
    walk([0], 1);
    // At a walk it is open at once, and closed at once.
    const slow = walk([5, 1], 0.5);
    expect([slow[0], slow[slow.length - 1]]).toEqual([5, -1]);
    walk([2], 0.125);
    expect(new Set(walk([3, 15, 4, 25, 6, 25, 6], 0.125))).toEqual(new Set([-1]));
    expect(new Set(walk([3, 15, 4, 25, 6], 0.25))).toEqual(new Set([-1]));
    // Whoever stays in it sees it.
    const stays = walk([25], 1);
    expect(stays.indexOf(25) / 60).toBeLessThan(0.4);
    expect(p.waits).toBe(false);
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
    expect(['Inside the Coach', 'In a Wagon', 'The Coach House'].map((n) => homeOf(n, FOLK.MEN, 0.1))).toEqual(['coach', 'wagon', 'timber']);
    expect(homeOf('A Farmhouse', FOLK.NORTH, 0.1)).toBe('thatched');
    expect(roofOf(['Prancing Pony Inn', 'The Lounge', 'Kitchen'], FOLK.MEN)).toBe('tiled');
    expect(roofOf(['Hall of Fire', 'A Hall'], FOLK.ELF)).toBe('leafed');
    expect(roofOf(['Bag End', 'A Study'], FOLK.HOBBIT)).toBe('turf');
    expect(roofOf(['Guard Watering Hole', 'Mess Hall'], FOLK.MEN)).toBe('tiled');
    // What the Elves left lies in ruins of their own making; men's ruins are of their own.
    expect(['Remiss Armoury', 'A Dismantled Shop', 'Forsaken Council Chamber'].map((n) => homeOf(n, FOLK.FALLEN, 0.9))).toEqual(['fallen', 'fallen', 'fallen']);
    expect(homeOf('Guardroom', FOLK.RUIN, 0.1, true)).toBe('ruin');
    expect(homeOf('A Small Barn', FOLK.FALLEN, 0.1)).toBe('barn');
    expect(homeModel('fallen', true)!.gleams).toHaveLength(0);
    // A house that is well kept is not down a well, and a cottage under trees not under the ground.
    expect(['Well-kept House', 'Bottom of a Well', 'A Wooden Cottage under the Three Trees', 'Under the Barn'].map((n) => homeOf(n, FOLK.ELF, 0.1))).toEqual(['elven', 'dugout', 'cottage', 'dugout']);
    expect(['Within an Old Oak', 'Under a Hide Roof', "Inside the Chief's Hut", 'The Noldorin Forge'].map((n) => homeOf(n, FOLK.MEN, 0.9))).toEqual(['flet', 'tent', 'hut', 'elven']);
    expect(['Within a Giant Beehive', 'Within a Massive Hornet Nest', "Owl's nest"].map((n) => homeOf(n, FOLK.MEN, 0.7))).toEqual(['hive', 'hive', 'gabled']);
    expect(homeModel('hive', true)!.gleams).toHaveLength(0);
    expect(roofOf(['Cooking Tent', 'Mess'], FOLK.ELF)).toBe('boards');
    expect(roofOf(['Large Barn', 'Storage Chamber'], FOLK.ELF)).toBe('boards');
  });

  it('has something in a room that says what it is, by its name and by who keeps it', () => {
    const mob = (f: (typeof MOB_FLAGS)[number]): number => 1 << MOB_FLAGS.indexOf(f);
    expect(['Prancing Pony Inn', 'An Old Prison Cell', 'The Throne-Hall', 'Post Office', 'The Great Library', 'Old Barn', 'The Stables', 'Brightly Lit Bakery', 'Guard Tower', 'A Winding Path'].map((n) => useOf(n)))
      .toEqual(['tavern', 'prison', 'throne', 'mail', 'library', 'barn', 'stable', 'bakery', 'watch', 'plain']);
    expect(useOf("Hag's House", mob('shop') | mob('mage_guild'))).toBe('mages');
    expect(useOf('The Reception', mob('rent'))).toBe('tavern');
    expect(useOf('The Shop', mob('armour_shop'))).toBe('armour');
    expect(useOf("Blacksmith's Home", mob('weapon_shop'))).toBe('smithy');
    for (const u of USES) for (const f of Object.values(FOLK)) for (const [i] of FURNISH[u]) expect([null, ...INNER]).toContain(instead(i, f));
    // What lies on the floor is seen from above.
    const m = innerModel('hide');
    for (let i = 0; i < m.data.length; i += CORNER) expect(m.data[i + 5]).toBeGreaterThan(0.9);
    // Nothing stands out past its own part of the room.
    for (const i of INNER) if (!/^(floor|wall|door|rug|hide|rails)/.test(i)) { const d = innerModel(i).data; for (let j = 0; j < d.length; j += CORNER) expect(Math.abs(d[j]!) < 0.24 && d[j + 1]! > -0.2 && d[j + 1]! < 0.16 && d[j + 2]! < 0.45, i).toBe(true); }
  });

  it('knows who lives where on the real map, and leaves ways and middles free', async () => {
    const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
    const o = worldOf(map);
    const at = (x: number, y: number): number => folkAt(o, o.atlas.near[(y - o.y0) * o.w + x - o.x0]!);
    expect(at(237, -97)).toBe(FOLK.MEN);
    expect(at(153, -58)).toBe(FOLK.HOBBIT);
    expect(at(388, -20)).toBe(FOLK.ELF);
    expect(at(22, -47)).toBe(FOLK.DWARF);
    expect(at(338, -245)).toBe(FOLK.NORTH);
    expect(at(463, -82)).toBe(FOLK.ORC);
    expect(at(291, -195)).toBe(FOLK.FALLEN);

    const grown = new Grown(o);
    whole(grown.grow());
    const placing = new Placing(o, grown);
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

    // Every hobbit's hole there is on the map can be gone into: a hill over it, its floor and its walls in the hill.
    const stairs = stairsOf(o);
    const roomAt = (x: number, y: number): number => o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0]!;
    const over = new Set<number>();
    const floors = new Set<number>();
    for (const [key, of] of placing.out.lists) for (const list of of.values()) for (let i = 0; i < list.n; i += EACH) {
      const [x, y] = [list.data[i]!, list.data[i + 1]!];
      if (/^hole:(hill|tall|knoll|grass)$/.test(key)) over.add(roomAt(x, y));
      if (key === 'in:floor') floors.add(roomAt(x, y));
      if (/^(in|on|rock):/.test(key) && (INNER as readonly string[]).includes(key.replace(/^\w+:/, '')) && !/:(floor|wallIn|wallGap|doorIn|rug|hide|rails)$/.test(key)) expect(onStairs(stairs, roomAt(x, y), x - Math.floor(x), y - Math.floor(y)), key).toBe(false);
    }
    // What gives way is told from the open house's own rooms, and no others.
    const inn = map.names.findIndex((n) => n === 'The Prancing Pony Lounge');
    const cells = openCells(o, grown, [grown.group[inn]!, -1])!;
    expect(cells.data.filter((v) => v).length).toBe([...grown.group].filter((g, r) => g === grown.group[inn] && map.z[r] === 0).length);
    expect(cells.data[((map.y[inn]! - cells.y) * cells.w + map.x[inn]! - cells.x) * 2]).toBe(255);
    // A cave opens alone: what hangs together in the rock is one, numbered on from the houses.
    const [indoors, below] = [grown.within(inn), grown.within(grown.cave.findIndex((c) => c >= 0))];
    expect(indoors).toBeGreaterThan(0);
    expect(indoors).toBeLessThanOrEqual(grown.houses);
    expect(below).toBeGreaterThan(grown.houses);
    expect(new Set(grown.cave).size).toBeGreaterThan(300);
    for (let r = 0; r < map.roomCount; r++) if (map.z[r] === 0 && grown.cave[r]! >= 0) for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
      const to = map.outTo[k]!;
      if (map.z[to] === 0 && grown.cave[to]! >= 0 && grown.cave[to] !== grown.cave[r]) throw new Error(`two caves: ${map.names[r]}, ${map.names[to]}`);
    }
    let holes = 0;
    for (let r = 0; r < map.roomCount; r++) if (o.earth[r] === MOUND && map.z[r] === 0) holes++, expect(over.has(r) && floors.has(r) && grown.small(r), map.names[r]).toBe(true);
    expect(holes).toBeGreaterThan(20);

    // The hill's turf round an open hole ends at its walls: none of it in a room of that hole.
    let turf = 0;
    for (const [key, of] of placing.out.lists) if (/^(in|on):dug:/.test(key)) {
      const m = shapeOf(key).shapes[0];
      for (const list of of.values()) for (let i = 0; i < list.n; i += EACH) {
        const [px, py, turn] = [list.data[i]!, list.data[i + 1]!, list.data[i + 2]!];
        const group = Math.abs(list.data[i + 6]!) - 1;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        for (let j = 0; j < m.data.length; j += CORNER) {
          if (m.data[j + 6] !== M.TURF) continue;
          const [x, y] = [px + c * m.data[j]! - s * m.data[j + 1]!, py + s * m.data[j]! + c * m.data[j + 1]!];
          const [u, v] = [x - Math.floor(x), y - Math.floor(y)];
          turf++;
          if (Math.min(u, v, 1 - u, 1 - v) > 0.03 && grown.group[roomAt(x, y)] === group) throw new Error(`turf in a room: ${key} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
        }
      }
    }
    expect(turf).toBeGreaterThan(1000);

    // As tests/rank.test.ts counts them, all that stands in a full screen, so many notches out from the Prancing Pony.
    const blocks = new Blocks(o);
    whole(blocks.measure());
    const land = KINDS.map((k) => ({ k, start: grown.of(k).start }));
    const shapeOfKind = { ...landShapes(), ...woodShapes() };
    const stepOf = (k: string) => (TREES.some((x) => x === k) ? STEPS.tree : k === 'bower' ? STEPS.web : k in STEPS ? STEPS[k as keyof typeof STEPS] : /^(bush|rock|boat|door)$/.test(k) ? STEPS.small : STEPS.wall);
    const chunks = blocks.cols * blocks.rows;
    const mine = [...placing.out.lists].filter(([key]) => !/^(in|rock):/.test(key)).map(([key, of]) => {
      const start = new Int32Array(chunks + 1);
      for (let c = 0; c < chunks; c++) start[c + 1] = start[c]! + (of.get(c)?.n ?? 0) / EACH;
      return { start, ...shapeOf(key) };
    });
    const r = map.names.findIndex((n) => n.includes('Sign of the Prancing Pony'));
    const most = [0, -4, -7, -10, -13, -16, -20].map((n) => {
      const cam = new Camera();
      cam.setGround((x, y) => heightAt(o, x, y), o.top, 44);
      cam.resize(1728, 1080, 2);
      const v = { ...defaultView(), x: map.x[r]! + 0.5, y: map.y[r]! + 0.5, zoom: ZOOM_STEP ** n };
      cam.lift = 1 + 1.7 * (1 - Math.min(1, Math.max(0, (pxPerRoom(v.zoom, 0) - 2.6) / 8)) ** 0.7);
      cam.step(v, 0, true);
      const seen = blocks.seen(cam);
      let [t, h] = [0, 0];
      for (const { k, start } of land) seen.each(start, stepOf(k), /^(boat|door|crag|hewn|pillar)$/.test(k) ? 1 : shareAt(cam.scale * 2), (rank, _, m) => (t += (m * shapeOfKind[k][rank].length) / 21));
      for (const q of mine) seen.each(q.start, q.steps, 1, (rank, _, m) => (h += (m * q.shapes[rank].data.length) / CORNER / 3));
      return Math.round((t + h) / 1000);
    });
    if (process.env['TRIANGLES']) process.stdout.write(`triangles, thousands: ${most.join(' ')}\n`);
    expect(Math.max(...most)).toBeLessThan(1000);
  }, 60000);
});

describe('the trees a room tells of', () => {
  const [needles, birch, willow, broad, named] = [1, 2, 4, 16, 64];
  it('takes the name first, then what is told of the place itself', () => {
    expect(saysOf('Birchwood', 'Tall pines grow here.', true)).toBe(birch | named);
    expect(saysOf('A Mixed Birch and Pine Forest', '', true)).toBe(birch | needles | named);
    expect(saysOf('Willow Grove', '', false)).toBe(willow | named);
    expect(saysOf('Stand of Trees', '', false)).toBe(broad | named);
    expect(saysOf('A Tall Stand of Weeds', '', false)).toBe(0);
    expect(saysOf('Deep in the Woods', 'Great oaks lift their heads above you.', true)).toBe(broad);
    expect(saysOf('By the Road', 'Great oaks lift their heads above you.', false)).toBe(0);
  });
  it('is not misled by what lies on the ground or grows elsewhere', () => {
    expect(saysOf('A Path', 'Dead leaves, fir needles and pine-needles cover the ground.', true)).toBe(0);
    expect(saysOf('Dark Forest', 'No oaks, beeches, or other friendly trees grow in this gloomy place.', true)).toBe(0);
    expect(saysOf('A Path', 'The trunks are not straight, like in a pine forest, and no pines grow here.', true)).toBe(0);
    expect(saysOf('A Path', 'Small evergreen plants creep over the soil.', true)).toBe(0);
    expect(saysOf('A Path', 'A few leaves still cling to the twigs of a very old oak.', true)).toBe(broad);
    expect(saysOf('A Path', 'Trees that like wet feet stand here too, such as alders.', true)).toBe(willow);
    expect(saysOf('Woody End', 'There is no underbrush, but one stumbles over the roots of the elm trees.', true)).toBe(broad);
    expect(saysOf('A Path', 'To the north, a beech forest begins. Birches stand here.', true)).toBe(birch);
  });
});
