// @vitest-environment happy-dom
// The admin page's Numbers and the overview's figures (stage 66 C2, ADR
// 0157; stage 105, ADR 0209): the ranges, a graph's table and keys, gaps,
// estimates, storage; the weeks compared only when they are whole;
// Cloudflare's figures in each state.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AdminGraphs } from '../../shared/cloud/api.ts';
import { $, HOSTILE, MB, NOW, boot, bodyOf, buttonIn, cells, cloudflare, flag, gets, go, graphDays, graphs, iso, json, noMarkup, openRow, route, rowOf, settle, setup, state, stats, teardown, textsOf, view } from './admin-page-harness.ts';

beforeEach(setup);
afterEach(teardown);

const serve = (over: Partial<AdminGraphs> = {}): void => route('GET', '/api/admin/graphs', json(graphs(over)));
const figures = (): string[] => gets().filter((p) => p.startsWith('/api/admin/graphs'));
const table = async (key: string): Promise<string[][]> => {
  const b = await openRow(key);
  buttonIn(b, 'Table').click();
  return cells($('table', bodyOf(key)));
};
const press = (e: Element, key: string) => e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

describe('the admin page: Numbers', () => {
  it('a row for each figure with today’s; one read for the range; another range asks once and stands in the address', async () => {
    await boot('#numbers');
    expect(figures()).toEqual(['/api/admin/graphs?range=30d']);
    expect(textsOf('.row .t').filter((t) => / a day|^Devices,|in total/.test(t))).toEqual([
      'Devices a day', 'New devices a day', 'Play time a day (estimate)', 'New accounts a day', 'Devices, last 7 days', 'Devices, last 30 days', 'Storage in total', 'Views a day', 'Logs published a day',
      'Added to the Hall of Fame a day', 'Votes a day', 'Comments a day', 'Random Runes notes a day', 'Reports a day',
    ]);
    expect(rowOf('devices').textContent).toBe('Devices a day50');
    expect(rowOf('play-time').textContent).toContain('10 h');
    expect(rowOf('split-type').textContent).toContain('Computer 71%');
    buttonIn(view(), '90 days').click();
    await settle();
    expect(figures()).toEqual(['/api/admin/graphs?range=30d', '/api/admin/graphs?range=90d']);
    expect(location.hash).toBe('#numbers/90d');
    await openRow('devices');
    expect(location.hash).toBe('#numbers/90d/devices');
    expect(textsOf('[data-k^="range:"]')).toEqual(['7 days', '30 days', '90 days', 'All']);
  });

  it('the 24 hours belong to Online alone: its own choice of time, the keys read the values, and a table', async () => {
    await boot('#numbers/online');
    expect(figures().sort()).toEqual(['/api/admin/graphs?range=24h&only=online', '/api/admin/graphs?range=30d']);
    const b = bodyOf('online');
    expect(textsOf('[data-k^="online:"]', b)).toEqual(['24 h', '7 days', '30 days', '90 days', 'All']);
    const plot = $('.plot', b), read = $('.read', b);
    expect(read.textContent).toBe('Last 24 hours');
    press(plot, 'End');
    expect(read.textContent).toMatch(/: 6 online, 2 playing, 1 in the app$/);
    press(plot, 'Home');
    expect(read.textContent).toMatch(/: 3 online, 1 playing$/);
    press(plot, 'ArrowRight');
    expect(read.textContent).toMatch(/: 4 online, 2 playing$/);
    buttonIn(b, 'Table').click();
    expect(cells($('table', b)).length).toBe(24);
    expect(cells($('table', b))[0]?.slice(1)).toEqual(['6', '2', '1']);
    // Before the app was told apart: a dash, not a zero.
    expect(cells($('table', b)).at(-1)?.slice(1)).toEqual(['3', '1', '–']);
    buttonIn(b, '7 days').click();
    await settle();
    expect(figures().at(-1)).toBe('/api/admin/graphs?range=7d&only=online');
    expect(location.hash).toBe('#numbers/online');
  });

  it('a graph as a table: today marked so far, a missing figure a dash and not a zero, an estimate marked', async () => {
    serve({ days: graphDays(30, (back) => (back === 3 ? { m: { devices: 1 } } : back === 5 ? { estimated: ['views'] } : {})).filter((d) => d.day !== iso(NOW - 7 * 86_400_000)) });
    await boot('#numbers');
    const rows = await table('views');
    expect(rows.length).toBe(30);
    expect(rows[0]).toEqual([`${iso(NOW)}, so far`, '40']);
    expect([rows[3]?.[1], rows[5]?.[1], rows[7]?.[1]]).toEqual(['–', 'about 40', '–']);
    expect(bodyOf('views').textContent).toContain('are an estimate: half of what was counted then');
    buttonIn(bodyOf('views'), 'Graph').click();
    // 30 days less the two without a figure; today and the estimate paler.
    expect(bodyOf('views').querySelectorAll('.bar-v').length).toBe(28);
    expect(bodyOf('views').querySelectorAll('.is-today, .is-est').length).toBe(2);
    const line = await openRow('devices-7');
    expect((line.querySelector('path.line')?.getAttribute('d') ?? '').startsWith('M')).toBe(true);
    expect(line.querySelectorAll('path.line').length).toBeGreaterThan(1);
  });

  it('the desktop app beside the browsers: from the day it is known, never a guess for the days before', async () => {
    serve({
      days: graphDays(30, (back) => ({ m: { devices: 10, devices_30d: 30, ...(back < 5 ? { devices_app: back === 0 ? 0 : 4, devices_30d_app: 6 } : {}) } })),
      split: { type: { desktop: 90 }, browser: { chrome: 200, app: 16, other: 84 }, version: { 'app 0.1.2': 12, 'app 0.1.1': 4, '0.35.1': 284 }, system: { unknown: 9, windows: 5, linux: 2 } },
    });
    await boot('#numbers');
    expect(rowOf('online').textContent).toContain('2 in a browser, 1 in the desktop app');
    const rows = await table('devices');
    expect([rows[0], rows[4], rows[5]].map((r) => r?.slice(1))).toEqual([['10', '0', '10'], ['6', '4', '10'], ['–', '–', '10']]);
    buttonIn(bodyOf('devices'), 'Graph').click();
    expect(bodyOf('devices').querySelectorAll('.bar-app').length).toBe(4);
    expect(bodyOf('devices').textContent).toContain('the app was counted among the browsers, and its part is not known');
    expect((await openRow('devices-30')).querySelectorAll('path.line.is-app').length).toBe(1);
    // Five days know the app: 50 device-days, 16 of them the app's.
    expect(rowOf('split-client').textContent).toContain('In a browser 68%, Desktop app 32%');
    expect((await openRow('split-client')).textContent).toContain('those days are left out');
    const browsers = await openRow('split-browser');
    expect(textsOf('.t', browsers)).toEqual(['Chrome', 'Other']);
    expect(browsers.textContent).toContain('it stands under Other');
    expect(textsOf('.t', await openRow('split-version'))).toEqual(['0.35.1']);
    expect(textsOf('.t', await openRow('split-app'))).toEqual(['0.1.2', '0.1.1']);
    const systems = await openRow('split-system');
    expect(textsOf('.t', systems)).toEqual(['Not known', 'Windows', 'Linux']);
    expect(systems.textContent).toContain('older ones are Not known');
  });

  it('storage: the total with its parts, what is stored, the largest accounts as links; hostile names as text', async () => {
    serve({ largest: [{ name: HOSTILE, itemBytes: 0, runBytes: 50 * MB, pubBytes: 0, lookBytes: 0 }], split: { type: {}, browser: { [HOSTILE]: 1 }, version: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`0.${i}.0`, 9 - i])), system: {} } });
    await boot('#numbers');
    const rows = await table('storage-total');
    expect(rows[0]).toEqual([`${iso(NOW)}, so far`, '100 MB', '20 MB', '1 MB', '1 MB', '122 MB']);
    expect((await openRow('parts')).textContent).toBe('Saved logs100 MBPublished logs20 MBSynced items1 MBOwn images1 MB');
    const a = $('a', await openRow('largest'));
    expect([a.textContent, a.getAttribute('href')]).toEqual([HOSTILE, `#accounts/${encodeURIComponent(HOSTILE)}`]);
    expect((await openRow('split-browser')).textContent).toContain(HOSTILE);
    expect(textsOf('.t', await openRow('split-version')).at(-1)).toBe('Other');
    buttonIn(bodyOf('split-version'), 'Table').click();
    expect(cells($('table', bodyOf('split-version'))).length).toBe(9);
    noMarkup();
  });

  it('before any day is added: no figures made up, and why', async () => {
    serve({ online: [], days: [], split: { type: {}, browser: {}, version: {}, system: {} }, storage: { accounts: 0, itemBytes: 0, runBytes: 0, pubBytes: 0, lookBytes: 0 }, largest: [] });
    await boot('#numbers');
    expect(rowOf('devices').textContent).toBe('Devices a day–');
    expect((await openRow('devices')).textContent).toContain('No history yet. The first day is added after midnight UTC.');
    expect((await openRow('online')).textContent).toContain('No samples in this time.');
    expect(view().textContent).toContain('Nothing yet');
  });

  it('an unknown range or row is let be, and a failed read is said once a list', async () => {
    await boot('#numbers/bogus');
    expect(figures()).toEqual(['/api/admin/graphs?range=30d']);
    route('GET', '/api/admin/graphs', { status: 503, body: { error: 'unavailable' } });
    await boot('#numbers');
    expect(view().querySelectorAll('.fail').length).toBe(3);
    expect(view().textContent).toContain('Cloudflare’s free plan');
  });

  it('Cloudflare’s figures: use against the limit; not set up, refused and unread each say so, never zeros', async () => {
    route('GET', '/api/admin/cloudflare', json(cloudflare({ requests: { used: 85_000, limit: 100_000 }, files: { missing: 'none' }, rowsRead: { missing: 'busy' } })));
    const plan = () => $('#at-plan', view()).textContent ?? '';
    await boot('#numbers');
    expect(plan()).toContain('Requests to the server85,000 of 100,00085%');
    expect(plan()).toContain('File storageCloudflare gave no figure–');
    expect(plan()).toContain('Database readsCloudflare asks us to wait–');
    expect(plan()).toContain('Database writes300 of 100,000<1%');
    expect(plan()).toContain('It differs from Storage in total');
    for (const [answer, text] of [
      [{ state: 'off', missing: ['CF_ANALYTICS_TOKEN', 'CF_ACCOUNT_ID'] }, 'Not set up, so nobody watches the free limits. The server needs CF_ANALYTICS_TOKEN and CF_ACCOUNT_ID.'],
      [{ state: 'failed', why: 'refused', at: NOW }, 'No figures now: Cloudflare refused the token'], [{ state: 'failed', why: 'constructor', at: NOW }, 'No figures now: Cloudflare’s answer could not be read'],
    ] as const) {
      route('GET', '/api/admin/cloudflare', json(answer));
      await boot('#numbers');
      expect(plan()).toContain(text);
      expect(plan()).not.toMatch(/\d%/);
      await go('#overview');
      expect($('.warns.is-quiet').textContent).toContain('The free limits are not watched');
    }
  });
});

describe('the admin page: the overview’s figures', () => {
  const week = (key: string): string[] => textsOf('.c', rowOf(`number/${key}`));

  it('this week against last from whole weeks; the same and from nothing in words', async () => {
    serve({ days: graphDays(30, (back) => ({ m: { devices: back > 7 ? 40 : 50, play_minutes: 600, new_accounts: back > 7 ? 0 : 1 } })) });
    await boot();
    expect(week('devices')).toEqual(['50', '40', '+25%']);
    expect(rowOf('number/devices').textContent).not.toContain('in the app');
    expect(week('play-time')).toEqual(['70 h', '70 h', 'same']);
    expect(week('new-accounts')).toEqual(['7', '0', 'from 0']);
    expect(week('comments')).toEqual(['–', '–', '–']);
  });

  it('the app’s part of the week is said once the whole week knows it', async () => {
    serve({ days: graphDays(30, (back) => ({ m: { devices: 40, play_minutes: 600, devices_app: 12, ...(back < 5 ? { play_minutes_app: 60 } : {}) } })) });
    await boot();
    expect(rowOf('number/devices').textContent).toContain('12 in the app');
    expect(rowOf('number/play-time').textContent).not.toContain('in the app');
    expect($('.today').textContent).toContain('(2 new, 4 app)');
  });

  it('fewer than 14 whole days: no comparison is made up, and why is said', async () => {
    serve({ days: graphDays(10) });
    await boot();
    expect(week('new-links')).toEqual(['21', '–', '–']);
    expect((await openRow('number/new-links')).textContent).toContain('Only 2 of the 7 days before have a figure.');
    serve({ days: graphDays(3) });
    await boot();
    expect(week('new-links')).toEqual(['–', '–', '–']);
  });

  it('an estimated day marks the comparison; storage is compared only when both days count the same things', async () => {
    serve({ days: graphDays(30, (back) => ({ ...(back > 9 ? { estimated: ['views' as const] } : {}), ...(back > 5 ? { m: { run_bytes: MB, pub_bytes: MB, item_bytes: MB, views: 10 } } : {}) })) });
    await boot();
    expect(week('views')[2]).toMatch(/^≈ /);
    expect(week('storage-total')).toEqual(['122 MB', '3 MB', '–']);
  });

  it('the line over the board only near a limit: what stops and until when', async () => {
    await boot();
    expect(view().querySelector('.warns')).toBeNull();
    route('GET', '/api/admin/cloudflare', json(cloudflare({ requests: { used: 80_000, limit: 100_000 }, files: { used: 9e9, limit: 10e9 } })));
    await boot();
    const t = textsOf('.warns a');
    expect(t[0]).toBe('Requests to the server are at 80% of today’s free limit. At 100% login, sync, the Community, shared links and this page stop until midnight UTC.');
    expect(t[1]).toBe('File storage is at 90% of what is free.');
    expect($('.warns a').getAttribute('href')).toBe('#numbers/plan');
  });

  it('a figure that is missing alone: the others are watched, and the board says which is not', async () => {
    route('GET', '/api/admin/cloudflare', json(cloudflare({ requests: { used: 90_000, limit: 100_000 }, rowsRead: { missing: 'refused' }, rowsWritten: { missing: 'refused' } })));
    await boot();
    expect(textsOf('.warns').map((t) => t.split('.')[0])).toEqual(['Requests to the server are at 90% of today’s free limit', 'Not watched now: database writes and database reads']);
  });

  it('reports are counted as reports on things', async () => {
    route('GET', '/api/admin/graphs', json(graphs({ sharing: { ...graphs().sharing, openReports: 8, reportedThings: 3 } })));
    await boot('#numbers/in-all');
    expect(bodyOf('in-all').textContent).toContain('Open reports8 reports on 3 things');
  });

  it('usage counting off: said over the board and in place of the figures, not as zeros (A14)', async () => {
    route('GET', '/api/admin/stats', json(stats({ stats: flag(false, true) })));
    await boot();
    expect($('.warns').textContent).toContain('Usage counting is off');
    expect(document.querySelector('.big')).toBeNull();
    expect(view().textContent).toContain('online, devices and play time are not collected');
    await go('#numbers');
    expect($('.note a').getAttribute('href')).toBe('#features');
  });

  it('a replay is named only when somebody watches one; the beats are gone', async () => {
    await boot();
    expect(view().textContent).not.toMatch(/replay|beats/i);
    route('GET', '/api/admin/stats', json({ ...stats(), online: { total: 4, menu: 1, playing: 2, replay: 1 } }));
    await boot();
    expect(view().textContent).toContain('1 watching a replay');
    expect(state.calls.length).toBeGreaterThan(0);
  });
});
