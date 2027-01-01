// A stand-in for MUME that plays an evening: a walk over the bundled map with
// Room.Info, fights with Char.Vitals and Group.Update, talk, spells, the info
// poll's answers. node fake-evening.mjs <port> <hours> [speed] [log]
// `log`: a raw run log (src/capture/format.ts) whose text and pace are used,
// again from the start when it ends; only its room names are the walk's.
// Without one the text is made up. Leaves when the hours are played.
// SENT=1 prints when each piece of text was written, and what came with it
// (platforms/linux/tools/pace.sh). PLAIN=1: no GMCP. APART=ms: the text that long after its GMCP.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import net from 'node:net';
import { inflateSync } from 'node:zlib';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (err) {
      if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) return next(specifier + '.ts', context);
      throw err;
    }
  },
});
const { readMm2 } = await import('../../src/map/mm2.ts');
const { DIR_COUNT, EXIT_FLAG, exitTargets } = await import('../../src/map/model.ts');
const { answerPulse, pollNonce, wire } = await import('../../tests/fixtures/info-poll-answer.ts');

const [port, hours, speed = 1] = process.argv.slice(2, 5).map(Number);
const log = process.argv[5];
const DIRS = ['north', 'south', 'east', 'west', 'up', 'down'];
const map = await readMm2(new Uint8Array(readFileSync(['maps/arda-full.mm2', 'public/map/arda.mm2'].map((f) => new URL(`../../${f}`, import.meta.url)).find(existsSync))), async (z) => new Uint8Array(inflateSync(z)));

// The same evening every time.
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];

let here = map.serverId.indexOf(10599315); // Old East Road in Bree
let from = -1;
function step() {
  const ways = [];
  for (let d = 0; d < 6; d++) {
    const to = exitTargets(map, here, d);
    if (to.length === 1 && map.serverId[to[0]]) ways.push([d, to[0]]);
  }
  const on = ways.filter((w) => w[1] !== from);
  const [d, to] = pick(on.length ? on : ways);
  [from, here] = [here, to];
  return DIRS[d];
}
const roomInfo = () => {
  const exits = {};
  for (let d = 0; d < 6; d++) {
    if (!(map.exitFlags[here * DIR_COUNT + d] & EXIT_FLAG.EXIT)) continue;
    const to = exitTargets(map, here, d);
    exits[DIRS[d][0]] = to.length === 1 && map.serverId[to[0]] ? { id: map.serverId[to[0]] } : {};
  }
  return { id: map.serverId[here], area: map.areas[here], name: map.names[here], desc: map.descs[here], environment: 'field', exits };
};

/** Pieces of the evening: [ms after the last, lines, kind]. */
function* made() {
  const fight = ['\x1b[1;31mA huge black uruk\x1b[0m slashes you extremely hard, and you stagger back.', 'You \x1b[33mpierce\x1b[0m a huge black uruk very hard in the left arm.', '\x1b[36mGibur\x1b[0m crushes a snaga hard; it screams in pain and staggers.', 'A snaga tries to \x1b[1;35mbash\x1b[0m Gibur, but he stands firm against the blow.'];
  for (;;) {
    for (let n = 5 + rnd() * 20; n > 0; n--) yield [500 + rnd() * 1200, ['\x1b[32mROOM\x1b[0m', 'A sturdy pack horse is standing here.', 'Exits: north, south.', ''], 'room'];
    if (rnd() < 0.3) yield [1000, ['A blue transparent wall slowly appears around you.', 'You feel protected.', ''], ''];
    for (let n = 10 + rnd() * 30; n > 0; n--) yield [600 + rnd() * 900, [pick(fight), pick(fight), pick(fight), ''], 'fight'];
    yield [500, ['A huge black uruk is dead! R.I.P.', 'Your blood freezes as you hear a huge black uruk\'s death cry.', ''], 'kill'];
  }
}
function* logged() {
  const all = readFileSync(log, 'latin1').split('\n').filter((l) => /^\d{16} /.test(l) && !/^\d{16} (>|\x1b[A-Z])/.test(l));
  for (;;) {
    let last = +all[0].slice(0, 16);
    let lines = [];
    let gap = 0;
    for (const l of all) {
      const at = +l.slice(0, 16);
      if (at - last > 20_000 && lines.length) {
        const room = lines.findIndex((t, i) => /^\x1b\[32m[A-Z][^\x1b]*\x1b\[0m$/.test(t) && lines.slice(i).some((x) => x.startsWith('Exits:')));
        if (room >= 0) lines[room] = '\x1b[32mROOM\x1b[0m';
        yield [Math.min(gap, 60_000), lines, room >= 0 ? 'room' : lines.some((t) => t.includes('R.I.P.')) ? 'kill' : lines.some((t) => / you | your /i.test(t)) ? 'fight' : ''];
        lines = [];
        gap = 0;
      }
      gap += (at - last) / 1000;
      last = at;
      lines.push(l.slice(17));
    }
  }
}

const frame = (pkg, data) => Buffer.concat([Buffer.from([255, 250, 201]), Buffer.from(`${pkg} ${JSON.stringify(data)}`), Buffer.from([255, 240])]);
const PROMPT = Buffer.concat([Buffer.from('<prompt>o HP:Fine&gt;</prompt>'), Buffer.from([255, 249])]);
const mates = [{ id: 1, name: 'Gittan', type: 'you' }, { id: 2, name: 'Gibur', type: 'ally' }, { id: 3, name: 'Borin', type: 'ally' }, { id: 4, name: 'a pony', type: 'npc', label: 'MIN' }].map((m) => ({ ...m, hp: 200, maxhp: 270, mana: 60, maxmana: 90, mp: 100, maxmp: 130, position: 'standing', room: 'a room', mapid: 10599315 }));

net.createServer(async (s) => {
  s.setNoDelay(true);
  s.on('error', () => {});
  let gone = false;
  s.on('close', () => (gone = true));
  s.write(Buffer.concat([Buffer.from([255, 251, 201]), Buffer.from('By what name do you wish to be known? '), Buffer.from([255, 249])]));
  let typed = 0;
  let buf = '';
  const ready = new Promise((go) => {
    s.on('data', (d) => {
      buf = (buf + d.toString('latin1')).replace(/\xff\xfa[^]*?\xff\xf0/g, '').replace(/\xff[\xfb-\xfe][^]/g, '');
      const parts = buf.split(/\r?\n/);
      buf = parts.pop();
      for (const l of parts) {
        const poll = pollNonce(l);
        if (poll) s.write(Buffer.from(wire(answerPulse(poll, { cols: 97, affects: ['armour'] }))));
        else if (++typed === 1) go();
        else s.write(Buffer.concat([Buffer.from(`You did: ${l}\r\n\r\n`), PROMPT]));
      }
    });
  });
  await ready;
  let xp = 9_500_000;
  let vitals = { hp: 200, maxhp: 270, mana: 64, maxmana: 90, mp: 101, maxmp: 130, xp, tp: 40000, mood: 'normal', alertness: 'careful', position: 'standing', 'spell-effort': 'quick', carrying: 'heavy', wimpy: 60, ride: null, sneak: null, climb: null, swim: false, weather: ' ', fog: null };
  s.write(Buffer.concat([
    Buffer.from('\r\nReconnecting.\r\n'),
    frame('Char.Name', { name: 'Gittan', fullname: 'A Mock' }), frame('Char.StatusVars', { level: 27, race: 'Dwarf' }), frame('Char.Vitals', vitals), frame('Group.Set', mates),
    frame('Comm.Channel.List', [{ name: 'tales', caption: 'Tales' }, { name: 'tells', caption: 'Tells' }]), frame('Room.Info', roomInfo()), PROMPT,
  ]));
  let ms = 0; // of the evening
  let lines = 0;
  let steps = 0;
  const begun = performance.now();
  for (const [gap, text, kind] of log ? logged() : made()) {
    ms += gap;
    if (gone || ms > hours * 3_600_000) break;
    const wait = begun + ms / speed - performance.now();
    if (wait > 1) await new Promise((r) => setTimeout(r, wait));
    let out = [];
    if (kind === 'room') {
      out.push(frame('Event.Moved', { dir: step() }), frame('Room.Info', roomInfo()));
      steps++;
      if (rnd() < 0.5) out.push(frame('Group.Update', { id: 2, mapid: map.serverId[here], room: map.names[here] }));
    }
    if (kind === 'fight') for (const m of mates.slice(1)) if (rnd() < 0.5) out.push(frame('Group.Update', { id: m.id, hp: 40 + Math.floor(rnd() * 200), mana: Math.floor(rnd() * 90) }));
    if (kind === 'kill') xp += 2000 + Math.floor(rnd() * 4000);
    const next = { hp: kind === 'fight' ? 60 + Math.floor(rnd() * 200) : Math.min(270, vitals.hp + 3), mp: 60 + Math.floor(rnd() * 70), xp };
    vitals = { ...vitals, ...next };
    out.push(frame('Char.Vitals', next));
    if (rnd() < 0.02) out.push(frame('Comm.Channel.Text', { channel: 'tales', talker: 'Halbarad', 'talker-type': 'ally', text: `Halbarad narrates 'word ${lines} of the evening, anyone for a walk to the Trollshaws tonight?'` }));
    lines += text.length;
    if (process.env.PLAIN) out = [];
    if (process.env.APART && out.length) {
      s.write(Buffer.concat(out.splice(0)));
      await new Promise((r) => setTimeout(r, +process.env.APART));
    }
    out.push(Buffer.from(`${text.map((t) => t.replace('ROOM', map.names[here])).join('\r\n')}\r\n`, 'latin1'), PROMPT);
    if (process.env.SENT) console.log('sent', (performance.timeOrigin + performance.now()) % 86_400_000, kind || 'text');
    // A client that cannot keep up is waited for, and it shows in `behind`.
    if (!s.write(Buffer.concat(out))) await new Promise((r) => (s.once('drain', r), s.once('close', r)));
  }
  const behind = performance.now() - begun - ms / speed;
  console.log(`evening: ${(ms / 3_600_000).toFixed(2)} h in ${((performance.now() - begun) / 1000).toFixed(0)} s, ${lines} lines, ${steps} steps, ${typed} commands, behind ${behind.toFixed(0)} ms${gone ? ', THE CLIENT LEFT' : ''}`);
  setTimeout(() => process.exit(0), 3000);
}).listen(port, '127.0.0.1');
