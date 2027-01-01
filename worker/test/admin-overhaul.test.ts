// Stage 105's admin endpoints and figures (ADR 0209): hidden things, views
// counted once, one definition of the totals, the default followed again,
// the environment's name. Through the router as the owner.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminAccounts, AdminFlag, AdminGraphs, AdminHidden, AdminLogPage, AdminOnlineGraph, AdminReports, AdminStats, CommentPage } from '../../shared/cloud/api.ts';
import { flags, forgetFlags } from '../flags.ts';
import { environmentOf } from '../router.ts';
import { DAILY_CRON, dayOf, rollUp, runCron } from '../stats.ts';
import { NOW, admin, adminEnv, adminJson, forgetAccessKeys } from './access-helpers.ts';
import { ccall, commented, list, noted, voted } from './community-helpers.ts';
import { count, db, device, emptyTables } from './helpers.ts';
import { DAY, call, oldSignUp, payload, publish, reportOf, signUp } from './share-helpers.ts';

beforeEach(async () => {
  await emptyTables();
  forgetAccessKeys();
});

const act = async (path: string, body: unknown, now = NOW): Promise<void> => {
  expect((await admin(path, { body, now })).status, path).toBe(204);
};
const hiddenList = (): Promise<AdminHidden> => adminJson<AdminHidden>('/api/admin/hidden');

describe('GET /api/admin/hidden (A1)', () => {
  /** A listed run of alice's with a comment and a note of bob's. */
  async function world(): Promise<{ run: string; comment: string; note: string }> {
    const alice = await signUp('alice');
    const bob = await signUp('bob');
    const run = await list(alice, { title: 'Trolls at the ford' });
    return { run, comment: await commented(bob, run, 'Rude words.'), note: await noted(bob, 'A rude note.') };
  }

  it('empty without hidden things', async () => {
    await world();
    expect(await hiddenList()).toEqual({ items: [], total: 0 });
  });

  it('lists what the admin hid, the last first, with the time, the sender and the note', async () => {
    const w = await world();
    await act(`/api/admin/pub/${w.run}`, { action: 'hide', note: 'asked for' }, NOW + 1000);
    await act(`/api/admin/comment/${w.comment}`, { action: 'hide', note: 'rude' }, NOW + 2000);
    await act(`/api/admin/note/${w.note}`, { action: 'hide' }, NOW + 3000);
    expect(await hiddenList()).toEqual({
      total: 3,
      items: [
        { kind: 'note', target: w.note, title: '', sender: 'bob', content: 'A rude note.', created: NOW, hiddenReason: 'admin', hiddenAt: NOW + 3000, openReports: 0 },
        { kind: 'comment', target: w.comment, title: 'Trolls at the ford', sender: 'bob', content: 'Rude words.', pub: w.run, created: NOW, hiddenReason: 'admin', hiddenAt: NOW + 2000, note: 'rude', openReports: 0 },
        { kind: 'run', target: w.run, title: 'Trolls at the ford', sender: 'alice', created: NOW, hiddenReason: 'admin', hiddenAt: NOW + 1000, note: 'asked for', openReports: 0 },
      ],
    } satisfies AdminHidden);
  });

  it('Restore brings each back for everyone; Delete removes it; both leave the list', async () => {
    const w = await world();
    const paths = [`/api/admin/pub/${w.run}`, `/api/admin/comment/${w.comment}`, `/api/admin/note/${w.note}`];
    const comments = async (): Promise<number> => ((await (await ccall('GET', `/api/pub/${w.run}/comments`)).json()) as CommentPage).total;
    for (const p of paths) await act(p, { action: 'hide' });
    expect((await ccall('GET', `/api/pub/${w.run}`)).status).toBe(451);
    for (const p of paths) await act(p, { action: 'restore' });
    expect(await hiddenList()).toEqual({ items: [], total: 0 });
    expect((await ccall('GET', `/api/pub/${w.run}`)).status).toBe(200);
    expect(await comments()).toBe(1);
    expect((await (await ccall('GET', '/api/runes')).json()) as unknown).toMatchObject({ notes: [{ id: w.note }] });
    expect(await db.prepare('SELECT (SELECT hidden_at FROM comment) AS c, (SELECT hidden_at FROM note) AS n').first()).toEqual({ c: null, n: null });

    for (const p of paths) await act(p, { action: 'hide' });
    await act(paths[1] as string, { action: 'delete' });
    await act(paths[2] as string, { action: 'delete' });
    await act(paths[0] as string, { action: 'delete' });
    expect(await hiddenList()).toEqual({ items: [], total: 0 });
    expect((await ccall('GET', `/api/pub/${w.run}`)).status).toBe(410);
    expect([await count('comment'), await count('note')]).toEqual([0, 0]);
  });

  it('hidden by five reports: says so, when, and how many are open; an older note of the admin’s is not theirs', async () => {
    const w = await world();
    // The admin's hiding and restoring of the run by hand first, its `reviewed` then taken off again.
    await act(`/api/admin/pub/${w.run}`, { action: 'hide', note: 'old' }, NOW - 5000);
    await act(`/api/admin/pub/${w.run}`, { action: 'restore' }, NOW - 4000);
    await db.prepare('UPDATE publication SET reviewed = 0').run();
    for (let i = 0; i < 5; i++) {
      const c = await oldSignUp(`rep${i}`);
      expect((await reportOf(c, w.run, {}, { now: NOW + i })).status).toBe(204);
      expect((await ccall('POST', '/api/u/report', { kind: 'comment', target: w.comment, reason: 'rules' }, { cookie: c, now: NOW + 100 + i })).status).toBe(204);
    }
    const { items } = await hiddenList();
    expect(items.map((i) => [i.kind, i.hiddenReason, i.hiddenAt, i.openReports, i.note])).toEqual([
      ['comment', 'reports', NOW + 104, 5, undefined],
      ['run', 'reports', NOW + 4, 5, undefined],
    ]);
    // Dismissed, it stays hidden and stays in the list.
    await act(`/api/admin/pub/${w.run}`, { action: 'dismiss' }, NOW + 9000);
    expect((await hiddenList()).items.find((i) => i.kind === 'run')).toMatchObject({ hiddenAt: NOW + 4, openReports: 0 });
  });

  it('hidden before the column: the admin’s from the log, the reports’ unknown and last', async () => {
    const w = await world();
    await act(`/api/admin/comment/${w.comment}`, { action: 'hide' }, NOW + 2000);
    await db.batch([
      db.prepare('UPDATE comment SET hidden_at = NULL'),
      db.prepare("UPDATE note SET state = 'hidden', hidden_reason = 'reports'"),
    ]);
    expect((await hiddenList()).items.map((i) => [i.kind, i.hiddenAt])).toEqual([
      ['comment', NOW + 2000],
      ['note', null],
    ]);
  });
});

describe('views a day, each counted once (A2)', () => {
  const view = async (id: string, dev: string, ip: string, now = NOW): Promise<void> => {
    expect((await ccall('POST', `/api/pub/${id}/view`, { device: dev }, { ip, now, headers: { 'content-type': 'application/json' } })).status).toBe(204);
  };
  const days = async (now = NOW): Promise<AdminGraphs['days']> => (await adminJson<AdminGraphs>('/api/admin/graphs?range=7d', { now })).days;

  it('through the view endpoint: a repeat, a second device and a change of network add nothing; today and the rolled-up day agree with the log’s own count', async () => {
    const alice = await signUp('alice');
    const a = await list(alice);
    const b = await list(alice, { seed: 2 });
    const d = device();
    await view(a, d, '198.51.100.1');
    await view(a, d, '198.51.100.1');
    await view(a, device(), '198.51.100.1');
    await view(a, d, '198.51.100.2');
    await view(b, d, '198.51.100.1');
    await view(a, device(), '198.51.100.3');
    const own = async () => (await db.prepare('SELECT SUM(views) AS n FROM publication').first<{ n: number }>())?.n;
    expect(await own()).toBe(3);
    expect(await count('pub_view')).toBeGreaterThan(5);
    const today = (await days()).at(-1);
    expect(today?.m.views).toBe(3);
    expect(today?.estimated).toBeUndefined();

    // After the roll-up (twice), and after the day's rows are pruned, it is the same.
    for (let i = 0; i < 2; i++) await runCron(adminEnv(), DAILY_CRON, Date.parse('2026-11-16T00:10:00Z'));
    const later = (await days(NOW + DAY)).find((x) => x.day === '2026-11-15');
    expect(later).toMatchObject({ final: true, m: { views: 3 } });
    expect(later?.estimated).toBeUndefined();
    expect((await days(NOW + DAY)).at(-1)?.m.views).toBe(0);
  });

  it('a hidden run is not counted, and a deleted account’s views stay in the day', async () => {
    const alice = await signUp('alice');
    const id = await list(alice);
    await view(id, device(), '198.51.100.1');
    await act(`/api/admin/pub/${id}`, { action: 'hide' });
    expect((await ccall('POST', `/api/pub/${id}/view`, { device: device() }, { ip: '198.51.100.2', headers: { 'content-type': 'application/json' } })).status).toBe(451);
    await act('/api/admin/account/alice', { action: 'delete', confirm: 'alice' });
    expect(await count('pub_view')).toBe(0);
    expect((await days()).at(-1)?.m.views).toBe(1);
  });

  it('a day stored before: half, marked as an estimate, the row untouched; no views stored: absent', async () => {
    await db.prepare("INSERT INTO stat_daily (day, metric, key, value) VALUES ('2026-11-12', 'views', '', 41), ('2026-11-12', 'votes', '', 7), ('2026-11-13', 'votes', '', 2)").run();
    const d = await days();
    expect(d.find((x) => x.day === '2026-11-12')).toEqual({ day: '2026-11-12', final: true, m: { views: 21, votes: 7 }, estimated: ['views'] });
    expect(d.find((x) => x.day === '2026-11-13')).toEqual({ day: '2026-11-13', final: true, m: { votes: 2 } });
    expect(await db.prepare("SELECT value FROM stat_daily WHERE metric = 'views'").first()).toEqual({ value: 41 });
    expect(dayOf('x', true, { views: 10, views_once: 4 })).toEqual({ day: 'x', final: true, m: { views: 4 } });
  });

  it('migration 0012 starts the days not rolled up yet from their address rows, and leaves the stored ones alone', async () => {
    const sql = (Object.values(import.meta.glob('../migrations/0012_admin_overhaul.sql', { query: '?raw', import: 'default', eager: true }))[0] ?? '') as string;
    const seed = sql.slice(sql.indexOf('INSERT OR IGNORE INTO stat_daily'));
    await db.batch([
      db.prepare("INSERT INTO pub_view (pub, device, day) VALUES ('p', 'd1', '2026-11-15'), ('p', 'a:1', '2026-11-15'), ('q', 'd1', '2026-11-15'), ('q', 'a:1', '2026-11-15'), ('p', 'd1', '2026-11-14'), ('p', 'a:1', '2026-11-14')"),
      db.prepare("INSERT INTO stat_daily (day, metric, key, value) VALUES ('2026-11-14', 'views', '', 2)"),
    ]);
    await db.prepare(seed).run();
    expect((await db.prepare('SELECT day, metric, value FROM stat_daily ORDER BY day').all()).results).toEqual([
      { day: '2026-11-14', metric: 'views', value: 2 },
      { day: '2026-11-15', metric: 'views_once', value: 2 },
    ]);
  });
});

describe('one definition of the totals (A7, A8)', () => {
  it('own images are in every storage total, in the largest accounts and in the day', async () => {
    await signUp('alice');
    await signUp('bob');
    await db.prepare("UPDATE account SET item_bytes = 100, run_bytes = 200, pub_bytes = 300 WHERE name_key = 'alice'").run();
    await db.prepare("UPDATE account SET look_bytes = 1000 WHERE name_key = 'bob'").run();
    const g = await adminJson<AdminGraphs>('/api/admin/graphs?range=7d');
    expect(g.storage).toEqual({ accounts: 2, itemBytes: 100, runBytes: 200, pubBytes: 300, lookBytes: 1000 });
    expect(g.largest.map((a) => [a.name, a.itemBytes + a.runBytes + a.pubBytes + a.lookBytes])).toEqual([
      ['bob', 1000],
      ['alice', 600],
    ]);
    expect(g.days.at(-1)?.m.look_bytes).toBe(1000);
    const list = await adminJson<AdminAccounts>('/api/admin/accounts?sort=bytes');
    expect(list.totals.bytes).toBe(1600);
    expect(list.accounts.map((a) => [a.name, a.bytes])).toEqual(g.largest.map((a) => [a.name, a.itemBytes + a.runBytes + a.pubBytes + a.lookBytes]));
    await rollUp(db, '2026-11-15');
    expect(await db.prepare("SELECT value FROM stat_daily WHERE metric = 'look_bytes'").first()).toEqual({ value: 1000 });
  });

  it('votes, comments, notes and listings are what a visitor sees', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bob');
    const carol = await signUp('carol');
    const shown = await list(alice);
    const hidden = await list(alice, { seed: 2 });
    for (const id of [shown, hidden]) {
      for (const c of [bob, carol]) {
        await voted(c, id, 4);
        await commented(c, id);
      }
    }
    await noted(bob);
    await noted(carol);
    const seen = async (): Promise<unknown> => {
      const g = (await adminJson<AdminGraphs>('/api/admin/graphs')).sharing;
      return { listed: g.listed, votes: g.votes, comments: g.comments, notes: g.notes };
    };
    expect(await seen()).toEqual({ listed: 2, votes: 4, comments: 4, notes: 2 });
    await act(`/api/admin/pub/${hidden}`, { action: 'hide' });
    expect(await seen()).toEqual({ listed: 1, votes: 2, comments: 2, notes: 2 });
    await act('/api/admin/account/carol', { action: 'suspend' });
    expect(await seen()).toEqual({ listed: 1, votes: 1, comments: 1, notes: 1 });
    // A suspended sender's runs stay up, so they count.
    await act('/api/admin/account/alice', { action: 'suspend' });
    expect((await call('GET', `/api/pub/${shown}`)).status).toBe(200);
    expect(await seen()).toEqual({ listed: 1, votes: 1, comments: 1, notes: 1 });
  });

  it('open reports and the things they are on, the things as many as the queue holds', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bob');
    const carol = await signUp('carol');
    const one = await list(alice);
    const two = await list(alice, { seed: 2 });
    for (const c of [bob, carol]) expect((await reportOf(c, one)).status).toBe(204);
    expect((await reportOf(bob, two)).status).toBe(204);
    const g = async () => (await adminJson<AdminGraphs>('/api/admin/graphs')).sharing;
    expect(await g()).toMatchObject({ openReports: 3, reportedThings: 2 });
    expect((await adminJson<AdminReports>('/api/admin/reports')).items).toHaveLength(2);
    // A thing its sender took away is not in the queue, whatever its reports say.
    await db.prepare("UPDATE publication SET state = 'removed' WHERE id = ?1").bind(two).run();
    expect(await g()).toMatchObject({ openReports: 2, reportedThings: 1 });
    expect((await adminJson<AdminReports>('/api/admin/reports')).items).toHaveLength(1);
  });

  it('?only=online is the online graph of the whole answer', async () => {
    for (let i = 0; i < 40; i++) await db.prepare('INSERT INTO stat_sample (ts, online, playing) VALUES (?1, ?2, ?3)').bind(NOW - i * 290_000, i % 7, i % 3).run();
    for (const range of ['24h', '7d', '90d']) {
      const { range: r, now, bucketMinutes, online } = await adminJson<AdminGraphs>(`/api/admin/graphs?range=${range}`);
      expect(online.length).toBeGreaterThan(0);
      expect(await adminJson<AdminOnlineGraph>(`/api/admin/graphs?range=${range}&only=online`), range).toEqual({ range: r, now, bucketMinutes, online });
    }
    for (const bad of ['range=24h&only=days', 'range=all&only=online']) expect((await admin(`/api/admin/graphs?${bad}`)).status, bad).toBe(400);
  });

  it('new links and new listings are two figures: an old log listed today is only in the second (A10)', async () => {
    const alice = await signUp('alice');
    const id = await publish(alice, payload(50), undefined, { now: NOW - DAY });
    expect((await ccall('PATCH', `/api/u/pub/${id}`, { listed: true }, { cookie: alice })).status).toBe(200);
    const today = (await adminJson<AdminGraphs>('/api/admin/graphs')).days.at(-1);
    expect(today?.m).toMatchObject({ pubs_new: 0, listed_new: 1 });
  });
});

describe('DELETE /api/admin/flags/<name> (A12)', () => {
  const del = (name: string, headers?: Record<string, string>) => admin(`/api/admin/flags/${name}`, { method: 'DELETE', ...(headers ? { headers } : {}) });
  const log = async () => (await adminJson<AdminLogPage>('/api/admin/log?kind=flags')).entries.map((e) => [e.action, e.target]);

  it('removes the override, so a later default holds; logged once; the last change is told', async () => {
    expect((await admin('/api/admin/flags/looks', { method: 'PUT', body: { value: true }, now: NOW - 1000 })).status).toBe(200);
    const on = (await adminJson<AdminStats>('/api/admin/stats')).flags;
    expect(on.looks).toEqual({ value: true, default: true, override: true, changed: NOW - 1000 });
    expect(on.sync.changed).toBeNull();

    const res = await del('looks');
    expect(res.status).toBe(200);
    expect((await res.json()) as AdminFlag).toEqual({ value: true, default: true, override: null, changed: NOW });
    expect(await count('flag')).toBe(0);
    forgetFlags(db);
    expect((await adminJson<AdminStats>('/api/admin/stats', { env: adminEnv({ FLAG_LOOKS: false }) })).flags.looks).toMatchObject({ value: false, override: null });

    // Again: nothing to do, nothing logged.
    expect((await del('looks')).status).toBe(200);
    expect(await log()).toEqual([
      ['flag.default', 'looks'],
      ['flag.on', 'looks'],
    ]);
    expect((await adminJson<AdminLogPage>('/api/admin/log')).chain).toMatchObject({ state: 'intact', sealed: 2 });
  });

  it('the page reads past the isolate’s cache: a switch made by another isolate is seen at once', async () => {
    const looks = async () => (await adminJson<AdminStats>('/api/admin/stats')).flags.looks;
    expect((await looks()).value).toBe(true);
    // Another isolate's write: this one's cache is not told.
    await db.prepare("INSERT INTO flag (name, value) VALUES ('looks', 0)").run();
    expect(await looks()).toMatchObject({ value: false, override: false });
    // And the cache has the new rows with it.
    expect((await flags(adminEnv(), NOW)).looks).toBe(false);
  });

  it('a read that fails after the write does not make the write look undone', async () => {
    const broken = {
      prepare: (sql: string) => {
        if (sql.startsWith('SELECT target, MAX(ts)')) throw new Error('down');
        return db.prepare(sql);
      },
      batch: (st: Parameters<typeof db.batch>[0]) => db.batch(st),
    };
    const env = adminEnv({ DB: broken });
    const off = await admin('/api/admin/flags/looks', { method: 'PUT', body: { value: false }, env });
    expect([off.status, await off.json()]).toEqual([200, { value: false, default: true, override: false, changed: NOW }]);
    const back = await admin('/api/admin/flags/looks', { method: 'DELETE', env });
    expect([back.status, await back.json()]).toEqual([200, { value: true, default: true, override: null, changed: NOW }]);
    expect(await log()).toEqual([
      ['flag.default', 'looks'],
      ['flag.off', 'looks'],
    ]);
  });

  it('has the guards of PUT', async () => {
    await admin('/api/admin/flags/looks', { method: 'PUT', body: { value: false } });
    expect((await del('nope')).status).toBe(404);
    expect((await del('looks', { 'X-WC': '1' })).status).toBe(403);
    expect((await del('looks', { 'X-WC': '1', Origin: 'https://evil.example' })).status).toBe(403);
    expect((await admin('/api/admin/flags/looks', { method: 'DELETE', token: null })).status).toBe(403);
    expect((await admin('/api/admin/flags/looks', { method: 'DELETE', env: adminEnv({ DB: undefined }) })).status).toBe(503);
    expect(await count('flag')).toBe(1);
    expect(await log()).toEqual([['flag.off', 'looks']]);
  });

  it('the last change is of the flag’s own actions: an account of the same name does not count', async () => {
    await signUp('looks');
    await act('/api/admin/account/looks', { action: 'suspend' });
    expect((await adminJson<AdminStats>('/api/admin/stats')).flags.looks.changed).toBeNull();
  });
});

describe('the environment’s name (A17)', () => {
  it('is the Worker’s var, whatever the host; local on a local host and without the var', async () => {
    const at = (env: string | undefined, url: string) => environmentOf(env === undefined ? {} : { ENVIRONMENT: env }, new URL(url));
    expect(at('production', 'https://mumecockpit.com/')).toBe('production');
    expect(at('staging', 'https://webcockpit-staging.example.workers.dev/')).toBe('staging');
    for (const u of ['http://127.0.0.1:8787/', 'http://localhost:5173/', 'http://x.localhost/', 'http://[::1]/']) expect(at('production', u), u).toBe('local');
    expect(at(undefined, 'https://example.test/')).toBe('local');
    expect(at('other', 'https://example.test/')).toBe('local');
    expect((await adminJson<AdminStats>('/api/admin/stats', { env: adminEnv({ ENVIRONMENT: 'staging' }) })).environment).toBe('staging');
  });
});
