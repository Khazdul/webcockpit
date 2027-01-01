// The public copies of own images (stage 81 part E, ADR 0176): the upload
// and its checks, ownership, the GET and its headers, every way a copy goes
// (another image, a report that is not an own image, the switch off, the
// account's deletion by the player and by the admin, a take-over, the
// cron), the flag, and what `find` answers.
import { beforeEach, describe, expect, it } from 'vitest';
import { LOOK_SHARED_IMAGE_MAX_BYTES, type LookFindAnswer, type LookImageAnswer } from '../../shared/cloud/api.ts';
import { acceptable, imageInfo } from '../lookimg.ts';
import { DAILY_CRON, runCron } from '../stats.ts';
import { admin, adminEnv, forgetAccessKeys } from './access-helpers.ts';
import { bucket, db, emptyTables, envWith, r2Keys } from './helpers.ts';
import { AUTH_KEY, DAY, NOW, call, envOf, signUp } from './share-helpers.ts';

const JSON_HEADERS = { 'content-type': 'application/json' };
const REF_A = 'AAAAAAAAAAAAAAAAAAAAAA';
const REF_B = 'BBBBBBBBBBBBBBBBBBBBBB';

const row = (name: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({ name, race: 'elf', subrace: 'noldo', sex: 'female', token: null, ...over });

/** A PNG's first bytes (the signature and IHDR) and filler: what the Worker reads of one. */
function png(w: number, h = w, size = 200): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(size);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

/** A WebP with a VP8X header (`flags`: 0x10 alpha, 0x08 EXIF, 0x02 animation) and filler. */
function webp(w: number, flags = 0x10, size = 120): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(size);
  const ascii = (at: number, s: string): void => b.set([...s].map((c) => c.charCodeAt(0)), at);
  ascii(0, 'RIFF');
  new DataView(b.buffer).setUint32(4, size - 8, true);
  ascii(8, 'WEBP');
  ascii(12, 'VP8X');
  b[20] = flags;
  const s = w - 1;
  b.set([s & 255, (s >> 8) & 255, (s >> 16) & 255, s & 255, (s >> 8) & 255, (s >> 16) & 255], 24);
  return b;
}

/** A JPEG: SOI, an APP0 (or APP1 with `exif`), a SOF0 of w × w. */
function jpeg(w: number, exif = false): Uint8Array<ArrayBuffer> {
  const app = exif ? [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0] : [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof = [0xff, 0xc0, 0, 11, 8, w >> 8, w & 255, w >> 8, w & 255, 1, 1, 0x11, 0];
  return Uint8Array.from([0xff, 0xd8, ...app, ...sof, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

const upload = (cookie: string, name: string, ref: string, bytes: Uint8Array<ArrayBuffer> = png(128), type = 'image/png', o: { env?: ReturnType<typeof envOf>; csrf?: boolean } = {}): Promise<Response> =>
  call('PUT', `/api/u/look/image?name=${encodeURIComponent(name)}&ref=${encodeURIComponent(ref)}`, undefined, { cookie, headers: { 'content-type': type }, body: bytes, ...o });
const report = (cookie: string, name: string, over: Record<string, unknown> = {}): Promise<Response> => call('PUT', '/api/u/look', row(name, over), { cookie, headers: JSON_HEADERS });
const imageOf = async (res: Response): Promise<string> => {
  expect(res.status).toBe(200);
  return ((await res.json()) as LookImageAnswer).image;
};
const found = async (...names: string[]): Promise<LookFindAnswer['looks']> => {
  const res = await call('POST', '/api/look/find', { names }, { headers: JSON_HEADERS });
  expect(res.status).toBe(200);
  return ((await res.json()) as LookFindAnswer).looks;
};
const get = (id: string, o: { env?: ReturnType<typeof envOf>; method?: string } = {}): Promise<Response> => call(o.method ?? 'GET', `/api/look/img/${id}`, undefined, o.env ? { env: o.env } : {});
const copies = async (): Promise<string[]> => (await db.prepare('SELECT id FROM look_image ORDER BY id').all<{ id: string }>()).results.map((r) => r.id);

beforeEach(async () => {
  await emptyTables();
  forgetAccessKeys();
});

describe('what a picture is', () => {
  it('reads PNG, WebP (VP8X, VP8L, VP8) and JPEG headers', () => {
    expect(imageInfo(png(128))).toEqual({ type: 'image/png', width: 128, height: 128 });
    expect(imageInfo(webp(128))).toEqual({ type: 'image/webp', width: 128, height: 128 });
    expect(imageInfo(jpeg(96))).toEqual({ type: 'image/jpeg', width: 96, height: 96 });
    // VP8L: the signature 0x2f, then 14 bits of width - 1 and of height - 1.
    const l = webp(1, 0, 40);
    l.set([0x56, 0x50, 0x38, 0x4c], 12);
    const bits = 127 | (127 << 14);
    l.set([0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255], 20);
    expect(imageInfo(l)).toEqual({ type: 'image/webp', width: 128, height: 128 });
    // VP8: the start code at 23, 14-bit sides at 26 and 28.
    const v = webp(1, 0, 40);
    v.set([0x56, 0x50, 0x38, 0x20], 12);
    v.set([0x9d, 0x01, 0x2a, 64, 0, 64, 0], 23);
    expect(imageInfo(v)).toEqual({ type: 'image/webp', width: 64, height: 64 });
  });

  it('refuses metadata, animation, a wrong RIFF size, other files', () => {
    expect(imageInfo(webp(128, 0x08))).toBeNull();
    expect(imageInfo(webp(128, 0x04))).toBeNull();
    expect(imageInfo(webp(128, 0x02))).toBeNull();
    const short = webp(128).slice(0, 100);
    expect(imageInfo(short)).toBeNull();
    expect(imageInfo(jpeg(96, true))).toBeNull();
    expect(imageInfo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(imageInfo(new Uint8Array(0))).toBeNull();
  });

  it('takes a square of 16 to 256 px whose header agrees with the declared type', () => {
    expect(acceptable(imageInfo(png(128)), 'image/png')).toBe(true);
    expect(acceptable(imageInfo(png(128)), 'image/webp')).toBe(false);
    expect(acceptable(imageInfo(png(128, 64)), 'image/png')).toBe(false);
    expect(acceptable(imageInfo(png(257)), 'image/png')).toBe(false);
    expect(acceptable(imageInfo(png(15)), 'image/png')).toBe(false);
    expect(acceptable(imageInfo(png(256)), 'image/png')).toBe(true);
  });
});

describe('PUT /api/u/look/image and GET /api/look/img/<id>', () => {
  it('stores the copy for the account’s own row; find names it; anyone can GET it, cached for good', async () => {
    const cookie = await signUp('alice');
    expect((await report(cookie, 'Rasta', { own: true })).status).toBe(204);
    const id = await imageOf(await upload(cookie, 'Rasta', REF_A, webp(128), 'image/webp'));
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(id).not.toContain(REF_A);
    expect(await found('rasta')).toEqual({ rasta: { race: 'elf', subrace: 'noldo', sex: 'female', token: null, image: id } });
    expect(await r2Keys('look/')).toEqual([`look/${id}`]);

    const res = await get(id);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(webp(128));
    expect((await get(id, { method: 'HEAD' })).status).toBe(200);
    expect((await get(id, { method: 'DELETE' })).status).toBe(405);
    // An id that is not one, or not stored.
    expect((await get('x')).status).toBe(404);
    expect((await get('C'.repeat(22))).status).toBe(404);
  });

  it('the same image sent again keeps its id; another image replaces it and the old copy goes', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    const a = await imageOf(await upload(cookie, 'Rasta', REF_A));
    expect(await imageOf(await upload(cookie, 'Rasta', REF_A))).toBe(a);
    const b = await imageOf(await upload(cookie, 'Rasta', REF_B));
    expect(b).not.toBe(a);
    expect(await copies()).toEqual([b]);
    expect(await r2Keys('look/')).toEqual([`look/${b}`]);
    expect((await get(a)).status).toBe(404);
  });

  it('one image for two characters is one copy; it goes when the last one lets it go', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    await report(cookie, 'Dubb', { own: true });
    const a = await imageOf(await upload(cookie, 'Rasta', REF_A));
    expect(await imageOf(await upload(cookie, 'Dubb', REF_A))).toBe(a);
    expect(await copies()).toEqual([a]);
    // Rasta's look is now a library token: the row lets go, Dubb still shows it.
    expect((await report(cookie, 'Rasta', { token: 'elf-f-noldor', own: false })).status).toBe(204);
    expect((await found('rasta')).rasta?.image).toBeNull();
    expect((await get(a)).status).toBe(200);
    // An older client's report (no `own`) is not an own image either.
    expect((await report(cookie, 'Dubb')).status).toBe(204);
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
    expect((await get(a)).status).toBe(404);
  });

  it('a report that is an own image keeps the copy', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    const a = await imageOf(await upload(cookie, 'Rasta', REF_A));
    expect((await report(cookie, 'Rasta', { own: true, sex: 'male' })).status).toBe(204);
    expect((await found('rasta')).rasta).toEqual({ race: 'elf', subrace: 'noldo', sex: 'male', token: null, image: a });
  });

  it('DELETE by the shelf’s id: the image was removed from the shelf, every row lets go', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    await report(cookie, 'Dubb', { own: true });
    const a = await imageOf(await upload(cookie, 'Rasta', REF_A));
    await upload(cookie, 'Dubb', REF_A);
    expect((await call('DELETE', `/api/u/look/image?ref=${REF_A}`, undefined, { cookie })).status).toBe(204);
    expect((await found('rasta', 'dubb')).dubb?.image).toBeNull();
    expect(await copies()).toEqual([]);
    expect((await get(a)).status).toBe(404);
    expect((await call('DELETE', '/api/u/look/image?ref=bad', undefined, { cookie })).status).toBe(400);
  });

  it('only the row’s owner sets its image', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bobby');
    expect((await upload(alice, 'Rasta', REF_A)).status).toBe(409);
    await report(alice, 'Rasta', { own: true });
    const res = await upload(bob, 'Rasta', REF_A);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('look_owned');
    // A logged-out report never carries an image, whatever it says.
    const key = '0b7e4d1c-3f2a-4b9e-8c1d-5e6f7a8b9c0d';
    expect((await call('PUT', '/api/look', { key, ...row('Dubb'), own: true }, { headers: JSON_HEADERS })).status).toBe(204);
    expect((await found('dubb')).dubb?.image).toBeNull();
    // A session, the site's own origin and X-WC.
    expect((await upload('', 'Rasta', REF_A)).status).toBe(401);
    expect((await upload(alice, 'Rasta', REF_A, png(128), 'image/png', { csrf: false })).status).toBe(403);
    expect(await copies()).toEqual([]);
  });

  it('refuses what is not a small square picture of its declared type', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    expect((await upload(cookie, 'Rasta', REF_A, png(128), 'image/webp')).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, png(128), 'image/svg+xml')).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, png(300))).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, png(128, 100))).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, webp(128, 0x18), 'image/webp')).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, jpeg(128, true), 'image/jpeg')).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, png(128, 128, LOOK_SHARED_IMAGE_MAX_BYTES + 1))).status).toBe(413);
    expect((await upload(cookie, 'Rasta', 'short')).status).toBe(400);
    expect((await upload(cookie, 'R2', REF_A)).status).toBe(400);
    expect((await upload(cookie, 'Rasta', REF_A, jpeg(128), 'image/jpeg')).status).toBe(200);
    expect((await upload(cookie, 'Rasta', REF_A, png(128, 128, LOOK_SHARED_IMAGE_MAX_BYTES))).status).toBe(200);
  });

  it('the switch off removes the rows and every copy', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    const a = await imageOf(await upload(cookie, 'Rasta', REF_A));
    expect((await call('DELETE', '/api/u/look', undefined, { cookie })).status).toBe(204);
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
    expect((await get(a)).status).toBe(404);
  });

  it('deleting the account removes its copies, the player’s deletion and the admin’s', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bobby');
    await report(alice, 'Rasta', { own: true });
    await report(bob, 'Dubb', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    const b = await imageOf(await upload(bob, 'Dubb', REF_A));
    expect(a).not.toBe(b);
    expect((await call('DELETE', '/api/u/account', { authKey: AUTH_KEY }, { cookie: alice })).status).toBe(204);
    expect(await copies()).toEqual([b]);
    expect(await r2Keys('look/')).toEqual([`look/${b}`]);
    expect((await admin('/api/admin/account/bobby', { body: { action: 'delete', confirm: 'bobby' }, env: adminEnv({ FLAG_LOOKS: true }) })).status).toBe(204);
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
  });

  it('a take-over by another owner clears the image; the cron deletes the unshown copy and stray objects', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bobby');
    await report(alice, 'Rasta', { own: true });
    const a = await imageOf(await upload(alice, 'Rasta', REF_A));
    // Thirty days and more without a refresh: bob may take the name over.
    expect((await call('PUT', '/api/u/look', row('Rasta', { own: true }), { cookie: bob, headers: JSON_HEADERS, now: NOW + 31 * DAY })).status).toBe(204);
    expect((await found('rasta')).rasta?.image).toBeNull();
    expect((await get(a)).status).toBe(404);
    // A stray object (R2 kept it after D1 let go), stored long enough ago.
    await bucket.put('look/StrayStrayStrayStray00', new Uint8Array([1]));
    await runCron(envWith({}), DAILY_CRON, Date.now() + 2 * 3_600_000);
    expect(await copies()).toEqual([]);
    expect(await r2Keys('look/')).toEqual([]);
  });

  it('the flag off: every route answers 404', async () => {
    const cookie = await signUp('alice');
    await report(cookie, 'Rasta', { own: true });
    const a = await imageOf(await upload(cookie, 'Rasta', REF_A));
    const env = envOf({ FLAG_LOOKS: false });
    expect((await get(a, { env })).status).toBe(404);
    expect((await upload(cookie, 'Rasta', REF_A, png(128), 'image/png', { env })).status).toBe(404);
  });
});
