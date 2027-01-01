// A lasting block of a shared own image (stage 81 part F, ADR 0177; the
// contract is "Shared looks: blocked images" in shared/cloud/api.ts).
// Reached from worker/router.ts only after the Access check; writes need
// `X-WC: 1` and the site's own Origin (moderation.ts `guarded`).
//
//   GET    /api/admin/look-blocks                the blocks (AdminLookBlocks)
//   POST   /api/admin/look-blocks                AdminLookBlockBody: blocks one copy or an owner
//   DELETE /api/admin/look-blocks/<kind>/<id>    {note?}: the block goes
//   GET    /api/admin/look-img/<id>              the stored copy, for the admin's eyes
//
// - A block of a copy (`image`) deletes it at once: its `look_image` row and
//   R2 object, and every directory row that showed it is cleared. Its id is
//   HMAC(pepper, owner | shelf id) (ADR 0176), so the same shelf image sent
//   again has the same id: the upload (worker/lookimg.ts) refuses it with
//   403 `image_blocked` and stores nothing.
// - A block of an owner (`owner`) does the same for every copy of the owner
//   and refuses every later upload of theirs (403 `images_blocked`). The rest
//   of the directory (race, sex, library token) keeps working for them.
// - Every block and unblock goes to the admin log (`look.block-image`,
//   `look.block-owner`, `look.unblock-image`, `look.unblock-owner`; the
//   moderation filter), in the same transaction as the change.
// - Delete account takes the owner's blocks (worker/deletion.ts): a new
//   account is a new owner, so a block could never apply to it.
import {
  type AdminLookBlock,
  type AdminLookBlocks,
  LOOK_BLOCK_KINDS,
  LOOK_BLOCK_NOTE_MAX,
  LOOK_IMAGE_ID_PATTERN,
  LOOK_NAME_PATTERN,
  LOOK_OWNER_PATTERN,
  LOOK_SHARED_IMAGE_TYPES,
  type LookBlockKind,
} from '../shared/cloud/api.ts';
import { sealedBatch } from './auditlog.ts';
import { lookCount } from './lookdir-admin.ts';
import { LOOK_IMAGE_PREFIX, dropObjects } from './lookimg.ts';
import { bodyOf, guarded, noteOf } from './moderation.ts';
import { type D1, type Deps, type Env, error, isOneOf, json } from './runtime.ts';

const BLOCKS_PATH = '/api/admin/look-blocks';
const IMG_PREFIX = '/api/admin/look-img/';

type AdminHandler = (request: Request, env: Env, url: URL, deps: Deps, who: string) => Promise<Response>;

const NO_CONTENT = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const noContent = (): Response => new Response(null, { status: 204, headers: NO_CONTENT });

/**
 * Why an upload by `owner` that makes the copy `id` is refused, or null:
 * `images_blocked` (every image of the owner) before `image_blocked` (this copy).
 */
export async function blockedUpload(db: D1, owner: string, id: string): Promise<'image_blocked' | 'images_blocked' | null> {
  const row = await db
    .prepare("SELECT kind FROM look_block WHERE (kind = 'owner' AND id = ?1) OR (kind = 'image' AND id = ?2) ORDER BY kind DESC LIMIT 1")
    .bind(owner, id)
    .first<{ kind: LookBlockKind }>();
  if (!row) return null;
  return row.kind === 'owner' ? 'images_blocked' : 'image_blocked';
}

/** The SQL condition (on `look_image i`) that a copy is blocked: the GET serves none of them. */
export const BLOCKED_COPY = "EXISTS (SELECT 1 FROM look_block b WHERE (b.kind = 'image' AND b.id = i.id) OR (b.kind = 'owner' AND b.id = i.owner))";

// --- GET /api/admin/look-blocks ---

async function list(_request: Request, _env: Env, db: D1): Promise<Response> {
  const { results } = await db.prepare('SELECT kind, id, name, created, note FROM look_block ORDER BY created DESC, kind, id LIMIT 500').all<AdminLookBlock>();
  return json({ blocks: results, directory: await lookCount(db) } satisfies AdminLookBlocks);
}

// --- POST /api/admin/look-blocks ---

interface Target {
  kind: LookBlockKind;
  /** The block's id: the copy's or the owner's. */
  id: string;
  owner: string;
  name: string;
}

/** What the body names: by a row's name (its image or its owner), or by a copy's id. A Response: why not. */
async function targetOf(db: D1, b: Record<string, unknown>): Promise<Target | Response> {
  const kind = b.kind;
  if (!isOneOf(LOOK_BLOCK_KINDS, kind)) return error('bad_request', 400);
  const byName = typeof b.name === 'string' && LOOK_NAME_PATTERN.test(b.name);
  const byImage = typeof b.image === 'string' && LOOK_IMAGE_ID_PATTERN.test(b.image);
  if (byName === byImage || (b.name !== undefined && !byName) || (b.image !== undefined && !byImage)) return error('bad_request', 400);
  if (byName) {
    const name = (b.name as string).toLowerCase();
    const row = await db.prepare('SELECT owner, image FROM look_dir WHERE name = ?1').bind(name).first<{ owner: string; image: string | null }>();
    if (!row) return error('not_found', 404);
    if (kind === 'owner') return { kind, id: row.owner, owner: row.owner, name };
    if (!row.image) return error('no_image', 409);
    return { kind, id: row.image, owner: row.owner, name };
  }
  const id = b.image as string;
  const copy = await db.prepare('SELECT owner FROM look_image WHERE id = ?1').bind(id).first<{ owner: string }>();
  if (!copy) return error('not_found', 404);
  const shown = await db.prepare('SELECT name FROM look_dir WHERE image = ?1 AND owner = ?2 ORDER BY name LIMIT 1').bind(id, copy.owner).first<{ name: string }>();
  const name = shown?.name ?? '';
  return kind === 'owner' ? { kind, id: copy.owner, owner: copy.owner, name } : { kind, id, owner: copy.owner, name };
}

async function block(request: Request, env: Env, db: D1, _url: URL, now: number, who: string): Promise<Response> {
  const b = await bodyOf(request, ['kind'], ['name', 'image', 'note']);
  const note = b ? noteOf(b.note) : null;
  if (!b || note === null) return error('bad_request', 400);
  const t = await targetOf(db, b);
  if (t instanceof Response) return t;
  const which = t.kind === 'image' ? "?1 = 'image' AND id = ?2" : "?1 = 'owner' AND owner = ?2";
  // The entry only when the block is new (the guard), all in one transaction.
  const results = await sealedBatch<{ id: string }>(
    env,
    db,
    { ts: now, who, action: `look.block-${t.kind}`, target: t.name || t.id, note },
    (entry) => [
      entry,
      db.prepare('INSERT INTO look_block (kind, id, owner, name, created, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (kind, id) DO NOTHING').bind(t.kind, t.id, t.owner, t.name, now, note.slice(0, LOOK_BLOCK_NOTE_MAX)),
      // Every row that shows the copy (`image`), or every row of the owner (`owner`).
      db.prepare("UPDATE look_dir SET image = NULL WHERE image IS NOT NULL AND ((?1 = 'image' AND image = ?2) OR (?1 = 'owner' AND owner = ?2))").bind(t.kind, t.id),
      db.prepare(`DELETE FROM look_image WHERE ${which} RETURNING id`).bind(t.kind, t.id),
    ],
    { where: 'NOT EXISTS (SELECT 1 FROM look_block WHERE kind = ?8 AND id = ?9)', binds: [t.kind, t.id] },
  );
  if ((results[1]?.meta.changes ?? 0) === 0) return error('already_blocked', 409);
  const gone = (results[3]?.results ?? []).map((r) => r.id);
  // R2 is not in the transaction: the copy's object goes after it (the cron catches a failure: no row names it).
  await dropObjects(env.FILES, t.kind === 'image' ? [...new Set([...gone, t.id])] : gone);
  return noContent();
}

// --- DELETE /api/admin/look-blocks/<kind>/<id> ---

function blockOf(url: URL): { kind: LookBlockKind; id: string } | null {
  const parts = url.pathname.slice(BLOCKS_PATH.length + 1).split('/');
  if (parts.length !== 2) return null;
  const [kind, id] = parts as [string, string];
  if (kind === 'image' && LOOK_IMAGE_ID_PATTERN.test(id)) return { kind, id };
  if (kind === 'owner' && LOOK_OWNER_PATTERN.test(id)) return { kind, id };
  return null;
}

async function unblock(request: Request, env: Env, db: D1, url: URL, now: number, who: string): Promise<Response> {
  const k = blockOf(url);
  if (!k) return error('not_found', 404);
  const b = await bodyOf(request, [], ['note']);
  const note = b ? noteOf(b.note) : null;
  if (!b || note === null) return error('bad_request', 400);
  const row = await db.prepare('SELECT name FROM look_block WHERE kind = ?1 AND id = ?2').bind(k.kind, k.id).first<{ name: string }>();
  if (!row) return error('not_found', 404);
  const results = await sealedBatch(
    env,
    db,
    { ts: now, who, action: `look.unblock-${k.kind}`, target: row.name || k.id, note },
    (entry) => [entry, db.prepare('DELETE FROM look_block WHERE kind = ?1 AND id = ?2').bind(k.kind, k.id)],
    { where: 'EXISTS (SELECT 1 FROM look_block WHERE kind = ?8 AND id = ?9)', binds: [k.kind, k.id] },
  );
  if ((results[1]?.meta.changes ?? 0) === 0) return error('not_found', 404);
  return noContent();
}

// --- GET /api/admin/look-img/<id> ---

/** The stored copy, whether a row of its owner shows it or not (a blocked copy is deleted, so it is not here). */
async function image(_request: Request, env: Env, db: D1, url: URL): Promise<Response> {
  const id = url.pathname.slice(IMG_PREFIX.length);
  if (!LOOK_IMAGE_ID_PATTERN.test(id)) return error('not_found', 404);
  const bucket = env.FILES;
  if (!bucket) return error('unavailable', 503);
  const row = await db.prepare('SELECT type FROM look_image WHERE id = ?1').bind(id).first<{ type: string }>();
  if (!row || !isOneOf(LOOK_SHARED_IMAGE_TYPES, row.type)) return error('not_found', 404);
  const type = row.type;
  const obj = await bucket.get(`${LOOK_IMAGE_PREFIX}${id}`);
  if (!obj) return error('not_found', 404);
  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}

/** The route of an admin block path, or undefined. */
export function lookBlockAdminRoute(path: string): Record<string, AdminHandler> | undefined {
  if (path === BLOCKS_PATH) return { GET: guarded(list), POST: guarded(block) };
  if (path.startsWith(`${BLOCKS_PATH}/`)) return { DELETE: guarded(unblock) };
  if (path.startsWith(IMG_PREFIX) && /^[^/]+$/.test(path.slice(IMG_PREFIX.length))) return { GET: guarded(image) };
  return undefined;
}
