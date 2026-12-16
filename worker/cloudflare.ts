// Cloudflare's own figures for the admin page (stage 105, A5, ADR 0209):
// what the account has used today of the free plan's daily limits, and its
// file storage, through the GraphQL Analytics API. This replaces the
// Worker's own estimate, which left out most of the use.
//
//   GET /api/admin/cloudflare   AdminCloudflare (shared/cloud/api.ts)
//
// The free limits are the ACCOUNT's, so nothing here filters on a script, a
// database or a bucket: production, staging and anything else in the account
// count together. (Pages Functions would count against the Worker requests
// too; the account has no Pages project, and their dataset is not read.)
//
// Cloudflare's documentation, read 2026-12-17:
//   - the endpoint, `workersInvocationsAdaptive`, `sum.requests`, `scriptName`:
//     https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/
//   - `d1AnalyticsAdaptiveGroups`, `sum.rowsRead`, `sum.rowsWritten`, `databaseId`, `date`:
//     https://developers.cloudflare.com/d1/observability/metrics-analytics/
//   - `r2StorageAdaptiveGroups`, `max.payloadSize`, `max.metadataSize`, `bucketName`, `datetime`:
//     https://developers.cloudflare.com/r2/platform/metrics-analytics/
//   - the token: a custom token with Account / Account Analytics / Read:
//     https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/api-token-auth/
//   - 300 queries in 5 minutes: https://developers.cloudflare.com/analytics/graphql-api/limits/
//   - errors, also with status 200: https://developers.cloudflare.com/analytics/graphql-api/errors/
//   - the limits, per account, until 00:00 UTC:
//     https://developers.cloudflare.com/workers/platform/limits/#daily-requests
//     https://developers.cloudflare.com/d1/platform/pricing/
//     https://developers.cloudflare.com/r2/pricing/ (10 GB-month: the mean of the days' peaks)
//   - the delay: no figure is documented, only "a slight delay in aggregation
//     and metrics delivery" over the last few minutes:
//     https://developers.cloudflare.com/workers/observability/metrics-and-analytics/
//
// The token is sent to that one host and goes nowhere else: no answer, error
// or log line carries it, nor any text of Cloudflare's.
import { type AdminCloudflare, CLOUDFLARE_SECRETS } from '../shared/cloud/api.ts';
import { DAY_MS, type Deps, type Env, dayStart, utcDay } from './runtime.ts';

export const GRAPHQL_URL = 'https://api.cloudflare.com/client/v4/graphql';
export const CLOUDFLARE_TIMEOUT_MS = 8_000;
/** How long an isolate keeps the figures, and a failure. */
export const CLOUDFLARE_KEEP_MS = 5 * 60_000;
export const CLOUDFLARE_RETRY_MS = 60_000;

/** The free plan: a day's Worker requests and D1 rows, and R2's storage in bytes (a GB taken as 10^9, the smaller reading). */
export const CLOUDFLARE_LIMITS = { requests: 100_000, rowsRead: 5_000_000, rowsWritten: 100_000, files: 10e9 };

const DAY_QUERY = `query WebCockpitDay($account: string!, $from: string!, $to: string!, $day: Date!) {
  viewer { accounts(filter: { accountTag: $account }) {
    workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: $from, datetime_leq: $to }) { sum { requests } dimensions { scriptName } }
    d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date_geq: $day, date_leq: $day }) { sum { rowsRead rowsWritten } dimensions { databaseId } }
  } }
}`;

// Apart from the day's query, so that a fault in it costs only the storage line.
const FILES_QUERY = `query WebCockpitFiles($account: string!, $from: Time!, $to: Time!) {
  viewer { accounts(filter: { accountTag: $account }) {
    r2StorageAdaptiveGroups(limit: 10000, filter: { datetime_geq: $from, datetime_leq: $to }, orderBy: [datetime_DESC]) { max { payloadSize metadataSize } dimensions { bucketName datetime } }
  } }
}`;

type Why = Extract<AdminCloudflare, { state: 'failed' }>['why'];
type Row = { sum?: Record<string, unknown>; max?: Record<string, unknown>; dimensions?: Record<string, unknown> };

class Failed extends Error {
  readonly why: Why;
  constructor(why: Why) {
    super(why);
    this.why = why;
  }
}

/** One query's account node, or a Failed. */
async function ask(deps: Deps, token: string, query: string, variables: Record<string, string>): Promise<Record<string, unknown>> {
  let res: Response;
  let text: string;
  try {
    res = await deps.fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(CLOUDFLARE_TIMEOUT_MS),
    });
    // (The body too is under the signal.)
    text = await res.text();
  } catch {
    throw new Failed('unreachable');
  }
  if (res.status === 401 || res.status === 403) throw new Failed('refused');
  if (res.status === 429) throw new Failed('busy');
  if (res.status >= 500) throw new Failed('unreachable');
  let body: { data?: { viewer?: { accounts?: unknown } } | null; errors?: unknown } | null;
  try {
    body = JSON.parse(text) as typeof body;
  } catch {
    throw new Failed('answer');
  }
  // A refusal and a spent budget may come with status 200.
  if (Array.isArray(body?.errors) && body.errors.length > 0) {
    const said = JSON.stringify(body.errors);
    throw new Failed(/rate limit|budget/i.test(said) ? 'busy' : /authori[sz]|authenticat|permission/i.test(said) ? 'refused' : 'answer');
  }
  const accounts = body?.data?.viewer?.accounts;
  if (!res.ok || !Array.isArray(accounts)) throw new Failed('answer');
  // No account: the token does not reach the one asked for.
  if (accounts.length === 0) throw new Failed('refused');
  return accounts[0] as Record<string, unknown>;
}

function rowsOf(account: Record<string, unknown>, dataset: string): Row[] {
  const rows = account[dataset];
  if (!Array.isArray(rows)) throw new Failed('answer');
  return rows as Row[];
}

/** A figure of a row; anything but a number is an answer not understood, never a silent 0. */
function figure(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Failed('answer');
  return v;
}

const total = (rows: Row[], name: string): number => rows.reduce((n, r) => n + figure(r.sum?.[name]), 0);

/** The newest size of each bucket, together; null without any row or with a failure. */
async function filesNow(deps: Deps, token: string, account: string, now: number): Promise<number | null> {
  try {
    const node = await ask(deps, token, FILES_QUERY, { account, from: iso(now - DAY_MS), to: iso(now) });
    const newest = new Map<string, number>();
    for (const r of rowsOf(node, 'r2StorageAdaptiveGroups')) {
      const bucket = String(r.dimensions?.bucketName);
      if (!newest.has(bucket)) newest.set(bucket, figure(r.max?.payloadSize) + figure(r.max?.metadataSize));
    }
    return newest.size ? [...newest.values()].reduce((a, b) => a + b, 0) : null;
  } catch {
    return null;
  }
}

const iso = (ms: number): string => new Date(ms).toISOString();

let kept: { account: string; day: string; until: number; answer: AdminCloudflare } | null = null;

/** Drops the kept answer (tests). */
export function forgetCloudflare(): void {
  kept = null;
}

/** The figures, from the isolate's copy while it is fresh and of today. Never throws. */
export async function cloudflareFigures(env: Pick<Env, 'CF_ANALYTICS_TOKEN' | 'CF_ACCOUNT_ID'>, deps: Deps): Promise<AdminCloudflare> {
  const token = (env.CF_ANALYTICS_TOKEN ?? '').trim();
  const account = (env.CF_ACCOUNT_ID ?? '').trim();
  const missing = CLOUDFLARE_SECRETS.filter((name) => !(name === 'CF_ACCOUNT_ID' ? account : token));
  if (missing.length) return { state: 'off', missing };
  const now = deps.now();
  const day = utcDay(now);
  if (kept && kept.account === account && kept.day === day && now < kept.until) return kept.answer;
  const answer = await read(deps, token, account, now, day);
  kept = { account, day, until: now + (answer.state === 'ok' ? CLOUDFLARE_KEEP_MS : CLOUDFLARE_RETRY_MS), answer };
  return answer;
}

async function read(deps: Deps, token: string, account: string, now: number, day: string): Promise<AdminCloudflare> {
  try {
    const [node, files] = await Promise.all([
      ask(deps, token, DAY_QUERY, { account, from: iso(dayStart(day)), to: iso(now), day }),
      filesNow(deps, token, account, now),
    ]);
    const d1 = rowsOf(node, 'd1AnalyticsAdaptiveGroups');
    const of = (used: number, limit: number) => ({ used, limit });
    return {
      state: 'ok',
      at: now,
      day,
      requests: of(total(rowsOf(node, 'workersInvocationsAdaptive'), 'requests'), CLOUDFLARE_LIMITS.requests),
      rowsRead: of(total(d1, 'rowsRead'), CLOUDFLARE_LIMITS.rowsRead),
      rowsWritten: of(total(d1, 'rowsWritten'), CLOUDFLARE_LIMITS.rowsWritten),
      files: files === null ? null : of(files, CLOUDFLARE_LIMITS.files),
    };
  } catch (e) {
    return { state: 'failed', why: e instanceof Failed ? e.why : 'answer', at: now };
  }
}
