// A stand-in for MUME that walks the real map (public/map/arda.mm2), for
// trying what changes with the place: node tools/lab-mume.ts [port] [seconds]
// (seconds 0: until stopped). Any name and password: the character is called so. Then:
//   n s e w u d      a step, as the map has it (closed and hidden doors too)
//   goto <text>      the first room of that name (goto #<index>: that room; goto terrain cavern [n])
//   walk <moves>     several, one each PACE ms (default 250; UNEVEN=0.3: up to so much sooner or later, as over the net): walk 20 wanders so far, walk nnee goes so
//   sky <w> <f>      Char.Vitals weather (' ~ " * or -) and fog (- = or .): `sky "`, `sky * =`, `sky none` (indoors)
//   time [hour[:minute]]  the date and the hour, from which the client knows its clock; at the start it is `HOUR` (default 11:48; `none`: no date is told) of the 12th of Wedmath, when it is day from 5 to 22. An hour is a minute.
//   sun <what>       Event.Sun rise|light|set|dark;  moon rise|set;  darkness start|grow|shrink|end
//   vitals <json>    Char.Vitals as given;  gmcp <Package> <json>: anything;  say <text>: a line of text
//   known            Room.Known as mume.org/help/gmcp_room.known has it: the list when the client asks, `known <n>` adds rooms it sees
//   crowd [few|many]   who is in the room (Room.Chars); arrive, leave: one more, one less
// DEMO=1: for pictures. The bundled map, whose rooms have made-up texts where the demo walks, and the info poll is answered.
//   flood [n]       n blows of a fight, 200 a second
//   tell, group, hurt, fight, stun, stand        a few things ready made
// For a measuring, where nobody types: IN=Gittan: that character is logged in at once; DO='sky "' (several with ; between): said so after
// four seconds, when the client has asked what it asks at a login (a line ends a walk); SAID=1: so is each line of its own stdin (maps.mjs); SEED=1: a `walk` that wanders goes the same way each time.
import net from 'node:net';
import { createInterface } from 'node:readline';
import { existsSync, readFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ANSWER_FIELDS, ANSWER_VITALS, answerPulse, pollNonce, wire } from '../../tests/fixtures/info-poll-answer.ts';
import { plain } from '../../scripts/lib/plain-words.ts';
import { ROOM_TEXTS } from '../../tests/fixtures/room-texts.ts';

const root = path.resolve(import.meta.dirname, '../..');
const t = mkdtempSync(path.join(tmpdir(), 'lab-mume-'));
buildSync({ entryPoints: [path.join(root, 'src/map/mm2.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: `${t}/mm2.cjs`, logLevel: 'error' });
const { readMm2 } = createRequire(import.meta.url)(`${t}/mm2.cjs`);
rmSync(t, { recursive: true });
const map = await readMm2(new Uint8Array(readFileSync([...(process.env.DEMO ? [] : ['maps/arda-full.mm2']), 'public/map/arda.mm2'].map((f) => path.join(root, f)).find(existsSync)!)));
/** The bundled map has no descriptions: some rooms of Bree have one made up for the demo (DEMO=1: always these). */
const textOf = (r: number): string => map.descs[r] || (ROOM_TEXTS[r]?.[0] === map.names[r] ? ROOM_TEXTS[r]![1] : '');
/** (The pictures' places have names of their own.) */
const shown = (t: string): string => (process.env.DEMO ? plain(t) : t);
const TERRAIN = ['undefined', 'indoors', 'city', 'field', 'forest', 'hills', 'mountains', 'shallow', 'water', 'rapids', 'underwater', 'road', 'brush', 'tunnel', 'cavern'];
const DAYS = ['Sterday', 'Sunday', 'Monday', 'Trewsday', 'Hevensday', 'Mersday', 'Highday'];
const hourOf = (x: string): number => ((h, m = 0) => h + m / 60)(...(x.split(':').map(Number) as [number, number?]));
const DIRS = 'nsewud';
const NAMES = ['north', 'south', 'east', 'west', 'up', 'down'];
const [port = 4713, secs = 0] = process.argv.slice(2).map(Number);
const pace = Number(process.env.PACE ?? 250);
const uneven = Number(process.env.UNEVEN ?? 0);
let paces = 0;
let seed = Number(process.env.SEED ?? 0);
const random = (): number => (process.env.SEED === undefined ? Math.random() : (seed = (seed * 16807 + 11) % 2147483647) / 2147483647);
const to = (r: number, d: number): number | undefined => map.outTo.subarray(map.outStart[r * 7 + d], map.outStart[r * 7 + d + 1])[0];
const first = (f: (r: number) => boolean, n = 0): number => {
  for (let r = 0; r < map.roomCount; r++) if (f(r) && n-- <= 0) return r;
  return -1;
};
const START = first((r) => map.names[r] === (process.env.ROOM ?? 'Sign of the Prancing Pony Inn'));

/** As if the player had typed it: the last who came. */
let said: (l: string) => void = () => {};
if (process.env.SAID) createInterface({ input: process.stdin }).on('line', (l) => said(l));

net.createServer((s) => {
  const GA = Buffer.from([255, 249]);
  s.setNoDelay(true);
  s.on('error', () => {});
  let at = Math.max(0, START);
  let step = 0;
  let name = 'Gittan';
  let buf = Buffer.alloc(0);
  let walking: ReturnType<typeof setTimeout> | undefined;
  const say = (text: string): void => void s.write(Buffer.concat([Buffer.from(`${text}\r\n\r\n<prompt>o HP:Fine&gt;</prompt>`), GA]));
  const gmcp = (pkg: string, data: unknown): void => void s.write(Buffer.concat([Buffer.from([255, 250, 201]), Buffer.from(`${pkg} ${JSON.stringify(data)}`), Buffer.from([255, 240])]));
  let here: { id: number }[] = [];
  let crowded = false;
  const mates = new Map<string, { id: number; at: number; way?: number; walks?: ReturnType<typeof setInterval> }>();
  const member = (n: string, m: { id: number; at: number }): object => ({ id: m.id, name: n, type: 'ally', label: 0, 'hp-string': 'hurt', 'mp-string': 'rested', 'mana-string': 'full', position: 'standing', ride: false, room: map.names[m.at], mapid: map.serverId[m.at] });
  const nearest = (x: number, y: number, z: number): number => {
    let [best, far] = [at, Infinity];
    for (let r = 0; r < map.roomCount; r++) {
      const d = Math.hypot(map.x[r]! - x, map.y[r]! - y) + 1000 * Math.abs(map.z[r]! - z);
      if (d < far && map.serverId[r]) [best, far] = [r, d];
    }
    return best;
  };
  let nextId = 900;
  const one = (name: string, type: string, more: object = {}): { id: number } => ({ id: nextId++, name, type, desc: '', flags: [], labels: [], position: 'standing', weapon: null, fighting: null, riding: null, driving: null, ...more });
  const room = (moved?: string): void => {
    if (moved) gmcp('Event.Moved', { dir: moved });
    const exits: Record<string, unknown> = {};
    const seen: string[] = [];
    for (let d = 0; d < 6; d++) {
      const flags = map.exitFlags[at * 7 + d]!;
      const door = map.doorFlags[at * 7 + d]!;
      if (!(flags & 1) || (flags & 2 && door & 1)) continue;
      const q = to(at, d);
      exits[DIRS[d]!] = { ...(q !== undefined && map.serverId[q] ? { id: map.serverId[q] } : {}), flags: [...(flags & 2 ? ['door'] : []), ...(flags & 4 ? ['road'] : [])] };
      seen.push(flags & 2 ? `(${NAMES[d]})` : NAMES[d]!);
    }
    here = [];
    if (moved !== undefined || crowded) gmcp('Room.Chars.Set', here);
    crowded = false;
    const terrain = TERRAIN[map.terrain[at]!]!;
    gmcp('Room.Info', { ...(map.serverId[at] ? { id: map.serverId[at] } : {}), area: map.areas[at] || 'Arda', name: shown(map.names[at]!), desc: shown(textOf(at)), environment: terrain, exits });
    const esc = (x: string): string => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    say(`<room><name>\x1b[32m${esc(shown(map.names[at]!))}\x1b[0m</name>\r\n<description>${esc(shown(textOf(at))).trimEnd().replace(/\n/g, '\r\n')}\r\n</description><exits>Exits: ${seen.join(', ') || 'none'}.\r\n</exits></room>`.replace(/\r\n<\/exits>/, '</exits>'));
  };
  const go = (d: number): boolean => {
    const q = map.exitFlags[at * 7 + d]! & 1 ? to(at, d) : undefined;
    if (q === undefined) return say('Alas, you cannot go that way...'), false;
    at = q;
    room(NAMES[d]);
    return true;
  };
  /** The game's clock: an hour of it is a minute. The date is told at the start, so that the sun goes on. */
  let zero = Date.now() - hourOf(process.env.HOUR === 'none' ? '0' : process.env.HOUR ?? '11:48') * 60_000;
  const time = (): void => {
    const minutes = Math.floor((Date.now() - zero) / 1000), day = 12 + Math.floor(minutes / 1440), h = Math.floor(minutes / 60) % 24;
    const twelve = `${h % 12 || 12}`, half = h < 12 ? 'am' : 'pm';
    say(`${twelve} ${half} on ${DAYS[(day - 1) % 7]}, the ${day}th of Wedmath, year 2973 of the Third Age.\r\nThe current time is ${twelve}:${String(minutes % 60).padStart(2, '0')}${half}.`);
  };
  const world = (): void => {
    gmcp('Char.Name', { name, fullname: 'A Mock' });
    gmcp('Char.StatusVars', { level: 27, race: 'Dwarf' });
    gmcp('Char.Vitals', { hp: 240, maxhp: 270, mana: 64, maxmana: 90, mp: 101, maxmp: 130, xp: 9500000, tp: 40000, position: 'standing', weather: ' ', fog: null, light: '*' });
    gmcp('Comm.Channel.List', [{ name: 'tales', caption: 'Tales' }, { name: 'tells', caption: 'Tells' }, { name: 'says', caption: 'Says' }]);
  };
  s.write(Buffer.from([255, 251, 201]));
  if (!process.env.IN) s.write(Buffer.concat([Buffer.from('A stand-in for MUME, on the real map.\r\n\r\nBy what name do you wish to be known? '), GA]));
  const line = (l: string): void => {
    process.stdout.write(`< ${JSON.stringify(l)}\n`);
    if (step === 0) {
      if (l.trim()) name = l.trim()[0]!.toUpperCase() + l.trim().slice(1).toLowerCase();
      return step++, void s.write(Buffer.concat([Buffer.from([255, 251, 1]), Buffer.from('Account pass phrase: '), GA]));
    }
    if (step === 1) {
      step++;
      s.write(Buffer.from([255, 252, 1]));
      s.write('\r\nReconnecting.\r\n');
      world();
      room();
      return process.env.HOUR === 'none' ? undefined : time();
    }
    // For pictures: the hidden info poll is answered, and the widths are taken without a word.
    const nonce = process.env.DEMO && pollNonce(l);
    if (nonce) return void s.write(Buffer.from(wire(answerPulse(nonce, { cols: 97, affects: ['armour'], fields: ANSWER_FIELDS, vitals: ANSWER_VITALS }))));
    if (process.env.DEMO && l.startsWith('change width')) return;
    const [word = '', ...more] = l.trim().split(/\s+/);
    const rest = l.trim().slice(word.length).trim();
    clearTimeout(walking);
    if (word === '') return say('');
    if (word.length === 1 && DIRS.includes(word)) return void go(DIRS.indexOf(word));
    switch (word) {
      case 'l':
      case 'look':
        return room();
      case 'goto': {
        const r = rest.startsWith('#') ? Number(rest.slice(1)) : more[0] === 'terrain' ? first((q) => TERRAIN[map.terrain[q]!] === more[1], Number(more[2] ?? 0)) : first((q) => map.names[q]!.toLowerCase().includes(rest.toLowerCase()));
        if (!(r >= 0 && r < map.roomCount)) return say('There is no such room.');
        at = r;
        return room();
      }
      case 'walk': {
        let left = /^\d+$/.test(rest) ? Number(rest) : rest.length;
        const moves = /^\d+$/.test(rest) ? null : rest;
        let i = 0;
        let last = -1;
        const step = (): void => {
          if (left-- <= 0) return;
          walking = setTimeout(step, pace * (1 + uneven * (2 * Math.abs(Math.sin(++paces * 12.9898) * 43758.5453 % 1) - 1)));
          if (moves) return void go(DIRS.indexOf(moves[i++]!));
          const open = [0, 1, 2, 3, 4, 5].filter((d) => map.exitFlags[at * 7 + d]! & 1 && to(at, d) !== undefined);
          const on = open.filter((d) => d !== (last ^ 1));
          const from = on.length ? on : open;
          if (!from.length) return clearTimeout(walking);
          last = from.includes(last) && random() < 0.7 ? last : from[Math.floor(random() * from.length)]!;
          go(last);
        };
        walking = setTimeout(step, pace);
        return;
      }
      case 'sky':
        gmcp('Char.Vitals', { weather: more[0] === 'none' ? null : more[0] === '-' || more[0] === 'clear' || !more[0] ? ' ' : more[0], fog: more[1] === '-' || more[1] === '=' ? more[1] : null });
        return say('The sky changes.');
      case 'time':
        if (rest) zero = Date.now() - hourOf(rest) * 60_000;
        return time();
      case 'sun':
        return gmcp('Event.Sun', { what: more[0] }), say('The sun does so.');
      case 'moon':
        return gmcp('Event.Moon', { what: more[0] }), say('The moon does so.');
      case 'darkness':
        return gmcp('Event.Darkness', { what: more[0] }), say('The darkness does so.');
      case 'vitals':
      case 'gmcp':
        try {
          if (word === 'vitals') gmcp('Char.Vitals', JSON.parse(rest));
          else gmcp(more[0]!, JSON.parse(rest.slice(more[0]!.length)));
          return say('Ok.');
        } catch (e) {
          return say(String(e));
        }
      case 'say':
        return say(rest);
      case 'flood': {
        let left = Number(more[0] ?? 400);
        const pour = setInterval(() => {
          for (let i = 0; i < 4 && left > 0; i++, left--) say(`${left} A cave troll swings a huge club at Borin, who parries it with a dwarven axe and steps aside.\r\n\x1b[33mAn orc soldier\x1b[0m hits you \x1b[31mhard\x1b[0m.`);
          if (left <= 0) clearInterval(pour);
        }, 20);
        return;
      }
      case 'known':
        for (let r = at; r < map.roomCount && r < at + Number(more[0] ?? 5) * 6; r++) if (map.serverId[r]) gmcp('Room.Known.Add', map.serverId[r]);
        return say('You know more of the world.');
      case 'tell':
        gmcp('Comm.Channel.Text', { channel: 'tells', talker: 'Borin', 'talker-type': 'ally', text: "Borin tells you 'on my way'" });
        return say("Borin tells you 'on my way'");
      case 'group':
        gmcp('Group.Set', [
          { id: 1, name, type: 'you', hp: 240, maxhp: 270, mana: 64, maxmana: 90, mp: 101, maxmp: 130, position: 'standing', room: map.names[at], mapid: map.serverId[at] },
          { id: 2, name: 'Borin', type: 'ally', 'hp-string': 'hurt', position: 'standing', room: map.names[at], mapid: map.serverId[at] },
          { id: 3, name: 'a pony', type: 'npc', label: 'MIN', hp: 90, maxhp: 100, mp: 200, maxmp: 200, position: 'standing', room: map.names[at], mapid: map.serverId[at] },
        ]);
        return say('Your group stands here.');
      // The group elsewhere: `mates Borin 40 3 Bofur 41 3 Elanor -30 0` (rooms east and north of you), `mate Borin walk 12 400`,
      // `mate Borin goto #n | bree`, `mate Borin nowhere` (a room the map does not have), `mate Borin gone`.
      case 'mates': {
        mates.clear();
        for (let i = 0; i + 2 < more.length; i += 3) mates.set(more[i]!, { id: 2 + i / 3, at: nearest(map.x[at]! + Number(more[i + 1]), map.y[at]! + Number(more[i + 2]), more[i]!.endsWith('_') ? -1 : 0) });
        gmcp('Group.Set', [
          { id: 1, name, type: 'you', hp: 240, maxhp: 270, mana: 64, maxmana: 90, mp: 101, maxmp: 130, position: 'standing', room: map.names[at], mapid: map.serverId[at] },
          ...[...mates].map(([n, m]) => member(n, m)),
          { id: 99, name: 'a pony', type: 'npc', label: 'MIN', hp: 90, maxhp: 100, mp: 200, maxmp: 200, position: 'standing', room: map.names[at], mapid: map.serverId[at] },
        ]);
        return say('Your group is spread over the land.');
      }
      case 'mate': {
        const m = mates.get(more[0]!);
        if (!m) return say('Who?');
        const tell = (): void => gmcp('Group.Update', { id: m.id, room: map.names[m.at], mapid: map.serverId[m.at] });
        clearInterval(m.walks);
        if (more[1] === 'gone') return mates.delete(more[0]!), gmcp('Group.Remove', m.id), say(`${more[0]} leaves the group.`);
        // (As MUME does: one who leaves, dies or logs out is a bare `Group.Remove`; back again they have another id.)
        if (more[1] === 'back') return (m.id = nextId++), gmcp('Group.Add', member(more[0]!, m)), say(`${more[0]} is with you again.`);
        if (more[1] === 'away') return gmcp('Group.Remove', m.id), say('');
        if (more[1] === 'renamed') {
          mates.delete(more[0]!);
          mates.set(more[2]!, m);
          return gmcp('Group.Update', { id: m.id, name: more[2] }), say('');
        }
        if (more[1] === 'nowhere') return gmcp('Group.Update', { id: m.id, room: 'A Strange Place', mapid: 99999999 }), say('');
        if (more[1] === 'goto') {
          const to = more.slice(2).join(' ').toLowerCase();
          m.at = to.startsWith('#') ? Number(to.slice(1)) : first((q) => map.names[q]!.toLowerCase().includes(to));
          return tell(), say('');
        }
        let left = Number(more[2] ?? 10);
        let last = -1;
        m.walks = setInterval(() => {
          const ways = [0, 1, 2, 3].map((d) => ({ d, q: map.exitFlags[m.at * 7 + d]! & 1 ? to(m.at, d) : undefined })).filter((w) => w.q !== undefined && map.serverId[w.q!] && w.q !== last);
          const w = ways.find((q) => q.d === m.way) ?? ways[Math.floor(random() * ways.length)];
          if (!w || left-- <= 0) return clearInterval(m.walks);
          [last, m.at, m.way] = [m.at, w.q!, w.d];
          tell();
        }, Number(more[3] ?? 400));
        return say('');
      }
      case 'crowd': {
        const horse = one('a trained horse', 'npc', { labels: ['MIN'], position: 'standing' });
        const troll = one('a cave troll', 'npc', { fighting: 'you', flags: ['opponent'], position: 'fighting', weapon: 'a huge club', desc: 'A cave troll is here, sniffing the air.' });
        here = [
          one('an innkeeper', 'npc', { desc: 'The innkeeper is wiping a mug.' }),
          ...(more[0] === 'few' ? [] : [troll, one('*an Orc*', 'enemy', { fighting: 'Borin', position: 'fighting', weapon: 'a black scimitar', riding: 'a hungry warg' })]),
          horse,
          { ...one('Borin', 'ally', { position: 'standing', weapon: 'a dwarven axe' }), id: 2 },
          one('Elanor', 'ally', { position: 'resting' }),
          ...(more[0] === 'few' ? [] : [one('Halbarad', 'ally', { riding: horse.id, weapon: 'a longsword', flags: ['linkless'] }), one('Rognar', 'neutral', { flags: ['hidden'] })]),
          ...Array.from({ length: more[0] === 'few' ? 2 : 4 }, () => one('a citizen', 'npc')),
          ...(more[0] === 'many' ? ['an orc soldier', 'an orc soldier', 'an orc soldier', 'a warg', 'a warg', 'a large rat', 'a guard', 'a guard', 'a merchant', 'a beggar', 'a wolf', 'a pack mule', 'a black bear', 'a minstrel'].map((n, i) => one(n, 'npc', i < 3 ? { fighting: 'Borin', position: 'fighting' } : { position: i % 3 ? 'standing' : 'sleeping' })) : []),
        ];
        crowded = true;
        gmcp('Room.Chars.Set', here);
        return say('You are not alone.');
      }
      case 'arrive':
        here.push(one(rest || 'a grey wolf', rest.startsWith('*') ? 'enemy' : 'npc'));
        crowded = true;
        gmcp('Room.Chars.Add', here.at(-1));
        return say('Somebody has arrived.');
      case 'leave': {
        const gone = here.pop();
        if (gone) gmcp('Room.Chars.Remove', gone.id);
        return say('Somebody leaves.');
      }
      case 'hurt':
        return gmcp('Char.Vitals', { hp: 41 }), say('That really HURT!');
      case 'fight':
        return gmcp('Char.Vitals', { opponent: 'a cave troll', 'opponent-hits': 'wounded', position: 'fighting' }), say('A cave troll hits you hard.');
      case 'stun':
        return gmcp('Char.Vitals', { position: 'stunned' }), say("You're stunned.");
      case 'stand':
        return gmcp('Char.Vitals', { position: 'standing', opponent: null, hp: 240 }), say('You stand up.');
      case 'cut':
        return void s.destroy();
      case 'quit':
        return void s.end('Goodbye.\r\n');
      default:
        return say(`You did: ${l}`);
    }
  };
  said = line;
  if (process.env.IN) {
    [name, step] = [process.env.IN, 1];
    line('');
    if (process.env.DO) setTimeout(() => process.env.DO!.split(';').forEach(line), 4000);
  }
  s.on('close', () => clearTimeout(walking));
  s.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    if (buf.includes('\xff\xfa\xc9Core.Ping', 0, 'latin1')) gmcp('Core.Ping', '');
    // (Some four hundred rooms in two pieces, then null.)
    if (buf.includes('\xff\xfa\xc9Room.Known.List', 0, 'latin1')) {
      const ids = [...map.serverId].filter((v) => v > 0).slice(0, 400);
      for (const part of [ids.slice(0, 200), ids.slice(200), null]) gmcp('Room.Known.List', part);
      process.stdout.write('Room.Known.List asked for\n');
    }
    const text = buf.toString('latin1').replace(/\xff\xfa[^]*?\xff\xf0/g, '').replace(/\xff[\xfb-\xfe]./gs, '');
    const parts = text.split(/\r?\n/);
    buf = Buffer.from(parts.pop()!, 'latin1');
    parts.forEach(line);
  });
}).listen(port, '127.0.0.1', () => console.log(`127.0.0.1:${port}, ${map.roomCount} rooms`));
if (secs) setTimeout(() => process.exit(0), secs * 1000);
