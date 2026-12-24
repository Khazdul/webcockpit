import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import { REASON_USER_DISCONNECT } from '../../src/net/session';
import type { RunEvent } from '../../src/runs/events';
import { defaultSettings } from '../../src/settings/types';
import { NoticeBoard, NoticeWatch, type NoticeWire, names, said } from '../core/notices';

const tell = (channel: string, talker: string, text: string): ReturnType<typeof said> => said({ channel, talker, talkerType: null, destination: null, text }, 'Gittan');

describe('what is said to the player', () => {
  it('tells, whispers, questions and what is done to them', () => {
    expect(tell('tells', 'Borin', "Borin tells you 'on my way'")).toMatchObject({ title: 'Borin tells you', body: 'on my way' });
    expect(tell('whispers', 'Borin', 'quiet now')).toMatchObject({ title: 'Borin whispers to you', body: 'quiet now' });
    expect(tell('questions', 'Ecthel', "Ecthel asks you 'where?'")).toMatchObject({ title: 'Ecthel asks you', body: 'where?' });
    expect(tell('says', 'Vit the innkeeper', "Vit the innkeeper says to you 'a room?'")).toMatchObject({ title: 'Vit says to you', body: 'a room?' });
    expect(tell('socials', 'Huxulu', 'Huxulu pokes you in the ribs.')).toMatchObject({ title: 'Huxulu', body: 'Huxulu pokes you in the ribs.' });
  });
  it('and their name in a channel, a word of its own', () => {
    expect(tell('tales', 'Thurn', "Thurn narrates 'has anyone seen gittan?'")).toMatchObject({ title: 'Thurn narrates' });
    expect(tell('tells', 'Borin', "Borin tells the group 'Gittan, east'")).toMatchObject({ title: 'Borin tells the group', body: 'Gittan, east' });
    expect([names('the Gittans came', 'Gittan'), names('Gittan!', 'Gittan')]).toEqual([false, true]);
  });
  it('nothing of their own, and nothing to others', () => {
    expect([
      tell('tells', 'you', "You tell Borin 'ok'"),
      tell('tales', 'Gittan', "Gittan narrates 'I, Gittan'"),
      tell('tells', 'Borin', "Borin tells the group 'east'"),
      tell('questions', 'Ecthel', "Ecthel asks 'anyone near Rivendell?'"),
      tell('says', 'Dori', "Dori says 'are you ready?'"),
      tell('emotes', 'Dori', "Dori emotes 'are you all ready?'"),
    ]).toEqual([null, null, null, null, null, null]);
  });
});

function made() {
  const sent: NoticeWire[] = [];
  const time = { now: Date.now, later: (f: () => void, ms: number) => setTimeout(f, ms), cancel: (t: unknown) => clearTimeout(t as number) };
  const board = new NoticeBoard({ out: (w) => sent.push(w), ...time });
  return { sent, time, board, titles: () => sent.map((w) => (w[0] === 'notice' ? w[2] : `- ${w[1]}`)) };
}
beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

describe('the board', () => {
  const one = (n: number, who = 'Borin') => ({ kind: 'comm' as const, key: `comm:${who}`, title: `${who} tells you`, body: `word ${n}`, many: (k: number) => `${k} tells from ${who}` });
  it('gathers what comes close together, and one takes the place of the last', () => {
    const { board, sent } = made();
    board.keys(false);
    board.tell(one(1));
    board.tell(one(2));
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([['notice', 'comm:Borin', '2 tells from Borin', 'word 1\nword 2', false, 2]]);
    board.tell(one(3));
    board.tell(one(4));
    vi.advanceTimersByTime(2000);
    expect(sent.slice(1)).toEqual([['notice', 'comm:Borin', '4 tells from Borin', 'word 2\nword 3\nword 4', false, 4]]);
  });
  it('says nothing while the app has the keys, and takes them away when it gets them', () => {
    const { board, sent } = made();
    board.tell(one(1));
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([]);
    board.keys(false);
    board.keys(true); // (between two windows of the app)
    board.keys(false);
    board.tell(one(2));
    vi.advanceTimersByTime(500);
    board.tell(one(3));
    board.keys(true);
    vi.advanceTimersByTime(5000);
    expect(sent.map((w) => w[0])).toEqual(['notice', 'unnotice']);
  });
  it('the same is told once, and many talkers share one', () => {
    const { board, titles } = made();
    board.keys(false);
    board.tell(one(1));
    vi.advanceTimersByTime(2000);
    board.tell(one(1));
    vi.advanceTimersByTime(2000);
    expect(titles()).toEqual(['Borin tells you']);
    for (const who of ['Thurn', 'Dori', 'Nori', 'Ori']) board.tell(one(1, who));
    vi.advanceTimersByTime(2000);
    expect(titles().slice(1)).toEqual(['Thurn tells you', 'Dori tells you', '2 more']);
  });
});

function watched() {
  const m = made();
  const bus = new Bus();
  const game = new GameState({ storage: null as never }).attach(bus);
  const st = structuredClone(defaultSettings());
  const lab = { on: true, kinds: { comm: true, character: true, group: true, timers: true, client: true } };
  let run: (e: RunEvent) => void = () => {};
  const w = new NoticeWatch({ bus, game, board: m.board, runs: { subscribe: (f) => (run = f) }, on: () => lab, timers: () => st.timers, version: () => null, ...m.time });
  const gmcp = (pkg: string, data: unknown): void => {
    bus.emit('gmcp', { pkg, data });
    w.look();
    vi.advanceTimersByTime(2000);
  };
  bus.emit('conn.state', { state: 'connecting', prev: 'idle' });
  gmcp('Char.Name', { name: 'Gittan' });
  bus.emit('conn.state', { state: 'playing', prev: 'login' });
  gmcp('Char.Vitals', { hp: 240, maxhp: 270, position: 'standing' });
  gmcp('Group.Set', [{ id: 2, name: 'Borin the Dwarf', type: 'ally', 'hp-string': 'fine' }]);
  return { ...m, bus, game, w, lab, gmcp, run: (e: RunEvent) => (run(e), w.look(), vi.advanceTimersByTime(2000)) };
}

describe('the watch', () => {
  it('a fight is one notice that keeps up with it', () => {
    const { w, gmcp, sent, titles } = watched();
    gmcp('Char.Vitals', { opponent: 'a cave troll' });
    expect(sent).toEqual([]);
    gmcp('Char.Vitals', { opponent: null });
    w.keys(false);
    gmcp('Char.Vitals', { opponent: 'a cave troll' });
    gmcp('Char.Vitals', { hp: 130 });
    gmcp('Char.Vitals', { hp: 80 });
    gmcp('Char.Vitals', { hp: 70 });
    gmcp('Char.Vitals', { position: 'stunned' });
    expect(titles()).toEqual(['A cave troll attacks you', 'You are badly hurt', 'You are stunned']);
    expect(sent.every((s) => s[1] === 'character:fight')).toBe(true);
    expect(sent[1]![3]).toBe('80 of 270 HP, a cave troll fights you');
  });
  it('the group: hurt, joined, left, and dead is not left', () => {
    const { w, gmcp, run, titles } = watched();
    w.keys(false);
    gmcp('Group.Update', { id: 2, 'hp-string': 'awful' });
    gmcp('Group.Add', { id: 5, name: 'Thurn', type: 'ally', 'hp-string': 'healthy' });
    gmcp('Group.Remove', 5);
    gmcp('Group.Add', { id: 6, name: 'a pony', type: 'npc', 'hp-string': 'healthy' });
    expect(titles()).toEqual(['Borin is badly hurt', 'Thurn joined the group', 'Thurn left the group']);
    run({ type: 'kill', us: 0, logUs: 0, mobName: 'Borin the Dwarf', xpDelta: 0 });
    gmcp('Group.Remove', 2);
    expect(titles().slice(3)).toEqual(['- group:hurt:Borin', 'Borin is dead']);
  });
  it('a timer is told of when the pane warns, and only once', () => {
    const { w, game, titles } = watched();
    game.timers.debugAdd({ id: 'x', name: 'shield', group: 'spell', startedAt: Date.now(), expiresAt: Date.now() + 100_000, expected: 100_000, tracked: true });
    w.look();
    w.keys(false);
    vi.advanceTimersByTime(60_000);
    expect(titles()).toEqual([]);
    vi.advanceTimersByTime(30_000);
    expect(titles()).toEqual(['Shield is about to end']);
  });
  it('the connection: lost, but not when the player left', () => {
    const a = watched();
    a.w.keys(false);
    a.bus.emit('conn.state', { state: 'disconnected', prev: 'playing', reason: 'closed by server (code 1006)' });
    vi.advanceTimersByTime(500);
    expect(a.sent[0]!.slice(2, 4)).toEqual(['The connection is lost', 'Gittan may still stand in the game.']);
    const b = watched();
    b.w.keys(false);
    b.bus.emit('conn.state', { state: 'disconnected', prev: 'playing', reason: REASON_USER_DISCONNECT });
    vi.advanceTimersByTime(500);
    expect(b.sent).toEqual([]);
  });
  it('a kind that is off says nothing', () => {
    const { w, gmcp, lab, sent } = watched();
    lab.kinds.comm = false;
    w.keys(false);
    gmcp('Comm.Channel.Text', { channel: 'tells', talker: 'Borin', text: "Borin tells you 'hi'" });
    expect(sent).toEqual([]);
    lab.kinds.comm = true;
    gmcp('Comm.Channel.Text', { channel: 'tells', talker: 'Borin', text: "Borin tells you 'hi'" });
    expect(sent.length).toBe(1);
  });
});
