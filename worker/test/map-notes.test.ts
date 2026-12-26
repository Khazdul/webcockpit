// The player's own notes on rooms in the sync (stage 109 session 6a, ADR
// 0220): the kind `mapNotes` is open whatever the flags, is a small item
// like the others (the same counters, limits and codes), and needs no
// migration.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_ACCOUNT_LIMITS, DEFAULT_KDF, SESSION_COOKIE, type SyncChanges, type SyncWritten } from '../../shared/cloud/api.ts';
import { toB64url } from '../bytes.ts';
import { handle } from '../router.ts';
import type { Deps } from '../runtime.ts';
import { budgetOf } from '../sync.ts';
import { T, at, emptyTables, envWith } from './helpers.ts';

const ORIGIN = 'https://example.test';
const NOW = T('2026-12-26T12:00:00Z');
const ENV = envWith({ API_LIMITER: undefined, AUTH_LIMITER: undefined });
const bytes = (n: number, fill: number): string => toB64url(Uint8Array.from({ length: n }, (_, i) => (fill * 31 + i * 7) & 255));
const blob = (n: number): Uint8Array<ArrayBuffer> => Uint8Array.from({ length: n }, (_, i) => (13 + i) & 255);
const ID = bytes(16, 5);
const siteverify: Deps['fetch'] = async () => Response.json({ success: true, hostname: 'example.com', 'error-codes': [] });

function call(method: string, path: string, o: { cookie?: string; headers?: Record<string, string>; body?: BodyInit } = {}): Promise<Response> {
  const headers: Record<string, string> = { 'cf-connecting-ip': '203.0.113.9', 'x-wc': '1', origin: ORIGIN, ...o.headers, ...(o.cookie ? { cookie: o.cookie } : {}) };
  return handle(new Request(`${ORIGIN}${path}`, { method, headers, ...(o.body !== undefined ? { body: o.body } : {}) }), ENV, at(NOW, siteverify));
}
async function signUp(): Promise<string> {
  const body = JSON.stringify({ name: 'alice', salt: bytes(16, 9), kdf: { ...DEFAULT_KDF }, authKey: bytes(32, 1), recoveryAuth: bytes(32, 2), wrapPw: bytes(61, 3), wrapRc: bytes(61, 4), label: 'Firefox on Linux', turnstile: 'ok' });
  const res = await call('POST', '/api/auth/register', { body });
  expect(res.status).toBe(201);
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? `${SESSION_COOKIE}=`;
}
const put = (cookie: string, base: number, body: Uint8Array<ArrayBuffer>, kind = 'mapNotes'): Promise<Response> =>
  call('PUT', `/api/u/sync/items/${kind}/${ID}`, { cookie, headers: { 'content-type': 'application/octet-stream', 'if-match': String(base) }, body });

beforeEach(async () => {
  await emptyTables();
});

describe('the kind mapNotes', () => {
  it('is written, changed, read back and refused on a stale rev; it counts as one small item', async () => {
    const cookie = await signUp();
    const first = await put(cookie, 0, blob(100));
    expect(first.status, await first.clone().text()).toBe(200);
    expect((await first.json()) as SyncWritten).toMatchObject({ rev: 1, usage: { items: 1, itemBytes: 100 } });
    expect((await (await put(cookie, 1, blob(140))).json()) as SyncWritten).toMatchObject({ rev: 2, usage: { items: 1, itemBytes: 140 } });
    const stale = await put(cookie, 1, blob(90));
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: 'conflict', current: { kind: 'mapNotes', rev: 2 } });
    const ch = (await (await call('GET', '/api/u/sync/changes?since=0', { cookie })).json()) as SyncChanges;
    expect(ch.items).toMatchObject([{ kind: 'mapNotes', id: ID, rev: 2, deleted: false, size: 140, blob: toB64url(blob(140)) }]);
  });

  it('has the small items’ limits; a kind nobody knows is still a 400', async () => {
    const cookie = await signUp();
    expect(budgetOf('mapNotes', DEFAULT_ACCOUNT_LIMITS)).toEqual(budgetOf('character', DEFAULT_ACCOUNT_LIMITS));
    expect((await put(cookie, 0, blob(DEFAULT_ACCOUNT_LIMITS.itemMaxBytes + 1))).status).toBe(413);
    // What a Worker from before the kind answers.
    const unknown = await put(cookie, 0, blob(10), 'roomNotes');
    expect([unknown.status, await unknown.json()]).toEqual([400, { error: 'bad_request' }]);
  });
});
