// Cloudflare's own figures (stage 105, A5; worker/cloudflare.ts) against a
// stub of the GraphQL API: no test calls Cloudflare.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminCloudflare } from '../../shared/cloud/api.ts';
import { CLOUDFLARE_KEEP_MS, CLOUDFLARE_RETRY_MS, GRAPHQL_URL, cloudflareFigures, forgetCloudflare } from '../cloudflare.ts';
import type { Deps } from '../runtime.ts';
import { T, at } from './helpers.ts';
import { adminJson } from './access-helpers.ts';

const NOW = T('2026-12-17T10:30:00Z');
const TOKEN = 'cf-secret-token-value';
const ENV = { CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: 'acc1' };

const account = (node: unknown): unknown => ({ data: { viewer: { accounts: [node] } }, errors: null });
const DAY = account({
  workersInvocationsAdaptive: [
    { sum: { requests: 41_000 }, dimensions: { scriptName: 'webcockpit' } },
    { sum: { requests: 1_500 }, dimensions: { scriptName: 'webcockpit-staging' } },
  ],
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

function stub(now: number, day: () => Response | Promise<Response> = () => Response.json(DAY), files: () => Response = () => Response.json(FILES)): Deps {
  return at(now, async (url, init) => {
    const body = JSON.parse(init?.body ?? '{}') as { query: string; variables: Record<string, string> };
    sent.push({ url, auth: init?.headers?.Authorization, ...body });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    return body.query.includes('r2StorageAdaptiveGroups') ? files() : day();
  });
}

beforeEach(() => {
  sent = [];
  forgetCloudflare();
});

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
    ]);
    const day = sent.find((s) => s.query.includes('workersInvocationsAdaptive'));
    expect(day?.variables).toEqual({ account: 'acc1', from: '2026-12-17T00:00:00.000Z', to: '2026-12-17T10:30:00.000Z', day: '2026-12-17' });
    // The limits are the account's: no filter on one script, database or bucket.
    for (const s of sent) expect(s.query).not.toMatch(/(scriptName|databaseId|bucketName)\s*:/);
  });

  it('a day without any use is 0, not a failure', async () => {
    const none = account({ workersInvocationsAdaptive: [], d1AnalyticsAdaptiveGroups: [] });
    expect(await cloudflareFigures(ENV, stub(NOW, () => Response.json(none)))).toMatchObject({ state: 'ok', requests: { used: 0 }, rowsRead: { used: 0 } });
  });

  it('keeps the figures 5 minutes, and never over midnight', async () => {
    await cloudflareFigures(ENV, stub(NOW));
    expect(await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_KEEP_MS - 1))).toMatchObject({ at: NOW });
    expect(sent).toHaveLength(2);
    expect(await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_KEEP_MS))).toMatchObject({ at: NOW + CLOUDFLARE_KEEP_MS });
    expect(sent).toHaveLength(4);
    const late = T('2026-12-17T23:59:00Z');
    await cloudflareFigures(ENV, stub(late));
    expect(await cloudflareFigures(ENV, stub(late + 60_000))).toMatchObject({ day: '2026-12-18' });
    expect(sent).toHaveLength(8);
  });

  it('each failure has its reason, is kept a minute, and carries neither the token nor Cloudflare’s words', async () => {
    const errors = (message: string) => () => Response.json({ data: null, errors: [{ message }] });
    const cases: [string, () => Response | Promise<Response>, string][] = [
      ['401', () => new Response('Unauthorized', { status: 401 }), 'refused'],
      ['403', () => new Response('', { status: 403 }), 'refused'],
      ['200 without access', errors(`not authorized for that account ${TOKEN}`), 'refused'],
      ['no account', () => Response.json({ data: { viewer: { accounts: [] } }, errors: null }), 'refused'],
      ['429', () => new Response('', { status: 429 }), 'busy'],
      ['200 with the budget spent', errors('rate limiter budget depleted, try again after 5 minutes'), 'busy'],
      ['502', () => new Response('', { status: 502 }), 'unreachable'],
      ['the network or a timeout', () => Promise.reject(new Error(`timeout ${TOKEN}`)), 'unreachable'],
      ['an unknown field', errors('unknown field "requestz"'), 'answer'],
      ['not JSON', () => new Response('<html>'), 'answer'],
      ['a dataset missing', () => Response.json(account({ workersInvocationsAdaptive: [] })), 'answer'],
      ['a figure missing', () => Response.json(account({ workersInvocationsAdaptive: [{ sum: {} }], d1AnalyticsAdaptiveGroups: [] })), 'answer'],
    ];
    for (const [what, day, why] of cases) {
      forgetCloudflare();
      sent = [];
      expect(await cloudflareFigures(ENV, stub(NOW, day)), what).toEqual({ state: 'failed', why, at: NOW });
      const asked = sent.length;
      await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_RETRY_MS - 1));
      expect(sent.length, what).toBe(asked);
      expect((await cloudflareFigures(ENV, stub(NOW + CLOUDFLARE_RETRY_MS))).state, what).toBe('ok');
    }
  });

  it('a failure of the storage figure costs only that line', async () => {
    const down = () => new Response('', { status: 500 });
    expect(await cloudflareFigures(ENV, stub(NOW, undefined, down))).toMatchObject({ state: 'ok', requests: { used: 42_500 }, files: null });
    forgetCloudflare();
    expect(await cloudflareFigures(ENV, stub(NOW, undefined, () => Response.json(account({ r2StorageAdaptiveGroups: [] }))))).toMatchObject({ state: 'ok', files: null });
  });

  it('GET /api/admin/cloudflare answers it (here without the secrets)', async () => {
    expect(await adminJson<AdminCloudflare>('/api/admin/cloudflare')).toEqual({ state: 'off', missing: ['CF_ANALYTICS_TOKEN', 'CF_ACCOUNT_ID'] });
  });
});
