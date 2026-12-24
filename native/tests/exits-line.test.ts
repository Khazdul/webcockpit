// What the map knows of a room's exits, after the exits line
// (core/exits-line.ts): on the real map, in the right line, by its switches.

import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, type MapData } from '../../src/map/model';
import { RoomNotes } from '../../src/map/notes';
import { type ExitHint, ExitsLine, exitHints, exitTail } from '../core/exits-line';
import { GameText, type TextWire } from '../core/text';

const BOTH = { hiddenExits: true, exitWarnings: true };
let map: MapData;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
});
const hint = (h: Partial<ExitHint>): ExitHint => ({ dir: 3, door: '', hidden: false, words: [], ...h });

it('every hidden door of the map is told, with its name when it has one', () => {
  let [doors, named] = [0, 0];
  for (let r = 0; r < map.roomCount; r++) {
    for (const h of exitHints(map, r)) {
      if (!h.hidden) continue;
      doors++;
      if (h.door) named++;
      const t = exitTail([h], BOTH, 0)!;
      if (!h.words.includes('deathtrap')) expect(t.text).toMatch(h.door ? `${h.door}` : /\(hidden/);
    }
  }
  expect([doors, named]).toEqual([2587, 1621]);
});

it('one way, a loop and a death trap are what the map’s exits say', () => {
  const to = (r: number, d: number): number[] => [...map.outTo.subarray(map.outStart[r * DIR_COUNT + d], map.outStart[r * DIR_COUNT + d + 1])];
  const n: Record<string, number> = {};
  for (let r = 0; r < map.roomCount; r++) {
    for (const h of exitHints(map, r)) {
      for (const w of h.words) n[w] = (n[w] ?? 0) + 1;
      if (h.words.includes('loop')) expect(to(r, h.dir)).toContain(r);
      if (h.words.includes('deathtrap')) expect(h.words).toEqual(['deathtrap']);
      if (h.words.includes('oneway')) {
        const next = to(r, h.dir)[0]!;
        for (let d = 0; d < 6; d++) if (map.exitFlags[next * DIR_COUNT + d]! & 1) expect(to(next, d)).not.toContain(r);
      }
    }
  }
  for (const w of ['noflee', 'random', 'special', 'damage', 'fall', 'guarded', 'loop', 'oneway', 'deathtrap']) expect(n[w], w).toBeGreaterThan(0);
});

it('reads as in MMapper', () => {
  expect(exitTail([hint({ door: 'trapdoor', hidden: true, words: ['noflee'] })], BOTH, 0)!.text).toBe(' - W:trapdoor(noflee).');
  const t = exitTail([hint({ dir: 0, words: ['fall', 'oneway'] }), hint({ dir: 4, hidden: true })], BOTH, 0)!;
  expect(t.text).toBe(' - N:(fall,oneway) U:(hidden).');
  // The runs cover it, one after the other.
  expect(t.runs.map((r) => t.text.slice(r[0], r[1])).join('')).toBe(t.text);
  expect(exitTail([], BOTH, 0)).toBeNull();
});

it('each switch is for its own, and a hidden door is not told by its warning', () => {
  const door = hint({ door: 'trapdoor', hidden: true, words: ['noflee'] });
  expect(exitTail([door], { hiddenExits: true, exitWarnings: false }, 0)!.text).toBe(' - W:trapdoor.');
  expect(exitTail([door], { hiddenExits: false, exitWarnings: true }, 0)).toBeNull();
  // (Found already: MUME names the exit.)
  expect(exitTail([door], { hiddenExits: false, exitWarnings: true }, 1 << 3)!.text).toBe(' - W:(noflee).');
  expect(exitTail([hint({ door: 'gate', words: ['guarded'] })], { hiddenExits: true, exitWarnings: false }, 0)).toBeNull();
});

it('a door’s name goes to the input line; one that could be more than a name does not', () => {
  const t = exitTail([hint({ door: 'trapdoor', hidden: true })], BOTH, 0)!;
  expect(t.links.map(([a, b, to]) => [t.text.slice(a, b), to])).toEqual([['trapdoor', 'input:open trapdoor west']]);
  const bad = exitTail([hint({ door: 'x;quit\nquit', hidden: true })], BOTH, 0)!;
  expect(bad.links).toEqual([]);
  expect(bad.text).toBe(' - W:x;quit quit.');
});

it('several moves at once: each line gets its own room’s, in either order, and no rule sees it', () => {
  const said: TextWire[] = [];
  const seen: string[] = [];
  const bus = new Bus();
  const exits = new ExitsLine(() => BOTH);
  new GameText((w) => said.push(w), () => false).attach(bus, new RoomNotes({ enabled: () => false }), exits);
  bus.on('text.line', (l) => seen.push(l.text));
  const info = (id: number): object => ({ pkg: 'Room.Info', key: 'room.info', data: { id, exits: { n: {} } } });
  const line = (): void => {
    const l = { text: 'Exits: north.', runs: [], tags: [{ tag: 'exits', start: 0, end: 13 }], ts: 0 };
    bus.emit('text.display', { line: { ...l }, source: l, local: false } as never);
  };
  const [a, b, c] = [info(1), info(2), info(3)];
  bus.emit('gmcp', a as never);
  line();
  bus.emit('gmcp', b as never);
  exits.hints(b, [hint({ door: 'second', hidden: true })]); // before its line
  line();
  exits.hints(a, [hint({ door: 'first', hidden: true })]);
  bus.emit('gmcp', c as never);
  line();
  exits.hints(c, [hint({ door: 'third', hidden: true })]);
  exits.hints(c, [hint({ door: 'third', hidden: true })]); // (once)
  expect(said.flatMap((w) => (w[0] === 'append' ? [[w[1], w[2]]] : []))).toEqual([[2, ' - W:second.'], [1, ' - W:first.'], [3, ' - W:third.']]);
  expect(seen).toEqual([]);
});
