// Cloudflare's own figures (stage 105, A5; worker/cloudflare.ts) against a
// stub of the GraphQL API: no test calls Cloudflare.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminCloudflare } from '../../shared/cloud/api.ts';
import { CLOUDFLARE_KEEP_MS, CLOUDFLARE_RETRY_MS, GRAPHQL_URL, cloudflareFigures, forgetCloudflare } from '../cloudflare.ts';
import type { Deps } from '../runtime.ts';
import { T, at } from './helpers.ts';
import { adminJson } from './access-helpers.ts';

const NOW = T('2026-12-17T10:30:00Z');
const TOKEN = 'cf-secret-token-value';
const ENV = { CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: 'acc1' };

const account = (node: unknown): unknown => ({ data: { viewer: { accounts: [node] } }, errors: null });
const WORKERS = account({
  workersInvocationsAdaptive: [
    { sum: { requests: 41_000 }, dimensions: { scriptName: 'webcockpit' } },
    { sum: { requests: 1_500 }, dimensions: { scriptName: 'webcockpit-staging' } },
  ],
});
const D1 = account({
  d1AnalyticsAdaptiveGroups: [
    { sum: { rowsRead: 900_000, rowsWritten: 20_000 }, dimensions: { databaseId: 'a' } },
    { sum: { rowsRead: 100_000, rowsWritten: 61_000 }, dimensions: { databaseId: 'b' } },
  ],
});
// Newest first, as asked for: only each bucket's first row counts.
const FILES = account({
  r2StorageAdaptiveGroups: [
    { max: { payloadSize: 500, metadataSize: 5 }, dimensions: { bucketName: 'eu_webcockpit', datetime: '2026-12-17T10:00:00Z' } },
    { max: { payloadSize: 70, metadataSize: 1 }, dimensions: { bucketName: 'eu_webcockpit-staging', datetime: '2026-12-17T09:00:00Z' } },
    { max: { payloadSize: 900, metadataSize: 9 }, dimensions: { bucketName: 'eu_webcockpit', datetime: '2026-12-17T04:00:00Z' } },
  ],
});

interface Sent {
  url: string;
  auth: string | undefined;
  query: string;
  variables: Record<string, string>;
}
let sent: Sent[];
let logged: ReturnType<typeof vi.spyOn>;

type Answer = () => Response | Promise<Response>;
/** Cloudflare's three answers; `all` for the same to each question. */
function stub(now: number, o: { all?: Answer; workers?: Answer; d1?: Answer; files?: Answer } = {}): Deps {
  return at(now, async (url, init) => {
    const body = JSON.parse(init?.body ?? '{}') as { query: string; variables: Record<string, string> };
    sent.push({ url, auth: init?.headers?.Authorization, ...body });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    if (o.all) return o.all();
    if (body.query.includes('r2StorageAdaptiveGroups')) return (o.files ?? (() => Response.json(FILES)))();
    if (body.query.includes('d1AnalyticsAdaptiveGroups')) return (o.d1 ?? (() => Response.json(D1)))();
    return (o.workers ?? (() => Response.json(WORKERS)))();
  });
}

beforeEach(() => {
  sent = [];
  forgetCloudflare();
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => logged.mockRestore());

describe('cloudflareFigures', () => {
  it('not set up: says which secrets are missing and asks nobody', async () => {
    expect(await cloudflareFigures({}, stub(NOW))).toEqual({ state: 'off', missing: ['CF_ANALYTICS_TOKEN', 'CF_ACCOUNT_ID'] });
    expect(await cloudflareFigures({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ' ' }, stub(NOW))).toEqual({ state: 'off', missing: ['CF_ACCOUNT_ID'] });
    expect(sent).toEqual([]);
  });

  it('sums every Worker, database and bucket of the account for the UTC day', async () => {
    expect(await cloudflareFigures(ENV, stub(NOW))).toEqual({
      state: 'ok',
      at: NOW,
      day: '2026-12-17',
      requests: { used: 42_500, limit: 100_000 },
      rowsRead: { used: 1_000_000, limit: 5_000_000 },
      rowsWritten: { used: 81_000, limit: 100_000 },
      files: { used: 576, limit: 10e9 },
    } satisfies AdminCloudflare);
    expect(sent.map((s) => [s.url, s.auth])).toEqual([
      [GRAPHQL_URL, `Bearer ${TOKEN}`],
      [GRAPHQL_URL, `Bearer ${TOKEN}`],
      [GRAPHQL_URL, `Bearer ${TOKEN}`],
    ]);
    const of = (set: string) => sent.filter((s) => s.query.includes(set));
    expect(of('workersInvocationsAdaptive').map((s) => s.variables)).toEqual([{ account: 'acc1', from: '2026-12-17T00:00:00.000Z', to: '2026-12-17T10:30:00.000Z' }]);
    expect(of('d1AnalyticsAdaptiveGroups').map((s) => s.variables)).toEqual([{ account: 'acc1', day: '2026-12-17' }]);
    // As many rows as Cloudflare's own examples ask for.
    expect(of('workersInvocationsAdaptive')[0]?.query).toContain('workersInvocationsAdaptive(limit: 100,');
    expect(logged).not.toHaveBeenCalled();
    // The limits are the account's: no filter on one script, database or bucket.
    for (const s of sent) expect(s.query).not.toMatch(/(scriptName|databaseId|bucketName)\s*:/);
  });

  it('a day without any use is 0, not a failure', async () => {
    const none = { workers: () => Response.json(account({ workersInvocationsAdaptive: [] })), d1: () => Response.json(account({ d1AnalyticsAdaptiveGroups: [] })) };
    expect(await cloudflareFigures(ENV, stub(NOW, none))).toMatchObject({ state: 'ok', requests: { used: 0 }, rowsRead: { used: 0 } });
  });

  it('keeps the figures 5 minutes, and never over midnight', async () => {
    await cloudflareFigures(ENV, stub(NOW));
    expect(await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_KEEP_MS - 1))).toMatchObject({ at: NOW });
    expect(sent).toHaveLength(3);
    expect(await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_KEEP_MS))).toMatchObject({ at: NOW + CLOUDFLARE_KEEP_MS });
    expect(sent).toHaveLength(6);
    const late = T('2026-12-17T23:59:00Z');
    await cloudflareFigures(ENV, stub(late));
    expect(await cloudflareFigures(ENV, stub(late + 60_000))).toMatchObject({ day: '2026-12-18' });
    expect(sent).toHaveLength(12);
  });

  it('each failure has its reason, is kept a minute, and carries neither the token nor Cloudflare’s words', async () => {
    const errors = (message: string) => () => Response.json({ data: null, errors: [{ message }] });
    const cases: [string, Answer, string, string][] = [
      ['401', () => new Response('Unauthorized', { status: 401 }), 'refused', 'http-401'],
      ['403', () => new Response('', { status: 403 }), 'refused', 'http-403'],
      ['200 without access', errors(`not authorized for that account ${TOKEN}`), 'refused', 'error-access'],
      ['200 without the permission', errors('zone acc1 does not have access to the path. Refer to the documentation'), 'refused', 'error-access'],
      ['no account', () => Response.json({ data: { viewer: { accounts: [] } }, errors: null }), 'refused', 'empty-account'],
      ['429', () => new Response('', { status: 429 }), 'busy', 'http-429'],
      ['200 with the budget spent', errors('rate limiter budget depleted, try again after 5 minutes'), 'busy', 'error-budget'],
      ['502', () => new Response('', { status: 502 }), 'unreachable', 'http-502'],
      ['the network', () => Promise.reject(new Error(`down ${TOKEN}`)), 'unreachable', 'network'],
      ['a timeout', () => Promise.reject(new DOMException('x', 'TimeoutError')), 'unreachable', 'timeout'],
      ['an unknown field', errors('unknown field "requestz"'), 'answer', 'error-query'],
      ['not JSON', () => new Response('<html>'), 'answer', 'not-json'],
      ['a dataset missing', () => Response.json(account({})), 'answer', 'no-dataset'],
      ['a figure missing', () => Response.json(account({ workersInvocationsAdaptive: [{ sum: {} }], d1AnalyticsAdaptiveGroups: [{}], r2StorageAdaptiveGroups: [{}] })), 'answer', 'no-figure'],
    ];
    for (const [what, all, why, code] of cases) {
      forgetCloudflare();
      sent = [];
      logged.mockClear();
      expect(await cloudflareFigures(ENV, stub(NOW, { all })), what).toEqual({ state: 'failed', why, at: NOW });
      // The Worker's log: each question with a fixed code, nothing of Cloudflare's or the token.
      expect(logged.mock.calls, what).toEqual(['workersInvocationsAdaptive', 'd1AnalyticsAdaptiveGroups', 'r2StorageAdaptiveGroups'].map((q) => [`cloudflare figures: ${q} failed (${why}, ${code})`]));
      const asked = sent.length;
      await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_RETRY_MS - 1));
      expect(sent.length, what).toBe(asked);
      expect((await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_RETRY_MS))).state, what).toBe('ok');
    }
  });

  it('a failing dataset costs only its own figures, and is asked again after a minute', async () => {
    const down = () => new Response('', { status: 500 });
    const missing = { missing: 'unreachable' };
    const cases = [
      [{ workers: down }, { requests: missing, rowsRead: { used: 1_000_000 }, rowsWritten: { used: 81_000 }, files: { used: 576 } }],
      [{ d1: down }, { requests: { used: 42_500 }, rowsRead: missing, rowsWritten: missing, files: { used: 576 } }],
      [{ files: down }, { requests: { used: 42_500 }, rowsRead: { used: 1_000_000 }, files: missing }],
    ] as const;
    for (const [o, want] of cases) {
      forgetCloudflare();
      expect(await cloudflareFigures(ENV, stub(NOW, o))).toMatchObject({ state: 'ok', ...want });
      expect(await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_RETRY_MS))).toMatchObject({ at: NOW + CLOUDFLARE_RETRY_MS, requests: { used: 42_500 }, rowsRead: { used: 1_000_000 }, files: { used: 576 } });
    }
    forgetCloudflare();
    expect(await cloudflareFigures(ENV, stub(NOW, { files: () => Response.json(account({ r2StorageAdaptiveGroups: [] })) }))).toMatchObject({ state: 'ok', files: { missing: 'none' } });
  });

  it('GET /api/admin/cloudflare answers it (here without the secrets)', async () => {
    expect(await adminJson<AdminCloudflare>('/api/admin/cloudflare')).toEqual({ state: 'off', missing: ['CF_ANALYTICS_TOKEN', 'CF_ACCOUNT_ID'] });
  });
});
