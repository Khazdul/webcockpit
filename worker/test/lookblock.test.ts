// A lasting block of a shared own image (stage 81 part F, ADR 0177): the
// admin blocks one copy or every image of an owner; the copy goes at once
// (R2 and the rows), a later upload is refused and stores nothing, the
// rest of the directory keeps working; unblock; the list; the admin's view
// of a copy; the admin log; Delete account takes the blocks; the cron
// brings nothing back.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminLookBlocks, AdminLookRow, LookFindAnswer, LookImageAnswer } from '../../shared/cloud/api.ts';
import { DAILY_CRON, runCron } from '../stats.ts';
import { admin, adminEnv, adminJson, forgetAccessKeys } from './access-helpers.ts';
import { db, emptyTables, envWith, r2Keys } from './helpers.ts';
import { AUTH_KEY, call, signUp } from './share-helpers.ts';

const JSON_HEADERS = { 'content-type': 'application/json' };
const REF_A = 'AAAAAAAAAAAAAAAAAAAAAA';
const REF_B = 'BBBBBBBBBBBBBBBBBBBBBB';
const env = adminEnv({ FLAG_LOOKS: true });

const row = (name: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({ name, race: 'elf', subrace: 'noldo', sex: 'female', token: null, ...over });

function png(w: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(200);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, w);
  return b;
}

const upload = (cookie: string, name: string, ref: string): Promise<Response> =>
  call('PUT', `/api/u/look/image?name=${encodeURIComponent(name)}&ref=${encodeURIComponent(ref)}`, undefined, { cookie, headers: { 'content-type': 'image/png' }, body: png(128) });
const report = (cookie: string, name: string, over: Record<string, unknown> = {}): Promise<Response> => call('PUT', '/api/u/look', row(name, over), { cookie, headers: JSON_HEADERS });
const imageOf = async (res: Response): Promise<string> => {
  expect(res.status).toBe(200);
  return ((await res.json()) as LookImageAnswer).image;
};
const found = async (...names: string[]): Promise<LookFindAnswer['looks']> => ((await (await call('POST', '/api/look/find', { names }, { headers: JSON_HEADERS })).json()) as LookFindAnswer).looks;
const get = (id: string): Promise<Response> => call('GET', `/api/look/img/${id}`);
const copies = async (): Promise<string[]> => (await db.prepare('SELECT id FROM look_image ORDER BY id').all<{ id: string }>()).results.map((r) => r.id);
const errorOf = async (res: Response): Promise<string> => ((await res.json()) as { error: string }).error;
const blockBy = (body: Record<string, unknown>): Promise<Response> => admin('/api/admin/look-blocks', { env, body });
const blocks = async (): Promise<AdminLookBlocks['blocks']> => (await adminJson<AdminLookBlocks>('/api/admin/look-blocks', { env })).blocks;
const unblock = (kind: string, id: string, body: Record<string, unknown> = {}): Promise<Response> => admin(`/api/admin/look-blocks/${kind}/${id}`, { env, method: 'DELETE', body });
const log = async (): Promise<{ action: string; target: string; note: string }[]> =>
  (await db.prepare('SELECT action, target, note FROM admin_log ORDER BY id').all<{ action: string; target: string; note: string }>()).results;

beforeEach(async () => {
  await emptyTables();
  forgetAccessKeys();
});

describe('blocking one image', () => {
  it('deletes the copy at once, clears every row that shows it, and refuses the same image again', async () => {
    const alice = await signUp('alice');
    await report(alice, 'Rasta', { own: true });
    await report(alice, 'Dubb', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    await upload(alice, 'Dubb', REF_A);
    // The admin sees the row's image and its copy (through Access, never cached).
    const seen = await adminJson<AdminLookRow>('/api/admin/look/rasta', { env });
    expect(seen.image).toBe(a);
    expect(seen.imagesBlocked).toBe(false);
    const view = await admin(`/api/admin/look-img/${a}`, { env });
    expect(view.status).toBe(200);
    expect(view.headers.get('content-type')).toBe('image/png');
    expect(view.headers.get('cache-control')).toBe('no-store');
    expect(new Uint8Array(await view.arrayBuffer())).toEqual(png(128));

    expect((await blockBy({ kind: 'image', name: 'Rasta', note: 'offensive, reported by mail' })).status).toBe(204);
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
    expect((await get(a)).status).toBe(404);
    expect((await admin(`/api/admin/look-img/${a}`, { env })).status).toBe(404);
    const f = await found('rasta', 'dubb');
    expect(f.rasta?.image).toBeNull();
    expect(f.dubb?.image).toBeNull();
    // The rest of the row stays.
    expect(f.rasta?.race).toBe('elf');
    expect(await blocks()).toEqual([{ kind: 'image', id: a, name: 'rasta', created: expect.any(Number), note: 'offensive, reported by mail' }]);

    // The player's next session sends the same shelf image: the same id, refused, nothing stored.
    await report(alice, 'Rasta', { own: true });
    const again = await upload(alice, 'Rasta', REF_A);
    expect(again.status).toBe(403);
    expect(await errorOf(again)).toBe('image_blocked');
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
    expect((await found('rasta')).rasta?.image).toBeNull();
    // Another image of theirs is not blocked.
    const b = await imageOf(await upload(alice, 'Rasta', REF_B));
    expect(b).not.toBe(a);
    expect((await get(b)).status).toBe(200);

    // Gone: blocking it again by its id finds no copy; the log has the one block.
    expect((await blockBy({ kind: 'image', image: a })).status).toBe(404);
    expect(await log()).toEqual([{ action: 'look.block-image', target: 'rasta', note: 'offensive, reported by mail' }]);
  });

  it('by the copy’s id; a second block of it is 409; unblock lets it be sent again', async () => {
    const alice = await signUp('alice');
    await report(alice, 'Rasta', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    expect((await blockBy({ kind: 'image', image: a })).status).toBe(204);
    // Blocked already (sent again by the client meanwhile does not bring it back).
    await report(alice, 'Rasta', { own: true });
    expect((await upload(alice, 'Rasta', REF_A)).status).toBe(403);
    expect((await blockBy({ kind: 'image', name: 'rasta' })).status).toBe(409);
    expect(await errorOf(await blockBy({ kind: 'image', name: 'rasta' }))).toBe('no_image');

    expect((await unblock('image', a, { note: 'appeal granted' })).status).toBe(204);
    expect(await blocks()).toEqual([]);
    expect((await unblock('image', a)).status).toBe(404);
    expect(await imageOf(await upload(alice, 'Rasta', REF_A))).toBe(a);
    expect((await get(a)).status).toBe(200);
    expect((await blockBy({ kind: 'image', name: 'rasta' })).status).toBe(204);
    expect((await blockBy({ kind: 'image', image: a })).status).toBe(404);
    expect((await log()).map((l) => l.action)).toEqual(['look.block-image', 'look.unblock-image', 'look.block-image']);
    const page = await adminJson<{ entries: { action: string }[] }>('/api/admin/log?kind=moderation', { env });
    expect(page.entries.map((e) => e.action)).toContain('look.unblock-image');
  });

  it('refuses what names nothing, a row without an image, a bad body, and writes without X-WC', async () => {
    expect((await blockBy({ kind: 'image', name: 'rasta' })).status).toBe(404);
    expect((await blockBy({ kind: 'image', image: 'C'.repeat(22) })).status).toBe(404);
    const alice = await signUp('alice');
    await report(alice, 'Rasta');
    expect((await blockBy({ kind: 'image', name: 'rasta' })).status).toBe(409);
    expect((await blockBy({ kind: 'nope', name: 'rasta' })).status).toBe(400);
    expect((await blockBy({ kind: 'image' })).status).toBe(400);
    expect((await blockBy({ kind: 'image', name: 'rasta', image: 'C'.repeat(22) })).status).toBe(400);
    expect((await blockBy({ kind: 'image', name: 'r2' })).status).toBe(400);
    expect((await blockBy({ kind: 'image', name: 'rasta', extra: 1 })).status).toBe(400);
    expect((await admin('/api/admin/look-blocks', { env, body: { kind: 'owner', name: 'rasta' }, headers: { 'Content-Type': 'application/json' } })).status).toBe(403);
    expect((await unblock('image', 'short')).status).toBe(404);
    expect((await unblock('nope', 'C'.repeat(22))).status).toBe(404);
    expect((await admin('/api/admin/look-blocks', { env, token: null })).status).not.toBe(200);
    expect((await admin('/api/admin/look-img/x', { env })).status).toBe(404);
    expect(await log()).toEqual([]);
    expect(await blocks()).toEqual([]);
  });
});

describe('blocking an owner’s images', () => {
  it('takes every copy of the owner, refuses every later image, keeps the rest of the directory working', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bobby');
    await report(alice, 'Rasta', { own: true });
    await report(alice, 'Dubb', { own: true });
    await report(bob, 'Zion', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    const b = await imageOf(await upload(alice, 'Dubb', REF_B));
    const z = await imageOf(await upload(bob, 'Zion', REF_A));
    expect((await blockBy({ kind: 'owner', name: 'Dubb' })).status).toBe(204);
    expect(await copies()).toEqual([z]);
    expect(await r2Keys('look/')).toEqual([`look/${z}`]);
    expect((await get(a)).status).toBe(404);
    expect((await get(b)).status).toBe(404);
    expect((await adminJson<AdminLookRow>('/api/admin/look/rasta', { env })).imagesBlocked).toBe(true);
    expect((await adminJson<AdminLookRow>('/api/admin/look/zion', { env })).imagesBlocked).toBe(false);

    for (const [name, ref] of [['Rasta', REF_A], ['Dubb', REF_B], ['Rasta', 'CCCCCCCCCCCCCCCCCCCCCC']] as const) {
      const res = await upload(alice, name, ref);
      expect(res.status).toBe(403);
      expect(await errorOf(res)).toBe('images_blocked');
    }
    expect(await copies()).toEqual([z]);
    // The rest of the directory: a report still works (a library token, the sex).
    expect((await report(alice, 'Rasta', { token: 'elf-f-noldor', sex: 'male' })).status).toBe(204);
    expect((await found('rasta')).rasta).toEqual({ race: 'elf', subrace: 'noldo', sex: 'male', token: 'elf-f-noldor', image: null });

    const list = await blocks();
    expect(list).toEqual([{ kind: 'owner', id: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), name: 'dubb', created: expect.any(Number), note: '' }]);
    expect(await log()).toEqual([{ action: 'look.block-owner', target: 'dubb', note: '' }]);
    expect((await blockBy({ kind: 'owner', name: 'rasta' })).status).toBe(409);

    // Unblock: their images may be shown again.
    expect((await unblock('owner', list[0]!.id)).status).toBe(204);
    await report(alice, 'Rasta', { own: true });
    expect(await imageOf(await upload(alice, 'Rasta', REF_A))).toBe(a);
    expect((await get(a)).status).toBe(200);
  });

  it('Delete account takes its blocks; the cron brings nothing back', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bobby');
    await report(alice, 'Rasta', { own: true });
    await report(bob, 'Zion', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    await imageOf(await upload(bob, 'Zion', REF_A));
    expect((await blockBy({ kind: 'image', image: a })).status).toBe(204);
    expect((await blockBy({ kind: 'owner', name: 'zion' })).status).toBe(204);
    expect((await blocks()).length).toBe(2);

    await runCron(envWith({}), DAILY_CRON, Date.now() + 2 * 3_600_000);
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
    expect((await blocks()).length).toBe(2);

    expect((await call('DELETE', '/api/u/account', { authKey: AUTH_KEY }, { cookie: alice })).status).toBe(204);
    expect((await blocks()).map((b) => b.name)).toEqual(['zion']);
    expect((await admin('/api/admin/account/bobby', { body: { action: 'delete', confirm: 'bobby' }, env })).status).toBe(204);
    expect(await blocks()).toEqual([]);
  });

  it('the switch off and on again does not lift a block', async () => {
    const alice = await signUp('alice');
    await report(alice, 'Rasta', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    expect((await blockBy({ kind: 'image', name: 'rasta' })).status).toBe(204);
    expect((await call('DELETE', '/api/u/look', undefined, { cookie: alice })).status).toBe(204);
    await report(alice, 'Rasta', { own: true });
    expect((await upload(alice, 'Rasta', REF_A)).status).toBe(403);
    expect((await blocks()).map((b) => b.id)).toEqual([a]);
  });
});
