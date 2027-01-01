// The public copies of own images (stage 81 part E, ADR 0176; the contract
// is "Shared looks" in shared/cloud/api.ts). An own image a player chose for
// a character is shown to other players as its token: the account's client
// sends a small square copy, re-encoded on the device (no metadata), and
// the directory row of the character names it.
//
//   PUT    /api/u/look/image?name=<name>&ref=<shelf id>   the bytes   the account (worker/auth.ts)
//   DELETE /api/u/look/image?ref=<shelf id>                           the account
//   GET    /api/look/img/<id>                                         anonymous
//
// - The copy's id is HMAC(AUTH_PEPPER, "wc-look-img|" + owner + "|" + ref),
//   22 characters of base64url: nobody can guess it, and the same image of
//   the same owner keeps its URL when it is sent again (so the other
//   players' cached answers and pictures stay good).
// - Only the row's owner sets its image (409 `no_look` without a row,
//   `look_owned` when another owner holds it). A report whose look is not
//   an own image clears it (worker/lookdir.ts `store`), as does a take-over.
// - The object is R2 `look/<id>` with its type; the row `look_image` holds
//   the id, the owner, the type and the size. A copy no row of its owner
//   names any more goes at once (`dropUnused`); the switch off and Delete
//   account take every copy of the owner; the daily cron deletes what a
//   failure left (`sweepLookImages`).
// - The GET serves a copy only while a row of its owner shows it, with long
//   immutable caching (a new picture is a new id), `noindex`, `nosniff`, its
//   own type and a CSP that runs nothing. Nothing of a request is logged.
// - Stage 81 part F (ADR 0177, worker/lookblock.ts): an upload that would
//   make a blocked copy, or comes from a blocked owner, is refused (403
//   `image_blocked` / `images_blocked`) and stores nothing; the GET never
//   serves a blocked copy (the block deleted it anyway).
import {
  LOOK_IMAGE_ID_PATTERN,
  LOOK_IMAGE_REF_PATTERN,
  LOOK_IMAGE_URL_PREFIX,
  LOOK_NAME_PATTERN,
  LOOK_SHARED_IMAGE_MAX_BYTES,
  LOOK_SHARED_IMAGE_MAX_PX,
  LOOK_SHARED_IMAGE_MIN_PX,
  LOOK_SHARED_IMAGE_TYPES,
  type LookImageAnswer,
  type LookSharedImageType,
} from '../shared/cloud/api.ts';
import { addressKey } from './address.ts';
import { HOUR_MS } from './attempts.ts';
import { hmac, toB64url, utf8 } from './bytes.ts';
import { flags } from './flags.ts';
import type { LookCtx } from './lookdir.ts';
import { accountLookOwner, reportAllowed } from './lookdir.ts';
import type { D1, Deps, Env, R2 } from './runtime.ts';
import { error, isOneOf, json } from './runtime.ts';
import type { Authed } from './sessions.ts';
import { BLOCKED_COPY, blockedUpload } from './lookblock.ts';
import { readBytesCapped } from './stats.ts';

export const LOOK_IMAGE_USER_PATH = '/api/u/look/image';
/** The R2 prefix of the copies. */
export const LOOK_IMAGE_PREFIX = 'look/';
const keyOf = (id: string): string => `${LOOK_IMAGE_PREFIX}${id}`;

export function isLookImagePath(path: string): boolean {
  return path.startsWith(LOOK_IMAGE_URL_PREFIX);
}

/** A copy's id: a keyed hash of its owner and the shelf's id, 22 characters. */
export async function lookImageId(pepper: string, owner: string, ref: string): Promise<string> {
  return toB64url(await hmac(utf8(pepper), `wc-look-img|${owner}|${ref}`)).slice(0, 22);
}

// --- What a picture is ---

export interface ImageInfo {
  type: LookSharedImageType;
  width: number;
  height: number;
}

const u16be = (b: Uint8Array, i: number): number => (b[i]! << 8) | b[i + 1]!;
const u32be = (b: Uint8Array, i: number): number => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
const u24le = (b: Uint8Array, i: number): number => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
const ascii = (b: Uint8Array, i: number, n: number): string => String.fromCharCode(...b.subarray(i, i + n));

/**
 * The type and size of a still picture read from its first bytes, or null:
 * not a PNG, WebP or JPEG we take. Refused: an animated WebP, a WebP that
 * says it carries EXIF or XMP, a JPEG with an APP1 segment (EXIF, XMP) — a
 * copy the client made on a canvas has none of them.
 */
export function imageInfo(b: Uint8Array): ImageInfo | null {
  if (b.length >= 24 && u32be(b, 0) === 0x89504e47 && u32be(b, 4) === 0x0d0a1a0a && ascii(b, 12, 4) === 'IHDR') {
    return { type: 'image/png', width: u32be(b, 16), height: u32be(b, 20) };
  }
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    // The RIFF size is the file's, less its first 8 bytes.
    if (u24le(b, 4) + b[7]! * 0x1000000 + 8 !== b.length) return null;
    const chunk = ascii(b, 12, 4);
    if (chunk === 'VP8 ') {
      if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
      return { type: 'image/webp', width: (b[26]! | (b[27]! << 8)) & 0x3fff, height: (b[28]! | (b[29]! << 8)) & 0x3fff };
    }
    if (chunk === 'VP8L') {
      if (b[20] !== 0x2f) return null;
      const bits = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24);
      return { type: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') {
      // Animation, XMP, EXIF.
      if ((b[20]! & (0x02 | 0x04 | 0x08)) !== 0) return null;
      return { type: 'image/webp', width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
    }
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1]!;
      if (m === 0xff) {
        i++;
        continue;
      }
      // APP1: EXIF or XMP.
      if (m === 0xe1) return null;
      const len = u16be(b, i + 2);
      if (len < 2) return null;
      // SOF0–SOF15 but DHT (C4), JPG (C8) and DAC (CC).
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'image/jpeg', width: u16be(b, i + 7), height: u16be(b, i + 5) };
      if (m === 0xda || m === 0xd9) return null;
      i += 2 + len;
    }
    return null;
  }
  return null;
}

/** A picture the directory takes: a known type that its header agrees with, a square within the sides. */
export function acceptable(info: ImageInfo | null, declared: string): info is ImageInfo {
  return !!info && info.type === declared && info.width === info.height && info.width >= LOOK_SHARED_IMAGE_MIN_PX && info.width <= LOOK_SHARED_IMAGE_MAX_PX;
}

// --- Removal ---

/** Deletes the objects of `ids` (R2 is not in D1's transaction: the cron catches a failure). */
export async function dropObjects(bucket: R2 | undefined, ids: readonly string[]): Promise<void> {
  if (!bucket || ids.length === 0) return;
  for (let i = 0; i < ids.length; i += 1000) await bucket.delete(ids.slice(i, i + 1000).map(keyOf)).catch(() => {});
}

/** The owner's copies that none of its rows shows any more go (rows and objects). */
export async function dropUnused(db: D1, bucket: R2 | undefined, owner: string): Promise<void> {
  const { results } = await db
    .prepare(
      `DELETE FROM look_image WHERE owner = ?1
         AND id NOT IN (SELECT image FROM look_dir WHERE owner = ?1 AND image IS NOT NULL)
       RETURNING id`,
    )
    .bind(owner)
    .all<{ id: string }>();
  await dropObjects(bucket, results.map((r) => r.id));
}

/** Every copy of the owner goes (the switch off). */
export async function dropAll(db: D1, bucket: R2 | undefined, owner: string): Promise<void> {
  const { results } = await db.prepare('DELETE FROM look_image WHERE owner = ?1 RETURNING id').bind(owner).all<{ id: string }>();
  await dropObjects(bucket, results.map((r) => r.id));
}

// --- /api/u/look/image (through worker/auth.ts) ---

const badRequest = (): Response => error('bad_request', 400);
const NO_CONTENT = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

async function userPut(c: LookCtx): Promise<Response> {
  const url = new URL(c.request.url);
  const name = url.searchParams.get('name') ?? '';
  const ref = url.searchParams.get('ref') ?? '';
  const declared = (c.request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!LOOK_NAME_PATTERN.test(name) || !LOOK_IMAGE_REF_PATTERN.test(ref) || !isOneOf(LOOK_SHARED_IMAGE_TYPES, declared)) return badRequest();
  const bytes = await readBytesCapped(c.request, LOOK_SHARED_IMAGE_MAX_BYTES);
  if (bytes === null) return error('image_too_large', 413);
  if (!acceptable(imageInfo(bytes), declared)) return error('bad_image', 400);
  const bucket = c.env.FILES;
  if (!bucket) return error('unavailable', 503);
  const pepper = c.env.AUTH_PEPPER ?? '';
  const owner = await accountLookOwner(pepper, (c.auth as Authed).account.id);
  if (!(await reportAllowed(c.db, pepper, owner, c.address, c.now))) return error('rate_limited', 429);
  const key = name.toLowerCase();
  const held = await c.db.prepare('SELECT owner FROM look_dir WHERE name = ?1').bind(key).first<{ owner: string }>();
  if (!held) return error('no_look', 409);
  if (held.owner !== owner) return error('look_owned', 409);
  const id = await lookImageId(pepper, owner, ref);
  // Stage 81 part F (ADR 0177): a blocked copy or owner stores nothing.
  const blocked = await blockedUpload(c.db, owner, id);
  if (blocked) return error(blocked, 403);
  const have = await c.db.prepare('SELECT 1 AS x FROM look_image WHERE id = ?1').bind(id).first();
  if (!have) {
    // The object first: a row never names a missing object.
    await bucket.put(keyOf(id), bytes, { httpMetadata: { contentType: declared } });
    await c.db
      .prepare('INSERT INTO look_image (id, owner, type, bytes, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (id) DO UPDATE SET type = excluded.type, bytes = excluded.bytes')
      .bind(id, owner, declared, bytes.length, c.now)
      .run();
  }
  await c.db.prepare('UPDATE look_dir SET image = ?1 WHERE name = ?2 AND owner = ?3').bind(id, key, owner).run();
  // The row's earlier copy, if no other row of the owner shows it.
  await dropUnused(c.db, bucket, owner);
  return json({ image: id } satisfies LookImageAnswer);
}

async function userDelete(c: LookCtx): Promise<Response> {
  const ref = new URL(c.request.url).searchParams.get('ref') ?? '';
  if (!LOOK_IMAGE_REF_PATTERN.test(ref)) return badRequest();
  const pepper = c.env.AUTH_PEPPER ?? '';
  const owner = await accountLookOwner(pepper, (c.auth as Authed).account.id);
  if (!(await reportAllowed(c.db, pepper, owner, c.address, c.now))) return error('rate_limited', 429);
  const id = await lookImageId(pepper, owner, ref);
  await c.db.prepare('UPDATE look_dir SET image = NULL WHERE owner = ?1 AND image = ?2').bind(owner, id).run();
  await dropUnused(c.db, c.env.FILES, owner);
  return new Response(null, { status: 204, headers: NO_CONTENT });
}

/** `/api/u/look/image`'s methods (auth.ts checks the flag `looks` before it). */
export const LOOK_IMAGE_USER_ROUTE: Record<string, (c: LookCtx) => Promise<Response>> = { PUT: userPut, DELETE: userDelete };

// --- GET /api/look/img/<id> ---

/** The headers of a served copy (and of its refusals: never cached long). */
const IMAGE_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** A public copy, to anyone who has its id, while a row of its owner shows it. */
export async function lookImage(request: Request, env: Env, url: URL, deps: Deps): Promise<Response> {
  const now = deps.now();
  if (!(await flags(env, now)).looks) return error('not_found', 404);
  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD') return error('method_not_allowed', 405, { Allow: 'GET, HEAD' });
  const id = url.pathname.slice(LOOK_IMAGE_URL_PREFIX.length);
  if (!LOOK_IMAGE_ID_PATTERN.test(id)) return error('not_found', 404);
  const address = addressKey(request.headers.get('cf-connecting-ip'));
  if (env.API_LIMITER && !(await env.API_LIMITER.limit({ key: `a|${address}` })).success) return error('rate_limited', 429);
  const db = env.DB;
  const bucket = env.FILES;
  if (!db || !bucket) return error('unavailable', 503);
  try {
    const row = await db
      .prepare(`SELECT i.type AS type FROM look_image i WHERE i.id = ?1 AND EXISTS (SELECT 1 FROM look_dir d WHERE d.image = i.id AND d.owner = i.owner) AND NOT ${BLOCKED_COPY}`)
      .bind(id)
      .first<{ type: string }>();
    if (!row || !isOneOf(LOOK_SHARED_IMAGE_TYPES, row.type)) return error('not_found', 404);
    const obj = await bucket.get(keyOf(id));
    if (!obj) return error('not_found', 404);
    const headers = { ...IMAGE_HEADERS, 'Content-Type': row.type, 'Content-Length': String(obj.size) };
    if (method === 'HEAD') {
      await obj.body.cancel().catch(() => {});
      return new Response(null, { status: 200, headers });
    }
    return new Response(obj.body, { status: 200, headers });
  } catch {
    return error('unavailable', 503);
  }
}

// --- The daily cron ---

/** Copies no row of their owner shows (a take-over, a pruned row, a failure half-way) go, and objects without a copy's row. */
export async function sweepLookImages(env: Env, now: number): Promise<void> {
  const db = env.DB;
  if (!db) return;
  const { results } = await db
    .prepare('DELETE FROM look_image WHERE NOT EXISTS (SELECT 1 FROM look_dir d WHERE d.image = look_image.id AND d.owner = look_image.owner) RETURNING id')
    .all<{ id: string }>();
  const bucket = env.FILES;
  if (!bucket) return;
  await dropObjects(bucket, results.map((r) => r.id));
  // Objects whose row is gone (R2 failed after D1 let go of them).
  let cursor: string | undefined;
  for (let pages = 0; pages < 20; pages++) {
    const page = await bucket.list({ prefix: LOOK_IMAGE_PREFIX, limit: 1000, ...(cursor ? { cursor } : {}) });
    // Not one stored this last hour: an upload puts its object before its row.
    const ids = page.objects.filter((o) => !o.uploaded || now - o.uploaded.getTime() > HOUR_MS).map((o) => o.key.slice(LOOK_IMAGE_PREFIX.length));
    if (ids.length) {
      const known = await db.prepare('SELECT id FROM look_image WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids)).all<{ id: string }>();
      const keep = new Set(known.results.map((r) => r.id));
      await dropObjects(bucket, ids.filter((i) => !keep.has(i)));
    }
    if (!page.truncated || !page.cursor) return;
    cursor = page.cursor;
  }
}
