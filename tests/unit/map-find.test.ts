import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DIR_COUNT, type MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { farWord, findRooms, placeOf, readySearch, stepOf, stepWords, wayFrom, wayTo } from '../../src/map/find';
import { shortestPaths } from '../../src/map/search';
import { type OwnNote, roomKey } from '../../src/map/own-notes';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');
const none = new Map<number, OwnNote>();
const find = (text: string, more: object = {}, own = none) => findRooms(map, { text, ...more }, here, own);

it('finds names, notes, doors, contents and flags at once, the nearest first', () => {
  expect(find('smith').hits.slice(0, 2).map((h) => h.name)).toEqual(['Armour Shop', 'Weapon Shop']);
  expect(find('trapdoor').hits[0]!.why).toMatchObject({ k: 'door' });
  const steps = find('trapdoor').hits.filter((h) => h.why?.k === 'door').map((h) => h.steps ?? Infinity);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
  // Every word, each in any of them.
  expect(find('bree inn').hits.map((h) => h.name)).toContain('Sign of the Prancing Pony Inn');
  expect(find('xyzzy')).toMatchObject({ hits: [], total: 0 });
  expect(find(' ')).toMatchObject({ hits: [], total: 0 });
});
it('finds the rooms where a herb grows, not every passage', () => {
  const f = find('sage');
  // (Seventeen steps nearer there is a "Stone Passage".)
  expect(f.hits.slice(0, 10).every((h) => h.why?.k === 'note' && h.why.text === 'Herb: sage')).toBe(true);
  expect(f.hits[0]!.why!.at).toEqual([6, 10]);
  expect(f.hits.some((h) => /passage/i.test(h.name) && !h.why)).toBe(false);
  expect(f.by).toMatchObject({ all: f.total, note: 29, name: 2 });
  // Every one of them is given for the map, those of descriptions last and weaker.
  expect(f.rooms).toHaveLength(f.total);
  const descs = map.descs.map((d, r) => (r % 5000 === 7 ? 'Sage grows by the wall.' : d));
  const g = findRooms({ ...map, descs }, { text: 'sage' }, here, none);
  expect(g.total).toBe(f.total + 7);
  expect(g.weak).toBe(f.total);
  expect(g.rooms.slice(g.weak).every((r) => descs[r] !== '')).toBe(true);
  // The middle of a word is found when no word begins so.
  expect(find('rancing').hits[0]!.name).toBe('Sign of the Prancing Pony Inn');
});
it('finds what is written on the map, at the room nearest to it', () => {
  expect(find('ooc').hits[0]).toMatchObject({ area: 'the Redhorn Pass', why: { k: 'mark', text: 'OOC', at: [0, 3] } });
  expect(find('noc entrance').hits).toMatchObject([{ area: 'the Misty Mountains', why: { k: 'mark', text: 'Noc entrance via slab' } }]);
  expect(find('warrens').hits[0]).toMatchObject({ area: 'the Troll Warrens', why: { k: 'mark', text: 'Warrens' } });
  expect(find('noc entrance', { scope: 'note' }).total).toBe(1);
  expect(find('noc entrance', { scope: 'name' }).total).toBe(0);
  // Each (one in nine is tried) has a room on its own floor, not far off.
  const im = map.infomarks;
  for (let i = 0; i < im.count; i += 9) {
    if (!im.text[i]!.trim()) continue;
    const said = findRooms(map, { text: im.text[i]!, scope: 'note', max: 1e5 }, null, none);
    expect(said.hits.some((h) => map.z[h.room] === im.z1[i]! && Math.hypot(map.x[h.room]! - im.x1[i]! / 100, map.y[h.room]! - im.y1[i]! / 100) < 9), im.text[i]).toBe(true);
  }
});
it('has a place that is asked for by its name first, then the rooms of that land', () => {
  expect(find('Rivendell').hits.slice(0, 2)).toMatchObject([{ area: 'Rivendell', why: { k: 'mark', text: 'Rivendell' } }, { area: 'Rivendell' }]);
  expect(find('Bree').hits[0]!.why).toMatchObject({ k: 'mark', text: 'Bree' });
  expect(find('Bree').hits.slice(1, 9).every((h) => h.area === 'Bree')).toBe(true);
  // (Moria's name is written only at its gates.)
  expect(find('moria').hits[0]).toMatchObject({ area: 'Moria', why: { k: 'mark', text: 'WEST GATE MORIA' } });
  expect(find('Rivendell', { scope: 'name' }).hits[0]!.why?.k).toBe('mark');
  expect(find('grey havens').hits[0]!.why).toMatchObject({ k: 'mark', text: 'Grey Havens' });
});
it('looks in one place when that is asked for', () => {
  const all = find('sage').by!;
  for (const scope of ['name', 'note', 'herb', 'text'] as const) expect(find('sage', { scope }).total).toBe(all[scope]);
  expect(find('sage', { scope: 'name' }).hits.every((h) => /sage/i.test(h.name))).toBe(true);
  expect(find('sage', { scope: 'text' }).hits.every((h) => h.why?.k === 'desc' || h.why?.k === 'contents')).toBe(true);
  expect(find('', { scope: 'herb' }).total).toBeGreaterThan(900);
  expect(find('', { scope: 'name' }).total).toBe(0);
  expect(placeOf('note:sage')).toEqual({ scope: 'note', text: 'sage' });
  expect(placeOf('Herbs: ')).toEqual({ scope: 'herb', text: '' });
  expect(placeOf('sage')).toBe(null);
  expect(placeOf('to:sage')).toBe(null);
});
it("looks at doors and the map's flags when that is written", () => {
  const doors = find('exit:trapdoor');
  expect(doors.total).toBeGreaterThan(5);
  expect(doors.hits.every((h) => h.why?.k === 'door' && /trapdoor/i.test(h.why.text))).toBe(true);
  expect(find('door:trapdoor').total).toBe(doors.total);
  expect(find('flag:climb').hits[0]!.why).toMatchObject({ k: 'flag', text: expect.stringMatching(/^climb, /) });
  // Not the rooms one cannot ride in; both words when there are two; none without a word.
  expect(find('flag:ride').total + find('flag:noride').total).toBeLessThanOrEqual(map.roomCount);
  expect(find('flag:climb hidden').total).toBeLessThan(find('flag:climb').total);
  expect(find('flag:')).toMatchObject({ total: 0 });
  expect(find('flag:shop').hits[0]!.why?.k).toBe('flag');
});
it('has the descriptions last', () => {
  const worded = { ...map, descs: map.descs.map((d, r) => (r === here ? 'A heron looks over the sands.' : d)) };
  expect(findRooms(worded, { text: 'heron sands' }, here, none).hits[0]!.why?.k).toBe('desc');
  expect(find('heron sands').total).toBe(0);
});
it('takes a quick choice with or without words', () => {
  const inn = find('', { pick: 'inn' });
  expect(inn.hits[0]).toMatchObject({ name: 'Lodging Foyer', steps: 2 });
  expect(find('river', { pick: 'inn' }).total).toBeLessThan(inn.total);
});
it("finds the player's own notes, and says that they are", () => {
  const n: OwnNote = { id: 1, text: 'Grim ale', pin: 'star', color: 1, ...roomKey(map, here) };
  const own = new Map([[here, n]]);
  expect(find('grim', {}, own).hits[0]).toMatchObject({ room: here, why: { k: 'own', text: 'Grim ale' } });
  expect(find('', { scope: 'note' }, own).total).toBe(1);
  expect(find('grim', { scope: 'note' }, own).hits[0]!.why).toEqual({ k: 'own', text: 'Grim ale', at: [0, 4] });
  expect(find('sage', { scope: 'herb' }, new Map([[here, { ...n, text: 'Herb: sage' }]])).hits[0]!.room).toBe(here);
});
it('works without a place to stand', () => {
  const f = findRooms(map, { text: 'prancing' }, null, none);
  expect(f.total).toBeGreaterThan(0);
  expect(f.hits[0]).toMatchObject({ steps: null });
});
it('gives a way whose every step is an exit, and follows it', () => {
  const shop = find('weapon shop').hits[0]!;
  const way = wayTo(map, here, shop.room)!;
  expect(way.dirs).toBe('5s w');
  expect(way.rooms).toHaveLength(way.steps.length + 1);
  way.rooms.slice(1).forEach((r, i) => expect(stepOf(map, way.rooms[i]!, r)?.dir).toBe(way.steps[i]!.dir));
  expect(wayFrom(map, way, here)).toBe(way);
  expect(wayFrom(map, way, way.rooms[2]!)!.dirs).toBe('3s w');
  // Beside it: a new one from there.
  const off = [...Array(DIR_COUNT).keys()].flatMap((d) => Array.from(map.outTo.slice(map.outStart[way.rooms[2]! * DIR_COUNT + d]!, map.outStart[way.rooms[2]! * DIR_COUNT + d + 1]!))).find((r) => !way.rooms.includes(r))!;
  const again = wayFrom(map, way, off)!;
  expect([again.rooms[0], again.to]).toEqual([off, shop.room]);
  expect(wayFrom(map, way, shop.room)!.steps).toEqual([]);
});
it('a quick choice written out has its rooms first, then all others with the word', () => {
  const inns = find('', { pick: 'inn' });
  const f = find('inn');
  expect(f.hits.slice(0, 20)).toMatchObject(inns.hits.slice(0, 20).map((h) => ({ room: h.room })));
  expect(new Set(f.rooms).size).toBe(f.rooms.length);
  expect(f.rooms.slice(0, inns.total)).toEqual(inns.rooms);
  expect(f.total).toBeGreaterThan(inns.total);
  expect(f.by!.all).toBe(f.total);
});
it('says how far in a word', () => {
  expect([1, 15, 16, 60, 61, 200, 201, 800].map(farWord)).toEqual(['Very near', 'Very near', 'Near', 'Near', 'Far away', 'Far away', 'Very far away', 'Very far away']);
});
it('finds a place by a name that nothing on the map says, first, with the name of its room under it', () => {
  const gate = map.names.indexOf("Inside Durin's Gate");
  const places = new Map([[gate, 'Moria']]);
  const f = findRooms(map, { text: 'moria' }, here, none, places);
  expect(f.hits[0]).toMatchObject({ room: gate, name: 'Moria', why: { k: 'mark', text: "Inside Durin's Gate" } });
  expect(findRooms(map, { text: 'sage' }, here, none, places)).toEqual(find('sage'));
  expect(find('moria').hits[0]!.name).not.toBe('Moria');
  // From its first letters on; not by another word, nor where names are not looked at.
  expect(findRooms(map, { text: 'mor' }, here, none, places).hits[0]).toMatchObject({ room: gate, name: 'Moria' });
  expect(findRooms(map, { text: 'durin' }, here, none, places).hits.find((h) => h.room === gate)!.name).toBe("Inside Durin's Gate");
  expect(findRooms(map, { text: 'moria', scope: 'text' }, here, none, places).hits.every((h) => h.name !== 'Moria')).toBe(true);
});

// ---- exits with several targets
const outs = (r: number, d: number): number[] => Array.from(map.outTo.slice(map.outStart[r * DIR_COUNT + d]!, map.outStart[r * DIR_COUNT + d + 1]!));
const road = map.names.findIndex((n, r) => n === 'Old East Road' && map.areas[r] === 'the Old East Road');
const vale = map.names.indexOf('Top of a Treacherous Path');
it('finds a way from the Great East Road into Rivendell, over an exit that may lead elsewhere, and says so', () => {
  expect(shortestPaths(map, road).cost[vale]).toBe(Infinity);
  const way = wayTo(map, road, vale)!;
  expect([way.rooms[0], way.rooms.at(-1), way.unsure, way.deadly]).toEqual([road, vale, true, false]);
  // Every step is an exit to that room, and one alone is unsure.
  way.steps.forEach((s, i) => expect(outs(way.rooms[i]!, s.dir)).toContain(way.rooms[i + 1]));
  expect(way.steps.filter((s) => s.unsure).length).toBe(1);
  const at = way.steps.findIndex((s) => s.unsure);
  expect(outs(way.rooms[at]!, way.steps[at]!.dir).length).toBeGreaterThan(1);
  expect(stepWords(way.steps.slice(at))).toMatchObject({ on: 'may lead elsewhere' });
  const hit = findRooms(map, { text: 'treacherous path' }, road, none).hits.find((h) => h.room === vale)!;
  expect(hit).toMatchObject({ steps: way.steps.length, unsure: true });
  // Come out at the other target: a new way from there, to the same room.
  const other = outs(way.rooms[at]!, way.steps[at]!.dir).find((r) => r !== way.rooms[at + 1])!;
  const anew = wayFrom(map, way, other)!;
  expect([anew.rooms[0], anew.to]).toEqual([other, vale]);
  // Once past it all is certain.
  expect(wayFrom(map, way, way.rooms[at + 1]!)!.unsure).toBe(false);
});
it('takes a certain way wherever there is one, the same as before', () => {
  for (const from of [here, road]) {
    const [sure, all] = [shortestPaths(map, from), shortestPaths(map, from, true)];
    let more = 0;
    for (let r = 0; r < map.roomCount; r++) {
      if (sure.cost[r]! < 1000) expect(Math.abs(all.cost[r]! - sure.cost[r]!)).toBeLessThan(1e-6);
      else if (sure.cost[r] === Infinity && all.cost[r] !== Infinity) more++;
    }
    expect(more).toBeGreaterThan(300);
  }
  expect(find('weapon shop').hits[0]).not.toHaveProperty('unsure');
});
it('an unsure step is said by itself, not among others the same way', () => {
  expect(stepWords([{ dir: 0 }, { dir: 0, unsure: true }, { dir: 0 }])).toEqual({ main: 'North', on: '', then: 'then north' });
  expect(stepWords([{ dir: 0, unsure: true }, { dir: 0 }])).toEqual({ main: 'North', on: 'may lead elsewhere', then: 'then north' });
});
it('is made ready a little at a time, and finds the same whether all of that is done or not', async () => {
  const words = ['bree', 'smith', 'trapdoor', 'sage', 'grey havens'];
  const all = (m: MapData) => words.map((text) => findRooms(m, { text }, here, none));
  // (A map of its own each: what is made is kept by map.)
  const [slow, hurried, left] = [{ ...map }, { ...map }, { ...map }];
  let asked = 0;
  readySearch(slow, () => (asked++, here));
  await expect.poll(() => { const n = asked; return new Promise((r) => setTimeout(() => r(asked === n && n > 1), 30)); }).toBe(true);
  readySearch(hurried, () => here);
  expect(all(hurried)).toEqual(all(slow));
  expect(all(slow)).toEqual(words.map((w) => find(w)));
  // Another map has come: nothing more is made of the last one.
  asked = 0;
  readySearch(left, () => (asked++ ? undefined : here));
  await new Promise((r) => setTimeout(r, 60));
  expect(asked).toBe(2);
});
