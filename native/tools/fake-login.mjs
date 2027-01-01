// A quiet stand-in for MUME: asks for name and password (server echo on and
// off), then answers each command (`rent`: a night at an inn, and it hangs up).
// WHO=name LEVEL=n RACE=Orc node fake-login.mjs [port] [seconds]
import { ANSWER_FIELDS, ANSWER_VITALS, answerPulse, pollNonce, wire } from '../../tests/fixtures/info-poll-answer.ts';
import net from 'node:net';
const { WHO = 'Gittan', LEVEL = '27', RACE = 'Dwarf' } = process.env;
const BASE = 'Str:14 Int:15 Wis:16 Dex:8 Con:10 Wil:16 Per:8';
const fields = ANSWER_FIELDS.map((f, i) => (i === 0 ? LEVEL : f));
const [port = 4712, secs = 20] = process.argv.slice(2).map(Number);
net.createServer((s) => {
  const GA = Buffer.from([255, 249]);
  s.setNoDelay(true);
  s.on('error', () => {});
  let step = 0;
  let asked = false;
  let buf = Buffer.alloc(0);
  s.write(Buffer.from([255, 251, 201]));
  s.write('Welcome to a stand-in for MUME.\r\n\r\nBy what name do you wish to be known? ');
  s.write(GA);
  const gmcp = (pkg, data) => s.write(Buffer.concat([Buffer.from([255, 250, 201]), Buffer.from(`${pkg} ${JSON.stringify(data)}`), Buffer.from([255, 240])]));
  // A character in a fight, a group and some talk.
  const world = () => {
    gmcp('Char.Name', { name: WHO, fullname: 'A Mock' });
    gmcp('Char.StatusVars', { level: Number(LEVEL), race: RACE });
    gmcp('Char.Vitals', { hp: 87, maxhp: 270, mana: 64, maxmana: 90, mp: 101, maxmp: 130, xp: 9500000, tp: 40000, mood: 'normal', alertness: 'careful', position: 'standing', 'spell-effort': 'quick', carrying: 'heavy', wimpy: 60, ride: 'a pony', sneak: 's', climb: null, swim: false });
    gmcp('Group.Set', [
      { id: 1, name: 'Gittan', type: 'you', hp: 87, maxhp: 270, mana: 64, maxmana: 90, mp: 101, maxmp: 130, position: 'fighting', sanctuary: true, room: 'On a Hill', mapid: 5 },
      { id: 2, name: 'Torvald', type: 'ally', 'hp-string': 'hurt', 'mana-string': 'hot', 'mp-string': 'tired', position: 'standing', poison: true, room: 'On a Hill', mapid: 5 },
      { id: 3, name: 'a pony', type: 'npc', label: 'MIN', hp: 90, maxhp: 100, mp: 200, maxmp: 200, position: 'standing', room: 'By the River', mapid: 9 },
    ]);
    gmcp('Comm.Channel.List', [{ name: 'tales', caption: 'Tales' }, { name: 'tells', caption: 'Tells' }]);
    gmcp('Comm.Channel.Text', { channel: 'tales', talker: 'Ingrid', 'talker-type': 'ally', text: "Ingrid narrates 'anyone for a walk up the hills tonight, we need a healer and somebody with a key'" });
    gmcp('Comm.Channel.Text', { channel: 'tells', talker: 'Torvald', 'talker-type': 'ally', text: "Torvald tells you 'on my way'" });
  };
  // Two rooms of the map's; `w` and `e` go between them.
  const room = (id, name) => {
    gmcp('Room.Info', { id, name, exits: {} });
    s.write(`\x1b[32m${name}\x1b[0m\r\nExits: north, south, west.\r\n\r\n<prompt>o HP:Fine&gt;</prompt>`);
    s.write(GA);
  };
  const line = (l) => {
    process.stdout.write(`< ${JSON.stringify(l)}\n`);
    if (asked) {
      asked = false;
      s.write(Buffer.concat([Buffer.from([255, 252, 1]), Buffer.from('\r\nTaken.\r\n\r\n<prompt>o HP:Fine&gt;</prompt>'), GA]));
    } else if (step === 0) {
      s.write(Buffer.concat([Buffer.from([255, 251, 1]), Buffer.from('Account pass phrase: '), GA]));
    } else if (step === 1) {
      s.write(Buffer.from([255, 252, 1]));
      s.write('\r\nReconnecting.\r\n');
      for (let i = 1; i <= 120; i++) s.write(`Old line ${i} of the evening's text.\r\n`);
      world();
      s.write('\r\n');
      room(5762513, "Valley's End");
    } else if (pollNonce(l)) {
      // The hidden info poll: slowly enough that a leak would be drawn.
      const vitals = l.includes('%B') ? [...ANSWER_VITALS, BASE, BASE, '1674'] : ANSWER_VITALS;
      setTimeout(() => s.write(Buffer.from(wire(answerPulse(pollNonce(l), { cols: 97, affects: ['armour'], ...(process.env.WHO ? { fields, vitals } : {}) })))), 30);
    } else if (/'locate.*' troll/.test(l)) {
      s.write("A troll - Inside  Far away  key: 'abcdefghi'\r\n\r\n<prompt>o HP:Fine&gt;</prompt>");
      s.write(GA);
    } else if (/'locate/.test(l)) {
      s.write("A troll - Inside  Far away  key: 'abcdefghi'\r\nTorvald - On a hill  Very near  key: 'uxevjobve'\r\n\r\n<prompt>o HP:Fine&gt;</prompt>");
      s.write(GA);
    } else if (/'watch/.test(l)) {
      s.write('You feel aware of this place.\r\n\r\n<prompt>o HP:Fine&gt;</prompt>');
      s.write(GA);
      setTimeout(() => s.write('[home] A troll arrives from the north.\r\n'), 200);
    } else if (/'scry/.test(l)) {
      s.write("You let your inner eye find the area... and you see:\r\nMouth of the Valley\r\nThe valley opens here.\r\nExits: south, east, west.\r\n\r\n<prompt>o HP:Fine&gt;</prompt>");
      s.write(GA);
    } else if (l === 'fight') {
      gmcp('Char.Vitals', { opponent: 'a cave troll', 'opponent-hits': 'wounded', buffer: 'Torvald', 'buffer-hits': 'hurt', position: 'fighting' });
      s.write('You feel protected.\r\nA blue transparent wall slowly appears around you.\r\nYou start glowing.\r\n\r\n<prompt>o HP:Fine&gt;</prompt>');
      s.write(GA);
    } else if (l === 'mute') {
      s.write = () => true; // a link that died without a word
    } else if (l === 'secret') {
      // A password asked for in the game; the next line answers it.
      s.write(Buffer.concat([Buffer.from([255, 251, 1]), Buffer.from('New pass phrase: '), GA]));
      asked = true;
    } else if (l === 'links') {
      s.write('Read <link href="https://mume.org/news?a=1&amp;b=2">the news of the day</link> or <link href="file:///etc/passwd">this</link>.\r\n\r\n<prompt>o HP:Fine&gt;</prompt>');
      s.write(GA);
    } else if (l === 'note') {
      gmcp('MUME.Client.Edit', { id: 7, title: 'A letter to Torvald', text: 'Dear Torvald,\n\nthe pony is well, and eats more than the two of us put together when nobody looks after the oats.\n', 'max-size': 400 });
    } else if (l === 'e') {
      room(8466439, 'Mouth of the Valley');
    } else if (l === 'w') {
      room(5762513, "Valley's End");
    } else if (l === 'rent') {
      s.write("An elven innkeeper tells you 'It will cost you 16 silver pennies and 10 copper pennies per day.'\r\nYou have enough money for at least twelve years!\r\nAn elven innkeeper stores your stuff in the safe, and helps you into your chamber.\r\n\r\n");
      return setTimeout(() => s.end(), 100);
    } else if (l === 'quit') {
      return s.end('Goodbye.\r\n');
    } else {
      s.write(`You did: ${l}\r\n\r\n<prompt>o HP:Fine&gt;</prompt>`);
      s.write(GA);
    }
    step++;
  };
  s.on('data', (d) => {
    // Telnet commands out: IAC SB … IAC SE and IAC x y.
    buf = Buffer.concat([buf, d]);
    for (const m of buf.toString('latin1').matchAll(/\xff\xfa\xc9(MUME[^]*?)\xff\xf0/g)) {
      process.stdout.write(`< gmcp ${m[1]}\n`);
      if (m[1].startsWith('MUME.Client.Write')) gmcp('MUME.Client.Write', { id: 7, result: true });
    }
    if (buf.includes('\xff\xfa\xc9Core.Ping', 0, 'latin1')) gmcp('Core.Ping', '');
    let t = buf.toString('latin1').replace(/\xff\xfa[^]*?\xff\xf0/g, '').replace(/\xff[\xfb-\xfe]./gs, '');
    const parts = t.split(/\r?\n/);
    buf = Buffer.from(parts.pop(), 'latin1');
    parts.forEach(line);
  });
}).listen(port, '127.0.0.1');
setTimeout(() => process.exit(0), secs * 1000);
