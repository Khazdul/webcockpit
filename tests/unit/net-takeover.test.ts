// Another device takes the character over (ADR 0141, addendum 2026-12-27):
// MUME's line and the end after it, and what is not one.
import { describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import type { BusEvents } from '../../src/core/types';
import { REASON_BACKGROUND_LOST, REASON_TAKEN_OVER, REASON_USER_DISCONNECT, Session, isLinkLoss } from '../../src/net/session';
import { OPT_GMCP, WILL } from '../../src/net/telnet';
import { GOES_ON_US, isTakeoverLine } from '../../src/net/takeover';
import { LineAssembler } from '../../src/text/assembler';
import { FakeSocket, IAC, sb, utf8 } from './net-helpers';

const LINE = '\r\nPlayer called by another user.\r\n';
const LOST = 'closed by server (code 1006)';

function playing(replay = false) {
  const bus = new Bus();
  const ends: BusEvents['conn.state'][] = [];
  bus.on('conn.state', (s) => s.state === 'disconnected' && ends.push(s));
  let us = 1_000_000;
  let sock!: FakeSocket;
  const session = new Session({ bus, sink: new LineAssembler(bus), clockUs: () => us, socketFactory: () => (sock = new FakeSocket()) });
  const connect = (): void => {
    if (replay) session.connect((sock = Object.assign(new FakeSocket(), { replay: true as const })));
    else session.connect();
    sock.open();
    sock.data([IAC, WILL, OPT_GMCP]);
    sock.data(sb(OPT_GMCP, utf8('Char.Name {"name":"Rasta"}')));
  };
  connect();
  return { bus, session, sock: () => sock, say: (t: string) => sock.data(utf8(t)), wait: (add: number) => void (us += add), connect, end: () => ends.at(-1)?.reason };
}

describe('the line', () => {
  it('is MUME\'s words alone, whatever signs and case', () => {
    for (const t of ['Player called by another user', 'Player called by another user.', '*** Player called by another user! ***', '  PLAYER CALLED BY ANOTHER USER']) expect(isTakeoverLine(t), t).toBe(true);
  });
  it('is not somebody saying them', () => {
    for (const t of [
      "Borin tells you 'Player called by another user.'",
      "Borin says 'Player called by another user'",
      "You say 'Player called by another user.'",
      'Borin Player called by another user.',
      'Player called by another user: what is that?',
      'Player called by another username',
      '',
    ]) expect(isTakeoverLine(t), t).toBe(false);
  });
});

describe('the end of the connection', () => {
  it.each([LOST, 'closed by server (code 1000)', 'closed by server (code 1011: gone)'])('after the line it is a takeover: %s', (reason) => {
    const t = playing();
    t.say(LINE);
    expect(t.session.state).toBe('playing');
    t.sock().drop(reason);
    expect(t.end()).toBe(REASON_TAKEN_OVER);
    expect(isLinkLoss(t.end()!)).toBe(false);
    expect(t.session.takenOver).toBe(true);
    t.connect();
    expect(t.session.takenOver).toBe(false);
    t.sock().drop(LOST);
    expect(t.end()).toBe(LOST);
  });
  it('coloured, cut in two frames, without a line end, or with Core.Goodbye after it: also', () => {
    const a = playing();
    a.say('\x1b[1;31mPlayer called');
    a.say(' by another user\x1b[0m');
    a.sock().drop(LOST);
    expect(a.end()).toBe(REASON_TAKEN_OVER);
    const b = playing();
    b.say(LINE);
    b.sock().data(sb(OPT_GMCP, utf8('Core.Goodbye "Bye."')));
    expect(b.end()).toBe(REASON_TAKEN_OVER);
  });
  it('found by the resume check, however long the phone slept in between: also', () => {
    const t = playing();
    t.say(LINE);
    t.wait(3_600_000_000);
    t.session.disconnect(REASON_BACKGROUND_LOST);
    expect(t.end()).toBe(REASON_TAKEN_OVER);
  });
  it('a lost link without the line is a lost link, also after somebody said the words', () => {
    const t = playing();
    t.say("Borin tells you 'Player called by another user.'\r\n");
    t.bus.emit('text.display', { line: { text: 'Player called by another user.', runs: [], tags: [], prompt: false, raw: '', ts: 0 }, source: { text: '', runs: [], tags: [], prompt: false, raw: '', ts: 0 }, local: true });
    t.sock().drop(LOST);
    expect(t.end()).toBe(LOST);
    expect(isLinkLoss(t.end()!)).toBe(true);
  });
  it('the words alone on a line, and the game goes on: forgotten', () => {
    const t = playing();
    t.say(LINE);
    t.wait(GOES_ON_US + 1);
    t.say('It starts to rain.\r\n');
    t.sock().drop(LOST);
    expect(t.end()).toBe(LOST);
  });
  it('the player\'s own Disconnect is theirs, and a replay\'s end is a replay\'s', () => {
    const t = playing();
    t.say(LINE);
    t.session.disconnect();
    expect(t.end()).toBe(REASON_USER_DISCONNECT);
    const r = playing(true);
    r.say(LINE);
    r.sock().drop('replay finished');
    expect(r.end()).toBe('replay finished');
  });
});
