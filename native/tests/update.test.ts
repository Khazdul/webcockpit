import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Update, type UpdateHost } from '../core/update';

type Answer = { status: number; body?: string } | Error;
const g = globalThis as Record<string, unknown>;

function setup(o: { own?: string | null; look?: Answer; fetch?: Answer[] } = {}) {
  const now = { playing: false, menu: true, on: true, refuse: null as string | null };
  const did: string[] = [];
  const news = JSON.stringify({ version: '0.2.0', own: true, page: 'https://p' });
  let answer: Answer | undefined;
  g.host = {
    updates: () => (o.own === undefined ? JSON.stringify({ version: '0.1.0', failed: '', say: false }) : o.own),
    updateLook: () => void (did.push('look'), (answer = o.look ?? { status: 200, body: news })),
    updateFetch: () => void (did.push('fetch'), (answer = o.fetch?.shift() ?? { status: 200 })),
    updateStop: () => did.push('stop'),
    updateSoFar: () => 0.426,
    decode: (b: Uint8Array) => new TextDecoder().decode(b),
  };
  g.answered = async (start: (id: number) => void) => {
    start(1);
    if (answer instanceof Error) throw answer;
    return { status: answer!.status, body: new TextEncoder().encode(answer!.body ?? '').buffer };
  };
  const h: UpdateHost = {
    playing: () => now.playing, atMenu: () => now.menu && !now.playing, refuse: () => now.refuse, on: () => now.on,
    say: (t) => did.push(`say ${t}`), browse: (a) => did.push(`browse ${a}`), restart: () => did.push('restart'), changed: () => {},
  };
  return { u: new Update(h), now, did };
}

describe('a new version', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const later = (ms = 3000): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

  it('is told of and not fetched before the press', async () => {
    const { u, did } = setup();
    u.start();
    expect(u.line()).toBeNull();
    await later();
    expect(u.line()).toEqual({ text: 'Version 0.2.0 is here.', action: 'Update' });
    await later(9 * 3600_000);
    expect(did).toEqual(['look', 'look', 'look']);
    u.press();
    expect(u.line()).toEqual({ text: 'Fetching version 0.2.0: 42 %', action: null });
    await later(0);
    expect(did.slice(3)).toEqual(['fetch', 'restart']);
  });

  it('waits for the exit when pressed in a game, and can be let be', async () => {
    const { u, now, did } = setup();
    u.start();
    await later();
    now.playing = true;
    u.press();
    u.press();
    now.playing = false;
    u.atMenu();
    now.playing = true;
    u.press();
    await later(1000);
    expect(did).toEqual(['look']);
    now.playing = false;
    u.atMenu();
    await later(0);
    expect(did).toEqual(['look', 'fetch', 'restart']);
  });

  it('is stopped by a game, and goes on after it', async () => {
    const { u, now, did } = setup({ fetch: [{ status: 204 }] });
    u.start();
    await later();
    u.press();
    now.playing = true;
    u.entered();
    await later(10_000);
    expect(did).toEqual(['look', 'fetch', 'stop']);
    now.playing = false;
    u.atMenu();
    await later(0);
    expect(did.slice(3)).toEqual(['fetch', 'restart']);
  });

  it('never starts the app again over a page, or an editor with text in it', async () => {
    const { u, now, did } = setup();
    u.start();
    await later();
    now.refuse = 'text';
    u.press();
    expect(did).toEqual(['look', 'say text']);
    now.refuse = null;
    u.press();
    now.menu = false;
    await later(0);
    expect(did.slice(2)).toEqual(['fetch']);
    expect(u.line()?.action).toBe('Start it');
    now.menu = true;
    u.atMenu();
    expect(did.slice(2)).toEqual(['fetch', 'restart']);
  });

  it('says why it did not come, and tries again on a press', async () => {
    const { u, did } = setup({ fetch: [new Error('no answer')] });
    u.start();
    await later();
    u.press();
    await later(0);
    expect(u.line()).toEqual({ text: 'The update did not work: no answer.', action: 'Try again' });
    u.press();
    await later(0);
    expect(did).toEqual(['look', 'fetch', 'fetch', 'restart']);
  });

  it('is not asked for in an app built here, or with the switch off', async () => {
    const built = setup({ own: null });
    built.u.start();
    const off = setup();
    off.now.on = false;
    off.u.start();
    await later(99_000);
    expect([...built.did, ...off.did]).toEqual([]);
    off.now.on = true;
    off.u.turned();
    await later(0);
    expect(off.did).toEqual(['look']);
    off.now.on = false;
    off.u.turned();
    expect(off.u.line()).toBeNull();
  });

  it('that cannot be put here is only told of', async () => {
    const { u, did } = setup({ look: { status: 200, body: JSON.stringify({ version: '0.2.0', own: false, page: 'https://p' }) }, own: JSON.stringify({ version: '0.1.0', failed: '0.1.9', say: true }) });
    u.start();
    await later();
    u.press();
    expect(did).toEqual(['say Version 0.1.9 did not start here. 0.1.0 is back.', 'look', 'browse https://p']);
  });
});
