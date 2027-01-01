import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { defaultView, pxPerRoom } from '../../src/map/view';
import { drape } from '../core/map3d/guide';
import { whole } from '../core/map3d/slow';
import { Camera } from '../core/map3d/camera';
import { LightNow, NOON, lightOf } from '../core/map3d/light';
import { EACH, Grown, KINDS, TREES } from '../core/map3d/land/grow';
import { offMarks } from '../core/map3d/land/planting';
import { Roads } from '../core/map3d/land/roads';
import { PER, gapsOf, waysOf } from '../core/map3d/land/clearing';
import { edgesOf } from '../core/map3d/land/ink';
import { waterNear } from '../core/map3d/land/shore';
import { LAY } from '../core/map3d/land/lay';
import { SPAN, boatAt, bridgeAt, burns, deckAt, ferryAt } from '../core/map3d/land/crossing';
import { MARK, empties, wideEmpty, floorOf, rockOf, strew } from '../core/map3d/parchment/marks';
import { AWAY, Dusk, FLAME, candleOf, standsAt, toneOf } from '../core/map3d/parchment/candle';
import { COLS, DRAWN, ROWS, SIGN_AT, WAYS_AT } from '../core/map3d/parchment/pen';
import { SIGN, kindsOf, signsOf } from '../core/map3d/parchment/signs';
import { houseOf, treeOf } from '../core/map3d/parchment/hands';
import { landOf } from '../core/map3d/atlas';
import { OVER, crossingsOf } from '../core/map3d/parchment/crossing';
import { BUILDING, CAVE, NEXT, OUTSIDE, SIDE, T, type World, buildWorld, heightAt, isWet, roomOn, worldOf } from '../core/map3d/world';

// (Not in a hook: seconds of work when the whole suite runs, and a hook has a limit.)
const map: MapData = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
const o: World = worldOf(map);
const named = (name: string): number => map.names.findIndex((n) => n.includes(name));

describe('the ground', () => {
  it('is the same every time, and made once for a map', () => {
    expect(worldOf(map)).toBe(o);
    expect(Buffer.from(buildWorld(map).corner.buffer).equals(Buffer.from(o.corner.buffer))).toBe(true);
  });
  it('is high in the mountains, low in the rivers, and never so steep that a room is hidden', () => {
    const mean = (t: number): number => {
      const all = [...map.terrain.keys()].filter((r) => map.terrain[r] === t && map.z[r] === 0);
      return all.reduce((n, r) => n + o.floor[r]!, 0) / all.length;
    };
    expect(mean(T.MOUNTAINS)).toBeGreaterThan(2.5);
    expect(mean(T.HILLS)).toBeGreaterThan(mean(T.FIELD) + 0.3);
    expect(mean(T.WATER)).toBeLessThan(mean(T.FIELD));
    let steep = 0;
    for (let c = 0; c < o.w * o.h; c++) {
      if (o.room[c]! < 0) continue;
      const k = Math.floor(c / o.w) * (o.w + 1) + (c % o.w);
      steep = Math.max(steep, Math.abs(o.corner[k]! - o.corner[k + o.w + 1]!), Math.abs(o.corner[k]! - o.corner[k + 1]!));
    }
    expect(steep).toBeLessThan(0.9);
  });
  it('knows houses, caves and the sky, also a pond in a cave', () => {
    expect(o.inside[named('Sign of the Prancing Pony')]).toBe(OUTSIDE);
    expect(o.inside[named('Farmhouse')]).toBe(BUILDING);
    expect(o.inside[map.terrain.indexOf(T.CAVERN)]).toBe(CAVE);
    expect([...map.terrain.keys()].some((r) => isWet(map.terrain[r]!) && map.terrain[r] !== T.UNDERWATER && o.inside[r] === CAVE)).toBe(true);
  });
  it('has the sides of the rooms and the exits that lead elsewhere', () => {
    for (let r = 0; r < map.roomCount; r += 7) {
      for (let d = 0; d < 4; d++) {
        const s = o.side[r * 4 + d]!;
        if ((s & 7) === SIDE.WALL) expect(map.exitFlags[r * 7 + d]! & 1).toBe(0);
        if (s & NEXT && map.z[r] === 0) expect(roomOn(o, map.x[r]! + [0, 0, 1, -1][d]!, map.y[r]! + [1, -1, 0, 0][d]!, 0)).toBeGreaterThanOrEqual(0);
      }
    }
    expect(o.links.count).toBeGreaterThan(2000);
  });
  it('gives the ground between the rooms the kind of what is around', () => {
    // (One `expect`, not one a square: hundreds of thousands of them met the time limit on a busy machine.)
    const found = new Set<number>();
    let poured = 0; // (The water that a ship lies in which the map has in none, and that of waters.ts.)
    for (let c = 0; c < o.w * o.h; c++) if (o.room[c]! < 0) { if (o.kind[c] === T.WATER) poured++; else found.add(o.kind[c]!); }
    expect(poured).toBeGreaterThan(20);
    expect(poured).toBeLessThan(700);
    expect(found.size).toBeGreaterThan(0);
    expect([...found].filter((k) => !([T.FIELD, T.BRUSH, T.FOREST, T.HILLS, T.MOUNTAINS, T.SHALLOW, T.WATER] as number[]).includes(k))).toEqual([]);
  });
});

describe('the camera', () => {
  const made = (): Camera => {
    const cam = new Camera((x, y) => heightAt(o, x, y), o.top);
    cam.resize(850, 550, 2);
    return cam;
  };
  const at = { ...defaultView(), x: 400, y: -60, zoom: 0.7 };
  it('looks at the place, at the flat map\'s scale, and finds the way back from the picture', () => {
    const cam = made();
    cam.step(at, 0, true);
    const p = cam.project(cam.x, cam.y, cam.z)!;
    expect([p.x, p.y]).toEqual([expect.closeTo(425, 1), expect.closeTo(275, 1)]);
    expect(cam.scaleAt(p.d)).toBeCloseTo(pxPerRoom(0.7, 0), 3);
    for (const [x, y] of [[402.5, -58.5], [395.5, -63.5], [404.5, -55.5]] as const) {
      const q = cam.project(x, y, heightAt(o, x, y))!;
      const g = cam.groundAt(q.x, q.y)!;
      expect(Math.hypot(g.x - x, g.y - y)).toBeLessThan(0.3);
    }
  });
  it('north is up: a room to the north is higher in the picture, one to the east to the right', () => {
    const cam = made();
    cam.step(at, 0, true);
    const [c, n, e] = [[400, -60], [400, -58], [402, -60]].map(([x, y]) => cam.project(x!, y!, 0)!);
    expect(n!.y).toBeLessThan(c!.y);
    expect(e!.x).toBeGreaterThan(c!.x);
    cam.turn(150, 40);
    expect(cam.turned).toBe(true);
    cam.face({ heading: 0, top: false }, true);
    expect(cam.turned).toBe(false);
    while (cam.step(at, 0.016));
    expect(cam.yaw).toBe(0);
  });
  it('finds the ground where it is drawn when the land stands up from afar', () => {
    const cam = made();
    cam.lift = 2.5;
    cam.step({ ...at, zoom: 0.06 }, 0, true);
    const q = cam.project(402, -40, 2.5 * heightAt(o, 402, -40))!;
    const g = cam.groundAt(q.x, q.y)!;
    expect(Math.abs(cam.project(g.x, g.y, g.z)!.y - q.y)).toBeLessThan(0.5);
    expect(g.z).toBeCloseTo(2.5 * heightAt(o, g.x, g.y), 1);
  });
  it('drags the ground with the hand and keeps what is under the wheel', () => {
    const cam = made();
    cam.setGround(() => 0, 0);
    cam.step(at, 0, true);
    const v = cam.pan(at, 40, -25);
    cam.step(v, 0.016);
    const p = cam.project(400, -60, 0)!;
    expect(Math.hypot(p.x - 465, p.y - 250)).toBeLessThan(3);
    const g = cam.groundAt(600, 160)!;
    cam.step(cam.zoomAt(v, 3, 600, 160), 0, true);
    const q = cam.project(g.x, g.y, 0)!;
    expect(Math.hypot(q.x - 600, q.y - 160)).toBeLessThan(1);
  });
  it('puts a place where it is wanted in the picture, also turned and on a hill, and finds rooms of another layer', () => {
    const cam = made();
    cam.turn(120, -30);
    for (const [x, y] of [[402.5, -58.5], [90.5, -40.5], [600.5, -200.5]] as const) {
      const z = heightAt(o, x, y);
      cam.step(cam.aim({ ...at, x, y }, x, y, z, 610, 180), 0, true);
      const p = cam.project(x, y, z)!;
      expect(Math.hypot(p.x - 610, p.y - 180)).toBeLessThan(3);
      const r = cam.roomRect(x - 0.5, y - 0.5, 1.6)!;
      const g = cam.groundAt(r.x + r.w / 2, r.y + r.h / 2, 1.6)!;
      expect(Math.hypot(g.x - x, g.y - y)).toBeLessThan(0.4);
    }
  });
  it('glides after ten steps a second without a jerk, and comes to rest', () => {
    const cam = made();
    cam.step(at, 0, true);
    let v = at;
    let last = cam.x;
    const speeds: number[] = [];
    for (let i = 0; i < 90; i++) {
      if (i % 6 === 0 && i < 60) v = { ...v, x: v.x + 1 };
      cam.step(v, 1 / 60);
      speeds.push((cam.x - last) * 60);
      last = cam.x;
    }
    const mid = speeds.slice(24, 60);
    expect(Math.min(...mid)).toBeGreaterThan(5);
    expect(Math.max(...mid)).toBeLessThan(15);
    let n = 0;
    while (cam.step(v, 1 / 60) && n < 200) n++;
    expect(n).toBeLessThan(60);
    expect(cam.x).toBe(v.x);
  });
});

describe('the light', () => {
  it('has a sun that goes from east to west, a dark night and a dim cave', () => {
    expect(lightOf({ ...NOON, sun: 0.05 }).dir[0]).toBeGreaterThan(0.5);
    expect(lightOf({ ...NOON, sun: 0.95 }).dir[0]).toBeLessThan(-0.5);
    const night = lightOf({ ...NOON, sun: -1, day: 0 });
    expect(night.sun[0]).toBeLessThan(0.2);
    expect(night.night).toBe(1);
    expect(lightOf({ ...NOON, place: 'cave' }).outside).toBeLessThan(0.5);
  });
  it('is there at once the first time, then glides and rests', () => {
    const l = new LightNow();
    l.set({ ...NOON, sun: -1, day: 0 });
    expect(l.now.night).toBe(1);
    l.set(NOON);
    expect(l.step(0.1)).toBe(true);
    expect(l.now.night).toBeGreaterThan(0.5);
    // (The moon goes out before the sun comes.)
    for (let i = 0; i < 80; i++) l.step(0.1);
    expect(l.now.night).toBe(0);
    expect(l.step(0.1)).toBe(false);
  });
});

describe('what grows and stands in the landscape', () => {
  const grown = () => {
    const g = new Grown(o);
    whole(g.grow());
    return new Map(KINDS.map((k) => [k, g.of(k)]));
  };
  const first = grown();
  it('is the same every time, and not too much of it', () => {
    const [a, b] = [first, grown()];
    let n = 0;
    for (const k of KINDS) {
      expect(Buffer.from(a.get(k)!.data.buffer).equals(Buffer.from(b.get(k)!.data.buffer)), k).toBe(true);
      expect(a.get(k)!.data.length / EACH, k).toBe(a.get(k)!.start.at(-1));
      n += a.get(k)!.data.length / EACH;
    }
    expect(n).toBeGreaterThan(100_000);
    expect(n).toBeLessThan(600_000);
  });
  it('opens the leaves over every line and road, and nowhere else', () => {
    const bits = waysOf(o, edgesOf(o)), t = whole(gapsOf(o, bits)), w = o.w * PER;
    expect(t.length).toBe(w * o.h * PER);
    // (As the card has it: mixed of the four round about.)
    const at = (x: number, y: number): number => {
      const [i, j] = [Math.floor(x * PER), Math.floor(y * PER)], [a, b] = [x * PER - i, y * PER - j];
      const v = (p: number, q: number): number => (t[(j + q) * w + i + p]! / 255) * 0.8 - 0.2;
      return (v(0, 0) * (1 - a) + v(1, 0) * a) * (1 - b) + (v(0, 1) * (1 - a) + v(1, 1) * a) * b;
    };
    const roads = new Roads(o);
    let [lines, far] = [0, 0];
    for (let c = 0; c < o.w * o.h; c++) {
      const [i, j] = [c % o.w, Math.floor(c / o.w)];
      if (bits[c * 4 + 1]! & 1) { lines++; expect(at(i + 0.5, j)).toBeLessThan(-0.01); }
      if (bits[c * 4 + 3]! & 1) expect(at(i, j + 0.5)).toBeLessThan(-0.01);
      const p = [0, 1, 2, 3].some((d) => bits[c * 4 + d]! & 2) ? roads.pieces(c)! : null;
      if (p) for (let k = 6; k < p.length - 6; k += 6) expect(at(p[k]!, p[k + 1]!)).toBeLessThan(0.005);
      else if (![0, 1, 2, 3].some((d) => bits[c * 4 + d]! & 27) && roads.off(o.x0 + i + 0.5, o.y0 + j + 0.5) > 0.5) { far++; expect(at(i + 0.5, j + 0.5)).toBeGreaterThan(0.2); }
    }
    expect(lines).toBeGreaterThan(5000);
    expect(far).toBeGreaterThan(5000);
  });
  it('plants no tree on a road, nor one whose crown lies over it or over a mark on a border', () => {
    const g = new Grown(o), edges = edgesOf(o), ways = waysOf(o, edges), roads = new Roads(o);
    whole(g.grow(ways));
    let [many, over] = [0, 0];
    for (const k of TREES) {
      const d = g.of(k).data;
      for (let i = 0; i < d.length; i += EACH) {
        const [x, y, s] = [d[i]!, d[i + 1]!, d[i + 3]!];
        const r = roomOn(o, x, y, 0);
        if (r < 0 || o.map.terrain[r] !== T.FOREST) continue;
        many++;
        expect(roads.off(x, y), k).toBeGreaterThan(0.05);
        if (s > 0.4 && offMarks(o, ways, x, y + 0.36 * d[i + 5]!) < 0.05) over++;
      }
    }
    expect(many).toBeGreaterThan(20_000);
    expect(over / many).toBeLessThan(0.001);
  });
  it('lets no crown stand over the roof of a house', () => {
    const g = new Grown(o);
    whole(g.grow());
    let [many, over] = [0, 0];
    for (const k of TREES) {
      const d = g.of(k).data;
      for (let i = 0; i < d.length; i += EACH) {
        many++;
        const r = roomOn(o, d[i]!, d[i + 1]! + 0.36 * d[i + 5]!, 0);
        if (r >= 0 && g.home(r)) over++;
      }
    }
    expect(many).toBeGreaterThan(20_000);
    expect(over).toBe(0);
  });
  it('keeps the crowns of a wood out of each other, and no wood in rows', () => {
    const d = [...first.get('oak')!.data], at: [number, number, number][] = [];
    for (let i = 0; i < d.length; i += EACH) if (d[i + 3]! > 0.5) at.push([d[i]!, d[i + 1]!, d[i + 3]!]);
    const by = new Map<number, [number, number, number][]>();
    for (const t of at) { const c = Math.floor(t[1]) * 4096 + Math.floor(t[0]); by.set(c, [...(by.get(c) ?? []), t]); }
    let close = 0; // (The lone trees of open land do not ask.)
    for (const l of by.values()) for (const a of l) for (const b of l) if (a !== b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.15 * (a[2] + b[2])) close++;
    expect(close / at.length).toBeLessThan(0.01);
    // (Trees stood at the rims of rooms once, off the ways between them: every tenth of a room has its share now.)
    const tenths = new Array<number>(10).fill(0);
    for (const [x] of at) tenths[Math.floor((x - Math.floor(x)) * 10)]!++;
    expect(Math.min(...tenths) / Math.max(...tenths)).toBeGreaterThan(0.6);
  });
});

describe('the way over the ground', () => {
  it('follows the ground, its sides too, and is as long as the way', () => {
    // A slope to the east, 1 up a room; the layer adds to it.
    const { data, long } = drape([[0.5, 0.5, 0], [1.5, 0.5, 0], [2.5, 0.5, 1]], (x, _y, z) => x + z * 1.6);
    expect(long).toBe(2);
    for (let i = 0; i < data.length; i += 9) {
      const [x, , z, , ny, slope, side, s, far] = data.subarray(i, i + 9);
      expect(z).toBeCloseTo(x! + Math.max(0, x! - 1.5) * 1.6 + 0.035, 4);
      expect([ny, slope, far]).toEqual([side, 0, 0]);
      expect(s).toBeCloseTo(x! - 0.5, 5);
    }
    // Across the slope one side is up, the other down.
    const across = drape([[0.5, 0.5, 0], [0.5, 1.5, 0]], (x) => x).data;
    expect(across[5]).toBeCloseTo(across[3]!, 4);
    expect(drape([[0, 0, 0]], () => 0).data.length).toBe(0);
    // One step over the map is drawn faint.
    expect(drape([[0, 0, 0], [9, 0, 0]], () => 0).data[8]).toBe(1);
  });
});

const BUILT = (['house', 'town', 'hole', 'hall', 'ruin', 'hut', 'logs', 'hold', 'den', 'keep', 'flet'] as const).map((k) => DRAWN[k]);
const built = (drawing: number): boolean => BUILT.some(([a, n]) => drawing >= a && drawing < a + n);
describe('the parchment', () => {
  const run = <T>(g: Generator<void, T>): T => {
    for (;;) {
      const n = g.next();
      if (n.done) return n.value;
    }
  };
  it('strews its drawings the same every time, near never in a cave, and never on a road or in a river', () => {
    const rock = run(rockOf(o));
    const all = run(strew(o, rock));
    expect(run(strew(o, rock))[2]!.tiles[40]).toEqual(all[2]!.tiles[40]);
    for (const [level, m] of all.entries()) {
      let n = 0;
      for (const t of m.tiles) {
        for (let k = 0; k < t.length; k += MARK) {
          n++;
          const c = (Math.floor(t[k + 1]!) - o.y0) * o.w + Math.floor(t[k]!) - o.x0;
          const drawing = t[k + 3]!;
          if (built(drawing)) continue;
          expect(o.room[c]! >= 0 && (o.kind[c] === T.ROAD || isWet(o.kind[c]!)) && !rock[c], `${level} ${c}`).toBe(false);
          if (level === 2) expect(rock[c]).toBe(0);
        }
      }
      expect(n).toBeGreaterThan(500);
    }
  });
  it('keeps its drawings inside the frame, and draws no house where the signs fill the room', () => {
    for (const [level, m] of run(strew(o, run(rockOf(o)))).entries()) {
      for (const t of m.tiles) {
        for (let k = 0; k < t.length; k += MARK) {
          const [x, y, drawing] = [t[k]!, t[k + 1]!, t[k + 3]!];
          expect(x > o.x0 + 19 && x < o.x0 + o.w - 19 && y > o.y0 + 19 && y < o.y0 + o.h - 19).toBe(true);
          const r = o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0]!;
          if (level === 2 && r >= 0 && built(drawing) && map.terrain[r] === T.INDOORS) expect(kindsOf(map, r).length, map.names[r]).toBeLessThan(2);
        }
      }
    }
  });
  it('says what is in a room with signs, the most important first', () => {
    const shown = new Set<string>();
    for (let r = 0; r < map.roomCount; r++) for (const k of kindsOf(map, r)) shown.add(k);
    expect([...shown].sort()).toEqual(Object.keys(SIGN_AT).filter((k) => SIGN_AT[k as keyof typeof SIGN_AT] < WAYS_AT).sort());
    for (let r = 0; r < map.roomCount; r++) if (map.loadFlags[r]! & (1 << 24)) expect(kindsOf(map, r)[0]).toBe('skull');
  });
  it('lets the river run on under what crosses it', () => {
    const over = run(crossingsOf(o));
    const is = (n: string): number => over.get(map.names.findIndex((x, r) => x === n && map.z[r] === 0)) ?? 0;
    expect(is('Brandywine Bridge')).toBe(OVER.stone);
    expect(is('Bridge across Stockbrook')).toBe(OVER.stone | OVER.north);
    expect(is('Bucklebury Ferry') & 7).toBe(OVER.ferry);
    expect(is('Budge Ford') & 7).toBe(OVER.ford);
    for (const r of over.keys()) expect(map.z[r]).toBe(0);
  });
  it('tells of danger once for rooms close to each other from afar, and in each when near', () => {
    const all = run(signsOf(o, 0, run(rockOf(o))));
    let [near, far] = [0, 0];
    for (let k = 0; k < all.length; k += SIGN) if (all[k + 2] === SIGN_AT.claws) all[k + 3]! > 30 ? near++ : far++;
    expect(far).toBeGreaterThan(50);
    expect(near).toBeGreaterThan(far);
  });
  it('draws what the folk of a land build, and the trees that grow there', () => {
    const room = (name: string): number => map.names.findIndex((n, r) => n === name && map.z[r] === 0);
    const cell = (r: number): number => (map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0;
    const kinds = new Set<string>();
    for (let r = 0; r < map.roomCount; r++) if (map.z[r] === 0 && map.terrain[r] === T.INDOORS) kinds.add(houseOf(o, r, 0.5));
    expect(kinds.size).toBeGreaterThan(7);
    expect(houseOf(o, room('Bag End') >= 0 ? room('Bag End') : room('Hobbit Hole'), 0.5)).toBe('hole');
    const near = map.names.findIndex((_, r) => map.z[r] === 0 && map.terrain[r] === T.FOREST && landOf(o.atlas, r).id === 'lorien');
    expect(treeOf(o, cell(near), 0.5, 0.2, 0.5)).toBe('mallorn');
    const all = Object.values(DRAWN).flatMap(([a, n]) => Array.from({ length: n }, (_, i) => a + i));
    expect(new Set([...all, ...Object.values(SIGN_AT)]).size).toBe(all.length + Object.keys(SIGN_AT).length);
    expect(Math.max(...all)).toBeLessThan(COLS * ROWS);
  });
  it('knows the rock of every floor', () => {
    for (const z of map.layers.keys()) {
      const rock = run(rockOf(o, floorOf(o, z)));
      for (let r = 0; r < map.roomCount; r++) if (map.z[r] === z && o.inside[r] === CAVE && !o.earth[r]) expect(rock[(map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0]).toBe(1);
    }
  });
  it('has room for a rose, a title and a legend where nothing is mapped', () => {
    const all = run(empties(o, 22));
    expect(all).toHaveLength(2);
    const at = run(wideEmpty(o, 24, 0.57, all.map((e) => ({ ...e, w: e.r, h: e.r }))))!;
    expect(at.w).toBeGreaterThan(24);
    for (let r = 0; r < map.roomCount; r++) if (map.z[r] === 0) expect(Math.abs(map.x[r]! - at.x) < at.w && Math.abs(map.y[r]! - at.y) < at.w * 0.57).toBe(false);
    for (const e of all) expect(e.r).toBeGreaterThan(20);
  });
});

describe('what people have made by the water and under the rock', () => {
  const is = (name: string): number => map.names.findIndex((n, r) => n === name && map.z[r] === 0);
  it('finds the bridges, not what lies beside or under them, nor a ford', () => {
    expect(bridgeAt(o, is('Brandywine Bridge'))).toMatchObject({ north: false, style: 'great' });
    expect(bridgeAt(o, is('Bridge across Stockbrook'))).toMatchObject({ north: true, style: 'hobbit' });
    expect(bridgeAt(o, is('A Wooden Bridge'))).toMatchObject({ style: 'plank' });
    for (const [n, style] of [['Iron Bridge', 'iron'], ['Old Rope Bridge', 'rope'], ['A Graceful Bridge', 'elf'], ['The Crumbled Bridge', 'ruin'], ['A Fallen Tree Bridges the River', 'log'], ['Gilded Suspension Bridge', 'gilded'], ['A Stone Bridge', 'dwarf'], ['Covered Bridge over a Confluence', 'covered']] as const) expect(bridgeAt(o, is(n)), n).toMatchObject({ style });
    expect(bridgeAt(o, roomOn(o, 45, -47, 0))).toMatchObject({ style: 'plank' }); // (its door is a plank)
    for (const n of ['East of the Bridge', 'Budge Ford', 'Under the Bridge', 'Bridgefields', 'A Natural Bridge', 'Trail by the Bridge', 'The Causeway']) expect(bridgeAt(o, is(n)), n).toBeNull();
    const all = [...map.names.keys()].filter((r) => bridgeAt(o, r));
    expect(all.length).toBeGreaterThan(40);
    // From bank to bank, over the water in the middle.
    for (const r of all) {
      const b = bridgeAt(o, r)!;
      const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
      for (const s of [-SPAN, SPAN]) expect(Math.abs(deckAt(b, s) - heightAt(o, x + (b.north ? 0 : s), y + (b.north ? s : 0)))).toBeLessThan(0.05);
      expect(Math.abs(b.slope)).toBeLessThan(0.98);
    }
  });
  it('keeps the trees off the water, and the river under its bridges', () => {
    const g = new Grown(o);
    whole(g.grow());
    const over = g.over, marsh = (c: number): boolean => g.lay[c] === LAY.MARSH;
    let n = 0;
    for (const kind of TREES) {
      const { data } = g.of(kind);
      for (let i = 0; i < data.length; i += EACH * 5, n++) expect(waterNear(o, data[i]!, data[i + 1]!, over, undefined, marsh)).toBeLessThan(kind === 'willow' ? 0.31 : 0.21);
    }
    expect(n).toBeGreaterThan(1000);
    const r = is('Brandywine Bridge');
    expect(waterNear(o, map.x[r]! + 0.5, map.y[r]! + 0.5, over)).toBeGreaterThan(0.46);
    expect(waterNear(o, map.x[r]! + 0.5, map.y[r]! + 0.5, () => false)).toBeLessThan(0.46);
  });
  it('has boats where the map has them and there is water, and the ferry in the river', () => {
    expect(boatAt(o, roomOn(o, 167, -77, 0))).toBe(0);
    expect(boatAt(o, is('A Shack'))).toBe(-1);
    expect(ferryAt(o, is('Bucklebury Ferry'))).toBe(true);
    expect([...map.names.keys()].filter((r) => ferryAt(o, r))).toHaveLength(8);
  });
  it('lights the caves that the map says are lit, and not where the fire is long out', () => {
    const at = (x: number, y: number): number => roomOn(o, x, y, 0);
    for (const [x, y] of [[348, -170], [337, -144], [451, -35], [482, -118]] as const) expect(burns(map, at(x, y)), map.names[at(x, y)]).toBe('fire');
    expect(burns(map, at(437, -67))).toBe('torch');
    for (const [x, y] of [[406, -66], [429, -73], [383, -123], [118, -193], [350, -178]] as const) if (map.light[at(x, y)] !== 2) expect(burns(map, at(x, y)), map.names[at(x, y)]).toBeNull();
  });
});

describe('the candle by the parchment', () => {
  const NIGHT = { ...NOON, sun: -1, day: 0 };
  const at = (s: Partial<typeof NOON>, time = 0) => candleOf({ ...lightOf({ ...NOON, ...s }), time });
  it('changes nothing by day, and asks for no frames then', () => {
    expect(at({}, 5)).toEqual({ much: 0, stir: 0, wait: Infinity });
    expect(toneOf(0)).toEqual([1, 1, 1]);
  });
  it('is lit at night and in a cave, warm, and warmest by the character', () => {
    expect(at(NIGHT).much).toBe(1);
    expect(at({ place: 'cave' }).much).toBeGreaterThan(0.5);
    for (const k of [FLAME, AWAY, toneOf(1), toneOf(1, 1)]) expect(k[0]! > k[1]! && k[1]! > k[2]!).toBe(true);
    for (let i = 0; i < 3; i++) expect(FLAME[i]).toBeGreaterThan(AWAY[i]!);
  });
  it('is drawn softly, less often on the battery, and stands with the weather off', () => {
    expect(at(NIGHT).wait).toBeGreaterThanOrEqual(60);
    expect(candleOf({ ...lightOf(NIGHT), live: 0.6, time: 0 }).wait).toBeGreaterThanOrEqual(120);
    for (let t = 0; t < 60; t += 0.7) expect(at({ ...NIGHT, live: false }, t)).toMatchObject({ stir: 0, wait: Infinity });
    // So little from one picture to the next that no step is seen.
    for (let t = 0; t < 120; t += 0.066) expect(Math.abs(at(NIGHT, t + 0.066).stir - at(NIGHT, t).stir)).toBeLessThan(0.0035);
  });
  it('comes and goes without a step', () => {
    const l = new LightNow();
    l.set(NOON);
    let was = candleOf(l.now).much;
    // As map-light.ts says it: a little more of the night each time.
    for (let day = 0.92; day > -0.01; day -= 0.08) {
      l.set({ ...NOON, day: Math.max(0, day) });
      for (let i = 0; i < 340; i++) {
        l.step(1 / 60);
        l.creep(1 / 60);
        const { much } = candleOf(l.now);
        expect(much - was).toBeLessThan(0.02);
        expect(much).toBeGreaterThanOrEqual(was - 1e-9);
        was = much;
      }
    }
    expect(was).toBeGreaterThan(0.95);
  });
  it('sinks slowly also when the game says the night in one word', () => {
    const d = new Dusk();
    expect(d.step(0, 0.016, 1)).toEqual({ night: 0, gliding: false });
    let t = 1;
    let n = d.step(1, 0.033, (t += 0.033));
    expect(n.night).toBeLessThan(0.01);
    while (n.gliding) n = d.step(1, 0.033, (t += 0.033));
    expect(n.night).toBe(1);
    expect(t).toBeGreaterThan(8);
    // A picture's clock stands: the day is there at once.
    expect(d.step(0, 0.016, t)).toEqual({ night: 0, gliding: false });
  });
  it('stands by the character, and glides to the middle as they leave the picture', () => {
    expect(standsAt({ x: 600, y: 80 }, 700, 500)).toEqual({ x: 600, y: 80 });
    expect(standsAt(null, 700, 500)).toEqual({ x: 350, y: 250 });
    expect(standsAt({ x: 3000, y: 80 }, 700, 500)).toEqual({ x: 350, y: 250 });
    let was = standsAt({ x: 690, y: 80 }, 700, 500);
    for (let x = 691; x < 1000; x++) {
      const p = standsAt({ x, y: 80 }, 700, 500);
      expect(Math.hypot(p.x - was.x, p.y - was.y)).toBeLessThan(5);
      was = p;
    }
  });
});
