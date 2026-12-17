// Server flags (spec §7.0 rule 5; ADR 0147, addendum of 2026-11-14). A
// flag's default is the Worker's var `FLAG_<NAME>` (wrangler.jsonc: staging
// on, production off); a row of the D1 table `flag` overrides it, set from
// the admin page. A missing var is off, and without a database (or with a
// failing one) the defaults hold.
//
// The rows are kept for FLAG_CACHE_MS per isolate, so a beat does not read
// D1 for its flag every time; a change from the admin page reaches every
// isolate within that time (and the clients within the 60 s cache of
// /api/config on top).
import { FLAG_NAMES, type FlagName } from '../shared/cloud/api.ts';
import type { AdminFlag } from '../shared/cloud/api.ts';
import { type D1, type D1Statement, type Env, truthy } from './runtime.ts';

export const FLAG_CACHE_MS = 30_000;

type Overrides = Partial<Record<FlagName, boolean>>;

const cache = new WeakMap<D1, { at: number; rows: Overrides }>();

/** Drops the cached rows (after a change, and in tests). */
export function forgetFlags(db?: D1): void {
  if (db) cache.delete(db);
}

export function isFlagName(name: string): name is FlagName {
  return (FLAG_NAMES as readonly string[]).includes(name);
}

export function flagDefault(env: Env, name: FlagName): boolean {
  const vars: Record<FlagName, unknown> = { stats: env.FLAG_STATS, accounts: env.FLAG_ACCOUNTS, sync: env.FLAG_SYNC, runs: env.FLAG_RUNS, share: env.FLAG_SHARE, gallery: env.FLAG_GALLERY, runes: env.FLAG_RUNES, mume: env.FLAG_MUME, discord: env.FLAG_DISCORD, looks: env.FLAG_LOOKS };
  return truthy(vars[name]);
}

/** The rows of `flag`, which the isolate then keeps. */
async function readOverrides(db: D1, now: number): Promise<Overrides> {
  const { results } = await db.prepare('SELECT name, value FROM flag').all<{ name: string; value: number }>();
  const rows: Overrides = {};
  for (const r of results) if (isFlagName(r.name)) rows[r.name] = r.value !== 0;
  cache.set(db, { at: now, rows });
  return rows;
}

async function overrides(env: Env, now: number): Promise<Overrides> {
  const db = env.DB;
  if (!db) return {};
  const hit = cache.get(db);
  if (hit && now - hit.at < FLAG_CACHE_MS && now >= hit.at) return hit.rows;
  try {
    return await readOverrides(db, now);
  } catch {
    // A failing database: the defaults hold (and the beat will fail on its own).
    return {};
  }
}

type FlagState = Omit<AdminFlag, 'changed'>;

/** The log's actions on a flag (its target the flag's name). */
const FLAG_ACTIONS = "('flag.on', 'flag.off', 'flag.default')";

/**
 * Every flag as the admin page sees it, with its last change by the log:
 * a few seeks in the index `admin_log_target` (migration 0012). The rows
 * are read past the isolate's cache: the write and the page's next read may
 * be answered by two isolates, and the second must not tell the old state.
 * A failing database throws here, rather than showing the defaults as facts.
 */
export async function adminFlags(env: Env, db: D1, now: number): Promise<Record<FlagName, AdminFlag>> {
  const { results } = await db
    .prepare(`SELECT target, MAX(ts) AS ts FROM admin_log WHERE target IN (${FLAG_NAMES.map((_, i) => `?${i + 1}`).join(', ')}) AND action IN ${FLAG_ACTIONS} GROUP BY target`)
    .bind(...FLAG_NAMES)
    .all<{ target: string; ts: number }>();
  const changed = new Map(results.map((r) => [r.target, r.ts]));
  const states = statesOf(env, await readOverrides(db, now));
  const out = {} as Record<FlagName, AdminFlag>;
  for (const name of FLAG_NAMES) out[name] = { ...states[name], changed: changed.get(name) ?? null };
  return out;
}

/** Every flag with its value, default and override. */
function statesOf(env: Env, rows: Overrides): Record<FlagName, FlagState> {
  const out = {} as Record<FlagName, FlagState>;
  for (const name of FLAG_NAMES) {
    const def = flagDefault(env, name);
    const override = rows[name] ?? null;
    out[name] = { value: override ?? def, default: def, override };
  }
  return out;
}

/** Every flag's effective value. */
export async function flags(env: Env, now: number): Promise<Record<FlagName, boolean>> {
  const all = statesOf(env, await overrides(env, now));
  const out = {} as Record<FlagName, boolean>;
  for (const name of FLAG_NAMES) out[name] = all[name].value;
  return out;
}

/**
 * The statement that sets a flag's override row, for the caller's batch
 * (the router's, with the log's entry: stage 66); `forgetFlags` after it.
 */
export function flagStatement(db: D1, name: FlagName, value: boolean): D1Statement {
  return db.prepare('INSERT INTO flag (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = excluded.value').bind(name, value ? 1 : 0);
}

/** The statement that removes a flag's override row (its default holds again), for the caller's batch; `forgetFlags` after it. */
export function unflagStatement(db: D1, name: FlagName): D1Statement {
  return db.prepare('DELETE FROM flag WHERE name = ?1').bind(name);
}
