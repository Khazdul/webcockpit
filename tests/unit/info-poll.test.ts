// When the hidden info poll is sent (stage 77 part C, ADR 0166 points 3,
// 19, 22–25): a real session, line layer and game state, a fake clock.
import { afterEach, describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import {
  BURST_SETTLE_MS,
  COALESCE_MS,
  DEFAULT_EVERY_MS,
  IDLE_MS,
  InfoPoll,
  type InfoPollEvents,
  MAX_FAILURES,
  MIN_GAP_MS,
  PROBE_MIN_ROWS,
  REPEAT_SETTLE_MS,
  SETTLE_MS,
  UNANSWERED_MS,
  LOGIN_ANSWER_CHARS,
  answerFits,
  isEquipmentLine,
} from '../../src/gmcp/info-poll';
import { GameState } from '../../src/gmcp/state';
import { Session } from '../../src/net/session';
import { FakeScheduler } from '../../src/script/engine/timers';
import { LineAssembler } from '../../src/text/assembler';
import { ANSWER_FIELDS, FIGHT_VITALS, GA, XML_PROMPT, answerPulse, answerText, pollNonce, probeNonce, probeText, wire } from '../fixtures/info-poll-answer';
import { FakeSocket, sb, utf8 } from './net-helpers';

const PROMPT = XML_PROMPT + GA;
/** A prompt in a fight: the opponent's condition in it (stage 77 H11). */
const FIGHT_PROMPT = '<prompt>o HP:Hurt a grizzled orc:Wounded&gt;</prompt>' + GA;
/** A fight round of someone else's: MUME's blank lines round it and its prompt. */
const ROUND = `\r\nKvällulv stabs a grizzled orc's left arm extremely hard.\r\n\r\n${FIGHT_PROMPT}`;
/** The repeat most tests run with (part C's fixed 5 min); the F1 tests set their own. */
const EVERY_MS = 5 * 60_000;
const T0 = 1_790_000_000_000;
const gmcp = (pkg: string, data: unknown): number[] => sb(201, utf8(`${pkg} ${JSON.stringify(data)}`));

const cleanup: Array<() => void> = [];
afterEach(() => {
  for (const c of cleanup.splice(0)) c();
});

function setup(
  o: { enabled?: boolean; sex?: boolean; storage?: Storage | null; rows?: number | null; every?: number | null; events?: Partial<InfoPollEvents>; cast?: () => number | null } = {},
) {
  const sched = new FakeScheduler();
  const now = (): number => T0 + sched.now();
  const bus = new Bus();
  const game = new GameState({ now, storage: o.storage ?? null, timers: { scheduler: sched } });
  let enabled = o.enabled ?? true;
  let n = 0;
  let sock = new FakeSocket();
  // The window MUME is told (a desktop's by default): the probe needs PROBE_MIN_ROWS.
  let size: { cols: number; rows: number } | null = o.rows === null ? null : { cols: 110, rows: o.rows ?? 49 };
  const poll: InfoPoll = new InfoPoll({
    bus,
    now,
    scheduler: sched,
    send: (text) => session.sendHidden(text),
    live: () => !session.isReplay && session.state === 'playing',
    passwordMode: () => session.passwordMode,
    enabled: () => enabled,
    waiting: () => game.group.selfFlags.waiting,
    dataAt: () => game.info.at,
    complete: () => game.info.complete,
    ...(o.every === null ? {} : { everyMs: () => o.every ?? EVERY_MS }),
    events: () => ({ mood: true, position: true, equipment: true, affects: true, herblore: true, ...o.events }),
    castPendingUntil: o.cast ?? (() => game.timers.castPendingUntil()),
    apply: (a, mark) => game.applyPoll(a, mark),
    mark: () => game.char.vitalsMark(),
    affectCount: () => game.timers.affectCount(),
    ...(o.sex ? { needSex: () => game.sexNeeded(), applySex: (x: 'male' | 'female') => game.applySex(x), sexFailed: () => game.sexProbeFailed() } : {}),
    windowSize: () => size,
    nonce: () => `poll${String(n++).padStart(2, '0')}`,
  });
  game.attach(bus);
  const shown: string[] = [];
  bus.on('text.line', (l) => shown.push(l.text));
  const assembler = new LineAssembler({
    emit: (type, payload) => {
      if (type === 'text.line') poll.line(payload as never);
      else if (type === 'text.partial') poll.partial(payload as never);
      else bus.emit(type, payload);
    },
  });
  const session: Session = new Session({
    bus,
    sink: assembler,
    socketFactory: () => sock,
    timers: { setTimeout: () => 0, clearTimeout: () => {}, now: () => 0 },
    onFrameEnd: () => poll.frameEnd(),
  });
  const cmds: string[] = [];
  bus.on('cmd.sent', (c) => cmds.push(c.text));
  cleanup.push(() => {
    poll.dispose();
    session.dispose();
    game.dispose();
  });

  const frame = (...parts: (string | number[])[]): void => sock.data(parts.flatMap((p) => (typeof p === 'string' ? wire(p) : p)));
  // The sent polls, decoded again only when something new was sent: the
  // F1b replay asks every 10 ms of its 100 s, and decoding all the sent
  // bytes each time made it take seconds (a timeout under load).
  let pollsOf: { sock: FakeSocket; writes: number; polls: string[] } | null = null;
  const polls = (): string[] => {
    if (pollsOf?.sock !== sock || pollsOf.writes !== sock.sent.length) {
      const all = new TextDecoder('latin1')
        .decode(Uint8Array.from(sock.sentBytes()))
        .split('\r\n')
        .filter((l) => pollNonce(l) !== null);
      pollsOf = { sock, writes: sock.sent.length, polls: all };
    }
    return [...pollsOf.polls];
  };
  const nonce = (): string => pollNonce(polls().at(-1)!)!;
  /** The sent sex probes' nonces. */
  const probes = (): string[] =>
    new TextDecoder('latin1')
      .decode(Uint8Array.from(sock.sentBytes()))
      .split('\r\n')
      .map((l) => probeNonce(l))
      .filter((n): n is string => n !== null);
  /** The sent bytes as written, one string per write. */
  const writes = (): string[] => sock.sent.map((w) => new TextDecoder('latin1').decode(w));
  const connect = (): void => {
    sock = new FakeSocket();
    session.connect();
    sock.open();
    frame([255, 251, 201]);
  };
  /** Into the game, the gate open once the width commands have settled. */
  const login = (): void => {
    connect();
    frame(gmcp('Char.Name', { name: 'Rasta' }));
    frame(gmcp('Char.Vitals', { hp: 100, maxhp: 200 }), PROMPT);
  };
  /** The login poll sent and answered. */
  const ready = (): void => {
    login();
    sched.advance(SETTLE_MS);
    frame(answerPulse(nonce()));
  };
  const answer = (): void => frame(answerPulse(nonce()));
  const wait = (ms: number): void => sched.advance(ms);
  /** Time passes with the player at the keys. */
  const active = (ms: number): void => {
    for (let left = ms; left > 0; left -= 60_000) {
      poll.activity();
      wait(Math.min(left, 60_000));
    }
  };
  const turn = (on: boolean): void => {
    enabled = on;
    poll.changed();
  };
  // The hub's one-second tick is not the poll's: count only what `pending` had without it.
  const idleTimers = sched.pending;
  const resize = (to: { cols: number; rows: number } | null): void => {
    size = to;
  };
  return { resize, bus, game, poll, session, sched, shown, cmds, frame, polls, probes, writes, nonce, connect, login, ready, answer, wait, active, turn, idleTimers, sock: () => sock };
}

describe('InfoPoll: the login poll', () => {
  it('is sent once, at the first game prompt, when the width commands have settled', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS - 1);
    expect(t.polls()).toEqual([]);
    t.wait(1);
    expect(t.polls()).toHaveLength(1);
    t.answer();
    expect(t.game.char.view().wimpy).toBe(120);
    t.active(2 * EVERY_MS);
    t.frame(PROMPT);
    expect(t.polls()).toHaveLength(1);
  });

  it('leaves no cmd.sent and no line', () => {
    const t = setup();
    t.ready();
    expect(t.cmds).toEqual(['change width all 500', 'change width table terminal']);
    expect(t.shown).toEqual(['o>']);
  });

  it('waits for Char.Vitals', () => {
    const t = setup();
    t.connect();
    t.frame(gmcp('Char.Name', { name: 'Rasta' }));
    t.frame(PROMPT);
    t.wait(10_000);
    expect(t.polls()).toEqual([]);
    expect(t.poll.request()).toMatch(/Char\.Vitals/);
    t.frame(gmcp('Char.Vitals', { hp: 1 }));
    expect(t.polls()).toHaveLength(1);
  });

  it("a prompt in Char.Name's own frame does not count: the width commands came after it", () => {
    const t = setup();
    t.connect();
    t.frame(gmcp('Char.Name', { name: 'Rasta' }), gmcp('Char.Vitals', { hp: 1 }), PROMPT);
    t.wait(10_000);
    expect(t.polls()).toEqual([]);
    t.frame(`Ok.\r\n\r\n${PROMPT}`);
    expect(t.polls()).toHaveLength(1);
  });

  it('is sent in a fight too (H11: point 24 no longer waits for its end)', () => {
    for (const on of [{ opponent: 'a troll' }, { position: 'fighting' }]) {
      const t = setup();
      t.login();
      t.frame(gmcp('Char.Vitals', on), FIGHT_PROMPT);
      expect(t.game.fighting()).toBe(true);
      t.wait(SETTLE_MS);
      expect(t.polls()).toHaveLength(1);
    }
  });

  it('is not repeated when it is never answered', () => {
    const t = setup();
    t.login();
    t.active(3 * EVERY_MS);
    expect(t.polls()).toHaveLength(1);
  });

  it('once more for another character, whose answer is the only one applied', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS);
    const old = t.nonce();
    t.frame(gmcp('Char.Name', { name: 'Gibur' }), gmcp('Char.Vitals', { hp: 5 }));
    t.frame(answerPulse(old));
    expect(t.game.info.answer).toBeNull();
    expect(t.shown).toEqual(['o>']);
    t.wait(MIN_GAP_MS);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    expect(t.game.info.answer?.wimpy).toBe(120);
  });

  it('once per connection', () => {
    const t = setup();
    t.ready();
    t.session.disconnect();
    t.login();
    expect(t.game.info.answer).toBeNull();
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1); // the new socket's
  });
});

describe('InfoPoll: the login poll asks %B, %b and %P (stage 84, ADR 0180)', () => {
  it('the login poll only: the later polls ask the card fields alone', () => {
    const t = setup();
    t.ready();
    expect(t.polls()[0]).toContain(' | %J | %B | %b | %P | %f]WC');
    t.wait(30_001);
    t.poll.open();
    expect(t.polls()).toHaveLength(2);
    expect(t.polls()[1]).toContain(' | %J | %f]WC');
    expect(t.polls()[1]).not.toContain('%B');
  });

  it("the login poll's answer still fits Rasta's window (225 × 63) and a small one (80 × 24), not 80 × 17", () => {
    expect(answerFits({ cols: 225, rows: 63 }, 2, LOGIN_ANSWER_CHARS)).toBe(true);
    expect(answerFits({ cols: 80, rows: 24 }, 0, LOGIN_ANSWER_CHARS)).toBe(true);
    expect(answerFits({ cols: 80, rows: 17 }, 0, LOGIN_ANSWER_CHARS)).toBe(false);
    // The measured fields (Rasta's sample with his %B and %b) stay under the estimate.
    const sample = [...ANSWER_FIELDS, '357', '375', '88', '121', '68', '112', 'Str:14 Int:15 Wis:16 Dex:8 Con:10 Wil:16 Per:8', 'Str:14 Int:15 Wis:16 Dex:8 Con:10 Wil:16 Per:8', '1652'].join(' | ');
    expect(sample.replace(/\x1b\[[0-9;]*m/g, '').length + 30).toBeLessThan(LOGIN_ANSWER_CHARS);
  });
});

describe('InfoPoll: the gate', () => {
  const closed: Array<[string, string]> = [
    ['text after the prompt', `${PROMPT}A troll arrives.\r\n`],
    ['a blank line after it', `${PROMPT}\r\n`],
    ['a partial after it', `${PROMPT}Enter your tex`],
    ['no XML prompt', `o&gt;${GA}`],
    ['the pager', `<prompt>*** Return: continue, b: back, r: redisplay, q: quit, &gt;: bottom (39%) *** </prompt>${GA}`],
    ['the pager untagged', `*** Return: continue, b: back, r: redisplay, q: quit, &gt;: bottom (39%) *** ${GA}`],
    // Seen live 2026-11-22 (`write test`): the editor reads whatever is sent.
    ['the line editor', `Write your message for the Mages' board\r\nType %e on an empty line to save and exit, %q to abandon and %h for help.\r\n==&gt;\r\n<prompt>: </prompt>${GA}`],
    ['the line editor, marked from its ==>', `Write your message for the Mages' board\r\nType %e on an empty line to save and exit, %q to abandon and %h for help.\r\n<prompt>==&gt;\r\n: </prompt>${GA}`],
    ['the line editor, cut after its ==>', `Write your message for the Mages' board\r\nType %e on an empty line to save and exit, %q to abandon and %h for help.\r\n<prompt>==&gt;\r\n`],
    ['a question', `<prompt>Are you sure? [y/n] </prompt>${GA}`],
    ['a prompt with text after it', `${XML_PROMPT}Text.\r\n`],
  ];
  for (const [name, text] of closed) {
    it(`${name}: no poll, until the next game prompt`, () => {
      const t = setup();
      t.login();
      t.frame(text);
      t.wait(60_000);
      expect(t.polls()).toEqual([]);
      expect(t.poll.gate()).not.toBeNull();
      expect(t.poll.request()).toBe(t.poll.gate());
      t.frame(`\r\n${PROMPT}`);
      expect(t.polls()).toHaveLength(1);
    });
  }

  it('a pending command: closed until a prompt after it', () => {
    const t = setup();
    t.login();
    t.session.sendCommand('write board');
    t.wait(60_000);
    expect(t.polls()).toEqual([]);
    expect(t.poll.gate()).toMatch(/command was sent after/);
    t.frame(`Write your note.\r\n] ${GA}`);
    t.wait(60_000);
    expect(t.polls()).toEqual([]);
    t.frame(`Ok.\r\n\r\n${PROMPT}`);
    expect(t.polls()).toHaveLength(1);
  });

  it('a command that is not echoed, a secret or an empty one closes it too', () => {
    for (const [text, opts] of [['x', { echo: false }], ['pw', { secret: true }], ['', {}]] as const) {
      const t = setup();
      t.login();
      t.wait(SETTLE_MS - 10);
      t.session.sendCommand(text, opts);
      t.wait(60_000);
      expect(t.polls()).toEqual([]);
    }
  });

  it('a command sent while a frame is read is later than all of that frame', () => {
    const t = setup();
    t.login();
    const off = t.bus.on('text.line', (l) => l.text === 'Trigger.' && t.session.sendCommand('write board'));
    t.frame(`Trigger.\r\n${PROMPT}`);
    off();
    t.wait(60_000);
    expect(t.polls()).toEqual([]);
    expect(t.poll.gate()).toMatch(/command was sent after/);
  });

  it('queued commands: the first one’s prompt is not enough', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS - 10);
    for (const c of ['look', 'look', 'write board']) t.session.sendCommand(c);
    t.wait(250);
    t.frame(`A road.\r\n\r\n${PROMPT}`);
    expect(t.polls()).toEqual([]);
    t.wait(250);
    t.frame(`A road.\r\n\r\n${PROMPT}`);
    t.wait(250);
    t.frame(`Write your note.\r\n] ${GA}`);
    t.wait(60_000);
    expect(t.polls()).toEqual([]);
  });

  it('password mode', () => {
    const t = setup();
    t.login();
    t.frame([255, 251, 1]);
    t.wait(60_000);
    expect(t.polls()).toEqual([]);
    expect(t.poll.request()).toBe('password mode');
  });

  it('is open after a hidden answer: what MUME printed last is a prompt', () => {
    const t = setup();
    t.ready();
    expect(t.poll.gate()).toBeNull();
  });

  it('never in the middle of a frame', () => {
    const t = setup();
    t.ready();
    t.wait(MIN_GAP_MS);
    let why: string | null = null;
    t.bus.on('text.line', () => (why = t.poll.request()));
    t.frame(PROMPT);
    expect(why).toMatch(/still arriving/);
    expect(t.polls()).toHaveLength(1);
  });
});

describe('InfoPoll: MUME reads input of its own (point 35)', () => {
  const EDITOR = `Write your message for the Mages' board\r\nType %e on an empty line to save and exit, %q to abandon and %h for help.\r\n==&gt;\r\n<prompt>: </prompt>${GA}`;

  it('the editor as seen live: from its prompt, through text that arrives, to the game prompt', () => {
    const t = setup();
    t.ready();
    expect(t.poll.readsInput()).toBe(false);
    t.frame(EDITOR);
    expect(t.poll.readsInput()).toBe(true);
    t.frame("A hobbit tells you 'hello'\r\n");
    expect(t.poll.readsInput()).toBe(true);
    t.frame(`Cancelled.\r\n\r\n${PROMPT}`);
    expect(t.poll.readsInput()).toBe(false);
  });

  for (const [name, text] of [
    ['marked from its ==>', `<prompt>==&gt;\r\n: </prompt>${GA}`],
    ['cut after its ==>', `<prompt>==&gt;\r\n`],
    ['the pager', `<prompt>*** Return: continue, b: back, r: redisplay, q: quit, &gt;: bottom (39%) *** </prompt>${GA}`],
    ['a question', `<prompt>Are you sure? [y/n] </prompt>${GA}`],
    ['a question untagged', `Are you sure? [y/n] ${GA}`],
  ] as const) {
    it(`${name}`, () => {
      const t = setup();
      t.ready();
      t.frame(text);
      expect(t.poll.readsInput()).toBe(true);
    });
  }

  it('password mode', () => {
    const t = setup();
    t.ready();
    t.frame([255, 251, 1]);
    expect(t.poll.readsInput()).toBe(true);
  });

  it('not a game prompt without XML, text after a prompt, or a command waiting', () => {
    const t = setup();
    t.ready();
    t.frame(`oO&gt;${GA}`, 'A troll arrives.\r\n');
    expect(t.poll.readsInput()).toBe(false);
    t.session.sendCommand('look');
    expect(t.poll.readsInput()).toBe(false);
  });

  it('forgotten with the connection', () => {
    const t = setup();
    t.ready();
    t.frame(EDITOR);
    t.session.disconnect();
    expect(t.poll.readsInput()).toBe(false);
  });
});

describe('InfoPoll: an open view', () => {
  it('on open when older than 30 s, not when fresh', () => {
    const t = setup();
    t.ready();
    t.wait(30_000);
    const release = t.poll.open();
    expect(t.polls()).toHaveLength(1);
    release();
    t.wait(1);
    t.poll.open();
    expect(t.polls()).toHaveLength(2);
  });

  it('then every 5 min while open', () => {
    const t = setup();
    t.ready();
    const release = t.poll.open();
    t.active(EVERY_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    t.active(EVERY_MS);
    expect(t.polls()).toHaveLength(3);
    t.answer();
    release();
    t.active(3 * EVERY_MS);
    expect(t.polls()).toHaveLength(3);
  });

  it('the repeat waits for its quiet after the last command, opening a tab for SETTLE_MS (point 34, addenda 18, 20)', () => {
    const t = setup();
    t.ready();
    const release = t.poll.open();
    t.active(EVERY_MS - 1000);
    t.session.sendCommand('look');
    t.frame(`A room.\r\n${PROMPT}`);
    t.wait(REPEAT_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    release();
    t.active(60_000);
    t.session.sendCommand('look');
    t.frame(`A room.\r\n${PROMPT}`);
    t.poll.open();
    t.wait(SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(2);
    t.wait(1);
    expect(t.polls()).toHaveLength(3);
  });

  it('the repeat counts from the newest command, also one sent after it fell due', () => {
    const t = setup();
    t.ready();
    t.poll.open();
    t.active(EVERY_MS - 1000);
    t.session.sendCommand('look');
    t.wait(8000);
    t.session.sendCommand('look');
    t.frame(`A room.\r\n${PROMPT}`);
    t.wait(REPEAT_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('two views are one poll, and a release counts once', () => {
    const t = setup();
    t.ready();
    t.wait(31_000);
    const a = t.poll.open();
    const b = t.poll.open();
    expect(t.polls()).toHaveLength(2);
    t.answer();
    a();
    a();
    t.active(EVERY_MS);
    expect(t.polls()).toHaveLength(3);
    t.answer();
    b();
    t.active(EVERY_MS);
    expect(t.polls()).toHaveLength(3);
  });

  it('open before the game: one poll at login', () => {
    const t = setup();
    t.poll.open();
    t.ready();
    t.wait(60_000);
    expect(t.polls()).toHaveLength(1);
  });

  it('never more often than MIN_GAP_MS', () => {
    const t = setup();
    t.ready();
    t.wait(MIN_GAP_MS - 1);
    expect(t.poll.request()).toMatch(/2 s/);
    t.wait(1);
    expect(t.poll.request()).toBeNull();
    expect(t.polls()).toHaveLength(2);
  });

  it('MIN_GAP_MS also after a failed one', () => {
    const t = setup();
    t.login();
    t.poll.open();
    t.wait(SETTLE_MS);
    t.frame(`WC${t.nonce()}[74\r\n${PROMPT}`);
    t.poll.open();
    t.wait(MIN_GAP_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('one outstanding; after 2 min another, and the late answer is still taken', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS);
    const first = t.nonce();
    t.poll.open();
    t.active(UNANSWERED_MS - 1);
    expect(t.polls()).toHaveLength(1);
    expect(t.poll.request()).toMatch(/waits for its answer/);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.frame(answerPulse(first));
    expect(t.game.info.answer?.wimpy).toBe(120);
    expect(t.shown).toEqual(['o>']);
    expect(t.poll.failures).toBe(0);
  });

  it('idle: none without a press in 5 min, and one after the press', () => {
    const t = setup();
    t.ready();
    t.poll.open();
    t.wait(EVERY_MS);
    // Entering the game was the last press: 5 min and the settle ago.
    expect(t.polls()).toHaveLength(1);
    t.wait(EVERY_MS);
    t.frame(PROMPT);
    expect(t.polls()).toHaveLength(1);
    expect(t.sched.pending).toBe(t.idleTimers);
    t.poll.activity();
    expect(t.polls()).toHaveLength(1); // not inside the press
    t.wait(0);
    expect(t.polls()).toHaveLength(2);
  });

  it('commands from scripts and timers are no activity', () => {
    const t = setup();
    t.ready();
    t.poll.open();
    for (let m = 0; m < 12; m++) {
      t.wait(60_000);
      t.session.sendCommand('score');
      t.frame(`Fine.\r\n\r\n${PROMPT}`);
    }
    expect(t.polls()).toHaveLength(1);
  });

  it('entering the game is activity', () => {
    const t = setup();
    t.wait(3 * IDLE_MS);
    t.login();
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
  });

  it('a press and its command: the command goes first', () => {
    const t = setup();
    t.ready();
    t.poll.open();
    t.wait(2 * EVERY_MS);
    t.poll.activity();
    t.session.sendCommand('look');
    t.wait(0);
    expect(t.polls()).toHaveLength(1);
    t.frame(`A road.\r\n\r\n${PROMPT}`);
    t.wait(REPEAT_SETTLE_MS);
    expect(t.polls()).toHaveLength(2);
  });
});

describe('InfoPoll: off and stopped', () => {
  it('off: no hidden command at all, the login poll included', () => {
    const t = setup({ enabled: false });
    t.login();
    t.poll.open();
    t.active(2 * EVERY_MS);
    expect(t.polls()).toEqual([]);
    expect(t.poll.request()).toBe('the setting is off');
    t.turn(true);
    expect(t.polls()).toHaveLength(1);
  });

  it('turned off with an answer under way: it is still hidden', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS);
    t.turn(false);
    t.answer();
    expect(t.shown).toEqual(['o>']);
  });

  it(`${MAX_FAILURES} failures stop it until the next connection`, () => {
    const t = setup();
    t.login();
    t.poll.open();
    t.wait(SETTLE_MS);
    t.frame(`WC${t.nonce()}[74\r\n${PROMPT}`);
    expect(t.poll.failures).toBe(1);
    t.active(EVERY_MS);
    expect(t.polls()).toHaveLength(2);
    t.frame(`WC${t.nonce()}[74\r\n${PROMPT}`);
    expect(t.poll.failures).toBe(2);
    t.active(3 * EVERY_MS);
    expect(t.polls()).toHaveLength(2);
    expect(t.poll.request()).toMatch(/failed/);
    expect(t.sched.pending).toBe(t.idleTimers);
    t.session.disconnect();
    t.login();
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
    expect(t.poll.failures).toBe(0);
  });

  it('never in a replay', () => {
    const t = setup();
    const replay = Object.assign(new FakeSocket(), { replay: true as const });
    t.session.connect(replay);
    replay.open();
    replay.data([255, 251, 201, ...gmcp('Char.Name', { name: 'Rasta' })]);
    replay.data([...gmcp('Char.Vitals', { hp: 1 }), ...wire(PROMPT)]);
    t.poll.open();
    t.active(2 * EVERY_MS);
    expect(t.poll.request()).toBe('not in the game');
    expect(t.session.sendHidden('info')).toBe(false);
    expect(new TextDecoder().decode(Uint8Array.from(replay.sentBytes()))).not.toContain('info WC');
  });

  it('a disconnect puts held lines back before anyone later on the bus sees it', () => {
    const t = setup();
    const order: string[] = [];
    t.login();
    t.wait(SETTLE_MS);
    t.frame(`WC${t.nonce()}[74 |\r\n`);
    t.bus.on('text.line', (l) => order.push(l.text.slice(0, 2)));
    t.bus.on('conn.state', (s) => order.push(s.state));
    t.session.disconnect();
    expect(order).toEqual(['WC', 'disconnected']);
  });

  it('no timers when nothing needs them', () => {
    const t = setup();
    expect(t.sched.pending).toBe(t.idleTimers);
    t.ready();
    expect(t.sched.pending).toBe(t.idleTimers);
    const release = t.poll.open();
    expect(t.sched.pending).toBe(t.idleTimers + 1);
    release();
    expect(t.sched.pending).toBe(t.idleTimers);
    t.poll.open();
    t.session.disconnect();
    expect(t.sched.pending).toBe(t.idleTimers);
    t.login();
    t.poll.dispose();
    expect(t.sched.pending).toBe(t.idleTimers);
  });

  it('a shared answer still counts', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS);
    t.frame(`A troll arrives.\r\n${answerText(t.nonce())}${PROMPT}`);
    expect(t.shown).toEqual(['o>', 'A troll arrives.', 'o>']);
    expect(t.game.info.answer?.wimpy).toBe(120);
  });
});

describe('Session.sendHidden', () => {
  it('writes and emits no cmd.sent; false with no system message when it cannot', () => {
    const t = setup();
    const sys: string[] = [];
    t.bus.on('sys.message', (m) => sys.push(m.text));
    expect(t.session.sendHidden('info')).toBe(false);
    t.connect();
    expect(t.session.sendHidden('info')).toBe(false);
    t.frame(gmcp('Char.Name', { name: 'Rasta' }));
    t.cmds.length = 0;
    expect(t.session.sendHidden('info x')).toBe(true);
    expect(new TextDecoder().decode(Uint8Array.from(t.sock().sentBytes()))).toContain('info x\r\n');
    t.session.disconnect();
    expect(t.session.sendHidden('info')).toBe(false);
    expect(t.cmds).toEqual([]);
    expect(sys).toEqual([]);
  });
});

describe('InfoPoll: the sex probe (stage 77 part E2)', () => {
  class MemStorage {
    readonly m = new Map<string, string>();
    getItem(k: string): string | null {
      return this.m.get(k) ?? null;
    }
    setItem(k: string, v: string): void {
      this.m.set(k, v);
    }
  }

  it('goes with the login poll, in the same write, when the sex is not known', () => {
    const t = setup({ sex: true });
    t.login();
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
    expect(t.probes()).toHaveLength(1);
    const both = t.writes().filter((w) => pollNonce(w) !== null);
    expect(both).toHaveLength(1);
    expect(probeNonce(both[0]!)).toBe(t.probes()[0]);
    expect(both[0]).toMatch(/\]WCpoll00\r\ninfo WCpoll01\{\r\ninfo\r\ninfo \}WCpoll01\r\n$/);
  });

  it('the answer in one pulse: all hidden, the sex applied and remembered', () => {
    const storage = new MemStorage();
    const t = setup({ sex: true, storage: storage as unknown as Storage });
    t.login();
    t.wait(SETTLE_MS);
    t.frame(answerText(t.nonce()) + probeText(t.probes()[0]!, { sex: 'female' }) + PROMPT);
    expect(t.shown).toEqual(['o>']);
    expect(t.game.sex).toBe('female');
    expect(t.game.info.answer?.wimpy).toBe(120);
    expect(t.poll.failures).toBe(0);
    expect(JSON.parse(storage.getItem('wc.charSex.v1')!)).toEqual({ rasta: 'female' });
  });

  it('not when the sex is remembered', () => {
    const storage = new MemStorage();
    storage.setItem('wc.charSex.v1', JSON.stringify({ rasta: 'male' }));
    const t = setup({ sex: true, storage: storage as unknown as Storage });
    t.login();
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
    expect(t.probes()).toEqual([]);
    expect(t.game.sex).toBe('male');
  });

  it('not without needSex, and never with a repeated poll', () => {
    const t = setup();
    t.login();
    t.wait(SETTLE_MS);
    expect(t.probes()).toEqual([]);
    const u = setup({ sex: true });
    u.login();
    u.poll.open();
    u.wait(SETTLE_MS);
    u.answer(); // the fields only: the probe is never answered
    u.active(EVERY_MS + REPEAT_SETTLE_MS);
    expect(u.polls()).toHaveLength(2);
    expect(u.probes()).toHaveLength(1);
  });

  it('once per connection and character, failed or not; a failure counts', () => {
    const t = setup({ sex: true });
    t.login();
    t.wait(SETTLE_MS);
    t.frame(answerText(t.nonce()) + probeText(t.probes()[0]!, { body: ['Huh?!'] }) + PROMPT);
    expect(t.poll.failures).toBe(1);
    expect(t.game.sex).toBeNull();
    expect(t.shown).toContain('Huh?!');
    // Another character on the same connection: probed once.
    t.frame(gmcp('Char.Name', { name: 'Gibur' }), gmcp('Char.Vitals', { hp: 5 }), PROMPT);
    t.wait(MIN_GAP_MS);
    expect(t.polls()).toHaveLength(2);
    expect(t.probes()).toHaveLength(2);
    // Back to the first: not again on this connection.
    t.frame(gmcp('Char.Name', { name: 'Rasta' }), gmcp('Char.Vitals', { hp: 5 }), PROMPT);
    t.wait(MIN_GAP_MS);
    expect(t.polls()).toHaveLength(3);
    expect(t.probes()).toHaveLength(2);
    // A new connection may try again.
    t.session.disconnect();
    t.login();
    t.wait(SETTLE_MS);
    expect(t.probes()).toHaveLength(1);
  });

  it("a poll only when its answer fits the window: MUME's pager would take what follows", () => {
    expect(answerFits(null)).toBe(true);
    // The fields' 8 rows at 80 columns, the affects' list (none known: 3 to spare and its 2), 4 spare.
    expect(answerFits({ cols: 80, rows: 17 })).toBe(true);
    expect(answerFits({ cols: 80, rows: 16 })).toBe(false);
    expect(answerFits({ cols: 40, rows: 24 })).toBe(true);
    // Each affect known to be on takes a row (stage 77 H9).
    expect(answerFits({ cols: 80, rows: 17 }, 1)).toBe(false);
    expect(answerFits({ cols: 80, rows: 22 }, 5)).toBe(true);
    const t = setup({ sex: true, rows: 8 });
    t.resize({ cols: 80, rows: 8 });
    t.login();
    t.wait(SETTLE_MS);
    expect(t.polls()).toEqual([]);
    expect(t.poll.request()).toBe("the answer would not fit the window: MUME's pager");
    t.resize({ cols: 80, rows: 40 });
    expect(t.poll.request()).toBeNull();
    expect(t.polls()).toHaveLength(1);
  });

  it(`only in a window of ${PROBE_MIN_ROWS} rows or more: MUME pages a plain info at the window's height`, () => {
    for (const rows of [null, 17, PROBE_MIN_ROWS - 1]) {
      const t = setup({ sex: true, rows });
      t.login();
      t.wait(SETTLE_MS);
      expect(t.polls()).toHaveLength(1);
      expect(t.probes()).toEqual([]);
    }
    const t = setup({ sex: true, rows: 12 });
    t.resize({ cols: 80, rows: PROBE_MIN_ROWS });
    t.login();
    t.wait(SETTLE_MS);
    expect(t.probes()).toHaveLength(1);
  });

  it('a failed probe is remembered for the name: never sent again, a typed info still sets the sex', () => {
    const storage = new MemStorage();
    const t = setup({ sex: true, storage: storage as unknown as Storage });
    t.login();
    t.wait(SETTLE_MS);
    // As MUME's pager would: a prompt inside the probe's answer.
    t.frame(answerText(t.nonce()) + probeText(t.probes()[0]!, { body: ['You are a female Fallohide.', '*** Return: continue ***' + GA] }));
    expect(t.game.sex).toBeNull();
    expect(JSON.parse(storage.getItem('wc.charSex.v1')!)).toEqual({ rasta: 'unknown' });
    t.session.disconnect();
    t.login();
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
    expect(t.probes()).toEqual([]);
    expect(t.game.sexNeeded()).toBe(false);
  });

  it('a probe left unanswered at a disconnect is not remembered as failed', () => {
    const storage = new MemStorage();
    const t = setup({ sex: true, storage: storage as unknown as Storage });
    t.login();
    t.wait(SETTLE_MS);
    expect(t.probes()).toHaveLength(1);
    t.session.disconnect();
    expect(storage.getItem('wc.charSex.v1')).toBeNull();
    t.login();
    t.wait(SETTLE_MS);
    expect(t.probes()).toHaveLength(1);
  });

  it("an earlier character's probe answer is hidden and not applied", () => {
    const t = setup({ sex: true });
    t.login();
    t.wait(SETTLE_MS);
    const [old] = t.probes();
    t.frame(gmcp('Char.Name', { name: 'Gibur' }), gmcp('Char.Vitals', { hp: 5 }));
    t.frame(probeText(old!, { sex: 'female' }) + PROMPT);
    expect(t.game.sex).toBeNull();
    expect(t.shown).toEqual(['o>']);
  });
});

describe("InfoPoll: the width commands' Ok. at login", () => {
  const OKS = 'Ok.\r\n\r\nOk.\r\n\r\n';

  it('hidden with their blank lines and the pulse prompt; the login prompt shows; the poll still goes', () => {
    for (const enabled of [true, false]) {
      const t = setup({ enabled });
      t.connect();
      t.frame(gmcp('Char.Name', { name: 'Rasta' }), PROMPT);
      t.frame(OKS, gmcp('Char.Vitals', { hp: 1 }), PROMPT);
      expect(t.shown, `enabled ${enabled}`).toEqual(['o>']);
      t.wait(SETTLE_MS);
      expect(t.polls(), `enabled ${enabled}`).toHaveLength(enabled ? 1 : 0);
      t.frame(`Ok.\r\n\r\n${PROMPT}`);
      expect(t.shown.slice(1), `enabled ${enabled}`).toEqual(['Ok.', '', 'o>']);
    }
  });

  it('a replay connection hides nothing', () => {
    const t = setup();
    const replay = Object.assign(new FakeSocket(), { replay: true as const });
    t.session.connect(replay);
    replay.open();
    replay.data([255, 251, 201, ...gmcp('Char.Name', { name: 'Rasta' })]);
    replay.data(wire(OKS + PROMPT));
    expect(t.shown).toEqual(['Ok.', '', 'Ok.', '', 'o>']);
  });

  it('a disconnect and a new connection disarm', () => {
    const t = setup();
    t.connect();
    t.frame(gmcp('Char.Name', { name: 'Rasta' }));
    t.session.disconnect();
    t.connect();
    t.frame(OKS + PROMPT);
    expect(t.shown).toEqual(['Ok.', '', 'Ok.', '', 'o>']);
  });
});

describe("InfoPoll F1: the repeat, the quiet and the events (ADR 0166 addenda 18, 20)", () => {
  /** Logged in, the login poll answered, a view open; the clock just after the answer. */
  const opened = (o: Parameters<typeof setup>[0] = {}) => {
    const t = setup({ every: null, ...o });
    t.ready();
    t.poll.open();
    return t;
  };
  const vitals = (data: unknown): number[] => gmcp('Char.Vitals', data);

  it(`repeats every ${DEFAULT_EVERY_MS / 1000} s by default, or as the setting says`, () => {
    const t = opened();
    t.active(DEFAULT_EVERY_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    const u = opened({ every: 10_000 });
    u.active(10_000);
    expect(u.polls()).toHaveLength(2);
  });

  it(`waits ${REPEAT_SETTLE_MS / 1000} s after a command, ${BURST_SETTLE_MS / 1000} s after a burst`, () => {
    const t = opened();
    t.active(DEFAULT_EVERY_MS - 1000);
    t.session.sendCommand('look');
    t.frame(`A room.\r\n${PROMPT}`);
    t.wait(REPEAT_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    t.active(DEFAULT_EVERY_MS - 2000);
    t.session.sendCommand('n');
    t.wait(1000);
    t.session.sendCommand('n');
    t.frame(`A road.\r\n${PROMPT}`);
    t.wait(BURST_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(2);
    t.wait(1);
    expect(t.polls()).toHaveLength(3);
  });

  it('none while a cast is pending', () => {
    let until: number | null = null;
    const t = opened({ cast: () => until });
    t.active(DEFAULT_EVERY_MS - 5000);
    until = T0 + t.sched.now() + 10_000;
    t.frame(PROMPT);
    t.wait(9999);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('a cast sent through the session is pending in the Timers hub', () => {
    const t = opened();
    t.active(DEFAULT_EVERY_MS - 5000);
    t.session.sendCommand("cast 'armour'");
    expect(t.game.timers.castPendingUntil()).not.toBeNull();
    t.frame(`You start to concentrate...\r\n${PROMPT}`);
    t.wait(REPEAT_SETTLE_MS + 1000);
    expect(t.polls()).toHaveLength(1);
  });

  for (const [key, first, next] of [
    ['position', 'standing', 'sitting'],
    ['position', 'sitting', 'sleeping'],
  ] as const) {
    it(`the ${key} changing (${first} → ${next}): a poll once the cluster is over; its switch`, () => {
      for (const on of [true, false]) {
        const t = setup({ every: EVERY_MS, events: { [key]: on } });
        t.login();
        t.frame(vitals({ [key]: first }), PROMPT);
        t.wait(SETTLE_MS);
        t.answer();
        t.poll.open();
        t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
        t.frame(vitals({ [key]: next }), PROMPT);
        t.wait(COALESCE_MS - 1);
        expect(t.polls()).toHaveLength(1);
        t.wait(1);
        expect(t.polls()).toHaveLength(on ? 2 : 1);
      }
    });
  }

  it('the mood changing: a poll once the cluster is over, not the first mood seen', () => {
    const t = setup({ every: EVERY_MS });
    t.login();
    t.frame(vitals({ mood: 'wimpy' }), PROMPT);
    t.wait(SETTLE_MS);
    t.answer();
    t.poll.open();
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    expect(t.polls()).toHaveLength(1);
    t.frame(vitals({ mood: 'brave' }), PROMPT);
    t.wait(COALESCE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    t.frame(vitals({ mood: 'brave', hp: 90 }), PROMPT);
    t.wait(10_000);
    expect(t.polls()).toHaveLength(2);
  });

  it(`events within ${COALESCE_MS} ms are one poll; at least ${MIN_GAP_MS / 1000} s between polls; one outstanding`, () => {
    const t = opened({ every: EVERY_MS });
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    t.frame(`You stop using a bejewelled oak staff.\r\n${PROMPT}`);
    t.wait(COALESCE_MS - 100);
    t.frame(`You awkwardly wield a bejewelled oak staff, ready to strike your foes.\r\n${PROMPT}`);
    t.wait(99);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    // While it waits for its answer: MUME answers in order, so the answer
    // that comes after the line has it.
    t.frame(`You put a crossbow over your shoulder.\r\n${PROMPT}`);
    t.wait(5000);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    t.wait(10_000);
    expect(t.polls()).toHaveLength(2);
    // After the answer: COALESCE_MS after the event, but MIN_GAP_MS from the last poll.
    t.frame(`You put a crossbow over your shoulder.\r\n${PROMPT}`);
    t.wait(COALESCE_MS);
    expect(t.polls()).toHaveLength(3);
    const sentAt = t.sched.now();
    t.answer();
    t.frame(`You wear a cloak about your body.\r\n${PROMPT}`);
    t.wait(COALESCE_MS);
    expect(t.polls()).toHaveLength(3);
    t.wait(MIN_GAP_MS - COALESCE_MS - 1);
    expect(t.polls()).toHaveLength(3);
    t.wait(1);
    expect(t.sched.now()).toBe(sentAt + MIN_GAP_MS);
    expect(t.polls()).toHaveLength(4);
  });

  it('the event polls after the player’s command has had its quiet', () => {
    const t = opened({ every: EVERY_MS });
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    t.session.sendCommand('wear boots');
    t.frame(`You wear a black pair of padded boots on your feet.\r\n${PROMPT}`);
    t.wait(REPEAT_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('affects and herblores from the hub; a refresh is none; each switch', () => {
    const t = opened({ every: EVERY_MS, events: { herblore: false } });
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    t.poll.effect('affect-refreshed');
    t.poll.effect('herb-up');
    t.wait(10_000);
    expect(t.polls()).toHaveLength(1);
    t.poll.effect('affect-down');
    t.wait(COALESCE_MS);
    expect(t.polls()).toHaveLength(2);
    const u = opened({ every: EVERY_MS, events: { mood: false, equipment: false, affects: false } });
    u.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    u.poll.effect('affect-up');
    u.frame(`You wear a cloak about your body.\r\n${PROMPT}`);
    u.wait(10_000);
    expect(u.polls()).toHaveLength(1);
    u.poll.effect('herb-up');
    u.wait(COALESCE_MS);
    expect(u.polls()).toHaveLength(2);
  });

  it('an event in a fight polls as out of one (H11; it waited for the end before)', () => {
    const t = opened({ every: EVERY_MS });
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    t.frame(vitals({ opponent: 'a troll' }), PROMPT);
    t.poll.effect('affect-up');
    t.wait(COALESCE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('no view open: an event polls nothing', () => {
    const t = setup({ every: null });
    t.ready();
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    t.poll.effect('affect-up');
    t.frame(`You wear a cloak about your body.\r\n${PROMPT}`);
    t.wait(60_000);
    expect(t.polls()).toHaveLength(1);
  });

  it("the player's own stat is read, shown, and serves the event and the repeat", () => {
    const every = 30_000;
    const t = opened({ every });
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    t.poll.effect('affect-up');
    t.session.sendCommand('stat');
    t.wait(100);
    t.frame(
      `OB: \x1b[32m50\x1b[0m%, DB: 18%, PB: 60%, Armour: 38%. Wimpy: 204. Mood: wimpy.\r\nNeeded: 159,510 xp, 0 tp. Gold: 82. Alert: normal.\r\n\r\n${PROMPT}`,
    );
    expect(t.shown).toContain('Needed: 159,510 xp, 0 tp. Gold: 82. Alert: normal.');
    expect(t.game.info.answer).toMatchObject({ ob: 50, db: 18, pb: 60, abs: 38, wimpy: 204 });
    expect(t.game.info.answer!.purse!.gold).toBe(82);
    expect(t.game.char.view().wimpy).toBe(204);
    const readAt = t.game.info.at!;
    t.wait(REPEAT_SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
    t.active(readAt + every - (T0 + t.sched.now()) - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('an opened view polls while only a partial read is known', () => {
    const t = setup({ every: EVERY_MS, enabled: false });
    t.login();
    t.session.sendCommand('info OB=%O');
    t.frame(`OB=73\r\n\r\n${PROMPT}`);
    expect(t.game.info.answer?.ob).toBe(73);
    expect(t.game.info.complete).toBe(false);
    t.turn(true);
    t.wait(SETTLE_MS);
    expect(t.polls()).toHaveLength(1);
    t.answer();
    t.poll.open();
    expect(t.polls()).toHaveLength(1);
  });
});

describe('InfoPoll H11: the poll in a fight (ADR 0166 addendum 33)', () => {
  const vitals = (data: unknown): number[] => gmcp('Char.Vitals', data);
  /** The login poll answered, a view open, the burst after the width commands over, then a fight with a mood. */
  const fighting = (o: Parameters<typeof setup>[0] = {}) => {
    const t = setup({ every: null, ...o });
    t.ready();
    t.poll.open();
    t.wait(BURST_SETTLE_MS - 2000);
    t.frame(vitals({ mood: 'wimpy', position: 'fighting', opponent: 'a grizzled orc', hp: 150, maxhp: 200 }), FIGHT_PROMPT);
    expect(t.game.fighting()).toBe(true);
    expect(t.polls()).toHaveLength(1);
    return t;
  };
  /** The card's fields with another OB and PB (a mood change in a fight). */
  const moved = ANSWER_FIELDS.map((f, i) => (i === 1 ? '95' : i === 3 ? '60' : f));

  it(`the repeat runs in a fight, every ${DEFAULT_EVERY_MS / 1000} s, between the rounds`, () => {
    const t = fighting();
    for (let i = 0; i < 3; i++) {
      t.wait(500);
      t.frame(ROUND);
    }
    // DEFAULT_EVERY_MS after the login answer (sent at SETTLE_MS).
    t.wait(SETTLE_MS + DEFAULT_EVERY_MS - t.sched.now() - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.frame(answerPulse(t.nonce(), { vitals: FIGHT_VITALS }));
    t.wait(500);
    t.frame(ROUND);
    t.active(DEFAULT_EVERY_MS - 500);
    expect(t.polls()).toHaveLength(3);
  });

  it("the mood changed in a fight polls a second after the command; the answer's OB and PB taken, its xxx vitals not", () => {
    const t = fighting();
    t.wait(500);
    t.session.sendCommand('cha mood aggr');
    t.frame(`Ok.\r\n\r\n`, vitals({ mood: 'aggressive' }), FIGHT_PROMPT);
    t.wait(500);
    t.frame(ROUND);
    t.wait(REPEAT_SETTLE_MS - 500 - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    const before = t.shown.length;
    t.frame(answerPulse(t.nonce(), { vitals: FIGHT_VITALS, fields: moved }));
    expect(t.game.info.answer?.ob).toBe(95);
    expect(t.game.info.answer?.pb).toBe(60);
    // The bars keep what GMCP said: `xxx` is no value.
    expect(t.game.char.view().vitals.hp.value).toBe(150);
    expect(t.shown.slice(before).join('\n')).not.toMatch(/WC|xxx/);
  });

  it('commands each answered (a prompt between them) are no burst in a fight: the mood among them polls 1 s after the last', () => {
    const t = fighting();
    for (const cmd of ['kick', 'kick', 'cha mood aggr', 'kick']) {
      t.wait(800);
      t.session.sendCommand(cmd);
      t.wait(150);
      t.frame(`You kick a grizzled orc.\r\n\r\n`, ...(cmd.startsWith('cha') ? [vitals({ mood: 'aggressive' })] : []), FIGHT_PROMPT);
    }
    t.wait(REPEAT_SETTLE_MS - 150 - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('a burst in a fight (no prompt between the commands) still waits its 10 s', () => {
    const t = fighting();
    t.wait(500);
    t.session.sendCommand('cha mood aggr');
    t.wait(100);
    t.session.sendCommand('kick');
    t.frame(`Ok.\r\n\r\n`, vitals({ mood: 'aggressive' }), FIGHT_PROMPT);
    t.frame(ROUND);
    t.wait(BURST_SETTLE_MS - 1);
    t.frame(ROUND);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    t.frame(ROUND);
    expect(t.polls()).toHaveLength(2);
  });

  it('the gate is the same: a round with text after its prompt holds the poll', () => {
    const t = fighting();
    t.wait(500);
    t.frame(vitals({ mood: 'aggressive' }), FIGHT_PROMPT);
    t.frame('Kvällulv stabs a grizzled orc.');
    t.wait(COALESCE_MS);
    expect(t.polls()).toHaveLength(1);
    expect(t.poll.request()).toBe('there is text after the last prompt');
    t.frame(`\r\n\r\n${FIGHT_PROMPT}`);
    expect(t.polls()).toHaveLength(2);
  });

  it("a fight's start and end are no position event; being knocked to sitting in it is", () => {
    const t = setup({ every: EVERY_MS });
    t.login();
    t.frame(vitals({ position: 'standing' }), PROMPT);
    t.wait(SETTLE_MS);
    t.answer();
    t.poll.open();
    t.wait(BURST_SETTLE_MS);
    t.frame(vitals({ position: 'fighting', opponent: 'a grizzled orc' }), FIGHT_PROMPT);
    t.wait(5000);
    t.frame(vitals({ position: 'standing', opponent: null }), PROMPT);
    t.wait(5000);
    expect(t.polls()).toHaveLength(1);
    t.frame(vitals({ position: 'fighting', opponent: 'a grizzled orc' }), FIGHT_PROMPT);
    t.frame(vitals({ position: 'sitting' }), FIGHT_PROMPT);
    t.wait(COALESCE_MS);
    expect(t.polls()).toHaveLength(2);
  });

  it('fight lines in the frame before and after the answer are shown, in order; the answer is not', () => {
    const t = fighting();
    t.wait(500);
    t.frame(vitals({ mood: 'aggressive' }), FIGHT_PROMPT);
    t.wait(COALESCE_MS);
    expect(t.polls()).toHaveLength(2);
    const before = t.shown.length;
    t.frame(
      `\r\nDig hits a grizzled orc's body extremely hard.\r\n\r\n${FIGHT_PROMPT}`,
      answerText(t.nonce(), { queued: true, vitals: FIGHT_VITALS, fields: moved }),
      FIGHT_PROMPT,
      `\r\nA grizzled orc is mortally wounded and will die soon if not aided.\r\n\r\n${FIGHT_PROMPT}`,
    );
    const shown = t.shown.slice(before);
    expect(shown.filter((l) => l.includes('grizzled orc') && !l.includes('HP:'))).toEqual([
      "Dig hits a grizzled orc's body extremely hard.",
      'A grizzled orc is mortally wounded and will die soon if not aided.',
    ]);
    expect(shown.join('\n')).not.toMatch(/WC|xxx|warlord/);
    expect(t.game.info.answer?.ob).toBe(95);
    expect(t.poll.failures).toBe(0);
  });
});

describe('InfoPoll H11: MUME holds your commands (your GMCP `waiting`)', () => {
  const group = (pkg: string, data: unknown): number[] => gmcp(pkg, data);
  const waitingReady = () => {
    const t = setup({ every: null });
    t.ready();
    t.frame(group('Group.Set', [{ id: 1, type: 'you', name: 'Rasta', waiting: false }]), PROMPT);
    t.poll.open();
    t.frame(group('Group.Update', { id: 1, waiting: true }), PROMPT);
    expect(t.game.group.selfFlags.waiting).toBe(true);
    t.wait(BURST_SETTLE_MS);
    return t;
  };

  it('no poll while you are waiting, and none until 1 s after it ends', () => {
    const t = waitingReady();
    t.active(DEFAULT_EVERY_MS);
    t.frame(PROMPT);
    expect(t.polls()).toHaveLength(1);
    expect(t.poll.request()).toBe('MUME holds your commands (waiting)');
    t.frame(`You feel stronger.\r\n\r\n`, group('Group.Update', { id: 1, waiting: false }), PROMPT);
    t.wait(SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it('a command held behind the wait comes out after it and closes the gate (its pager is no game prompt)', () => {
    const t = waitingReady();
    t.session.sendCommand('who');
    // Prompts while waiting (a fight's rounds) do not open it.
    t.active(DEFAULT_EVERY_MS);
    t.frame(ROUND);
    expect(t.polls()).toHaveLength(1);
    t.frame(group('Group.Update', { id: 1, waiting: false }), FIGHT_PROMPT);
    t.wait(250);
    t.frame('Players\r\n-------\r\n[ Return to continue, (q)uit, (r)efresh, (b)ack, or page number (1/3). ]');
    t.wait(10_000);
    expect(t.polls()).toHaveLength(1);
  });
});

describe('isEquipmentLine', () => {
  it('the lines seen live, one test each', () => {
    for (const l of [
      'You stop using a bejewelled oak staff.',
      'You awkwardly wield a bejewelled oak staff, ready to strike your foes.',
      'You wield a steel claymore.',
      'You put a crossbow over your shoulder.',
      'You wear a black pair of padded boots on your feet.',
      'You cover your arms with a fine pair of rigid leather sleeves.',
      'You fasten a sable pouch on your belt.',
      'You put a golden ruby ring on your right finger.',
      'You put a mithril circlet on your head.',
      'You put an old length of iron chain around your neck.',
      'You hold a fine elven pipe.',
    ])
      expect(isEquipmentLine(l), l).toBe(true);
  });
  it('not a light, a put in, or other lines beginning You', () => {
    for (const l of [
      'You light a hooded brass lantern.',
      'You put a bread in a sable pouch.',
      'You put a golden ring into a chest on the table.',
      'You put all your weight against the rock, trying to open it.',
      'You stop.',
      'You wear',
      'You say, I wear a hat.',
      'You remove a strange set of lock picks from your keyring.',
      'You fasten your belt.',
    ])
      expect(isEquipmentLine(l), l).toBe(false);
  });
});

/**
 * The owner's live session after F1b (Gittan, 2026-11-24 11:23, Stats
 * shown): the commands and MUME's answers at their times, in ms from the
 * first. Synthetic: only the timings, the commands and MUME's own lines.
 * `[cha mood wimpy]` is MUME's echo of its own alias.
 */
const LIVE: { at: number; cmd: string; reply: number; lines: string[]; vitals: Record<string, string> }[] = [
  { at: 0, cmd: 'wi', reply: 80, lines: ['[cha mood wimpy]', 'Ok.'], vitals: { mood: 'wimpy' } },
  { at: 3633, cmd: 'ag', reply: 3795, lines: ['[cha mood ag]', 'Ok.'], vitals: { mood: 'aggressive' } },
  { at: 6851, cmd: 'wi', reply: 7045, lines: ['[cha mood wimpy]', 'Ok.'], vitals: { mood: 'wimpy' } },
  { at: 12836, cmd: 'cha mood bra', reply: 13046, lines: ['Ok.'], vitals: { mood: 'brave' } },
  { at: 14927, cmd: 'wi', reply: 15046, lines: ['[cha mood wimpy]', 'Ok.'], vitals: { mood: 'wimpy' } },
  { at: 20965, cmd: 'cha mood berserk', reply: 21048, lines: ['Ok.'], vitals: { mood: 'berserk' } },
  { at: 23434, cmd: 'cha mood wi', reply: 23546, lines: ['Ok.'], vitals: { mood: 'wimpy' } },
  { at: 28176, cmd: 'sit', reply: 28297, lines: ['You sit down.'], vitals: { position: 'sitting' } },
  { at: 30080, cmd: 'r', reply: 30310, lines: ['You rest your tired bones.'], vitals: { position: 'resting' } },
  { at: 32878, cmd: 'st', reply: 33047, lines: ['You stop resting and stand up.'], vitals: { position: 'standing' } },
  { at: 34567, cmd: 'r', reply: 34796, lines: ['You sit down and rest your tired bones.'], vitals: { position: 'resting' } },
  { at: 41448, cmd: 'st', reply: 41546, lines: ['You stop resting and stand up.'], vitals: { position: 'standing' } },
  { at: 44424, cmd: 'sit', reply: 44548, lines: ['You sit down.'], vitals: { position: 'sitting' } },
  { at: 46403, cmd: 'st', reply: 46545, lines: ['You stand up.'], vitals: { position: 'standing' } },
  { at: 52450, cmd: 'sle', reply: 52545, lines: ['You go to sleep.'], vitals: { position: 'sleeping' } },
  { at: 58637, cmd: 'wa', reply: 58797, lines: ['You wake, and sit up.'], vitals: { position: 'sitting' } },
  { at: 58816, cmd: 'st', reply: 59045, lines: ['You stand up.'], vitals: { position: 'standing' } },
  { at: 64033, cmd: 'sit', reply: 64298, lines: ['You sit down.'], vitals: { position: 'sitting' } },
  { at: 66299, cmd: 'sle', reply: 66547, lines: ['You go to sleep.'], vitals: { position: 'sleeping' } },
  { at: 68450, cmd: 'wa', reply: 68548, lines: ['You wake, and sit up.'], vitals: { position: 'sitting' } },
  { at: 69672, cmd: 'st', reply: 69796, lines: ['You stand up.'], vitals: { position: 'standing' } },
];

describe('InfoPoll: the owner’s live session after F1b (regression)', () => {
  /** Plays LIVE; each poll is answered 150 ms after it goes. Returns when each poll went (ms from the first command). */
  function replay(o: { every?: number | null } = {}) {
    const t = setup({ every: o.every === undefined ? EVERY_MS : o.every });
    t.login();
    t.frame(gmcp('Char.Vitals', { mood: 'brave', position: 'standing' }), PROMPT);
    t.wait(SETTLE_MS);
    t.answer();
    t.poll.open();
    // A minute at the keys before it, every poll answered.
    for (let i = 0, n = t.polls().length; i < 60; i++) {
      t.wait(1000);
      if (t.polls().length > n) {
        n = t.polls().length;
        t.answer();
      }
    }
    const start = t.sched.now();
    const sent: number[] = [];
    const pending: { at: number; run: () => void }[] = [];
    for (const e of LIVE) {
      pending.push({ at: e.at, run: () => t.session.sendCommand(e.cmd) });
      pending.push({ at: e.reply, run: () => t.frame(`${e.lines.join('\r\n')}\r\n\r\n`, gmcp('Char.Vitals', e.vitals), PROMPT) });
    }
    const end = LIVE.at(-1)!.reply + 30_000;
    let seen = t.polls().length;
    for (let ms = 0; ms <= end; ms += 10) {
      const due = pending.filter((p) => p.at >= ms - 10 && p.at < ms);
      for (const p of due) p.run();
      if (t.polls().length > seen) {
        seen = t.polls().length;
        sent.push(t.sched.now() - start);
        const nonce = t.nonce();
        pending.push({ at: ms + 150, run: () => t.frame(answerPulse(nonce)) });
      }
      if (ms < end) t.wait(10);
    }
    return { t, sent };
  }

  /** The entries whose state lasted: the next command came more than 2 s after. */
  const lasting = LIVE.filter((e, i) => (LIVE[i + 1]?.at ?? Infinity) - e.at > 2100);
  const late = (sent: number[], entries: typeof LIVE): string[] =>
    entries.filter((e) => !sent.some((p) => p > e.reply && p <= e.at + 2100)).map((e) => `${e.cmd}@${e.at}`);

  for (const every of [null, EVERY_MS]) {
    it(`every mood and position that lasted is fetched within 2 s of its command (repeat ${every === null ? 'default' : '5 min'})`, () => {
      const { sent } = replay({ every });
      expect(late(sent, lasting)).toEqual([]);
    });
  }

  it('a burst is two commands less than 2 s apart with no game prompt between them (addendum 21)', () => {
    const t = setup({ every: EVERY_MS });
    t.ready();
    t.poll.open();
    t.wait(BURST_SETTLE_MS); // the width commands at login are a burst
    // `wa` answered, then `st` 180 ms later (as live): no burst.
    t.session.sendCommand('wa');
    t.wait(160);
    t.frame(`You wake, and sit up.\r\n\r\n`, gmcp('Char.Vitals', { position: 'sitting' }), PROMPT);
    t.wait(20);
    t.session.sendCommand('st');
    t.wait(230);
    t.frame(`You stand up.\r\n\r\n`, gmcp('Char.Vitals', { position: 'standing' }), PROMPT);
    t.wait(REPEAT_SETTLE_MS - 231);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
    t.answer();
    // A command held (no prompt for it yet), then another: the burst's quiet.
    t.wait(5000);
    t.session.sendCommand('open door');
    t.wait(500);
    t.session.sendCommand('n');
    t.frame(`The door opens.\r\n\r\n`, gmcp('Char.Vitals', { position: 'sitting' }), PROMPT);
    t.wait(BURST_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(2);
    t.wait(1);
    expect(t.polls()).toHaveLength(3);
  });

  it('a prompt in the frame a command was sent in does not answer it', () => {
    const t = setup({ every: EVERY_MS });
    t.ready();
    t.poll.open();
    t.frame(gmcp('Char.Vitals', { position: 'standing' }), PROMPT);
    t.wait(BURST_SETTLE_MS);
    t.session.sendCommand('look');
    // An action's command, sent while the frame is read: MUME printed the frame's prompt before it saw it.
    const off = t.bus.on('text.line', (l) => {
      if (l.text === 'A goblin arrives.') t.session.sendCommand('kill goblin');
    });
    t.wait(3000);
    t.frame(`A goblin arrives.\r\n\r\n`, gmcp('Char.Vitals', { position: 'sitting' }), PROMPT);
    off();
    // The next command, soon after: `kill goblin` has had no prompt of its own, so a burst.
    t.wait(500);
    t.session.sendCommand('n');
    t.frame(PROMPT);
    t.wait(BURST_SETTLE_MS - 1);
    expect(t.polls()).toHaveLength(1);
    t.wait(1);
    expect(t.polls()).toHaveLength(2);
  });

  it("a MUME alias's mood (`[cha mood wimpy]`) is fetched like a typed one", () => {
    const { sent } = replay();
    const moods = LIVE.filter((e) => 'mood' in e.vitals);
    expect(late(sent, moods)).toEqual([]);
  });
});
