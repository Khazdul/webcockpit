// What an open admin page costs (stage 105, the review's S3): D1's free plan
// is 5 million rows read a day for the whole account, and an overview left
// open must take little of it. The figures are D1's own (`meta.rows_read`)
// over a seed of a busy site: 600 devices, 1,500 published logs, 300
// accounts and 90 days. What is read how often is worker/admin/frame.ts's,
// which tests/unit/admin-page-shell.test.ts counts.
import { beforeEach, expect, it } from 'vitest';
import { sealedBatch } from '../auditlog.ts';
import { DAY_MS as DAY, type D1Statement } from '../runtime.ts';
import { NOW, admin, adminEnv, forgetAccessKeys } from './access-helpers.ts';
import { db, emptyTables, realEnv } from './helpers.ts';

const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);
beforeEach(async () => {
  await emptyTables();
  forgetAccessKeys();
});

it('a visible overview reads under 5 % of the day’s free rows in eight hours', { timeout: 60_000 }, async () => {
  const q: D1Statement[] = [];
  const x = (sql: string, ...b: unknown[]) => void q.push(db.prepare(sql).bind(...b));
  for (let i = 0; i < 600; i++) {
    const seen = i < 30 ? NOW - i * 1000 : NOW - (i % 35) * DAY - 3600_000;
    x("INSERT INTO presence (device,first_seen,last_seen,state,type,browser,version,day,beats,play_beats) VALUES (?1,?2,?3,?4,'desktop','Firefox','1.0',?5,10,5)", `d${i}`, seen - 5 * DAY, seen, i % 2 ? 'menu' : 'playing', iso(seen));
    for (let d = 0; d < 35; d++) if ((i + d) % 5 === 0) x('INSERT OR IGNORE INTO device_day (day,device) VALUES (?1,?2)', iso(NOW - d * DAY), `d${i}`);
  }
  for (let t = NOW - 90 * DAY; t < NOW; t += 300000) x('INSERT INTO stat_sample (ts,online,playing) VALUES (?1,20,10)', t);
  const M = ['devices','new_devices','peak_online','peak_playing','play_minutes','beats','devices_7d','devices_30d','new_accounts','accounts','item_bytes','run_bytes','pub_bytes','look_bytes','pubs_new','listed_new','votes','comments','notes','reports','views_once'];
  for (let d = 1; d <= 90; d++) {
    for (const m of M) x("INSERT INTO stat_daily (day,metric,key,value) VALUES (?1,?2,'',5)", iso(NOW - d * DAY), m);
    for (const [m, k] of [['type','desktop'],['type','mobile'],['browser','Firefox'],['browser','Chrome'],['version','1'],['version','2']]) x('INSERT INTO stat_daily (day,metric,key,value) VALUES (?1,?2,?3,5)', iso(NOW - d * DAY), m, k);
  }
  for (let a = 0; a < 300; a++) x("INSERT INTO account (id,name,name_key,created,last_seen,salt,kdf,auth_hash,recovery_hash,wrap_pw,wrap_rc,run_bytes,state) VALUES (?1,?1,?1,?2,?2,'','','','','','',100,?3)", `a${a}`, NOW - (a % 90) * DAY, a < 3 ? 'suspended' : 'active');
  for (let p = 0; p < 1500; p++) x("INSERT INTO publication (id,account,title,listed,state,created,updated,listed_at,pub_key,bytes) VALUES (?1,?2,'t',?3,'active',?4,?4,?5,?1,100)", `p${p}`, `a${p % 300}`, p % 2, NOW - (p % 90) * DAY, p % 2 ? NOW - (p % 90) * DAY : null);
  for (let v = 0; v < 600; v++) x('INSERT INTO vote (publication,account,stars,created,updated) VALUES (?1,?2,4,?3,?3)', `p${v}`, `a${v % 300}`, NOW - (v % 90) * DAY);
  for (let c = 0; c < 300; c++) { x("INSERT INTO comment (id,publication,account,text,created) VALUES (?1,?2,?3,'x',?4)", `c${c}`, `p${c}`, `a${c}`, NOW - (c % 90) * DAY); x("INSERT INTO note (id,account,text,created) VALUES (?1,?2,'x',?3)", `n${c}`, `a${c}`, NOW - (c % 90) * DAY); }
  for (let r = 0; r < 60; r++) x("INSERT INTO report (kind,target,account,reason,created,handled) VALUES (?1,?2,?3,'other',?4,?5)", ['run','comment','note'][r % 3], `${'pcn'[r % 3]}${r < 8 ? r % 3 : r}`, `a${r}`, NOW - r * 3600_000, r < 8 ? 0 : 1);
  for (let l = 0; l < 200; l++) x("INSERT INTO look_dir (name,owner,updated) VALUES (?1,?1,?2)", `l${l}`, NOW);
  for (let i = 0; i < q.length; i += 500) await db.batch(q.slice(i, i + 500));
  for (let i = 0; i < 100; i++) await sealedBatch(realEnv, db, { ts: i, who: 'w'.repeat(22), action: i % 4 ? 'pub.hide' : 'flag.on', target: i % 4 ? `t${i}` : 'stats', note: '' }, (e) => [e]);
  let rows = 0;
  const add = <R extends { meta?: unknown }>(r: R): R => {
    rows += Number((r.meta as { rows_read?: number } | undefined)?.rows_read ?? 0);
    return r;
  };
  const raw = new Map<unknown, D1Statement>();
  const counted = (s: D1Statement): unknown => {
    const out = {
      bind: (...b: unknown[]) => counted(s.bind(...b)),
      all: async () => add(await s.all()),
      run: async () => add(await s.run()),
      first: async () => add(await s.all()).results[0] ?? null,
    };
    raw.set(out, s);
    return out;
  };
  const env = adminEnv({
    DB: {
      prepare: (sql: string) => counted(db.prepare(sql)),
      batch: async (st: unknown[]) => (await db.batch(st.map((s) => raw.get(s) as D1Statement))).map(add),
    },
  });
  const cost = async (path: string): Promise<number> => {
    rows = 0;
    expect((await admin(path, { env })).status, path).toBe(200);
    expect(rows, path).toBeGreaterThan(0);
    return rows;
  };
  const queue = await cost('/api/admin/reports');
  let slow = 0;
  for (const path of ['/api/admin/stats', '/api/admin/log?chain=0&limit=4', '/api/admin/graphs?range=24h&only=online']) slow += await cost(path);
  // 480 minutes and 96 times five minutes; Cloudflare's figures read nothing of ours.
  expect(480 * queue + 96 * slow).toBeLessThan(0.05 * 5_000_000);
});
