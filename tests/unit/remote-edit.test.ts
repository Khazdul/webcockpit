// @vitest-environment happy-dom
// Remote editing (stage 23, ADR 0208): the text checks and tools, the
// session model against a fake UI, and the privacy rules (recorder,
// scripts' gmcp table, profile events, replay markers).
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../src/app/app';
import { Bus } from '../../src/core/bus';
import { Recorder } from '../../src/capture/recorder';
import { RunStore } from '../../src/runs/store';
import { FakeScheduler } from '../../src/script/engine/timers';
import { GmcpCache } from '../../src/scripts/gmcp-cache';
import { REMOTE_WRITE_GMCP, recordedJson, scriptJson, scriptValue } from '../../src/remote/privacy';
import { type EditPort, type EditState, RemoteEditService, type RemoteUi } from '../../src/remote/service';
import {
  checkText,
  findDisallowed,
  finishText,
  fixableCount,
  isAllowed,
  justify,
  parseAllowedRanges,
  parseEdit,
  parseReply,
  parseView,
  quoteLines,
  replaceTypographic,
  utf8Length,
} from '../../src/remote/text';
import { GA, XML_PROMPT, wire } from '../fixtures/info-poll-answer';
import { FakeSocket, sb, utf8 } from './net-helpers';
import { BASE_US, FakeWall, makeLog, meta } from './player-helpers';
import { PlayerHost } from '../../src/app/player-host';
import { SettingsStore } from '../../src/settings';

const LATIN1: [number, number][] = [
  [32, 126],
  [160, 255],
];

describe('the text', () => {
  it('parses Edit: id, title, text (LF), max-size, ranges or a range name', () => {
    expect(parseEdit({ id: 7, title: 'Mail', text: 'a\r\nb\rc', 'max-size': 2000, 'allowed-ranges': [[160, 255], [32, 126]] })).toEqual({
      id: 7,
      title: 'Mail',
      text: 'a\nb\nc',
      maxSize: 2000,
      ranges: [
        [32, 126],
        [160, 255],
      ],
      rangesName: null,
    });
    const e = parseEdit({ id: 0, text: '', 'allowed-ranges': 'emoji' });
    expect(e).toMatchObject({ id: 0, title: '', maxSize: null, ranges: null, rangesName: 'emoji' });
    for (const bad of [{}, { id: -1 }, { id: 1.5 }, { id: '3' }, null, 'x', [1]]) expect(parseEdit(bad)).toHaveProperty('error');
  });

  it('allowed ranges: pairs sorted and merged; anything malformed checks nothing; newline always allowed', () => {
    expect(parseAllowedRanges([[10, 20], [21, 30], [5, 6]])).toEqual([
      [5, 6],
      [10, 30],
    ]);
    expect(parseAllowedRanges('ansi-sgr')).toBeNull();
    expect(parseAllowedRanges(undefined)).toBeNull();
    expect(parseAllowedRanges([[5, 1]])).toBeNull();
    expect(parseAllowedRanges([[1, 2, 3]])).toBeNull();
    expect(isAllowed(10, [[32, 126]])).toBe(true);
    expect(isAllowed(0x20ac, LATIN1)).toBe(false);
    expect(isAllowed(0xe9, LATIN1)).toBe(true);
    expect(isAllowed(0x1f600, null)).toBe(true);
  });

  it('finds characters outside the ranges by code point (a pair is one)', () => {
    expect(findDisallowed('a€b😀', LATIN1)).toEqual([
      { from: 1, to: 2, cp: 0x20ac },
      { from: 3, to: 5, cp: 0x1f600 },
    ]);
    expect(findDisallowed('a€b', null)).toEqual([]);
  });

  it('replaces smart quotes, dashes, the ellipsis and no-break spaces only where they are not allowed', () => {
    const t = '“Hi” – it’s… here now — €';
    expect(replaceTypographic(t, [[32, 126]])).toBe('"Hi" - it\'s... here now -- €');
    // Latin-1 allows the no-break space: it stays.
    expect(replaceTypographic(t, LATIN1)).toBe('"Hi" - it\'s... here now -- €');
    expect(replaceTypographic(t, null)).toBe(t);
    const bad = findDisallowed(t, LATIN1);
    expect(bad.length).toBe(7);
    expect(fixableCount(bad, t, LATIN1)).toBe(6);
  });

  it('newlines: CR never sent; a non-empty text ends in a newline', () => {
    expect(finishText('a\r\nb')).toBe('a\nb\n');
    expect(finishText('a\n')).toBe('a\n');
    expect(finishText('')).toBe('');
  });

  it('counts max-size in UTF-8 bytes of the text as sent', () => {
    expect(utf8Length('é€😀')).toBe(2 + 3 + 4);
    expect(checkText('abc', 4, null)).toEqual({ bytes: 4, over: false, bad: 0 });
    expect(checkText('abcd', 4, null)).toEqual({ bytes: 5, over: true, bad: 0 });
    expect(checkText('é€', null, LATIN1)).toEqual({ bytes: 6, over: false, bad: 1 });
  });

  it('justifies paragraphs to 79 columns, keeping blank lines, indent and the quote prefix', () => {
    const words = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ');
    const out = justify(`  ${words}\n\n> ${words}\n> more\n`);
    const lines = out.split('\n');
    expect(out.endsWith('\n')).toBe(true);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(79);
    expect(lines[0]!.startsWith('  word0 word1')).toBe(true);
    const blank = lines.indexOf('');
    expect(blank).toBeGreaterThan(0);
    expect(lines.slice(blank + 1, -1).every((l) => l.startsWith('> '))).toBe(true);
    expect(lines.slice(blank + 1).join(' ')).toContain('word29 more');
    expect(justify('a\nb c\n', 79)).toBe('a b c\n');
    expect(justify('x'.repeat(100))).toBe('x'.repeat(100));
  });

  it('quotes lines', () => {
    expect(quoteLines('a\n\n>b\n')).toBe('> a\n>\n>>b\n');
  });

  it('parses replies and views', () => {
    expect(parseReply({ id: 3, result: true })).toEqual({ id: 3, result: true });
    expect(parseReply({ result: 'Too long.' })).toEqual({ id: null, result: 'Too long.' });
    expect(parseReply({ id: 3 })).toEqual({ id: 3, result: 'no result' });
    expect(parseReply({ id: 3, result: false })).toEqual({ id: 3, result: 'false' });
    expect(parseView({ title: 'Note', text: 'x\r\n' })).toEqual({ title: 'Note', text: 'x\n' });
  });
});

describe('privacy', () => {
  it('the recorder gets the size instead of the text', () => {
    expect(recordedJson('MUME.Client.Edit', JSON.stringify({ id: 4, title: 'Mail', text: 'secret é', 'max-size': 100 }))).toBe(
      '{"id":4,"title":"Mail","max-size":100,"size":9}',
    );
    expect(recordedJson('MUME.Client.View', '{"title":"Post","text":"secret"}')).toBe('{"title":"Post","size":6}');
    expect(recordedJson('mume.client.view', '{bad secret')).toBe('{"size":11}');
    expect(recordedJson('Char.Vitals', '{"hp":1}')).toBe('{"hp":1}');
  });

  it("scripts get id, title and max-size only", () => {
    const data = { id: 4, title: 'Mail', text: 'secret', 'max-size': 100, 'allowed-ranges': 'emoji' };
    expect(scriptValue('mume.client.edit', data)).toEqual({ id: 4, title: 'Mail', 'max-size': 100 });
    expect(scriptValue('mume.client.view', 'secret')).toEqual({});
    expect(scriptJson('mume.client.view', '{"title":"T","text":"secret"}')).toBe('{"title":"T"}');
    expect(scriptValue('char.name', data)).toBe(data);
  });

  it("the scripts' gmcp cache keeps no text", () => {
    const bus = new Bus();
    const cache = new GmcpCache();
    cache.attach(bus);
    bus.emit('gmcp', { pkg: 'MUME.Client.Edit', key: 'mume.client.edit', data: { id: 1, title: 'T', text: 'secret', 'max-size': 9 } });
    expect(cache.get('mume.client.edit')!.value).toEqual({ id: 1, title: 'T', 'max-size': 9 });
  });

  it('the recorder writes Edit and View without text, and our Write as a marker', async () => {
    const bus = new Bus();
    let clock = BASE_US;
    const rec = new Recorder(bus, {
      openStore: () => RunStore.open(new IDBFactory()),
      locks: { request: (_n, _o, cb) => Promise.resolve(cb({})) },
      win: null,
      flushMs: 60_000,
      now: () => (clock += 1000),
    });
    bus.emit('conn.state', { state: 'connecting', prev: 'idle' });
    bus.emit('conn.state', { state: 'login', prev: 'connecting' });
    bus.emit('gmcp', { pkg: 'Char.Name', data: { name: 'Rasta' } });
    bus.emit('conn.state', { state: 'playing', prev: 'login' });
    await rec.idle();
    bus.emit('gmcp.raw', { pkg: 'MUME.Client.Edit', json: '{"id":2,"title":"Mail","text":"top secret","max-size":50}' });
    bus.emit('gmcp.raw', { pkg: 'MUME.Client.View', json: '{"title":"Post","text":"also secret"}' });
    bus.emit('remote.write', { id: 2, title: 'Mail', size: 11 });
    await rec.flush();
    const store = (await rec.getStore())!;
    const log = (await store.getChunks(rec.runId!)).map((c) => c.text).join('');
    expect(log).not.toContain('secret');
    expect(log).toContain('\x1bGMCP MUME.Client.Edit {"id":2,"title":"Mail","max-size":50,"size":10}');
    expect(log).toContain('\x1bGMCP MUME.Client.View {"title":"Post","size":11}');
    expect(log).toContain(`\x1bGMCP ${REMOTE_WRITE_GMCP} {"id":2,"title":"Mail","size":11}`);
    rec.dispose();
  });
});

// ---------------------------------------------------------------- sessions

interface FakePane {
  port: EditPort;
  states: [EditState, string | undefined][];
  closed: boolean;
}

function service(o: { replay?: boolean; sendOk?: boolean } = {}) {
  const bus = new Bus();
  const sent: [string, unknown][] = [];
  const sys: string[] = [];
  const panes: FakePane[] = [];
  const views: { title: string; text: string; closed: boolean }[] = [];
  const writes: unknown[] = [];
  bus.on('remote.write', (w) => writes.push(w));
  let replay = o.replay ?? false;
  const ui: RemoteUi = {
    openEdit(port) {
      const p: FakePane = { port, states: [], closed: false };
      panes.push(p);
      return { setState: (s, n) => void p.states.push([s, n]), close: () => void (p.closed = true) };
    },
    openView(req) {
      const v = { ...req, closed: false };
      views.push(v);
      return { close: () => void (v.closed = true) };
    },
    dispose() {},
  };
  const svc = new RemoteEditService({
    bus,
    send: (pkg, data) => {
      if (o.sendOk === false) return false;
      sent.push([pkg, data]);
      return true;
    },
    isReplay: () => replay,
    sys: (t) => void sys.push(t),
    loadUi: () => Promise.resolve(ui),
  });
  const gmcp = (pkg: string, data: unknown): void => bus.emit('gmcp', { pkg, key: pkg.toLowerCase(), data });
  const tick = () => new Promise((r) => setTimeout(r, 0));
  return { bus, svc, sent, sys, panes, views, writes, gmcp, tick, setReplay: (r: boolean) => (replay = r) };
}

describe('the session model', () => {
  it('Edit opens an editor; submit sends Write with a trailing newline; true closes it', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { id: 5, title: 'Mail', text: 'Hi', 'max-size': 100 });
    await t.tick();
    expect(t.panes).toHaveLength(1);
    expect(t.panes[0]!.port.request).toMatchObject({ id: 5, title: 'Mail', text: 'Hi' });
    expect(t.panes[0]!.port.submit('Hej é\r\nbye')).toBe(true);
    expect(t.sent).toEqual([['MUME.Client.Write', { id: 5, text: 'Hej é\nbye\n' }]]);
    expect(t.writes).toEqual([{ id: 5, title: 'Mail', size: 11 }]);
    expect(t.panes[0]!.states).toEqual([['sending', undefined]]);
    // A second submit while one is out: nothing.
    expect(t.panes[0]!.port.submit('again')).toBe(false);
    t.gmcp('MUME.Client.Write', { id: 5, result: true });
    expect(t.panes[0]!.closed).toBe(true);
    expect(t.svc.sessions()).toEqual([]);
    expect(t.sys).toEqual([]);
  });

  it('a refused Write is a system message and leaves the editor open', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { id: 1, title: 'Note', text: '' });
    await t.tick();
    t.panes[0]!.port.submit('x');
    t.gmcp('MUME.Client.Write', { id: 1, result: 'Text too long.' });
    expect(t.sys).toEqual(['Remote editing: MUME did not take "Note": Text too long.']);
    expect(t.panes[0]!.closed).toBe(false);
    expect(t.panes[0]!.states.at(-1)).toEqual(['open', 'Text too long.']);
    expect(t.svc.sessions()).toEqual([{ id: 1, title: 'Note', state: 'open' }]);
    // It can be sent again.
    expect(t.panes[0]!.port.submit('y')).toBe(true);
  });

  it('a reply without an id answers the oldest waiting edit', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { id: 1, text: '' });
    t.gmcp('MUME.Client.Edit', { id: 2, text: '' });
    await t.tick();
    t.panes[1]!.port.submit('b');
    t.gmcp('MUME.Client.Write', { result: true });
    expect(t.panes[1]!.closed).toBe(true);
    expect(t.panes[0]!.closed).toBe(false);
  });

  it('cancel sends CancelEdit and closes; a failed cancel is a system message', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { id: 3, title: 'Desc', text: 'x' });
    await t.tick();
    t.panes[0]!.port.cancel();
    expect(t.sent).toEqual([['MUME.Client.CancelEdit', { id: 3 }]]);
    expect(t.panes[0]!.closed).toBe(true);
    t.gmcp('MUME.Client.CancelEdit', { id: 3, result: 'No such edit.' });
    expect(t.sys).toEqual(['Remote editing: MUME could not cancel "Desc": No such edit.']);
    expect(t.svc.sessions()).toEqual([]);
  });

  it('MUME.Client.Error is shown; a Write waiting for a reply is editable again', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { id: 3, text: 'x' });
    await t.tick();
    t.panes[0]!.port.submit('x');
    t.gmcp('MUME.Client.Error', { message: 'Bad id.' });
    expect(t.sys).toEqual(['Remote editing error from MUME: Bad id.']);
    expect(t.panes[0]!.states.at(-1)).toEqual(['open', 'Bad id.']);
  });

  it('an Edit without a valid id is ignored with a system message', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { title: 'Mail', text: 'x' });
    t.gmcp('MUME.Client.Edit', { id: -2, text: 'x' });
    await t.tick();
    expect(t.panes).toEqual([]);
    expect(t.sys).toHaveLength(2);
    expect(t.sys[0]).toMatch(/no valid id; ignored/);
  });

  it('disconnect: editors stay marked; nothing is sent, also after a reconnect', async () => {
    const t = service();
    t.gmcp('MUME.Client.Edit', { id: 9, text: 'x' });
    await t.tick();
    t.bus.emit('conn.state', { state: 'disconnected', prev: 'playing' });
    expect(t.panes[0]!.states).toEqual([['disconnected', undefined]]);
    expect(t.panes[0]!.closed).toBe(false);
    t.bus.emit('conn.state', { state: 'connecting', prev: 'disconnected' });
    t.bus.emit('conn.state', { state: 'login', prev: 'connecting' });
    t.bus.emit('conn.state', { state: 'playing', prev: 'login' });
    expect(t.panes[0]!.port.submit('y')).toBe(false);
    t.panes[0]!.port.cancel();
    expect(t.sent).toEqual([]);
    expect(t.panes[0]!.closed).toBe(true);
  });

  it('a Write that cannot be sent marks the editor disconnected', async () => {
    const t = service({ sendOk: false });
    t.gmcp('MUME.Client.Edit', { id: 9, text: 'x' });
    await t.tick();
    expect(t.panes[0]!.port.submit('y')).toBe(false);
    expect(t.panes[0]!.states).toEqual([['disconnected', undefined]]);
  });

  it('View opens a viewer, several at once', async () => {
    const t = service();
    t.gmcp('MUME.Client.View', { title: 'Post 3', text: 'Hello\n' });
    t.gmcp('MUME.Client.View', { text: 'Other' });
    await t.tick();
    expect(t.views.map((v) => v.title)).toEqual(['Post 3', '']);
    expect(t.sent).toEqual([]);
  });

  it('a replay opens nothing and prints only markers', async () => {
    const t = service({ replay: true });
    t.gmcp('MUME.Client.Edit', { id: 1, title: 'Mail', text: 'secret' });
    t.gmcp('MUME.Client.View', { title: 'Post', text: 'secret' });
    t.gmcp('MUME.Client.View', { text: 'secret' });
    await t.tick();
    expect(t.panes).toEqual([]);
    expect(t.views).toEqual([]);
    expect(t.sys).toEqual(['[edited: Mail]', '[viewed: Post]', '[viewed]']);
    expect(t.sent).toEqual([]);
  });

  it('an editor that cannot load cancels the edit', async () => {
    const bus = new Bus();
    const sent: [string, unknown][] = [];
    const sys: string[] = [];
    new RemoteEditService({ bus, send: (p, d) => (sent.push([p, d]), true), isReplay: () => false, sys: (s) => void sys.push(s), loadUi: () => Promise.reject(new Error('offline')) });
    bus.emit('gmcp', { pkg: 'MUME.Client.Edit', key: 'mume.client.edit', data: { id: 4, text: '' } });
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toEqual([['MUME.Client.CancelEdit', { id: 4 }]]);
    expect(sys[0]).toMatch(/could not load \(offline\)/);
  });
});

// -------------------------------------------------------- the live App

const apps: App[] = [];
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  document.body.innerHTML = '';
});

function live() {
  const root = document.createElement('div');
  document.body.append(root);
  const sched = new FakeScheduler();
  const sock = new FakeSocket();
  const app = new App({
    root,
    socketFactory: () => sock,
    scheduler: sched,
    now: () => 1_790_000_000_000 + sched.now(),
    recorder: { openStore: () => RunStore.open(new IDBFactory()), locks: { request: (_n, _o, cb) => Promise.resolve(cb({})) }, win: null, flushMs: 60_000 },
    requestFrame: () => {},
    paneRequestFrame: () => {},
    paneDb: null,
    clockStorage: null,
  });
  apps.push(app);
  const heard: string[] = [];
  app.bus.on('sys.message', (m) => heard.push(m.text));
  app.bus.on('text.line', (l) => heard.push(l.text));
  app.bus.on('text.display', (d) => heard.push(d.line.text));
  const frame = (...parts: (string | number[])[]): void => sock.data(parts.flatMap((p) => (typeof p === 'string' ? wire(p) : p)));
  return { app, sock, heard, frame };
}

const gmcpFrame = (pkg: string, data: unknown): number[] => sb(201, utf8(`${pkg} ${JSON.stringify(data)}`));

describe('in the App', () => {
  it('a replayed run with Edit / View text shows markers only, and a profile event sees no text', async () => {
    const t = live();
    expect(t.app.applyProfile('#event {IAC SB GMCP} {#showme gmcp-event %0 %1}\n').ok).toBe(true);
    const log = makeLog(BASE_US, [
      { at: 0, gmcp: 'Char.Name', json: { name: 'Rasta' } },
      { at: 0.5, gmcp: 'MUME.Client.Edit', json: { id: 1, title: 'Mail to Gimli', text: 'old secret body', 'max-size': 10 } },
      { at: 1, gmcp: 'MUME.Client.View', json: { title: 'Board post', text: 'viewed secret' } },
      { at: 2, in: 'Later.' },
    ]);
    t.app.startReplay(log, 'test.log', 0);
    await new Promise((r) => setTimeout(r, 50));
    const out = t.heard.join('\n');
    expect(out).toContain('[edited: Mail to Gimli]');
    expect(out).toContain('[viewed: Board post]');
    expect(out).toContain('Later.');
    expect(out).toContain('gmcp-event MUME.Client.Edit {"id":1,"title":"Mail to Gimli","max-size":10}');
    expect(out).not.toContain('secret');
    expect(t.app.cockpit.el.querySelector('.wc-re')).toBeNull();
  });

  it('the log player shows markers only, also for a run recorded with the text', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const settings = new SettingsStore({ factory: null, storage: null, win: null });
    void settings.load();
    const wall = new FakeWall();
    const host = new PlayerHost({ root, settings, wall, onClose: () => {} });
    const log = makeLog(BASE_US, [
      { at: 0, gmcp: 'Char.Name', json: { name: 'Rasta' } },
      { at: 1, gmcp: 'MUME.Client.Edit', json: { id: 1, title: 'Old mail', text: 'old secret body' } },
      { at: 2, gmcp: 'MUME.Client.View', json: { title: 'Note', size: 40 } },
      { at: 3, gmcp: REMOTE_WRITE_GMCP, json: { id: 1, title: 'Old mail', size: 16 } },
      { at: 4, in: 'Later.' },
    ]);
    host.openChain([{ meta: meta('Rasta/a', BASE_US), text: log }], [], { character: 'Rasta', level: 41 }, { autoplay: false });
    host.engine!.seek(5000);
    wall.flush();
    host.app!.output.flush();
    const out = host.app!.output.el.textContent ?? '';
    expect(out).toContain('[edited: Old mail]');
    expect(out).toContain('[viewed: Note]');
    expect(out).toContain('Later.');
    expect(out).not.toContain('secret');
    expect(out).not.toContain(REMOTE_WRITE_GMCP);
    expect(host.app!.cockpit.el.querySelector('.wc-re')).toBeNull();
    host.close();
  });

  it('a live View is recorded without its text', async () => {
    const t = live();
    t.app.connectLive();
    t.sock.open();
    t.frame([255, 251, 201]);
    t.frame(gmcpFrame('Char.Name', { name: 'Rasta' }));
    t.frame(gmcpFrame('MUME.Client.View', { title: 'Post', text: 'private words' }), 'x\r\n' + XML_PROMPT + GA);
    await t.app.recorder.idle();
    await t.app.recorder.flush();
    const store = (await t.app.recorder.getStore())!;
    const log = (await store.getChunks(t.app.recorder.runId!)).map((c) => c.text).join('');
    expect(log).toContain('\x1bGMCP MUME.Client.View {"title":"Post","size":13}');
    expect(log).not.toContain('private');
  });
});
