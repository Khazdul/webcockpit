// The admin's moderation API (spec §7.9, ADR 0148, ADR 0154 "Admin"; the
// contract is the admin's side of "Share links" in shared/cloud/api.ts).
// Reached from worker/router.ts only after the Access check (access.ts);
// writes need `X-WC: 1` and the site's own `Origin`, as the flag switch.
// Not behind the flag `share`: the admin can still clean up with it off.
//
//   GET  /api/admin/reports              open reports by item, the published runs' and the community's totals
//   GET  /api/admin/hidden               every hidden run, comment and note (stage 105)
//   POST /api/admin/pub/<id>             {action: hide|restore|dismiss|delete, note?} → 204
//   POST /api/admin/account/<name>       {action: suspend|restore|delete|end-sessions, confirm?, note?} → 204
//   GET  /api/admin/pub/<id>             PubMeta, also of a hidden run
//   GET  /api/admin/pub/<id>/payload     its payload, also of a hidden run
//   POST /api/admin/comment/<id>         {action: hide|restore|dismiss|delete, note?} → 204 (stage 65)
//   POST /api/admin/note/<id>            the same for a note on Random Runes (stage 65)
//
// Every action writes `admin_log(ts, who, action, target, note)` in the
// same transaction, sealed (worker/auditlog.ts `sealedBatch`, stage 66);
// `who` is an HMAC of the Access e-mail (under AUTH_PEPPER), never the
// address. The log itself is read by worker/panel.ts (`GET /api/admin/log`). An action on a run marks its reports
// handled; deleting an account marks the reports on its runs handled.
import {
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_HIDDEN_MAX,
  ADMIN_ITEM_ACTIONS,
  COMMUNITY_ID_PATTERN,
  ADMIN_PUB_ACTIONS,
  type AdminHidden,
  type AdminHiddenItem,
  type AdminReportItem,
  type AdminReports,
  PUB_ID_PATTERN,
  type PubState,
  REPORT_TEXT_MAX,
  type ReportKind,
  type ReportReason,
} from '../shared/cloud/api.ts';
import { accountByKey, hasKeys, nameOf } from './accounts.ts';
import { sameSite } from './auth.ts';
import { type LogLine, sealedBatch } from './auditlog.ts';
import { hmac, sha256, toB64url, utf8 } from './bytes.ts';
import { SEEN_SQL, seenOf, stateChange } from './community.ts';
import { accountLookOwner } from './lookdir.ts';
import { afterDeletion, deletedBy, deletionBatch } from './deletion.ts';
import { ended } from './sessions.ts';
import { dropObjects, keyOf, payloadResponse, pubMeta, pubWithSender, textOf, tombstones } from './pub.ts';
import { type D1, type D1Statement, type Deps, type Env, dayStart, error, json, publicChange, utcDay } from './runtime.ts';
import { readCapped } from './stats.ts';

const MAX_ACTION_BYTES = 4096;
/** Items the report queue lists at most. */
const QUEUE_MAX = 200;

const PUB_PREFIX = '/api/admin/pub/';
const ACCOUNT_PREFIX = '/api/admin/account/';
const ITEM_PREFIXES = { comment: '/api/admin/comment/', note: '/api/admin/note/' } as const;

const done = (): Response => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

/** What the log keeps of the admin: a hash of the e-mail. */
export async function whoOf(env: Env, email: string): Promise<string> {
  const pepper = env.AUTH_PEPPER ?? '';
  const mac = pepper.length >= 16 ? await hmac(utf8(pepper), `wc-admin|${email}`) : await sha256(utf8(`wc-admin|${email}`));
  return toB64url(mac).slice(0, 22);
}

export async function bodyOf(request: Request, required: string[], optional: string[]): Promise<Record<string, unknown> | null> {
  const text = await readCapped(request, MAX_ACTION_BYTES);
  let b: unknown = null;
  try {
    b = text === null ? null : JSON.parse(text);
  } catch {
    b = null;
  }
  return hasKeys(b, required, optional) ? b : null;
}

/** An action's note: text of at most REPORT_TEXT_MAX characters, '' when absent; null when it is not one. */
export function noteOf(v: unknown): string | null {
  return v === undefined ? '' : textOf(v, 0, REPORT_TEXT_MAX, { newlines: true });
}

export function isModerationPath(path: string): boolean {
  return (
    path === '/api/admin/reports' ||
    path === '/api/admin/hidden' ||
    path.startsWith(PUB_PREFIX) ||
    path.startsWith(ACCOUNT_PREFIX) ||
    path.startsWith(ITEM_PREFIXES.comment) ||
    path.startsWith(ITEM_PREFIXES.note)
  );
}

type AdminHandler = (request: Request, env: Env, url: URL, deps: Deps, who: string) => Promise<Response>;

/** The route of a moderation path: method → handler, or undefined (404). */
export function moderationRoute(path: string): Record<string, AdminHandler> | undefined {
  if (path === '/api/admin/reports') return { GET: guarded(reports) };
  if (path === '/api/admin/hidden') return { GET: guarded(hidden) };
  if (path.startsWith(PUB_PREFIX)) {
    const rest = path.slice(PUB_PREFIX.length);
    if (/^[^/]+$/.test(rest)) return { GET: guarded(pubGet), POST: guarded(pubAction) };
    if (/^[^/]+\/payload$/.test(rest)) return { GET: guarded(pubPayload) };
    return undefined;
  }
  if (path.startsWith(ACCOUNT_PREFIX) && /^[^/]+$/.test(path.slice(ACCOUNT_PREFIX.length))) return { POST: guarded(accountAction) };
  for (const kind of ['comment', 'note'] as const) {
    const prefix = ITEM_PREFIXES[kind];
    if (path.startsWith(prefix) && /^[^/]+$/.test(path.slice(prefix.length))) return { POST: guarded((...a) => itemAction(kind, ...a)) };
  }
  return undefined;
}

/** The database, the CSRF rule on writes, and a failing database as 503. */
export function guarded(h: (request: Request, env: Env, db: D1, url: URL, now: number, who: string) => Promise<Response>): AdminHandler {
  return async (request, env, url, deps, who) => {
    if (request.method !== 'GET' && request.method !== 'HEAD' && !sameSite(request, url)) return error('forbidden', 403);
    const db = env.DB;
    if (!db) return error('unavailable', 503);
    try {
      return await h(request, env, db, url, deps.now(), who);
    } catch {
      return error('unavailable', 503);
    }
  };
}

// --- GET /api/admin/reports ---

async function reports(_request: Request, _env: Env, db: D1, _url: URL, now: number): Promise<Response> {
  // The queue in one query (review fix CR8): runs, comments (with their
  // run) and notes, each with the reported text, ordered and cut together.
  const open = 'r.handled = 0 GROUP BY r.kind, r.target';
  const counts = 'r.kind, r.target, COUNT(DISTINCT r.account) AS reporters, MAX(r.created) AS newest';
  const [queue, reasons, texts, totals, seen] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT ${counts}, p.title, p.state, p.hidden_reason, COALESCE(a.name, '') AS sender, NULL AS content, NULL AS pub
         FROM report r JOIN publication p ON r.kind = 'run' AND p.id = r.target LEFT JOIN account a ON a.id = p.account
         WHERE p.state IN ('active', 'hidden') AND ${open}
         UNION ALL
         SELECT ${counts}, COALESCE(p.title, '') AS title, c.state, c.hidden_reason, COALESCE(a.name, '') AS sender, c.text AS content, c.publication AS pub
         FROM report r JOIN comment c ON r.kind = 'comment' AND c.id = r.target
         LEFT JOIN publication p ON p.id = c.publication LEFT JOIN account a ON a.id = c.account
         WHERE c.state IN ('active', 'hidden') AND ${open}
         UNION ALL
         SELECT ${counts}, '' AS title, n.state, n.hidden_reason, COALESCE(a.name, '') AS sender, n.text AS content, NULL AS pub
         FROM report r JOIN note n ON r.kind = 'note' AND n.id = r.target LEFT JOIN account a ON a.id = n.account
         WHERE n.state IN ('active', 'hidden') AND ${open}
         ORDER BY reporters DESC, newest DESC LIMIT ?1`,
      )
      .bind(QUEUE_MAX),
    db.prepare('SELECT kind, target, reason, COUNT(*) AS n FROM report WHERE handled = 0 GROUP BY kind, target, reason'),
    // The newest text of each item's open reports.
    db.prepare(
      `SELECT kind, target, text FROM report r WHERE handled = 0 AND text <> ''
       AND created = (SELECT MAX(created) FROM report q WHERE q.handled = 0 AND q.text <> '' AND q.kind = r.kind AND q.target = r.target)`,
    ),
    db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN state IN ('active', 'hidden') THEN 1 ELSE 0 END), 0) AS count,
                COALESCE(SUM(CASE WHEN state IN ('active', 'hidden') THEN bytes ELSE 0 END), 0) AS bytes,
                COALESCE(SUM(CASE WHEN state <> 'pending' AND created >= ?1 THEN 1 ELSE 0 END), 0) AS today
         FROM publication`,
      )
      .bind(dayStart(utcDay(now))),
    db.prepare(SEEN_SQL),
  ]);
  const key = (r: Record<string, unknown>): string => `${String(r.kind)}|${String(r.target)}`;
  const byItem = new Map<string, Partial<Record<ReportReason, number>>>();
  for (const r of reasons?.results ?? []) {
    const m = byItem.get(key(r)) ?? {};
    m[r.reason as ReportReason] = r.n as number;
    byItem.set(key(r), m);
  }
  const textOfItem = new Map<string, string>();
  for (const r of texts?.results ?? []) textOfItem.set(key(r), r.text as string);
  const out: AdminReportItem[] = (queue?.results ?? []).map((r) => {
    const item: AdminReportItem = {
      kind: r.kind as ReportKind,
      target: r.target as string,
      title: r.title as string,
      sender: r.sender as string,
      state: r.state as PubState,
      reasons: byItem.get(key(r)) ?? {},
      reporters: r.reporters as number,
      newest: r.newest as number,
    };
    const text = textOfItem.get(key(r));
    if (text) item.text = text;
    if (typeof r.content === 'string') item.content = r.content;
    if (typeof r.pub === 'string') item.pub = r.pub;
    if (r.state === 'hidden' && (r.hidden_reason === 'reports' || r.hidden_reason === 'admin')) item.hiddenReason = r.hidden_reason;
    return item;
  });
  const t = totals?.results[0] ?? {};
  return json({
    items: out,
    pubs: { count: Number(t.count ?? 0), bytes: Number(t.bytes ?? 0), today: Number(t.today ?? 0) },
    community: seenOf(seen?.results[0]),
  } satisfies AdminReports);
}

// --- GET /api/admin/hidden (stage 105, A1) ---

/** The newest entry on hiding the item, through the index `admin_log_target`. */
const hideEntry = (col: 'ts' | 'note', action: string, id: string): string =>
  `(SELECT l.${col} FROM admin_log l WHERE l.target = ${id} AND l.action = '${action}' ORDER BY l.ts DESC, l.id DESC LIMIT 1)`;
const openOn = (kind: ReportKind, id: string): string => `(SELECT COUNT(*) FROM report r WHERE r.handled = 0 AND r.kind = '${kind}' AND r.target = ${id})`;

/**
 * Every hidden run, comment and note. When: a run's `updated` (only its
 * hiding moves it while it is hidden), a comment's and a note's `hidden_at`,
 * or for one the admin hid before that column the log's entry. The note is
 * the admin's only for what the admin hid: an entry from before a Restore
 * says nothing about the reports that hid it since.
 */
async function hidden(_request: Request, _env: Env, db: D1): Promise<Response> {
  const item = (kind: 'comment' | 'note'): string =>
    `COALESCE(i.hidden_at, CASE WHEN i.hidden_reason = 'admin' THEN ${hideEntry('ts', `${kind}.hide`, 'i.id')} END) AS hidden_at,
     CASE WHEN i.hidden_reason = 'admin' THEN ${hideEntry('note', `${kind}.hide`, 'i.id')} END AS log_note, ${openOn(kind, 'i.id')} AS open`;
  const [rows, counts] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT 'run' AS kind, p.id AS target, p.title AS title, COALESCE(a.name, '') AS sender, NULL AS content, NULL AS pub, p.created AS created, p.hidden_reason AS hidden_reason,
                p.updated AS hidden_at, CASE WHEN p.hidden_reason = 'admin' THEN ${hideEntry('note', 'pub.hide', 'p.id')} END AS log_note, ${openOn('run', 'p.id')} AS open
         FROM publication p LEFT JOIN account a ON a.id = p.account WHERE p.state = 'hidden'
         UNION ALL
         SELECT 'comment', i.id, COALESCE(p.title, ''), COALESCE(a.name, ''), i.text, i.publication, i.created, i.hidden_reason, ${item('comment')}
         FROM comment i LEFT JOIN publication p ON p.id = i.publication LEFT JOIN account a ON a.id = i.account WHERE i.state = 'hidden'
         UNION ALL
         SELECT 'note', i.id, '', COALESCE(a.name, ''), i.text, NULL, i.created, i.hidden_reason, ${item('note')}
         FROM note i LEFT JOIN account a ON a.id = i.account WHERE i.state = 'hidden'
         ORDER BY hidden_at DESC, created DESC, target LIMIT ?1`,
      )
      .bind(ADMIN_HIDDEN_MAX),
    db.prepare(
      `SELECT (SELECT COUNT(*) FROM publication WHERE state = 'hidden') + (SELECT COUNT(*) FROM comment WHERE state = 'hidden')
            + (SELECT COUNT(*) FROM note WHERE state = 'hidden') AS n`,
    ),
  ]);
  const items = (rows?.results ?? []).map((r): AdminHiddenItem => {
    const out: AdminHiddenItem = {
      kind: r.kind as ReportKind,
      target: r.target as string,
      title: r.title as string,
      sender: r.sender as string,
      created: r.created as number,
      hiddenAt: typeof r.hidden_at === 'number' ? r.hidden_at : null,
      openReports: Number(r.open ?? 0),
    };
    if (typeof r.content === 'string') out.content = r.content;
    if (typeof r.pub === 'string') out.pub = r.pub;
    if (r.hidden_reason === 'reports' || r.hidden_reason === 'admin') out.hiddenReason = r.hidden_reason;
    if (typeof r.log_note === 'string' && r.log_note) out.note = r.log_note;
    return out;
  });
  return json({ items, total: Number(counts?.results[0]?.n ?? 0) } satisfies AdminHidden);
}

/** An entry of the log, for `sealedBatch`. */
const lineOf = (now: number, who: string, action: string, target: string, note: string): LogLine => ({ ts: now, who, action, target, note });

// --- /api/admin/pub/<id> ---

function pubIdOf(url: URL): string | null {
  const id = url.pathname.slice(PUB_PREFIX.length).split('/')[0] ?? '';
  return PUB_ID_PATTERN.test(id) ? id : null;
}

/** A run the admin may look at (active or hidden), or the answer. */
async function adminRow(db: D1, url: URL) {
  const id = pubIdOf(url);
  const row = id ? await pubWithSender(db, id) : null;
  if (!row || row.state === 'pending') return error('not_found', 404);
  if (row.state === 'removed') return error('gone', 410);
  return row;
}

async function pubGet(_request: Request, _env: Env, db: D1, url: URL): Promise<Response> {
  const row = await adminRow(db, url);
  return row instanceof Response ? row : json(pubMeta(row, row.sender ?? '', true));
}

async function pubPayload(_request: Request, env: Env, db: D1, url: URL): Promise<Response> {
  const row = await adminRow(db, url);
  if (row instanceof Response) return row;
  const bucket = env.FILES;
  if (!bucket) return error('unavailable', 503);
  const obj = await bucket.get(keyOf(row.id));
  return obj ? payloadResponse(obj, 'none') : error('unavailable', 503);
}

async function pubAction(request: Request, env: Env, db: D1, url: URL, now: number, who: string): Promise<Response> {
  const b = await bodyOf(request, ['action'], ['note']);
  const note = b ? noteOf(b.note) : null;
  if (!b || note === null || !(ADMIN_PUB_ACTIONS as readonly unknown[]).includes(b.action)) return error('bad_request', 400);
  const action = b.action as (typeof ADMIN_PUB_ACTIONS)[number];
  const row = await adminRow(db, url);
  if (row instanceof Response) return row;
  const id = row.id;
  const line = lineOf(now, who, `pub.${action}`, id, note);
  if (action === 'delete') {
    // (`tombstones` marks the run's reports handled.)
    await sealedBatch(env, db, line, (entry) => [...tombstones(db, now, 'id = ?2', [id]), entry]);
    await dropObjects(env, [id]);
    return publicChange(done(), true);
  }
  const handled = db.prepare(`UPDATE report SET handled = ?2 WHERE handled = 0 AND kind = 'run' AND target = ?1`).bind(id, now);
  // Restore and Dismiss mark the run reviewed (review fix S3): later reports
  // queue it for the admin but never hide it by themselves. Dismiss leaves
  // the state as it is: a hidden run stays hidden (CR6).
  const change =
    action === 'hide'
      ? db.prepare(`UPDATE publication SET state = 'hidden', hidden_reason = 'admin', updated = ?2 WHERE id = ?1 AND state IN ('active', 'hidden')`).bind(id, now)
      : action === 'restore'
        ? db.prepare(`UPDATE publication SET state = 'active', hidden_reason = NULL, reviewed = 1, updated = ?2 WHERE id = ?1 AND state IN ('active', 'hidden')`).bind(id, now)
        : db.prepare(`UPDATE publication SET reviewed = 1 WHERE id = ?1 AND state IN ('active', 'hidden')`).bind(id);
  await sealedBatch(env, db, line, (entry) => [change, handled, entry]);
  // Hide and Restore change what the public reads show; Dismiss does not.
  return action === 'dismiss' ? done() : publicChange(done(), true);
}

// --- POST /api/admin/account/<name> ---

async function accountAction(request: Request, env: Env, db: D1, url: URL, now: number, who: string): Promise<Response> {
  let raw: string;
  try {
    raw = decodeURIComponent(url.pathname.slice(ACCOUNT_PREFIX.length));
  } catch {
    // A broken escape (`%E0%A4%A`) names no account (review fix CR5; was a 503).
    return error('not_found', 404);
  }
  const name = nameOf(raw);
  if (!name) return error('not_found', 404);
  const b = await bodyOf(request, ['action'], ['confirm', 'note']);
  const note = b ? noteOf(b.note) : null;
  if (!b || note === null || !(ADMIN_ACCOUNT_ACTIONS as readonly unknown[]).includes(b.action)) return error('bad_request', 400);
  if (b.confirm !== undefined && typeof b.confirm !== 'string') return error('bad_request', 400);
  const action = b.action as (typeof ADMIN_ACCOUNT_ACTIONS)[number];
  const row = await accountByKey(db, name.key);
  if (!row) return error('not_found', 404);
  if (action === 'delete') {
    // The name typed (in any case) is the confirmation.
    if (typeof b.confirm !== 'string' || b.confirm.toLowerCase() !== row.name_key) return error('confirm_required', 400);
    // Stage 80 part E: its shared looks go too (their owner is a keyed hash of the id).
    const lookOwner = (env.AUTH_PEPPER ?? '').length >= 16 ? await accountLookOwner(env.AUTH_PEPPER ?? '', row.id) : null;
    // The log entry holds only while the account does (the batch's guard).
    const results = await sealedBatch(env, db, lineOf(now, who, 'account.delete', row.name, note), (entry) => deletionBatch(db, row, row.auth_hash, now, [entry], lookOwner), {
      where: 'EXISTS (SELECT 1 FROM account WHERE id = ?8 AND auth_hash = ?9)',
      binds: [row.id, row.auth_hash],
    });
    const { deleted, pubs, lookImages } = deletedBy(results);
    // The password changed between the read and the batch: nothing was done.
    if (!deleted) return error('conflict', 409);
    await afterDeletion(env, row.id, pubs, lookImages);
    return publicChange(done(), true);
  }
  const line = lineOf(now, who, `account.${action}`, row.name, note);
  if (action === 'end-sessions') {
    // Stage 66: every session ends as by the player's own "End all" (a lost device, a shared password).
    await sealedBatch(env, db, line, (entry) => [...ended(db, 'account = ?1', [row.id], 'ended', now), entry]);
    return done();
  }
  const state = action === 'suspend' ? 'suspended' : 'active';
  // Stage 65: the account's votes leave both sums with Suspend and come back with Restore (only on a change).
  await sealedBatch(env, db, line, (entry) => [...stateChange(db, row.id, state), entry]);
  // The account's votes, comments and notes leave or come back.
  return publicChange(done(), true);
}

// --- /api/admin/comment/<id>, /api/admin/note/<id> (stage 65) ---

async function itemAction(kind: 'comment' | 'note', request: Request, env: Env, db: D1, url: URL, now: number, who: string): Promise<Response> {
  const b = await bodyOf(request, ['action'], ['note']);
  const note = b ? noteOf(b.note) : null;
  if (!b || note === null || !(ADMIN_ITEM_ACTIONS as readonly unknown[]).includes(b.action)) return error('bad_request', 400);
  const action = b.action as (typeof ADMIN_ITEM_ACTIONS)[number];
  const id = url.pathname.slice(ITEM_PREFIXES[kind].length);
  if (!COMMUNITY_ID_PATTERN.test(id)) return error('not_found', 404);
  const row = await db.prepare(`SELECT state FROM ${kind} WHERE id = ?1`).bind(id).first<{ state: string }>();
  if (!row || (row.state !== 'active' && row.state !== 'hidden')) return error('not_found', 404);
  const live = "state IN ('active', 'hidden')";
  const statements: D1Statement[] = [];
  // A comment's run counts its visible comments: the count moves with the state.
  const count = (sign: '+' | '-', from: string): void => {
    if (kind === 'comment') {
      // Only a comment whose writer is active counts (review fix S8).
      const writer = `EXISTS (SELECT 1 FROM account w WHERE w.id = c.account AND w.state = 'active')`;
      statements.push(db.prepare(`UPDATE publication SET comment_count = comment_count ${sign} 1 WHERE id = (SELECT c.publication FROM comment c WHERE c.id = ?1 AND c.state = '${from}' AND ${writer})`).bind(id));
    }
  };
  if (action === 'delete') {
    count('-', 'active');
    statements.push(db.prepare(`DELETE FROM ${kind} WHERE id = ?1 AND ${live}`).bind(id));
  } else if (action === 'hide') {
    count('-', 'active');
    statements.push(db.prepare(`UPDATE ${kind} SET state = 'hidden', hidden_reason = 'admin', hidden_at = ?2 WHERE id = ?1 AND ${live}`).bind(id, now));
  } else if (action === 'restore') {
    count('+', 'hidden');
    statements.push(db.prepare(`UPDATE ${kind} SET state = 'active', hidden_reason = NULL, hidden_at = NULL, reviewed = 1 WHERE id = ?1 AND ${live}`).bind(id));
  } else {
    statements.push(db.prepare(`UPDATE ${kind} SET reviewed = 1 WHERE id = ?1 AND ${live}`).bind(id));
  }
  statements.push(db.prepare(`UPDATE report SET handled = ?2 WHERE handled = 0 AND kind = ?3 AND target = ?1`).bind(id, now, kind));
  await sealedBatch(env, db, lineOf(now, who, `${kind}.${action}`, id, note), (entry) => [...statements, entry]);
  return action === 'dismiss' ? done() : publicChange(done(), true);
}
