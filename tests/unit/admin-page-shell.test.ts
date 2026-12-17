// @vitest-environment happy-dom
// The admin page's frame (stage 105, ADR 0209): the menu, the addresses old
// and new, the badge and the minute's refresh, what a refresh leaves alone,
// the colours, the info box and the confirmation's keys, and the checks over
// every module of the script.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminReportItem } from '../../shared/cloud/api.ts';
import { ADMIN_CSP, ADMIN_CSS, ADMIN_HTML, ADMIN_JS, ADMIN_JS_MODULES } from '../../worker/admin/page.ts';
import { $, HOSTILE, NOW, accounts, boot, buttonIn, dialog, flag, gets, go, json, minute, openRow, route, row, rowOf, settle, setup, state, stats, teardown, textsOf, type, view } from './admin-page-harness.ts';

beforeEach(setup);
afterEach(teardown);

const run = (target: string, over: Partial<AdminReportItem> = {}): AdminReportItem => ({ kind: 'run', target, title: `Run ${target}`, sender: 'x', state: 'active', reasons: { harassment: 2 }, reporters: 2, newest: NOW, ...over });
const queue = (items: AdminReportItem[]) => json({ items });
const current = (): string[] => Array.from(document.querySelectorAll('.rail [aria-current]')).map((a) => a.getAttribute('href') ?? '');
const key = (k: string, at: Element = document.activeElement as Element): void => {
  at.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
};

describe('the admin page: the frame', () => {
  it('the menu: every place in its order, the phone’s bar with More, the environment; the overview first', async () => {
    await boot();
    expect(textsOf('.rail a', document)).toEqual(['Overview', 'Reports', 'Hidden', 'Images', 'Accounts', 'Numbers', 'Features', 'Limits', 'Log']);
    expect(textsOf('.bar > *', document)).toEqual(['Overview', 'Reports', 'Accounts', 'Features', 'More']);
    expect(current()).toEqual(['#overview']);
    expect($('.rail .env').className).toBe('env is-test');
    expect($('.rail .env').textContent).toBe('staging');
    route('GET', '/api/admin/stats', json({ ...stats(), environment: 'production' }));
    await boot();
    expect($('.rail .env').className).toBe('env');
  });

  it('the number on Reports: on every page, gone with nothing open, and no more than the queue holds', async () => {
    route('GET', '/api/admin/reports', queue([run('a'), run('b'), run('c')]));
    await boot('#log');
    expect(textsOf('.badge', document)).toEqual(['3 wait for a decision', '3 wait for a decision']);
    route('GET', '/api/admin/reports', queue(Array.from({ length: 200 }, (_, i) => run(`r${i}`))));
    await minute();
    expect($('.badge').textContent).toContain('200+');
    await go('#reports');
    expect($('.note', view()).textContent).toContain('Only 200 are listed');
    route('GET', '/api/admin/reports', queue([]));
    await minute();
    expect($('.badge').hidden).toBe(true);
    expect(view().textContent).toContain('No open reports.');
  });

  it('S7: a hash naming an inherited property falls back to the overview and the page still loads', async () => {
    for (const h of ['#constructor', '#__proto__', '#toString/x', '#hasOwnProperty', '#%E0%A4%A', '#nothing']) {
      await boot(h);
      expect($('h1').textContent, h).toBe('Overview');
      expect(current()).toEqual(['#overview']);
    }
    await boot(`#accounts/${encodeURIComponent(HOSTILE)}`);
    expect(view().textContent).toContain(`No account is named “${HOSTILE}”.`);
    expect(document.querySelector('img')).toBeNull();
  });

  it('the old addresses lead to their new places', async () => {
    route('GET', '/api/admin/account/*', { status: 404, body: { error: 'not_found' } });
    for (const [old, now, title] of [
      ['#account/moria-runner', '#accounts/moria-runner', 'Accounts'], ['#use', '#numbers/use', 'Numbers'], ['#use/90d', '#numbers/90d/use', 'Numbers'], ['#use/24h', '#numbers/use', 'Numbers'],
      ['#storage', '#numbers/storage', 'Numbers'], ['#sharing/7d', '#numbers/7d/sharing', 'Numbers'], ['#flags', '#features', 'Features'], ['#reports', '#reports', 'Reports'], ['#log', '#log', 'Log'],
    ] as const) {
      await boot(old);
      expect([old, location.hash, $('h1').textContent]).toEqual([old, now, title]);
    }
    await boot('#use/90d');
    expect(gets()).toContain('/api/admin/graphs?range=90d');
  });

  it('every place by its address; a row opens in it, one at a time, and the address follows', async () => {
    route('GET', '/api/admin/reports', queue([run('aa'), run('bb')]));
    await boot('#reports/run/bb');
    expect(rowOf('run/bb').getAttribute('aria-expanded')).toBe('true');
    await openRow('run/aa');
    expect(document.querySelectorAll('.body').length).toBe(1);
    expect(rowOf('run/bb').getAttribute('aria-expanded')).toBe('false');
    expect(rowOf('run/aa').getAttribute('aria-controls')).toBe($('.body').id);
    expect(location.hash).toBe('#reports/run/aa');
    rowOf('run/aa').click();
    expect(location.hash).toBe('#reports');
    expect(document.querySelector('.body')).toBeNull();
    for (const p of ['hidden', 'images', 'accounts', 'numbers', 'features', 'limits', 'log', 'overview']) {
      await go(`#${p}`);
      expect(current()).toEqual([`#${p}`]);
      expect(document.title).toBe(`WebCockpit admin · ${$('h1').textContent}`);
    }
  });
});

describe('the admin page: the minute', () => {
  it('reads the reports each minute on every page and the overview’s board every fifth; nothing while the page is hidden', async () => {
    await boot('#accounts');
    state.calls = [];
    await minute();
    expect(gets()).toEqual(['/api/admin/reports']);
    await go('#overview');
    state.calls = [];
    for (let i = 0; i < 4; i++) await minute();
    expect(gets()).toEqual(Array(4).fill('/api/admin/reports'));
    state.calls = [];
    await minute();
    const board = ['/api/admin/cloudflare', '/api/admin/graphs?range=24h&only=online', '/api/admin/log?chain=0&limit=4', '/api/admin/reports', '/api/admin/stats'];
    expect(gets().sort()).toEqual(board);
    // An hour with somebody there: each of them 12 times, the queue 60 (worker/test/admin-cost.test.ts counts their rows).
    state.calls = [];
    for (let i = 0; i < 60; i++) { document.dispatchEvent(new Event('pointermove')); await minute(); }
    expect(board.map((p) => gets().filter((x) => x === p).length)).toEqual([12, 12, 12, 60, 12]);
    expect(gets()).toHaveLength(108);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    state.calls = [];
    await minute();
    expect(gets()).toEqual([]);
    // Back again: what was missed is read at once.
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(gets()).toContain('/api/admin/reports');
    hidden.mockRestore();
  });

  it('stops after half an hour without any input, and goes on at the next one', async () => {
    await boot();
    for (let i = 0; i < 29; i++) await minute();
    state.calls = [];
    for (let i = 0; i < 20; i++) await minute();
    expect(gets()).toEqual([]);
    document.dispatchEvent(new Event('pointermove'));
    await settle();
    expect(gets()).toContain('/api/admin/reports');
    expect(gets()).toContain('/api/admin/stats');
    state.calls = [];
    await minute();
    expect(gets()).toEqual(['/api/admin/reports']);
  });

  it('a new report leaves the open row, the focus and a typed text alone', async () => {
    route('GET', '/api/admin/reports', queue([run('aa')]));
    await boot('#reports');
    await openRow('run/aa');
    buttonIn(view(), 'Hide').focus();
    route('GET', '/api/admin/reports', queue([run('new'), run('aa')]));
    await minute();
    expect(textsOf('.row .t')).toEqual(['Log “Run new”', 'Log “Run aa”']);
    expect(rowOf('run/aa').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(buttonIn(view(), 'Hide'));

    await go('#limits');
    const f = () => $<HTMLInputElement>('input[name=items]', view());
    type(f(), '2,500');
    f().focus();
    route('GET', '/api/admin/limits', json({ ...(await (await fetch('/api/admin/limits')).json()), extra: 1 }));
    $('.again', view()).click();
    await settle();
    expect(f().value).toBe('2,500');
    expect(document.activeElement).toBe(f());
    expect($('.save', view()).hidden).toBe(false);
  });

  it('a failed read: its own box says so and can be tried again; what was read stays with a word when a refresh fails', async () => {
    route('GET', '/api/admin/accounts', { status: 503, body: { error: 'unavailable' } });
    await boot();
    expect(textsOf('.fail > span')).toEqual(['Could not read this: the database did not answer.']);
    expect(view().textContent).toContain('Nothing waits for you.');
    route('GET', '/api/admin/accounts', json(accounts([row()])));
    buttonIn(view(), 'Try again').click();
    await settle();
    expect(view().querySelector('.fail')).toBeNull();
    expect(view().textContent).toContain('moria-runner');
    route('GET', '/api/admin/stats', { status: 500 });
    for (let i = 0; i < 5; i++) await minute();
    expect(view().textContent).toContain('Not refreshed: the server answered 500.');
    expect($('.big').textContent).toBe('3');
  });

  it('an expired login (a page instead of JSON, or no answer) says what to do', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>log in</html>', { status: 200 })));
    await boot('#reports');
    expect($('.fail', view()).textContent).toContain('Your admin login may have expired: reload the page');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await boot('#reports');
    expect($('.fail', view()).textContent).toContain('the server could not be reached');
  });

  it('says when the page was read, and reads it again on asking', async () => {
    await boot('#hidden');
    const d = new Date(NOW);
    expect($('.again').textContent).toBe(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    state.calls = [];
    $('.again').click();
    await settle();
    expect(gets().sort()).toEqual(['/api/admin/hidden', '/api/admin/reports']);
  });
});

describe('the admin page: colours, info boxes, confirmations', () => {
  it('the colours: the system’s until pressed, then kept; without storage it still works', async () => {
    await boot();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    $('.rail .theme').click();
    const first = document.documentElement.dataset.theme;
    expect(['light', 'dark']).toContain(first);
    expect(localStorage.getItem('webcockpit-admin-theme')).toBe(first);
    await boot();
    expect(document.documentElement.dataset.theme).toBe(first);
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('no storage'); });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('no storage'); });
    await boot();
    $('.rail .theme').click();
    expect($('h1').textContent).toBe('Overview');
    get.mockRestore();
    set.mockRestore();
  });

  it('an info box: Enter opens it with the focus in it, Escape closes it and gives the focus back', async () => {
    await boot('#features');
    const b = $('[data-k="info:share"]');
    b.focus();
    b.click();
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect($('.pop h3').textContent).toBe('Share links');
    expect($('.pop').contains(document.activeElement)).toBe(true);
    key('Escape');
    expect(document.querySelector('.pop')).toBeNull();
    expect(document.activeElement).toBe(b);
    expect(b.getAttribute('aria-expanded')).toBe('false');
  });

  it('an open info box follows what it shows; the focus in it stays', async () => {
    route('GET', '/api/admin/stats', json(stats({ looks: flag(true, false) })));
    await boot('#features');
    $('[data-k="info:looks"]').focus();
    $('[data-k="info:looks"]').click();
    $('.pop [data-k="default:looks"]').focus();
    route('GET', '/api/admin/stats', json(stats({ looks: flag(false, true) })));
    $('.again', view()).click();
    await settle();
    expect($('.pop').textContent).toContain('The built-in default is on.');
    expect($('.pop').textContent).not.toContain('The built-in default is off.');
    expect(document.activeElement).toBe($('.pop [data-k="default:looks"]'));
    expect($('[data-k="info:looks"]').getAttribute('aria-expanded')).toBe('true');
  });

  it('a confirmation: the page is inert, Tab stays inside, Escape gives the focus back, Enter confirms', async () => {
    route('GET', '/api/admin/reports', queue([run('aa')]));
    await boot('#reports/run/aa');
    buttonIn(view(), 'Hide').focus();
    buttonIn(view(), 'Hide').click();
    expect($('#app').hasAttribute('inert') || ($('#app') as HTMLElement & { inert: boolean }).inert).toBe(true);
    const order = () => (document.activeElement as HTMLInputElement).name || document.activeElement?.textContent;
    expect(order()).toBe('note');
    key('Tab');
    expect(order()).toBe('Cancel');
    key('Tab');
    expect(order()).toBe('Hide');
    key('Tab');
    expect(order()).toBe('note');
    key('Escape');
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(buttonIn(view(), 'Hide'));
    buttonIn(view(), 'Hide').click();
    key('Enter');
    await settle();
    expect(state.calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ action: 'hide' }]);
  });
});

describe('the admin page: the modules', () => {
  it('no module has an HTML sink, eval, a style attribute or a timer from a string', () => {
    for (const [name, js] of Object.entries(ADMIN_JS_MODULES)) {
      for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'DOMParser', 'createContextualFragment', 'srcdoc', 'eval(', 'new Function', "setAttribute('style'", 'style:', 'cssText', 'javascript:']) expect(js, `${name}: ${bad}`).not.toContain(bad);
      expect(js, name).not.toMatch(/set(Timeout|Interval)\(\s*['"`]/);
    }
    expect(Object.keys(ADMIN_JS_MODULES).at(-1)).toBe('frame');
    expect(() => new Function(ADMIN_JS)).not.toThrow();
  });

  it('the page has no inline code or style and reaches nothing outside its own origin', () => {
    expect(ADMIN_HTML).not.toMatch(/ style=| on\w+=|<style|<script(?! src="\/admin\/admin\.js" defer>)/);
    expect(ADMIN_CSS).not.toMatch(/url\(|@import/);
    expect(ADMIN_JS.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:\/\//);
    expect(ADMIN_CSP).toBe("default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  });
});
