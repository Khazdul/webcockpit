// Usage statistics on the server (spec §7.6, ADR 0147): the beat, online
// now, the 5-minute sample, the daily roll-up and pruning, and the admin
// page's numbers. Tables: worker/migrations/0001_usage_statistics.sql.
//
// Nothing here stores or logs an address: the rate limit (router.ts) uses
// it in passing.
import {
  APP,
  APP_AGENT,
  APP_SYSTEMS,
  type AppSystem,
  type AdminDailyMetric,
  type AdminGraphDay,
  type AdminGraphRange,
  type AdminGraphs,
  type AdminOnlineGraph,
  type AdminSplit,
  type AdminStats,
  BEAT_MINUTES,
  BEAT_STATES,
  BROWSERS,
  type Beat,
  type BeatState,
  DEVICE_TYPES,
  ONLINE_MINUTES,
  type PublicStats,
} from '../shared/cloud/api.ts';
import { pruneAttempts } from './attempts.ts';
import { adminFlags, flags } from './flags.ts';
import { discordTick } from './discord.ts';
import { flushReportMail } from './mail.ts';
import { refreshMume } from './mume.ts';
import { DAY_MS, type D1, type D1Statement, type Deps, type Env, dayStart, isOneOf, utcDay } from './runtime.ts';
import { SEEN_SQL, seenOf, sweepCommunity } from './community.ts';
import { sweepPubs } from './pub.ts';
import { sweepPrefixes } from './runs.ts';
import { pruneSessions } from './sessions.ts';
import { pruneLookDir } from './lookdir.ts';
import { sweepLookImages } from './lookimg.ts';

// --- The beat ---

/** The largest beat body accepted. A real one is about 150 bytes. */
export const MAX_BEAT_BYTES = 512;
/** The longest version string accepted. */
export const MAX_VERSION_LENGTH = 32;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** `0.9.3`, `1.0.0-rc.1`: three numbers and an optional short pre-release tag. */
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z][0-9A-Za-z.-]{0,15})?$/;
/** A beat as it is stored: the app is told from the browsers. */
export type StoredBeat = Omit<Beat, 'browser'> & { browser: Beat['browser'] | typeof APP; system?: AppSystem };
const BEAT_KEYS = ['browser', 'device', 'state', 'type', 'version'];

/**
 * A beat from a parsed body, or null when anything is off: not an object,
 * a missing or extra field, a field of the wrong type or outside its list.
 * The device id is a UUID (lowercase, as `crypto.randomUUID()` makes it).
 * `agent`: the request's User-Agent, looked at for the desktop app's name and
 * nothing else (ADR 0216): every released app has it, so none need say more.
 * `system`: the app's header, believed from the app alone; an odd one is passed over.
 */
export function parseBeat(body: unknown, agent: string | null = null, system: string | null = null): StoredBeat | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const keys = Object.keys(b).sort();
  if (keys.length !== BEAT_KEYS.length || keys.some((k, i) => k !== BEAT_KEYS[i])) return null;
  const { device, version, type, browser, state } = b;
  if (typeof device !== 'string' || !UUID.test(device)) return null;
  if (typeof version !== 'string' || version.length > MAX_VERSION_LENGTH || !VERSION.test(version)) return null;
  if (!isOneOf(DEVICE_TYPES, type) || !isOneOf(BROWSERS, browser) || !isOneOf(BEAT_STATES, state)) return null;
  const app = agent?.startsWith(APP_AGENT) ? agent.slice(APP_AGENT.length) : '';
  if (VERSION.test(app)) return { device, version: app, type, browser: APP, state, ...(isOneOf(APP_SYSTEMS, system) ? { system } : {}) };
  return { device, version, type, browser, state };
}

/**
 * The body as text, or null when it is longer than `max` bytes (by its
 * Content-Length or by what arrives) or not UTF-8. Reads no more than
 * `max` + one chunk.
 */
export async function readCapped(request: Request, max: number): Promise<string | null> {
  const all = await readBytesCapped(request, max);
  if (all === null) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(all);
  } catch {
    return null;
  }
}

/**
 * The body's bytes, or null when it is longer than `max` bytes (by its
 * Content-Length or by what arrives). Reads no more than `max` + one chunk.
 */
export async function readBytesCapped(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = request.headers.get('content-length');
  if (declared !== null && !(Number(declared) <= max)) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return all;
}

/**
 * The presence upsert: the only row an ordinary beat writes. `beats` and
 * `play_beats` count the beats of the UTC day `day`; the first beat of a
 * new day moves them to `prev_*` and starts again at 1 (SQLite evaluates
 * every SET expression against the old row). RETURNING `beats` tells the
 * caller whether this was the device's first beat of the day.
 */
const UPSERT = `
INSERT INTO presence (device, first_seen, last_seen, state, type, browser, version, day, beats, play_beats, system)
VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?9)
ON CONFLICT (device) DO UPDATE SET
  last_seen = excluded.last_seen,
  state = excluded.state,
  type = excluded.type,
  browser = excluded.browser,
  version = excluded.version,
  system = excluded.system,
  prev_day = CASE WHEN day = excluded.day THEN prev_day ELSE day END,
  prev_beats = CASE WHEN day = excluded.day THEN prev_beats ELSE beats END,
  prev_play_beats = CASE WHEN day = excluded.day THEN prev_play_beats ELSE play_beats END,
  beats = CASE WHEN day = excluded.day THEN beats + 1 ELSE 1 END,
  play_beats = CASE WHEN day = excluded.day THEN play_beats + excluded.play_beats ELSE excluded.play_beats END,
  day = excluded.day
RETURNING beats`;

/**
 * Records a beat: one upsert of the device's `presence` row and, on its
 * first beat of the UTC day only, one `device_day` row (INSERT OR IGNORE,
 * so two tabs racing at midnight still make one). Returns the rows written
 * as D1 reports them.
 */
export async function recordBeat(db: D1, beat: StoredBeat, now: number): Promise<number> {
  const day = utcDay(now);
  const res = await db
    .prepare(UPSERT)
    .bind(beat.device, now, beat.state, beat.type, beat.browser, beat.version, day, beat.state === 'playing' ? 1 : 0, beat.system ?? null)
    .run<{ beats: number }>();
  let written = res.meta.rows_written ?? 0;
  if (res.results[0]?.beats === 1) {
    const dd = await db.prepare('INSERT OR IGNORE INTO device_day (day, device) VALUES (?1, ?2)').bind(day, beat.device).run();
    written += dd.meta.rows_written ?? 0;
  }
  return written;
}

// --- Online now ---

export type Online = { total: number } & Record<BeatState, number>;

/** Devices seen in the last ONLINE_MINUTES (the boundary included), by state. */
export async function onlineNow(db: D1, now: number): Promise<Online> {
  const { results } = await db
    .prepare('SELECT state, COUNT(*) AS n FROM presence WHERE last_seen >= ?1 GROUP BY state')
    .bind(now - ONLINE_MINUTES * 60_000)
    .all<{ state: string; n: number }>();
  const out: Online = { total: 0, menu: 0, playing: 0, replay: 0 };
  for (const r of results) {
    if ((BEAT_STATES as readonly string[]).includes(r.state)) out[r.state as BeatState] = r.n;
    out.total += r.n;
  }
  return out;
}

/** A sample older than this is not used for the public count (the cron is not running). */
export const SAMPLE_FRESH_MS = 2 * BEAT_MINUTES * 60_000;

/**
 * `GET /api/stats/public`: the newest cron sample when it is fresh (one row
 * read, however many devices there are), else counted live (a scan of
 * `presence`: local development, or a cron that has stopped).
 */
export async function publicStats(db: D1, now: number): Promise<PublicStats> {
  const s = await db.prepare('SELECT ts, online, playing FROM stat_sample ORDER BY ts DESC LIMIT 1').first<{ ts: number; online: number; playing: number }>();
  if (s && s.ts <= now && now - s.ts <= SAMPLE_FRESH_MS) return { online: s.online, playing: s.playing };
  const o = await onlineNow(db, now);
  return { online: o.total, playing: o.playing };
}

// --- Cron ---

/** The cron expressions of wrangler.jsonc (`triggers.crons`). */
export const SAMPLE_CRON = '*/5 * * * *';
export const DAILY_CRON = '10 0 * * *';
/** The minutes between two samples (SAMPLE_CRON). */
const SAMPLE_MINUTES = 5;

/** Kept: samples 90 days; device_day and idle presence 35 days (ADR 0147). */
export const KEEP_SAMPLES_DAYS = 90;
export const KEEP_DEVICES_DAYS = 35;

/** `presence`: the row is the desktop app's. */
const IS_APP = `browser = '${APP}'`;

/** The 5-minute sample of online now. Run again for the same time, it replaces its row. */
export async function sample(db: D1, now: number): Promise<void> {
  const o = await db
    .prepare(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE state = 'playing') AS playing, COUNT(*) FILTER (WHERE ${IS_APP}) AS app FROM presence WHERE last_seen >= ?1`)
    .bind(now - ONLINE_MINUTES * 60_000)
    .first<{ total: number; playing: number; app: number }>();
  await db.prepare('INSERT OR REPLACE INTO stat_sample (ts, online, playing, online_app) VALUES (?1, ?2, ?3, ?4)').bind(now, o?.total ?? 0, o?.playing ?? 0, o?.app ?? 0).run();
}

/** The SUM over presence of a day's beats (`col` = beats or play_beats), wherever the row keeps them. */
function sumBeats(col: 'beats' | 'play_beats', where = '1'): string {
  return `SUM(CASE WHEN ${where} THEN CASE WHEN day = ?1 THEN ${col} WHEN prev_day = ?1 THEN prev_${col} ELSE 0 END ELSE 0 END)`;
}

/**
 * The app's part of a day's figures, from the same scan of `presence`
 * (?4, ?5: the days before the 7 and the 30 up to the day). A row knows the
 * last two days its device was seen, which is enough for a day that is
 * today or was yesterday, as here.
 */
const APP_COLUMNS = (() => {
  const seen = (after: string): string => `COUNT(*) FILTER (WHERE ${IS_APP} AND ((day > ${after} AND day <= ?1) OR (prev_day > ${after} AND prev_day <= ?1)))`;
  return `COUNT(*) FILTER (WHERE last_seen >= ?3 AND ${IS_APP}) AS app,
    COUNT(*) FILTER (WHERE ${IS_APP} AND (day = ?1 OR prev_day = ?1)) AS devices_app,
    COUNT(*) FILTER (WHERE ${IS_APP} AND first_seen >= ?2 AND first_seen < ?2 + ${DAY_MS}) AS new_devices_app,
    ${sumBeats('play_beats', IS_APP)} AS play_app, ${seen('?4')} AS devices_7d_app, ${seen('?5')} AS devices_30d_app`;
})();

/** The columns of online now in a scan of `presence` (?3: the oldest sign of life that counts). */
const ONLINE_COLUMNS = ['COUNT(*) FILTER (WHERE last_seen >= ?3) AS total', ...BEAT_STATES.map((s) => `COUNT(*) FILTER (WHERE last_seen >= ?3 AND state = '${s}') AS ${s}`)].join(', ');

interface DayFigures {
  /** Online at `now`, from the same scan. */
  online: Online;
  devices: number;
  newDevices: number;
  peakOnline: number;
  peakPlaying: number;
  samples: number;
  beats: number;
  playBeats: number;
  /** The desktop app's part (stage 108). */
  onlineApp: number;
  app: Record<AppMetric, number>;
  /** Null: no sample of the day knew the app. */
  peakApp: number | null;
}
type AppMetric = 'devices_app' | 'new_devices_app' | 'play_minutes_app' | 'devices_7d_app' | 'devices_30d_app';

/**
 * A day's figures and online now, read from device_day, presence and
 * stat_sample in one batch. `presence` is scanned once for all of them: an
 * open admin page reads this again and again.
 */
async function dayFigures(db: D1, day: string, now: number): Promise<DayFigures> {
  const start = dayStart(day);
  const [dd, peak, presence] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM device_day WHERE day = ?1').bind(day),
    db
      .prepare('SELECT COUNT(*) AS n, MAX(online) AS online, MAX(playing) AS playing, MAX(online_app) AS app FROM stat_sample WHERE ts >= ?1 AND ts < ?2')
      .bind(start, start + DAY_MS),
    db
      .prepare(`SELECT COUNT(*) FILTER (WHERE first_seen >= ?2 AND first_seen < ?2 + ${DAY_MS}) AS fresh, ${sumBeats('beats')} AS beats, ${sumBeats('play_beats')} AS play, ${ONLINE_COLUMNS}, ${APP_COLUMNS} FROM presence`)
      .bind(day, start, now - ONLINE_MINUTES * 60_000, utcDay(start - 7 * DAY_MS), utcDay(start - 30 * DAY_MS)),
  ]);
  const row = (r: (typeof dd) | undefined): Record<string, unknown> => (r?.results[0] as Record<string, unknown> | undefined) ?? {};
  const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
  const p = row(presence);
  return {
    online: { total: num(p.total), menu: num(p.menu), playing: num(p.playing), replay: num(p.replay) },
    devices: num(row(dd).n),
    newDevices: num(p.fresh),
    samples: num(row(peak).n),
    peakOnline: num(row(peak).online),
    peakPlaying: num(row(peak).playing),
    beats: num(p.beats),
    playBeats: num(p.play),
    onlineApp: num(p.app),
    app: {
      devices_app: num(p.devices_app),
      new_devices_app: num(p.new_devices_app),
      play_minutes_app: num(p.play_app) * BEAT_MINUTES,
      devices_7d_app: num(p.devices_7d_app),
      devices_30d_app: num(p.devices_30d_app),
    },
    peakApp: typeof row(peak).app === 'number' ? num(row(peak).app) : null,
  };
}

/** The app's metrics of a day as they are stored and shown. */
function appFigures(f: DayFigures): Record<string, number> {
  return { ...f.app, ...(f.peakApp === null ? {} : { peak_online_app: f.peakApp }) };
}

/** The splits of a day's devices by type, browser and version, and the app's by system (as their presence rows say now). */
async function daySplits(db: D1, day: string): Promise<Record<(typeof SPLITS)[number], AdminSplit>> {
  const q = (key: string, where = '1') =>
    db
      .prepare(`SELECT ${key} AS key, COUNT(*) AS n FROM device_day d JOIN presence p ON p.device = d.device WHERE d.day = ?1 AND ${where} GROUP BY 1`)
      .bind(day);
  const [type, browser, version, system] = await db.batch<{ key: string; n: number }>([
    q('p.type'),
    q('p.browser'),
    // The app has versions of its own, which are not the web client's.
    q(`CASE WHEN p.${IS_APP} THEN '${APP} ' || p.version ELSE p.version END`),
    q("COALESCE(p.system, 'unknown')", `p.${IS_APP}`),
  ]);
  const split = (r: typeof type): AdminSplit => Object.fromEntries((r?.results ?? []).map((x) => [x.key, x.n]));
  return { type: split(type), browser: split(browser), version: split(version), system: split(system) };
}

/** The `stat_daily` metrics of a plain number (key ''). */
const DAILY_METRICS = ['devices', 'new_devices', 'peak_online', 'peak_playing', 'play_minutes', 'beats'] as const;

/**
 * The `stat_daily` metric of a day's views, each counted once (stage 105,
 * A2; worker/pub.ts adds to it). 'views' is the one of before, which held two rows per view.
 */
export const VIEWS_METRIC = 'views_once';

/**
 * Stage 66's metrics (ADR 0157 "Graph data"): the devices of the 7 and 30
 * days up to the day, new accounts, the storage totals (as they are when
 * read: at the roll-up, a few minutes after the day), and the day's
 * sharing. Migration 0007 backfilled what the tables still knew. The day's
 * views (stage 105) are counted as they come, in their own row of
 * `stat_daily` (worker/pub.ts); the roll-up writes the same value back, or 0.
 */
export const PANEL_METRICS = [
  'devices_7d',
  'devices_30d',
  'new_accounts',
  'accounts',
  'item_bytes',
  'run_bytes',
  'pub_bytes',
  'look_bytes',
  'pubs_new',
  'listed_new',
  'votes',
  'comments',
  'notes',
  'reports',
  VIEWS_METRIC,
] as const;
type PanelMetric = (typeof PANEL_METRICS)[number];

/** Stage 108: the desktop app's part of the figures of the same name. A day without them is from before (ADR 0216). */
const APP_METRICS = ['devices_app', 'new_devices_app', 'play_minutes_app', 'peak_online_app', 'devices_7d_app', 'devices_30d_app'] as const;

/** Stage 66's metrics of a day, in one batch (scans of small tables: once a day, and live for today on /admin's graphs). */
async function panelFigures(db: D1, day: string): Promise<Record<PanelMetric, number>> {
  const start = dayStart(day);
  const [counts, totals] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT (SELECT COUNT(DISTINCT device) FROM device_day WHERE day > ?1 AND day <= ?2) AS devices_7d,
                (SELECT COUNT(DISTINCT device) FROM device_day WHERE day > ?3 AND day <= ?2) AS devices_30d,
                (SELECT COUNT(*) FROM account WHERE created >= ?4 AND created < ?5) AS new_accounts,
                (SELECT COUNT(*) FROM publication WHERE state <> 'pending' AND created >= ?4 AND created < ?5) AS pubs_new,
                (SELECT COUNT(*) FROM publication WHERE listed_at >= ?4 AND listed_at < ?5) AS listed_new,
                (SELECT COUNT(*) FROM vote WHERE updated >= ?4 AND updated < ?5) AS votes,
                (SELECT COUNT(*) FROM comment WHERE created >= ?4 AND created < ?5) AS comments,
                (SELECT COUNT(*) FROM note WHERE created >= ?4 AND created < ?5) AS notes,
                (SELECT COUNT(*) FROM report WHERE created >= ?4 AND created < ?5) AS reports,
                (SELECT value FROM stat_daily WHERE day = ?2 AND metric = '${VIEWS_METRIC}' AND key = '') AS ${VIEWS_METRIC}`,
      )
      .bind(utcDay(start - 7 * DAY_MS), day, utcDay(start - 30 * DAY_MS), start, start + DAY_MS),
    db.prepare(
      `SELECT COUNT(*) AS accounts, COALESCE(SUM(item_bytes), 0) AS item_bytes, COALESCE(SUM(run_bytes), 0) AS run_bytes, COALESCE(SUM(pub_bytes), 0) AS pub_bytes, COALESCE(SUM(look_bytes), 0) AS look_bytes FROM account`,
    ),
  ]);
  const row = { ...(counts?.results[0] ?? {}), ...(totals?.results[0] ?? {}) };
  const out = {} as Record<PanelMetric, number>;
  for (const m of PANEL_METRICS) out[m] = Number(row[m] ?? 0);
  return out;
}

/**
 * The roll-up of one UTC day into `stat_daily`. Idempotent: the day's rows
 * are replaced in one transaction, so running it twice (or again after a
 * failure) leaves the same rows. Returns the rows it wrote.
 */
export async function rollUp(db: D1, day: string): Promise<number> {
  const f = await dayFigures(db, day, dayStart(day));
  const s = await daySplits(db, day);
  const panel = await panelFigures(db, day);
  const plain: Record<(typeof DAILY_METRICS)[number] | PanelMetric, number> = {
    ...appFigures(f),
    ...panel,
    devices: f.devices,
    new_devices: f.newDevices,
    peak_online: f.peakOnline,
    peak_playing: f.peakPlaying,
    play_minutes: f.playBeats * BEAT_MINUTES,
    beats: f.beats,
  };
  const rows: [string, string, number][] = Object.entries(plain).map(([m, v]) => [m, '', v]);
  for (const metric of SPLITS) for (const [k, v] of Object.entries(s[metric])) rows.push([metric, k, v]);
  const insert = 'INSERT INTO stat_daily (day, metric, key, value) VALUES (?1, ?2, ?3, ?4)';
  await db.batch([db.prepare('DELETE FROM stat_daily WHERE day = ?1').bind(day), ...rows.map(([m, k, v]) => db.prepare(insert).bind(day, m, k, v))]);
  return rows.length;
}

/** Drops samples older than 90 days, and device days and idle devices older than 35. */
export async function prune(db: D1, now: number): Promise<void> {
  const devices = now - KEEP_DEVICES_DAYS * DAY_MS;
  await db.batch([
    db.prepare('DELETE FROM stat_sample WHERE ts < ?1').bind(now - KEEP_SAMPLES_DAYS * DAY_MS),
    db.prepare('DELETE FROM device_day WHERE day < ?1').bind(utcDay(devices)),
    db.prepare('DELETE FROM presence WHERE last_seen < ?1').bind(devices),
  ]);
}

/**
 * The Worker's `scheduled` handler: the sample every 5 minutes; at 00:10
 * UTC the roll-up of the previous day, then pruning, and the accounts'
 * own pruning (stale attempt counters, expired sessions: spec §7.10),
 * the deleted accounts' R2 prefixes, and the published runs' part (old
 * views, pending rows left behind, tombstones' objects: worker/pub.ts),
 * which runs whether or not the statistics' part failed. Every 5 minutes
 * also the reports' collected mail of an hour that has ended past the
 * cap (worker/mail.ts; `deps` gives it the EmailMessage). Nothing without
 * a database.
 */
export async function runCron(env: Env, cron: string, time: number, deps?: Deps): Promise<void> {
  const db = env.DB;
  if (!db) return;
  if (cron === DAILY_CRON) {
    try {
      await rollUp(db, utcDay(time - DAY_MS));
      await prune(db, time);
    } finally {
      await pruneAttempts(db, time);
      await pruneSessions(db, time);
      await sweepPrefixes(env, time);
      await sweepPubs(env, time);
      await sweepCommunity(env, time);
      // Stage 80 part E: directory rows not refreshed for 180 days.
      await pruneLookDir(db, time);
      // Stage 81 part E: the public copies no row shows any more, and stray objects.
      await sweepLookImages(env, time).catch(() => {});
    }
  } else {
    try {
      await sample(db, time);
    } finally {
      try {
        // The collected mail of an hour past the reports' mail cap (worker/mail.ts).
        if (deps) await flushReportMail(env, deps, time);
      } finally {
        // MUME's lists and player count, every 15 minutes (worker/mume.ts;
        // skips while mume_cache does not exist, never throws). Not at all
        // with the flag `mume` off (ADR 0155, addendum of 2026-11-17).
        try {
          if (deps && (await flags(env, time)).mume) await refreshMume(deps, db, time);
        } finally {
          // Hall of Fame logs in Discord's #log-status (worker/discord.ts,
          // ADR 0161): nothing without the secret; never throws.
          if (deps) await discordTick(env, deps, time);
        }
      }
    }
  }
}

// --- The admin page's numbers ---

/** `GET /api/admin/stats`, but for the environment (worker/router.ts). */
export async function adminStats(env: Env, db: D1, now: number): Promise<Omit<AdminStats, 'environment'>> {
  const today = utcDay(now);
  const f = await dayFigures(db, today, now);
  const online = f.online;
  return {
    now,
    online: { ...online, app: f.onlineApp },
    today: {
      day: today,
      devices: f.devices,
      newDevices: f.newDevices,
      peakOnline: Math.max(f.peakOnline, online.total),
      peakPlaying: Math.max(f.peakPlaying, online.playing),
      playMinutes: f.playBeats * BEAT_MINUTES,
      beats: f.beats,
      devicesApp: f.app.devices_app,
    },
    flags: await adminFlags(env, db, now),
  };
}

// --- The admin panel's graphs (stage 66, ADR 0157 "Graph data") ---

/** Per range: how far back the online graph reaches, its bucket in minutes, and the days shown (null: all). */
export const GRAPH_RANGES: Record<AdminGraphRange, { ms: number | null; bucket: number; days: number | null }> = {
  '24h': { ms: DAY_MS, bucket: 5, days: 2 },
  '7d': { ms: 7 * DAY_MS, bucket: 30, days: 7 },
  '30d': { ms: 30 * DAY_MS, bucket: 60, days: 30 },
  '90d': { ms: 90 * DAY_MS, bucket: 180, days: 90 },
  all: { ms: null, bucket: 1440, days: null },
};

/** The stored metrics the graphs show under their own name; the views are read apart (`dayOf`). */
const GRAPH_METRICS: ReadonlySet<string> = new Set<string>([...DAILY_METRICS, ...PANEL_METRICS, ...APP_METRICS].filter((m) => m !== VIEWS_METRIC));

/**
 * A day for the graphs from its stored metrics. Its views (stage 105, A2)
 * are `views_once`; a day stored before that has only `views`, the rows of
 * `pub_view`, two per view: half of them, marked as an estimate. The stored
 * row stays as it is.
 */
export function dayOf(day: string, final: boolean, stored: Record<string, number>): AdminGraphDay {
  const out: AdminGraphDay = { day, final, m: {} };
  for (const [k, v] of Object.entries(stored)) if (GRAPH_METRICS.has(k)) out.m[k as AdminDailyMetric] = v;
  const once = stored[VIEWS_METRIC];
  if (once !== undefined) out.m.views = once;
  else if (stored.views !== undefined) {
    out.m.views = Math.round(stored.views / 2);
    out.estimated = ['views'];
  }
  return out;
}

/** An account's bytes in all (A7: one definition; worker/panel.ts uses it too). */
export const ACCOUNT_BYTES = 'item_bytes + run_bytes + pub_bytes + look_bytes';

const SPLITS = ['type', 'browser', 'version', 'system'] as const;

/** The online graph's points of the last `ms` before `now`: the highest of each bucket. */
function onlinePoints(db: D1, ms: number, bucketMs: number, now: number): D1Statement {
  return (
    db
      // (The bucket cast: a bound number may arrive as REAL, and the division must be whole.)
      .prepare(
        'SELECT (ts / CAST(?2 AS INTEGER)) * CAST(?2 AS INTEGER) AS ts, MAX(online) AS online, MAX(playing) AS playing, MAX(online_app) AS app FROM stat_sample WHERE ts > ?1 AND ts <= ?3 GROUP BY ts / CAST(?2 AS INTEGER) ORDER BY 1',
      )
      .bind(now - ms, bucketMs, now)
  );
}

/**
 * `GET /api/admin/graphs?range=&only=online`: the online graph alone, a
 * few hundred rows instead of the whole answer's tens of thousands; an
 * open overview reads it every 5 minutes. Null for `all`, which is made
 * of the days' peaks.
 */
export async function adminOnline(db: D1, range: AdminGraphRange, now: number): Promise<AdminOnlineGraph | null> {
  const r = GRAPH_RANGES[range];
  if (r.ms === null) return null;
  const bucketMs = r.bucket * 60_000;
  if (r.bucket > SAMPLE_MINUTES) {
    const { results } = await onlinePoints(db, r.ms, bucketMs, now).all<AdminOnlineGraph['online'][number]>();
    return { range, now, bucketMinutes: r.bucket, online: results };
  }
  // A bucket holds one sample, seldom two: put together here, as the
  // grouping in SQL reads every row three times.
  const { results } = await db
    .prepare('SELECT ts, online, playing, online_app AS app FROM stat_sample WHERE ts > ?1 AND ts <= ?2 ORDER BY ts')
    .bind(now - r.ms, now)
    .all<AdminOnlineGraph['online'][number]>();
  const online: AdminOnlineGraph['online'] = [];
  for (const p of results) {
    const ts = Math.floor(p.ts / bucketMs) * bucketMs;
    const last = online.at(-1);
    if (last?.ts === ts) {
      last.online = Math.max(last.online, p.online);
      last.playing = Math.max(last.playing, p.playing);
      if (p.app !== null) last.app = Math.max(last.app ?? 0, p.app);
    } else online.push({ ts, online: p.online, playing: p.playing, app: p.app });
  }
  return { range, now, bucketMinutes: r.bucket, online };
}

/** What has open reports, with their number `n`: the things of the admin's queue (worker/moderation.ts `reports`). */
const OPEN_THINGS = `SELECT COUNT(*) AS n FROM report r WHERE r.handled = 0 AND CASE r.kind
    WHEN 'run' THEN EXISTS (SELECT 1 FROM publication p WHERE p.id = r.target AND p.state IN ('active', 'hidden'))
    WHEN 'comment' THEN EXISTS (SELECT 1 FROM comment c WHERE c.id = r.target AND c.state IN ('active', 'hidden'))
    ELSE EXISTS (SELECT 1 FROM note n WHERE n.id = r.target AND n.state IN ('active', 'hidden')) END
  GROUP BY r.kind, r.target`;

/**
 * `GET /api/admin/graphs?range=`: the rolled-up days of the range from
 * `stat_daily` (at most one row per day and metric) and today read live;
 * online from `stat_sample`, the highest per bucket (at most 25 920 rows
 * for 90 days), or for `all` the days' peaks. Four batches at once, no
 * query per row.
 */
export async function adminGraphs(db: D1, range: AdminGraphRange, now: number): Promise<AdminGraphs> {
  const r = GRAPH_RANGES[range];
  const today = utcDay(now);
  const since = r.days === null ? '' : utcDay(now - (r.days - 1) * DAY_MS);
  const bucketMs = r.bucket * 60_000;
  // The range's batch and today's three reads go out at once (review fix CR5): none needs another's answer.
  const [[online, daily, splits, largest, sharing, seen], f, live, todaySplit] = await Promise.all([
    db.batch<Record<string, unknown>>([
    r.ms === null
      ? db.prepare(
          `SELECT day, MAX(CASE WHEN metric = 'peak_online' THEN value END) AS online, MAX(CASE WHEN metric = 'peak_playing' THEN value END) AS playing,
                  MAX(CASE WHEN metric = 'peak_online_app' THEN value END) AS app
           FROM stat_daily WHERE metric IN ('peak_online', 'peak_playing', 'peak_online_app') AND key = '' AND day < ?1 GROUP BY day ORDER BY day`,
        ).bind(today)
      : onlinePoints(db, r.ms, bucketMs, now),
    db.prepare("SELECT day, metric, value FROM stat_daily WHERE day >= ?1 AND day < ?2 AND key = '' ORDER BY day").bind(since, today),
    db.prepare("SELECT metric, key, SUM(value) AS n FROM stat_daily WHERE day >= ?1 AND day < ?2 AND metric IN ('type', 'browser', 'version', 'system') GROUP BY metric, key").bind(since, today),
    db.prepare(`SELECT name, item_bytes, run_bytes, pub_bytes, look_bytes FROM account WHERE ${ACCOUNT_BYTES} > 0 ORDER BY ${ACCOUNT_BYTES} DESC, name_key LIMIT 10`),
    db.prepare(
      `SELECT (SELECT COUNT(*) FROM publication WHERE state IN ('active', 'hidden')) AS pubs,
              (SELECT COUNT(*) FROM publication WHERE state = 'hidden') AS hidden,
              COALESCE(SUM(n), 0) AS open_reports, COUNT(*) AS things
       FROM (${OPEN_THINGS})`,
    ),
    db.prepare(SEEN_SQL),
    ]),
    // Today, live.
    dayFigures(db, today, now),
    panelFigures(db, today),
    daySplits(db, today),
  ]);
  const n = (v: unknown): number => Number(v ?? 0);

  const points = (online?.results ?? []).map((p) => ({ ts: typeof p.day === 'string' ? dayStart(p.day) : n(p.ts), online: n(p.online), playing: n(p.playing), app: typeof p.app === 'number' ? p.app : null }));
  if (r.ms === null && f.samples > 0) points.push({ ts: dayStart(today), online: f.peakOnline, playing: f.peakPlaying, app: f.peakApp });

  const byDay = new Map<string, Record<string, number>>();
  for (const row of daily?.results ?? []) {
    const day = String(row.day);
    const stored = byDay.get(day) ?? {};
    stored[String(row.metric)] = n(row.value);
    byDay.set(day, stored);
  }
  const days = [...byDay].map(([day, stored]) => dayOf(day, true, stored));
  days.push(
    dayOf(today, false, {
      devices: f.devices,
      new_devices: f.newDevices,
      peak_online: f.peakOnline,
      peak_playing: f.peakPlaying,
      play_minutes: f.playBeats * BEAT_MINUTES,
      beats: f.beats,
      ...appFigures(f),
      ...live,
    }),
  );

  const split: AdminGraphs['split'] = { type: {}, browser: {}, version: {}, system: {} };
  for (const row of splits?.results ?? []) {
    const m = row.metric as (typeof SPLITS)[number];
    if (SPLITS.includes(m)) split[m][String(row.key)] = n(row.n);
  }
  for (const m of SPLITS) for (const [k, v] of Object.entries(todaySplit[m])) split[m][k] = (split[m][k] ?? 0) + v;

  const sh = sharing?.results[0] ?? {};
  return {
    range,
    now,
    bucketMinutes: r.bucket,
    online: points,
    days,
    split,
    storage: { accounts: live.accounts, itemBytes: live.item_bytes, runBytes: live.run_bytes, pubBytes: live.pub_bytes, lookBytes: live.look_bytes },
    largest: (largest?.results ?? []).map((a) => ({ name: String(a.name), itemBytes: n(a.item_bytes), runBytes: n(a.run_bytes), pubBytes: n(a.pub_bytes), lookBytes: n(a.look_bytes) })),
    sharing: { pubs: n(sh.pubs), hidden: n(sh.hidden), ...seenOf(seen?.results[0]), openReports: n(sh.open_reports), reportedThings: n(sh.things) },
  };
}
