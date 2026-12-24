import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { CaptureStore } from '../../src/capture/store';
import { formatGmcpRecord, formatInbound } from '../../src/capture/format';
import { Bus } from '../../src/core/bus';
import { type MapData, buildIndexes } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { EMPTY_SCENE } from '../../src/map/scene';
import { Field, NEAR, SHOWN, beside } from '../core/fog/field';
import { Fog, type FromFog } from '../core/fog/fog';
import { FogKeeper, QUIET_MS } from '../core/fog/keeper';
import { ROW, movesIn, roomsOf, rowsOf } from '../core/fog/memory';
import { LabStore } from '../core/lab';

let map: MapData;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
});
const named = (name: string): number => map.names.findIndex((n) => n.includes(name));
/** Some rooms in a row, by their exits. */
const walk = (from: number, n: number): number[] => {
  const been = [from];
  for (const r of been) for (const q of beside(map, r)) if (been.length < n && !been.includes(q)) been.push(q);
  return been;
};

describe('the memory', () => {
  it('finds every room again on the same map', () => {
    const all = [...map.names.keys()];
    const rows = rowsOf(map, all);
    expect(rows.length).toBe(all.length * ROW);
    expect(roomsOf(map, rows).size).toBe(all.length);
  });
  it('finds them on a map that was moved, renumbered and mended', () => {
    const rooms = walk(named('Prancing Pony'), 400);
    const rows = rowsOf(map, rooms);
    const other = structuredClone(map);
    for (let r = 0; r < other.roomCount; r++) other.x[r] = other.x[r]! + 5;
    buildIndexes(other);
    const far = roomsOf(other, rows);
    expect(rooms.filter((r) => far.has(r)).length).toBe(rooms.length);
    const mended = structuredClone(map);
    const one = rooms.find((r) => !map.serverId[r])!;
    mended.descs[one] = 'A better text.';
    buildIndexes(mended);
    expect(roomsOf(mended, rows).has(one)).toBe(true);
  });
  it('takes the moves out of a run, and nothing somebody only wrote', () => {
    const t = 1_700_000_000_000_000;
    const text = formatGmcpRecord(t, 'Room.Info', '{"id":1}') + formatInbound(t + 1, 'x \x1bGMCP Room.Info {"id":2}') + formatGmcpRecord(t + 2, 'Char.Vitals', '{}') + formatGmcpRecord(t + 3, 'Event.Moved', '{"dir":"north"}');
    expect(movesIn(text)).toEqual(['Room.Info {"id":1}', 'Event.Moved {"dir":"north"}']);
    expect(movesIn(text, t + 1)).toEqual(['Event.Moved {"dir":"north"}']);
  });
});

describe('the field', () => {
  it('clears a room while it glides, and what is beside it a little', () => {
    const room = named('Prancing Pony');
    const seen = new Set<number>();
    const f = new Field(map, 0, (r) => (seen.has(r) ? 1 : [...seen].some((s) => beside(map, s).includes(r)) ? NEAR : 0));
    const at = (r: number): number => f.at(map.x[r]! + 0.5, map.y[r]! + 0.5);
    expect(at(room)).toBe(0);
    expect(f.taken()).toMatchObject({ x: 0, y: 0, w: f.w, h: f.h });
    seen.add(room);
    const next = beside(map, room).filter((r) => map.z[r] === 0);
    f.changed([room, ...next]);
    expect(f.step(0.1)).toBe(true);
    expect(at(room)).toBeGreaterThan(0.1);
    expect(at(room)).toBeLessThan(0.9);
    expect(f.taken()!.w).toBeLessThan(20);
    for (let i = 0; i < 60; i++) f.step(0.05);
    expect(at(room)).toBe(1);
    expect(at(next[0]!)).toBeCloseTo(NEAR);
    expect(f.step(0.05)).toBe(false);
    f.taken();
    expect(f.taken()).toBeNull();
    // The same as when it is made at once.
    const g = new Field(map, 0, (r) => (seen.has(r) ? 1 : next.includes(r) ? NEAR : 0));
    let most = 0;
    for (let i = 0; i < f.bytes.length; i++) most = Math.max(most, Math.abs(f.bytes[i]! - g.bytes[i]!));
    expect(most).toBeLessThan(2);
  });
  it('lifts the ink from where the character came to, and goes on when the next room is entered', () => {
    const [room, next] = walk(named('Prancing Pony'), 2) as [number, number];
    const seen = new Set<number>();
    const f = new Field(map, 0, (r) => (seen.has(r) ? 1 : 0));
    const cell = (r: number): number[] => {
      const at = 4 * ((map.y[r]! - f.y0) * f.w + map.x[r]! - f.x0);
      return [...f.lifts.subarray(at, at + 4)];
    };
    f.takenLifts();
    seen.add(room);
    f.changed([room], room);
    expect(cell(room)).toEqual([0, 255, 0, 32 + 12]);
    f.step(0.3);
    expect(cell(room)[2]).toBeGreaterThan(120);
    const half = cell(room);
    seen.add(next);
    f.changed([next], next);
    expect(cell(room)).toEqual(half);
    expect(f.takenLifts()!.w).toBeLessThan(10);
    for (let i = 0; i < 40; i++) f.step(0.1);
    expect([cell(room)[2], cell(next)[2]]).toEqual([255, 255]);
    expect(f.step(0.1)).toBe(false);
  });
  it('tells nothing of what is behind a hidden door', () => {
    const slot = [...map.doorNames.keys()].find((s) => s % 7 < 6 && map.doorFlags[s]! & 1 && map.exitFlags[s]! & 2 && map.outStart[s + 1]! > map.outStart[s]!)!;
    const [room, to] = [Math.floor(slot / 7), map.outTo[map.outStart[slot]!]!];
    const others = [0, 1, 2, 3, 4, 5].filter((d) => d !== slot % 7).some((d) => map.outTo.subarray(map.outStart[room * 7 + d], map.outStart[room * 7 + d + 1]).includes(to));
    if (!others) expect(beside(map, room)).not.toContain(to);
  });
});

const thread = (): { fog: Fog; said: FromFog[] } => {
  const said: FromFog[] = [];
  const fog = new Fog({ post: (m) => void said.push(m), now: () => 0, redraw: () => {}, hash: () => 'h' });
  return { fog, said };
};
const on = { t: 'fog', on: true, live: true, all: false } as const;

describe('what is hidden', () => {
  it('shows marks, the way and friends, and keeps them out of the memory', () => {
    const { fog, said } = thread();
    fog.setMap(map);
    fog.take(on);
    const [a, b, c, d] = walk(named('Prancing Pony'), 40).slice(-4) as [number, number, number, number];
    fog.here(named('Prancing Pony')); // before anybody is known
    fog.take({ t: 'fogWho', who: 'Gittan', rows: new Uint8Array(0), fresh: false });
    expect(fog.hides(named('Prancing Pony'))).toBe(false);
    expect(fog.remembered).toBe(1);
    expect(fog.hides(a)).toBe(true);
    fog.setScene({ ...EMPTY_SCENE, path: [a], members: [{ id: 1, room: b, text: 'Borin', color: 0, npc: false }], marks: [{ rooms: [c], color: 0, alpha: 1, arrows: false }] });
    expect([b, c, d].map((r) => fog.hides(r))).toEqual([false, false, true]);
    // Where a typed step leads is dim till one is there: the ink lifts then, not before.
    expect(fog.hides(a)).toBe(true);
    expect((fog as unknown as { level(r: number): number }).level(a)).toBe(NEAR);
    fog.setScene(EMPTY_SCENE);
    expect([a, b, c].every((r) => fog.hides(r))).toBe(true);
    expect(fog.remembered).toBe(1);
    // What MUME says one knows of is dim: not seen, not named and not remembered.
    const level = (r: number): number => (fog as unknown as { level(r: number): number }).level(r);
    const known = [...map.serverId.keys()].find((r) => map.serverId[r] && level(r) === 0);
    expect(known).toBeDefined();
    fog.take({ t: 'fogKnown', ids: [map.serverId[known!]!, 999999999] });
    expect(level(known!)).toBe(NEAR);
    expect(fog.hides(known!)).toBe(true);
    expect(fog.remembered).toBe(1);
    fog.take({ ...on, all: true });
    expect(fog.hides(d)).toBe(false);
    // A played run is somebody's yesterday.
    fog.take({ ...on, on: false, live: false });
    fog.here(d);
    expect(fog.remembered).toBe(1);
    expect(said.filter((m) => m.t === 'fogSeen' && m.rows.length)).toHaveLength(1);
    expect(SHOWN).toBeLessThan(1);
  });
});

describe('the keeper', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }));
  const info = (r: number): string => JSON.stringify({ ...(map.serverId[r] ? { id: map.serverId[r] } : {}), name: map.names[r], desc: map.descs[r] });
  const T = 1_700_000_000_000_000;

  async function setup(name: string, files: Map<string, string>, store: CaptureStore, connected = { is: false }) {
    const bus = new Bus();
    const lab = new LabStore('{"map":{"fog":true}}', () => {});
    const { fog, said } = thread();
    fog.setMap(map);
    const read: string[] = [];
    const keeper: FogKeeper = new FogKeeper({
      bus, lab, now: Date.now, read: (p) => files.get(p) ?? null, write: (p, t) => void files.set(p, t), runs: async () => store as never,
      say: (m) => {
        if (m.t === 'fogRun') read.push(...m.lines);
        fog.take(m);
        for (const a of said.splice(0)) queueMicrotask(() => keeper.take(a));
      },
      ready: () => true, connected: () => connected.is, begin: () => {}, ask: () => {}, changed: () => {},
    });
    bus.emit('gmcp', { pkg: 'Char.Name', data: { name }, ts: 0 } as never);
    const settle = async (ms: number): Promise<void> => {
      for (let t = 0; t < ms; t += 20) {
        await vi.advanceTimersByTimeAsync(20);
        for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r));
      }
    };
    return { bus, keeper, fog, read, settle };
  }
  it('fills from the runs of the right character, each once, waits for the game, and forgets', async () => {
    const store = await CaptureStore.open(new IDBFactory());
    const rooms = walk(named('Prancing Pony'), 60);
    const put = async (runId: string, character: string, us: number, list: number[], sealed = true): Promise<void> => {
      await store.putRun({ runId, character, startedUs: us, endedUs: sealed ? us + 1e6 : null, sealed, bytes: 0, lines: 0 });
      for (let i = 0; i * 10 < list.length; i++) await store.appendChunk({ runId, seq: i, firstUs: us, lastUs: us, text: list.slice(i * 10, i * 10 + 10).map((r) => formatGmcpRecord(us, 'Room.Info', info(r))).join('') }, 0, 0);
    };
    await put('Gittan/1', 'Gittan', T, rooms.slice(0, 20));
    await put('Gittan/2', 'gittan', T + 5e6, rooms.slice(10, 40));
    await put('Borin/1', 'Borin', T, rooms.slice(40, 60));
    const files = new Map<string, string>();
    const connected = { is: true };
    const a = await setup('Gittan', files, store, connected);
    a.bus.emit('text.line', {} as never);
    await a.settle(QUIET_MS - 1500);
    expect(a.read).toHaveLength(0);
    connected.is = false;
    await a.settle(4000);
    const found = rooms.slice(0, 40).filter((r) => !a.fog.hides(r)).length;
    expect(found).toBeGreaterThan(36); // (Some read alike.)
    expect(rooms.slice(40).every((r) => a.fog.hides(r))).toBe(true);
    expect(a.read).toHaveLength(50);
    expect(a.keeper.line).toMatch(/^Gittan: \d+ rooms, .* %\.$/);
    a.keeper.save();
    // The next start reads nothing twice.
    const b = await setup('Gittan', files, store);
    await b.settle(2000);
    expect(b.read).toHaveLength(0);
    expect(b.keeper.count).toBe(a.keeper.count);
    expect(rooms.slice(0, 40).filter((r) => !b.fog.hides(r)).length).toBe(found);
    // Forgotten is forgotten, also by the runs from before.
    vi.setSystemTime(T / 1000 + 60_000);
    b.keeper.forget();
    await put('Gittan/3', 'Gittan', T + 20e6, rooms.slice(0, 5));
    await put('Gittan/4', 'Gittan', T + 90e6, rooms.slice(0, 1));
    expect(b.keeper.count).toBe(0);
    // But where one stands is seen.
    b.fog.here(rooms[50]!);
    b.keeper.forget();
    expect([rooms[50]!, rooms[0]!].map((r) => b.fog.hides(r))).toEqual([false, true]);
    b.keeper.save();
    files.clear();
    b.keeper.forget();
    const c = await setup('Gittan', files, store);
    await c.settle(2000);
    expect(c.keeper.count).toBe(1);
  }, 20_000);
});
