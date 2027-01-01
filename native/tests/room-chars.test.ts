import { expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import type { Member } from '../../src/gmcp/group';
import { RoomChars, RoomInfo, type RoomContext, keyword, roomView } from '../core/room-chars';

const bus = (): { say: (key: string, data: unknown) => void; bus: Bus } => {
  const b = new Bus();
  return { bus: b, say: (key, data) => b.emit('gmcp', { pkg: key, data }) };
};
const alone: RoomContext = { self: 'Gittan', members: [], fight: { opponent: null } };
const borin = { id: 2, type: 'ally', name: 'Borin' } as Member;
const names = (all: ReturnType<RoomChars['list']>, x: RoomContext = alone): string[] => roomView(all, x).sections.map((s) => `${s.kind}: ${s.rows.map((r) => r.name + (r.count > 1 ? ` x${r.count}` : '')).join(', ')}`);

it('follows Set, Add, Update and Remove', () => {
  const { bus: b, say } = bus();
  const chars = new RoomChars(b);
  let told = 0;
  chars.subscribe(() => told++);
  say('Room.Chars.Set', [{ id: 5, name: 'an orc', type: 'npc', fighting: null }, { id: 6, name: 'Elanor', type: 'ally' }]);
  say('Room.Chars.Add', { id: 7, name: 'a wolf', type: 'npc' });
  say('Room.Chars.Update', { id: 5, fighting: 'you' });
  say('Room.Chars.Update', { id: 99, position: 'resting' });
  say('Room.Chars.Remove', 7);
  expect(chars.list().map((c) => [c.id, c.name, c.fighting])).toEqual([[5, 'an orc', 'you'], [6, 'Elanor', null]]);
  say('Room.Chars.Update', { id: 5, fighting: null });
  expect(chars.list()[0]).toMatchObject({ name: 'an orc', fighting: null });
  told = 0;
  say('Room.Chars.Remove', 7);
  expect(told).toBe(0);
  say('Room.Chars.Set', []);
  expect(chars.list()).toEqual([]);
});

it('foes come first, your opponent before them all; your group is told apart; equal mobs are one', () => {
  const { bus: b, say } = bus();
  const chars = new RoomChars(b);
  say('Room.Chars.Set', [
    { id: 1, name: 'a citizen', type: 'npc' }, { id: 3, name: 'a citizen', type: 'npc', position: 'sleeping' }, { id: 4, name: 'Elanor', type: 'ally' },
    { id: 2, name: 'Borin', type: 'ally' }, { id: 8, name: '*an Orc*', type: 'enemy' }, { id: 9, name: 'an orc', type: 'npc', fighting: 'Borin' }, { id: 10, name: 'an orc', type: 'npc', fighting: 2 },
    { id: 11, name: 'a troll', type: 'npc', fighting: 'you', flags: ['opponent'] }, { id: 12, name: 'Gittan', type: 'you' },
  ]);
  const x = { ...alone, members: [borin] };
  expect(names(chars.list(), x)).toEqual(['foes: a troll, an Orc, an orc x2', 'group: Gittan, Borin', 'others: Elanor, a citizen x2']);
  const v = roomView(chars.list(), x);
  expect(v.count).toBe(8); // all but you
  expect(v.sections[0]!.rows[0]).toMatchObject({ opponent: true, says: [{ text: 'fights you', tone: 'hot' }] });
  // Not all of the citizens sleep: nothing is told of it.
  expect(v.sections[2]!.rows[1]!.position).toBeNull();
});

it('who fights elsewhere is no foe of yours, and a rider names its mount by its id', () => {
  const { bus: b, say } = bus();
  const chars = new RoomChars(b);
  say('Room.Chars.Set', [{ id: 1, name: 'a wolf', type: 'npc', fighting: 'a deer' }, { id: 2, name: 'Elanor', type: 'ally', riding: 3 }, { id: 3, name: 'a white horse', type: 'npc' }]);
  expect(names(chars.list())).toEqual(['others: Elanor, a wolf, a white horse']);
  const [elanor] = roomView(chars.list(), alone).sections[0]!.rows;
  expect(elanor).toMatchObject({ riding: true, says: [{ text: 'rides a white horse' }] });
});

it('the word a command would use', () => {
  const words: [string, boolean, string][] = [['a cave troll', false, 'troll'], ['an orc soldier', false, 'soldier'], ['the captain of the guard', false, 'captain'], ['Elanor', true, 'Elanor'], ['*an Orc*', true, 'orc'], ['a black-haired man', false, 'man']];
  for (const [name, player, word] of words) expect(keyword(name, player)).toBe(word);
});

it("the room's head has its exits in their places, and a door that was closed since", () => {
  const { bus: b, say } = bus();
  let n = 0;
  const info = new RoomInfo(b, () => n++);
  expect(info.get(null)).toBeNull();
  say('Room.Info', { id: 1, name: 'A Hall', environment: 'indoors', exits: { s: { flags: ['door'], name: 'gate' }, n: { flags: [] } } });
  expect(info.get('o')).toEqual({ name: 'A Hall', terrain: 'indoors', dark: true, exits: [{ dir: 'n', door: false, closed: false }, { dir: 's', door: true, closed: false }] });
  say('Room.UpdateExits', { s: { flags: ['closed'], name: 'gate' } });
  expect(info.get('*')!.exits[1]).toEqual({ dir: 's', door: true, closed: true });
  expect(n).toBe(2);
});

it('a player who is no enemy is told as one, not among the creatures', () => {
  const { bus: b, say } = bus();
  const chars = new RoomChars(b);
  // (MUME's own package, the name changed.)
  say('Room.Chars.Set', [
    { desc: 'An elf is here walking around.', flags: [], id: 3, labels: [], name: 'elf', position: 'standing', type: 'npc' },
    { desc: 'Borin the Dwarf, wielding a burnished hewing-spear, is standing here.', flags: [], id: 2, labels: [], name: 'Borin', position: 'standing', type: 'player', weapon: 'a burnished hewing-spear' },
    { desc: 'A strong and agile dales-pony is standing here.', flags: [], id: 1, labels: [], name: 'dales-pony', position: 'standing', type: 'npc' },
  ]);
  // One between friend and foe has dashes about the name.
  say('Room.Chars.Add', { desc: '-a Troll- is standing here.', flags: [], id: 10, labels: [], name: '-a Troll-', position: 'standing', type: 'player' });
  const { sections } = roomView(chars.list(), alone);
  expect(sections.map((s) => s.rows.map((r) => [r.name, r.kind, r.player]))).toEqual([[['Borin', 'ally', true], ['a Troll', 'neutral', true], ['elf', 'npc', false], ['dales-pony', 'npc', false]]]);
  expect(names(chars.list(), { ...alone, members: [borin] })).toEqual(['group: Borin', 'others: a Troll, elf, dales-pony']);
  expect(keyword('-a Troll-', true)).toBe('troll');
});
