// The admin page in a browser without its Worker (stage 105, ADR 0209):
// its three files served with their CSP from an address of their own, and
// /api/admin/ answered from figures made up here. Nothing else is reached.
// Used by admin-page.spec.ts.
import type { Page } from '@playwright/test';
import {
  type AccountLimits, type AdminAccountDetail, type AdminAccountRow, type AdminCloudflare, type AdminFlag, type AdminGraphDay,
  type AdminGraphs, type AdminHiddenItem, type AdminLogRow, type AdminLookBlock, type AdminLookRow, type AdminReportItem, type AdminStats, DEFAULT_ACCOUNT_LIMITS,
} from '../../shared/cloud/api';
import { FLAG_TEXTS } from '../../shared/cloud/admin-texts';
import { ADMIN_CSP, ADMIN_CSS, ADMIN_HTML, ADMIN_JS } from '../../worker/admin/page';

export const ORIGIN = 'http://admin.test';
export const NOW = Date.UTC(2026, 11, 16, 20, 40);
const MB = 1024 * 1024;
const H = 3_600_000;
const DAY = 24 * H;

export type Kind = 'rich' | 'empty' | 'failing';
export interface Call { method: string; path: string; body: unknown }
export interface Fake {
  calls: Call[];
  stats: AdminStats;
  reports: AdminReportItem[];
  hidden: AdminHiddenItem[];
  cloudflare: AdminCloudflare;
  /** Paths (by their start) that answer 503. */
  failing: string[];
}

/** A picture of one pixel. */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const wave = (i: number, a: number): number => Math.sin(i * 1.7) * a + Math.sin(i * 0.6 + 1) * a * 0.7;
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);

function graphs(range: string, kind: Kind): AdminGraphs {
  const n = { '24h': 2, '7d': 7, '30d': 30, '90d': 45, all: 45 }[range] ?? 30;
  const empty = kind === 'empty';
  const days: AdminGraphDay[] = Array.from({ length: empty ? 1 : n }, (_, k) => {
    const back = (empty ? 1 : n) - 1 - k, i = 44 - back, w = new Date(NOW - back * DAY).getUTCDay() % 6 === 0 ? 1.25 : 1;
    const v = (x: number): number => (empty ? 0 : Math.max(0, Math.round(x)));
    return {
      day: iso(NOW - back * DAY), final: back > 0,
      m: {
        devices: v((24 + i * 0.5 + wave(i, 3)) * w), new_devices: v(4 + wave(i, 1.6)), play_minutes: v((14 + i * 0.2 + wave(i, 2.5)) * w * 60),
        devices_7d: v(50 + i * 0.9), devices_30d: v(90 + i * 1.3), new_accounts: v(1.2 + wave(i, 1)), accounts: v(2 + i / 9),
        run_bytes: v((200 + i * 3.2) * MB), pub_bytes: v((30 + i * 0.9) * MB), item_bytes: v((10 + i * 0.2) * MB), ...(back < 5 ? { look_bytes: v(4 * MB) } : {}),
        pubs_new: v(2.5 + wave(i, 1.6)), listed_new: v(1 + wave(i, 0.8)), views: v((34 + i * 0.6 + wave(i, 7)) * w), votes: v(6 + wave(i, 3)),
        // The app is told from the browsers since twelve days ago.
        ...(back < 12 ? { devices_app: v(17 - back * 0.7 + wave(i, 1)), new_devices_app: v(1.4 + wave(i, 0.7)), play_minutes_app: v((9 - back * 0.4 + wave(i, 1)) * 60), devices_7d_app: v(26 - back), devices_30d_app: v(34 - back * 1.5) } : {}),
        comments: v(2.4 + wave(i, 1.6)), notes: v(0.6 + wave(i, 0.7)), reports: i % 9 === 4 ? 2 : back === 0 && !empty ? 3 : 0,
      },
      ...(back >= 5 ? { estimated: ['views' as const] } : {}),
    };
  });
  const bucketMinutes = { '24h': 5, '7d': 30, '30d': 60, '90d': 180, all: 1440 }[range] ?? 60;
  const span = range === '24h' ? DAY : n * DAY, step = Math.max(bucketMinutes * 60_000, span / 300);
  const online = empty ? [] : Array.from({ length: Math.floor(span / step) }, (_, i) => {
    const h = ((i * step) / H) % 24, o = Math.max(1, Math.round(6 + 4 * Math.sin((h - 10) / 4) + wave(i / 9, 0.9)));
    const ts = NOW - span + i * step;
    return { ts, online: o, playing: Math.max(0, o - 1 - (i % 36 < 9 ? 1 : 0)), app: ts < NOW - 12 * DAY ? null : Math.max(0, Math.round(o * 0.35 + wave(i / 14, 0.5))) };
  });
  return {
    range: range as AdminGraphs['range'], now: NOW, bucketMinutes, online, days,
    split: empty ? { type: {}, browser: {}, version: {}, system: {} } : {
      type: { desktop: 710, phone: 220, tablet: 70 }, browser: { chrome: 390, firefox: 260, safari: 120, edge: 50, app: 150, other: 30 },
      version: { 'app 0.1.2': 110, 'app 0.1.1': 28, 'app 0.1.0': 12, '0.33.1': 370, '0.33.0': 240, '0.32.1': 90, '0.32.0': 60, '0.31.2': 40, '0.31.1': 30, '0.31.0': 15, '0.30.4': 5 },
      system: { windows: 62, linux: 41, macos: 9, unknown: 38 },
    },
    storage: empty ? { accounts: 0, itemBytes: 0, runBytes: 0, pubBytes: 0, lookBytes: 0 } : { accounts: 7, itemBytes: 19 * MB, runBytes: 342 * MB, pubBytes: 71 * MB, lookBytes: 4 * MB },
    largest: empty ? [] : ACCOUNTS.map((a) => ({ name: a.name, itemBytes: a.itemBytes, runBytes: a.runBytes, pubBytes: a.pubBytes, lookBytes: a.lookBytes })).sort((a, b) => b.runBytes - a.runBytes),
    sharing: empty ? { pubs: 0, listed: 0, hidden: 0, votes: 0, comments: 0, notes: 0, openReports: 0, reportedThings: 0 } : { pubs: 40, listed: 23, hidden: 2, votes: 312, comments: 87, notes: 19, openReports: 8, reportedThings: 3 },
  };
}

function account(name: string, born: number, seen: number, items: number, runs: number, runMB: number, pubs: number, over: Partial<AdminAccountRow> = {}): AdminAccountRow {
  const a = { name, created: NOW - born * DAY, lastSeen: NOW - seen * DAY, state: 'active' as const, items, itemBytes: items * 3000, runs, runBytes: runMB * MB, pubs, pubBytes: pubs * 600_000, lookImages: 3, lookBytes: 60_000, sessions: 2, appSessions: 0, ownLimits: false, ...over };
  return { ...a, bytes: a.itemBytes + a.runBytes + a.pubBytes + a.lookBytes };
}
const ACCOUNTS = [
  account('moria-runner', 31, 0, 204, 27, 172, 15, { ownLimits: true, sessions: 3, appSessions: 1 }), account('bree_walker', 29, 0, 96, 11, 40, 6), account('nimloth', 3, 0, 22, 2, 15, 1),
  account('tarn', 24, 1, 141, 19, 42, 9, { appSessions: 2 }), account('loud_orc', 20, 2, 33, 4, 26, 3, { state: 'suspended' }), account('grey_pilgrim', 18, 4, 310, 8, 38, 4), account('stonefoot', 11, 6, 58, 6, 30, 2),
];

const REPORTS: AdminReportItem[] = [
  { kind: 'run', target: 'aB3dE5fG7hJ9', title: 'Trolls at the Ford', sender: 'loud_orc', state: 'hidden', hiddenReason: 'reports', reasons: { harassment: 4, other: 1 }, reporters: 5, newest: NOW - 2 * H, text: 'He calls my character names through the whole log.' },
  { kind: 'comment', target: 'cM2nP4qR6sT8', title: 'Moria in the dark', sender: 'tarn', state: 'active', content: 'Everyone knows he works at the library in [town], go say hi', pub: 'kL1mN3oP5qR7', reasons: { real_life: 2 }, reporters: 2, newest: NOW - 5 * H, text: 'This is about me in real life.' },
  { kind: 'note', target: 'nT2uV4wX6yZ8', title: '', sender: 'bree_walker', state: 'active', content: 'Selling a key to the old tower, mail me', reasons: { rules: 1 }, reporters: 1, newest: NOW - 26 * H },
];
const HIDDEN: AdminHiddenItem[] = [
  { kind: 'run', target: 'hW1xY3zA5bC7', title: 'Warg hunt gone wrong', sender: 'moria-runner', created: NOW - 12 * DAY, hiddenReason: 'admin', hiddenAt: NOW - 9 * DAY, note: 'asked for by the player', openReports: 0 },
  { kind: 'comment', target: 'hC2dE4fG6hJ8', title: 'Bree at night', sender: 'loud_orc', content: 'You are all cowards', pub: 'kL1mN3oP5qR7', created: NOW - 14 * DAY, hiddenReason: 'reports', hiddenAt: null, openReports: 0 },
];
const LOG: AdminLogRow[] = ([
  ['flag.on', 'stats', '', 3 * H], ['account.limits', 'moria-runner', 'runBytes 50 MB → 200 MB — a big collection', 2 * DAY], ['account.suspend', 'loud_orc', 'after five reports', 2.1 * DAY],
  ['pub.hide', 'hW1xY3zA5bC7', 'asked for by the player', 9 * DAY], ['limits.default', 'defaults', 'commentsPerHour 20 → 30', 11 * DAY], ['look.block-image', 'grishnak', '', 14 * DAY],
  ['flag.on', 'gallery', '', 16 * DAY], ['comment.dismiss', 'cQ2rS4tU6vW8', '', 20 * DAY], ['note.delete', 'nQ2rS4tU6vW8', 'an advert', 25 * DAY], ['flag.off', 'discord', '', 40 * DAY],
] as const).map(([action, target, note, ago], i) => ({ id: 140 - i, ts: NOW - ago, action, target, note, by: 'aX3f9k2Q', sealed: i < 9 }));

function stats(kind: Kind): AdminStats {
  const flags = Object.fromEntries(Object.keys(FLAG_TEXTS).map((k) => {
    const def = !['gallery', 'runes', 'discord', 'looks', 'stats'].includes(k);
    const own = !def && kind !== 'empty';
    return [k, { value: own || def, default: def, override: own ? true : null, changed: own ? NOW - 16 * DAY : null } satisfies AdminFlag];
  })) as AdminStats['flags'];
  const none = kind === 'empty';
  return {
    environment: none ? 'staging' : 'production', now: NOW, flags,
    online: none ? { total: 0, app: 0, menu: 0, playing: 0, replay: 0 } : { total: 7, app: 3, menu: 2, playing: 5, replay: 0 },
    today: { day: iso(NOW), devices: none ? 0 : 49, newDevices: none ? 0 : 4, peakOnline: none ? 0 : 11, peakPlaying: none ? 0 : 8, playMinutes: none ? 0 : 1260, beats: none ? 0 : 900, devicesApp: none ? 0 : 17 },
  };
}

function detail(a: AdminAccountRow): AdminAccountDetail {
  const own: Partial<AccountLimits> = a.ownLimits ? { runBytes: 200 * MB } : {};
  return {
    account: a, limits: { builtIn: DEFAULT_ACCOUNT_LIMITS, defaults: DEFAULT_ACCOUNT_LIMITS, own, effective: { ...DEFAULT_ACCOUNT_LIMITS, ...own } },
    sessions: { count: a.sessions, lastUsed: a.lastSeen }, community: { listed: 9, votes: 41, comments: 12, notes: 3, reportsMade: 1, reportsOpen: a.name === 'tarn' ? 1 : 0 },
    log: LOG.filter((e) => e.target === a.name),
  };
}

/** Serves the page and its API; the answers follow what is done on the page. */
export async function fakeAdmin(page: Page, kind: Kind = 'rich'): Promise<Fake> {
  const empty = kind === 'empty';
  const f: Fake = {
    calls: [], stats: stats(kind), reports: empty ? [] : structuredClone(REPORTS), hidden: empty ? [] : structuredClone(HIDDEN), failing: kind === 'failing' ? ['/api/'] : [],
    cloudflare: empty ? { state: 'off', missing: ['CF_ANALYTICS_TOKEN', 'CF_ACCOUNT_ID'] } : {
      state: 'ok', at: NOW - 60_000, day: iso(NOW), requests: { used: 31_200, limit: 100_000 }, rowsRead: { used: 410_000, limit: 5_000_000 }, rowsWritten: { used: 9_400, limit: 100_000 }, files: { used: 436 * MB, limit: 10e9 },
    },
  };
  let accounts = empty ? [] : structuredClone(ACCOUNTS);
  // Two characters of one player, each with a picture; what is blocked or removed goes from them.
  const looks = new Map(['grishnak', 'snaga'].map((name) => [name, { name, race: 'orc', subrace: null, sex: 'male', token: null, image: `img-${name}`, imagesBlocked: false, updated: NOW - DAY } satisfies AdminLookRow as AdminLookRow]));
  let blocks: AdminLookBlock[] = empty ? [] : [{ kind: 'image', id: 'i123', name: 'bolg', note: 'not his own picture', created: NOW - 14 * DAY }];
  await page.clock.setFixedTime(NOW);
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname, q = url.searchParams, method = req.method();
    if (url.origin !== ORIGIN) return route.abort();
    const file = { '/admin': [ADMIN_HTML, 'text/html'], '/admin/admin.css': [ADMIN_CSS, 'text/css'], '/admin/admin.js': [ADMIN_JS, 'text/javascript'] }[p];
    if (file) return route.fulfill({ body: file[0], contentType: `${file[1]}; charset=utf-8`, headers: { 'Content-Security-Policy': ADMIN_CSP } });
    if (p === '/release.json') return route.fulfill({ json: { version: '0.33.1' } });
    if (!p.startsWith('/api/admin/')) return route.fulfill({ status: 404, body: '' });
    const body: unknown = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    f.calls.push({ method, path: p + url.search, body });
    if (f.failing.some((x) => p.startsWith(x))) return route.fulfill({ status: 503, json: { error: 'unavailable' } });
    const ok = (json: unknown) => route.fulfill({ json });
    const at = p.slice('/api/admin/'.length).split('/').map(decodeURIComponent), [what, id = ''] = at;
    if (method !== 'GET') {
      if (what === 'flags') {
        const flag = f.stats.flags[id as keyof AdminStats['flags']];
        Object.assign(flag, method === 'DELETE' ? { value: flag.default, override: null, changed: null } : { value: (body as { value: boolean }).value, override: (body as { value: boolean }).value, changed: NOW });
        return ok(flag);
      }
      const act = (body as { action?: string } | undefined)?.action;
      if (what === 'pub' || what === 'comment' || what === 'note') {
        const it = [...f.reports, ...f.hidden].find((x) => x.target === id);
        f.reports = f.reports.filter((x) => x.target !== id);
        f.hidden = f.hidden.filter((x) => x.target !== id);
        if (act === 'hide' && it) f.hidden.unshift({ kind: it.kind, target: it.target, title: it.title, sender: it.sender, content: it.content, pub: it.pub, created: NOW - DAY, hiddenAt: NOW, hiddenReason: 'admin', openReports: 0 });
      }
      if (what === 'look') looks.delete(id);
      if (what === 'look-blocks' && method === 'POST') {
        const b = body as { kind: 'image' | 'owner'; name: string; note?: string };
        blocks.unshift({ kind: b.kind, id: `${b.kind}-${b.name}`, name: b.name, note: b.note ?? '', created: NOW });
        for (const r of looks.values()) if (b.kind === 'owner' || r.name === b.name) Object.assign(r, { image: null, imagesBlocked: b.kind === 'owner' });
      }
      if (what === 'look-blocks' && method === 'DELETE') {
        blocks = blocks.filter((b) => !(b.kind === id && b.id === at[2]));
        if (id === 'owner') for (const r of looks.values()) r.imagesBlocked = false;
      }
      const acc = what === 'account' && accounts.find((a) => a.name === id);
      if (acc && act === 'suspend') acc.state = 'suspended';
      if (acc && act === 'restore') acc.state = 'active';
      if (acc && act === 'end-sessions') acc.sessions = acc.appSessions = 0;
      if (acc && act === 'delete') accounts = accounts.filter((a) => a !== acc);
      return route.fulfill({ status: 204 });
    }
    switch (what) {
      case 'stats': return ok(f.stats);
      case 'cloudflare': return ok(f.cloudflare);
      case 'reports': return ok({ items: f.reports });
      case 'hidden': return ok({ items: f.hidden, total: f.hidden.length });
      case 'pub': return ok({ id, title: 'x', description: '', sender: 'loud_orc', character: 'Grishnák', level: 34, lengthS: 900, created: NOW - 2 * DAY, views: 61, bytes: 1.2 * MB });
      case 'graphs': return ok(graphs(q.get('range') ?? '30d', kind));
      case 'limits': return ok({ builtIn: DEFAULT_ACCOUNT_LIMITS, defaults: empty ? DEFAULT_ACCOUNT_LIMITS : { ...DEFAULT_ACCOUNT_LIMITS, commentsPerHour: 30 } });
      case 'accounts': {
        const list = accounts.filter((a) => (q.get('state') === 'all' || a.state === q.get('state')) && (!q.get('client') || a.appSessions > 0 === (q.get('client') === 'app')) && a.name.includes(q.get('q') ?? ''));
        return ok({ total: list.length, page: 1, pageSize: 50, accounts: list, totals: { accounts: accounts.length, bytes: accounts.reduce((n, a) => n + a.bytes, 0) } });
      }
      case 'account': {
        const a = accounts.find((x) => x.name === id);
        return a ? ok(detail(a)) : route.fulfill({ status: 404, json: { error: 'not_found' } });
      }
      case 'log': {
        const all = empty ? [] : LOG.filter((e) => !q.get('q') || e.target.includes(q.get('q') as string));
        const n = Number(q.get('limit') ?? 100);
        return ok({ entries: all.slice(0, n), next: null, total: all.length, ...(q.get('chain') === '0' ? {} : { chain: { state: 'intact', sealed: 9, unsealed: 1, brokenAt: null, broken: [], brokenCount: 0, head: 'q3Zt8pLm09wE' } }) });
      }
      case 'look-blocks': return ok({ blocks, directory: empty ? 0 : 214 });
      case 'look-img': return route.fulfill({ body: PIXEL, contentType: 'image/png' });
      case 'look': return looks.has(id) ? ok(looks.get(id)) : route.fulfill({ status: 404, json: { error: 'not_found' } });
      default: return route.fulfill({ status: 404, json: { error: 'not_found' } });
    }
  });
  return f;
}

export async function openAdmin(page: Page, hash = ''): Promise<void> {
  // From another address each time: a hash alone would not load the page anew.
  await page.goto('about:blank');
  await page.goto(`${ORIGIN}/admin${hash}`);
  await page.locator('main h1').waitFor({ state: 'attached' });
  // Read, or said not to be: nothing on the page is loading.
  await page.locator('main .none', { hasText: 'Loading…' }).first().waitFor({ state: 'detached' });
}
