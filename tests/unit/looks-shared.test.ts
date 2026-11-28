// @vitest-environment happy-dom
// Every known token, own images shared (stage 81 part E, ADR 0176): the
// directory's pacing and its 429 pause, a row's image, the public copy's
// upload (logged in, after the report, once per session), its removal, the
// feed's `own`, the resolver's row 2, the picker's automatic look without
// it, Comm asking for its players, and the drawing of a shared image.
import { describe, expect, it } from 'vitest';
import { GameState } from '../../src/gmcp/state';
import { ASK_GAP_MS, LookDirectory, PAUSE_MS, rowOf } from '../../src/looks/directory';
import { attachDirectory } from '../../src/looks/directory-feed';
import type { OwnImages } from '../../src/looks/images';
import { autoMember, resolveMember } from '../../src/looks/resolve';
import { LooksStore } from '../../src/looks/store';
import { CommLooks, type CommLooksStore } from '../../src/panes/comm-looks';
import { lookKey } from '../../src/panes/token-model';
import { paintToken, tokenSheet } from '../../src/panes/token';
import { tokenLook } from '../../src/map/tokens-feed';
import { tokenKey } from '../../src/map/protocol';
import { DEFAULT_SETTINGS, type Settings } from '../../src/settings/types';

const IMG = 'Q2xvdWRzQ2xvdWRzQ2xvdW';
const REF = 'AAAAAAAAAAAAAAAAAAAAAA';

interface Call {
  method: string;
  url: string;
  body: unknown;
  type: string | undefined;
}

function rig(o: { space?: 'device' | 'account'; answer?: (c: Call) => { status: number; body?: unknown } } = {}) {
  const calls: Call[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  let t = 1_000_000;
  const dir = new LookDirectory({
    enabled: () => true,
    space: () => o.space ?? 'account',
    storage: null,
    now: () => t,
    idle: (fn) => fn(),
    timer: (fn, ms) => timers.push({ fn, ms }),
    uuid: () => '0b7e4d1c-3f2a-4b9e-8c1d-5e6f7a8b9c0d',
    fetch: async (url, init) => {
      const headers = init.headers as Record<string, string>;
      const type = headers['Content-Type'];
      const c: Call = { method: init.method ?? 'GET', url, body: type === 'application/json' ? JSON.parse(init.body as string) : init.body, type };
      calls.push(c);
      const a = o.answer ? o.answer(c) : { status: c.url === '/api/look/find' ? 200 : c.method === 'PUT' && c.url.startsWith('/api/u/look/image') ? 200 : 204, body: { looks: {}, image: IMG } };
      return { ok: a.status < 300, status: a.status, json: async () => a.body };
    },
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  };
  const tick = async (): Promise<void> => {
    await flush();
    for (const x of timers.splice(0)) x.fn();
    await flush();
  };
  return { dir, calls, timers, tick, flush, advance: (ms: number) => (t += ms) };
}

const names = (n: number, p = 'nm'): string[] => Array.from({ length: n }, (_, i) => `${p}${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`);
const finds = (calls: Call[]): number[] => calls.filter((c) => c.url === '/api/look/find').map((c) => (c.body as { names: string[] }).names.length);

describe('the directory asks in batches, paced', () => {
  it('a stream of new names: one call at once, the next only after the gap, 40 at most', async () => {
    const r = rig();
    r.dir.wantNames(names(10, 'aa'));
    await r.tick();
    expect(finds(r.calls)).toEqual([10]);
    // A busy channel: more names arrive soon after.
    r.advance(300);
    r.dir.wantNames(names(30, 'bb'));
    await r.tick();
    expect(finds(r.calls)).toEqual([10]);
    r.dir.wantNames(names(30, 'cc'));
    await r.tick();
    expect(finds(r.calls)).toEqual([10]);
    r.advance(ASK_GAP_MS);
    await r.tick();
    expect(finds(r.calls)).toEqual([10, 40]);
    r.advance(ASK_GAP_MS);
    await r.tick();
    expect(finds(r.calls)).toEqual([10, 40, 20]);
    // Names already answered are not asked again.
    r.dir.wantNames([...names(30, 'bb'), ...names(30, 'cc')]);
    r.advance(ASK_GAP_MS);
    await r.tick();
    expect(finds(r.calls)).toEqual([10, 40, 20]);
  });

  it('after a 429 nothing is asked for a minute', async () => {
    let status = 429;
    const r = rig({ answer: (c) => (c.url === '/api/look/find' ? { status, body: { looks: {} } } : { status: 204 }) });
    r.dir.wantNames(['Glorfindel']);
    await r.tick();
    expect(finds(r.calls)).toEqual([1]);
    status = 200;
    r.advance(ASK_GAP_MS);
    r.dir.wantNames(['Thorin']);
    await r.tick();
    await r.tick();
    expect(finds(r.calls)).toEqual([1]);
    r.advance(PAUSE_MS);
    await r.tick();
    expect(finds(r.calls)).toEqual([1, 1]);
  });

  it('a row may carry the public copy’s id; anything else there is refused', () => {
    expect(rowOf({ race: 'elf', subrace: null, sex: null, token: null, image: IMG })).toEqual({ race: 'elf', subrace: null, sex: null, token: null, image: IMG });
    expect(rowOf({ race: 'elf', subrace: null, sex: null, token: null, image: null })).toEqual({ race: 'elf', subrace: null, sex: null, token: null });
    expect(rowOf({ race: 'elf', subrace: null, sex: null, token: null, image: 'https://evil.example/x.png' })).toBeNull();
  });
});

describe('the public copy', () => {
  const me = { name: 'Rasta', race: 'human' as const, subrace: 'dunadan' as const, sex: 'male' as const, token: null, own: true };
  const copy = async () => ({ type: 'image/webp', bytes: new Uint8Array([1, 2, 3]) });

  it('logged in: after the report, the bytes with their type, once per character, image and session', async () => {
    const r = rig();
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.calls.map((c) => `${c.method} ${c.url}`)).toEqual(['PUT /api/u/look', `PUT /api/u/look/image?name=rasta&ref=${REF}`]);
    expect(r.calls[0]!.body).toMatchObject({ name: 'rasta', own: true });
    expect(r.calls[1]!.type).toBe('image/webp');
    expect(r.calls[1]!.body).toEqual(new Uint8Array([1, 2, 3]));
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.calls).toHaveLength(2);
  });

  it('a report without `own` lets the copy go: the image chosen again is sent again', async () => {
    const r = rig();
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    const { own: _, ...plain } = me;
    r.dir.report(plain);
    await r.flush();
    r.dir.report(me);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.calls.map((c) => `${c.method} ${c.url.split('?')[0]}`)).toEqual(['PUT /api/u/look', 'PUT /api/u/look/image', 'PUT /api/u/look', 'PUT /api/u/look', 'PUT /api/u/look/image']);
  });

  it('logged out: never sent (the shelf is the account’s)', async () => {
    const r = rig({ space: 'device' });
    r.dir.shareImage('Rasta', REF, copy);
    r.dir.dropImage(REF);
    await r.flush();
    expect(r.calls).toEqual([]);
  });

  it('a copy that cannot be made sends nothing; a refusal is not tried again this session', async () => {
    const r = rig({ answer: (c) => ({ status: c.url.startsWith('/api/u/look/image') ? 409 : 204, body: { error: 'no_look' } }) });
    r.dir.shareImage('Rasta', REF, async () => null);
    await r.flush();
    expect(r.calls).toEqual([]);
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.calls).toHaveLength(1);
  });

  it('an image removed from the shelf: DELETE by its shelf id; the switch off forgets what was sent', async () => {
    const r = rig();
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    r.dir.dropImage(REF);
    await r.flush();
    expect(r.calls.at(-1)).toMatchObject({ method: 'DELETE', url: `/api/u/look/image?ref=${REF}` });
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    r.dir.unshare();
    await r.flush();
    expect(r.calls.at(-1)).toMatchObject({ method: 'DELETE', url: '/api/u/look' });
    r.dir.shareImage('Rasta', REF, copy);
    await r.flush();
    expect(r.calls.filter((c) => c.method === 'PUT' && c.url.startsWith('/api/u/look/image'))).toHaveLength(3);
  });
});

describe('the feed: an own image for your character', () => {
  const gmcp = (g: GameState, pkg: string, data: unknown): void => g.take({ pkg, key: pkg.toLowerCase(), data } as never);
  function settingsOf(s: Settings) {
    let cur = s;
    const subs = new Set<(n: Readonly<Settings>, p: Readonly<Settings>) => void>();
    return {
      get: () => cur,
      set(share: boolean) {
        const prev = cur;
        cur = { ...cur, character: { ...cur.character, shareLook: share } };
        for (const f of subs) f(cur, prev);
      },
      subscribe(f: (n: Readonly<Settings>, p: Readonly<Settings>) => void) {
        subs.add(f);
        return () => subs.delete(f);
      },
    };
  }
  const shelf = (ids: string[]): OwnImages =>
    ({ ids: () => new Set(ids), bytes: () => new ArrayBuffer(4), src: () => null, subscribe: () => () => {} }) as unknown as OwnImages;

  it('reports `own` and sends the copy only with the switch on and the image on the shelf', () => {
    const g = new GameState({ storage: null });
    const looks = new LooksStore({ images: shelf([REF]) });
    const log: unknown[] = [];
    const dir = {
      report: (r: unknown) => log.push(['report', r]),
      unshare: () => log.push(['unshare']),
      wantNames: () => {},
      subscribe: () => () => {},
      shareImage: (name: string, ref: string) => log.push(['image', name, ref]),
    };
    const s = settingsOf(DEFAULT_SETTINGS);
    attachDirectory({ game: g, looks, dir, settings: s, copy: () => async () => null });
    gmcp(g, 'Char.Name', { name: 'Rasta', fullname: 'Rasta' });
    gmcp(g, 'Char.StatusVars', { race: 'Man', subrace: 'Dunadan' });
    looks.choose('Rasta', { src: 'own', id: REF }, true);
    expect(log.at(-2)).toEqual(['report', { name: 'Rasta', race: 'human', subrace: 'dunadan', sex: null, token: null, own: true }]);
    expect(log.at(-1)).toEqual(['image', 'Rasta', REF]);
    // A library look: no `own`, no image (the row lets its copy go).
    looks.choose('Rasta', { src: 'lib', id: 'human-m-ranger' }, true);
    expect(log.at(-1)).toEqual(['report', { name: 'Rasta', race: 'human', subrace: 'dunadan', sex: null, token: 'human-m-ranger' }]);
    // The switch off: the DELETE, and nothing more while it is off.
    s.set(false);
    looks.choose('Rasta', { src: 'own', id: REF }, true);
    expect(log.at(-1)).toEqual(['unshare']);
    s.set(true);
    expect(log.at(-1)).toEqual(['image', 'Rasta', REF]);
    // An image not on this device's shelf: reported as own, no copy from here.
    const n = log.length;
    looks.choose('Rasta', { src: 'own', id: 'BBBBBBBBBBBBBBBBBBBBBB' }, true);
    expect(log.slice(n)).toEqual([['report', { name: 'Rasta', race: 'human', subrace: 'dunadan', sex: null, token: null, own: true }]]);
  });
});

describe('the resolver and the panes', () => {
  const dir = { race: 'elf' as const, subrace: 'noldo' as const, sex: 'female' as const, token: 'elf-f-noldor', image: IMG };

  it('row 2: the shared own image before the library token; the automatic look leaves it out', () => {
    expect(resolveMember({ name: 'Glorfindel', npc: false, dir })).toEqual({ kind: 'pub', id: IMG, from: 'shared' });
    expect(autoMember({ name: 'Glorfindel', npc: false, dir })).toEqual({ kind: 'lib', id: 'elf-f-noldor', from: 'shared' });
    expect(autoMember({ name: 'Glorfindel', npc: false, dir: { ...dir, token: null } })).toMatchObject({ kind: 'drawn', portrait: 'noldo', sex: 'female' });
    // Your own assignment still wins; the picker's view leaves it out.
    expect(resolveMember({ name: 'Glorfindel', npc: false, dir, choice: { src: 'lib', id: 'elf-m-mage' } })).toMatchObject({ kind: 'lib', id: 'elf-m-mage' });
    expect(resolveMember({ name: 'Glorfindel', npc: false, dir, noShared: true })).toMatchObject({ kind: 'lib', id: 'elf-f-noldor' });
    expect(resolveMember({ name: 'Glorfindel', npc: false, dir, mode: 'none' })).toMatchObject({ kind: 'icon' });
  });

  it('the map gets it as a picture the worker fetches, with the library token or drawing as its fallback', () => {
    const l = tokenLook(resolveMember({ name: 'Glorfindel', npc: false, dir }));
    expect(l).toEqual({ k: 'pub', id: IMG });
    expect(tokenKey(l)).toBe(`pub:${IMG}`);
  });

  it('Group: an <img> on the public copy’s URL, cut as an own image; a failure falls to the fallback', () => {
    const disc = document.createElement('span');
    const look = resolveMember({ name: 'Glorfindel', npc: false, dir });
    paintToken(document, disc, look, autoMember({ name: 'Glorfindel', npc: false, dir }), null);
    expect(disc.dataset.look).toBe(`pub:${IMG}`);
    expect(disc.classList.contains('is-own')).toBe(true);
    expect(disc.querySelector('img')!.getAttribute('src')).toBe(`/api/look/img/${IMG}`);
    disc.querySelector('img')!.dispatchEvent(new Event('error'));
    expect(disc.dataset.look).toBe('lib:elf-f-noldor');
  });

  it('Comm: a shared picture is one CSS rule on its URL', () => {
    const sheet = tokenSheet(document);
    const disc = document.createElement('span');
    const look = resolveMember({ name: 'Glorfindel', npc: false, dir });
    sheet.paint(disc, { look, alt: autoMember({ name: 'Glorfindel', npc: false, dir }), ring: '#888' }, '');
    expect(disc.dataset.look).toBe(lookKey(look));
    expect(disc.className).toMatch(/is-own wc-tkp-\d+/);
    expect(document.querySelector('style[data-wc="token-sheet"]')!.textContent).toContain(`url("/api/look/img/${IMG}")`);
  });

  it('Comm asks the directory for every player it resolves: never an NPC, never yourself', () => {
    const wanted: string[] = [];
    const store: CommLooksStore = { lookFor: () => null, ownIds: () => null, ownSrc: () => null, dirFor: (n) => (n === 'glorfindel' ? dir : null), wantDir: (n) => wanted.push(n) };
    const tk = new CommLooks({ looks: store, library: () => null, self: () => ({ name: 'Rasta', race: 'Man', subrace: 'Dunadan', sex: 'male' }) });
    expect(tk.face('p:glorfindel')?.look).toEqual({ kind: 'pub', id: IMG, from: 'shared' });
    tk.face('p:thorin');
    tk.face('p:glorfindel');
    tk.face('n:a trained horse');
    tk.face('self');
    tk.face('p:rasta');
    expect(wanted).toEqual(['glorfindel', 'thorin']);
  });
});
