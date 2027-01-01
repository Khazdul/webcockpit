// @vitest-environment happy-dom
// The admin page's Accounts (stage 66 C1, ADR 0157; rows since stage 105):
// the search, the state, the order and the pages; an unfolded account with
// its meters, limits (human units, the checks, the warning under use) and
// clean-up. Every name from the API is hostile: text only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { $, HOSTILE, MB, NOW, accounts, boot, buttonIn, choose, debounce, detail, dialog, entry, factsOf, gets, go, holdNext, json, noMarkup, openRow, route, row, rowOf, said, settle, setup, state, teardown, textsOf, type, view, writes } from './admin-page-harness.ts';

beforeEach(setup);
afterEach(teardown);

const last = (): string => gets().filter((p) => p.startsWith('/api/admin/accounts?')).at(-1) ?? '';
const names = (): string[] => textsOf('.row .t');
const PATH = '/api/admin/account/moria-runner';

describe('the admin page: Accounts', () => {
  it('a row each: the name as text, what is out of the ordinary, last seen by the day, published, storage; the total', async () => {
    route('GET', '/api/admin/accounts', json(accounts([
      row({ name: HOSTILE, ownLimits: true, lastSeen: NOW }), row({ name: 'loud_orc', state: 'suspended', ownLimits: true, lastSeen: NOW - 2 * 86_400_000, bytes: 6_000_000 }), row({ name: 'nobody123', lastSeen: 0, pubs: 0, bytes: 0 }),
    ], { totals: { accounts: 12, bytes: 126_100_000 } })));
    await boot('#accounts');
    expect(last()).toBe('/api/admin/accounts?state=all&sort=seen&dir=desc&page=1');
    expect(names()).toEqual([HOSTILE, 'loud_orc', 'nobody123']);
    expect(Array.from(document.querySelectorAll('.row')).map((r) => textsOf('.c', r))).toEqual([['today', '15', '179 MB'], ['2 days ago', '15', '5.7 MB'], ['never', '0', '0 B']]);
    expect(rowOf('loud_orc').textContent).toContain('Suspended, own limits');
    expect($('.cap h2').textContent).toBe('12 accounts, 120 MB in all');
    expect(document.querySelector('.pager')).toBeNull();
    noMarkup();
  });

  it('who uses the desktop app: said in the row and of the logins, and a choice that asks the server', async () => {
    route('GET', '/api/admin/accounts', json(accounts([row({ name: 'tarn', appSessions: 2 }), row({ name: 'nimloth', appSessions: 1, ownLimits: true }), row({ name: 'bree' })])));
    await boot('#accounts');
    expect(rowOf('tarn').textContent).toContain('Desktop app');
    expect(rowOf('nimloth').textContent).toContain('Desktop app, own limits');
    expect(rowOf('bree').textContent).not.toContain('app');
    const d = detail();
    route('GET', '/api/admin/account/tarn', json({ ...d, account: row({ name: 'tarn', sessions: 3, appSessions: 2 }), sessions: { ...d.sessions, count: 3 } }));
    expect(factsOf(await openRow('tarn')).Account).toContain('3 logins (1 in a browser, 2 in the desktop app)');
    choose($<HTMLSelectElement>('select[name=client]'), 'app');
    await settle();
    expect(last()).toBe('/api/admin/accounts?state=all&client=app&sort=seen&dir=desc&page=1');
    expect($('.cap h2').textContent).toMatch(/^\d+ of /);
  });

  it('CR3: a slow answer that arrives after a newer one is dropped', async () => {
    route('GET', '/api/admin/accounts', (c) => json(accounts([row({ name: c.path.includes('q=xav') ? 'xavier' : 'stale-one' })])));
    await boot('#accounts');
    const release = holdNext();
    buttonIn(view(), 'Suspended').click();
    await settle();
    type($<HTMLInputElement>('input[name=q]'), 'xav');
    await debounce();
    expect(names()).toEqual(['xavier']);
    await release();
    expect(names()).toEqual(['xavier']);
  });

  it('search (after a pause), the state, the order and the pages each ask the server; the choices are kept', async () => {
    route('GET', '/api/admin/accounts', (c) => json(accounts([row()], { total: 120, page: Number(new URL(c.path, 'https://x').searchParams.get('page')) })));
    await boot('#accounts');
    type($<HTMLInputElement>('input[name=q]'), ' Mo%r_ ');
    await debounce();
    expect(last()).toBe('/api/admin/accounts?q=Mo%25r_&state=all&sort=seen&dir=desc&page=1');
    expect($<HTMLInputElement>('input[name=q]').maxLength).toBe(20);
    buttonIn(view(), 'Suspended').click();
    await settle();
    const sort = $<HTMLSelectElement>('select[name=sort]');
    expect(Array.from(sort.options).map((o) => o.value).sort()).toEqual(['bytes', 'created', 'items', 'name', 'pubs', 'runs', 'seen', 'state']);
    choose(sort, 'name');
    await settle();
    expect(last()).toBe('/api/admin/accounts?q=Mo%25r_&state=suspended&sort=name&dir=asc&page=1');
    $('.turn').click();
    await settle();
    expect(last()).toContain('sort=name&dir=desc');
    choose(sort, 'items');
    await settle();
    expect(last()).toContain('sort=items&dir=desc&page=1');
    // An order no column shows is said in the row.
    expect(rowOf('moria-runner').textContent).toContain('204 synced items');
    expect($('.pager').textContent).toContain('1–1 of 120');
    expect(buttonIn(view(), 'Previous').disabled).toBe(true);
    buttonIn(view(), 'Next').click();
    await settle();
    expect(last()).toContain('&page=2');
    expect($('.pager').textContent).toContain('51–51 of 120');
    await go('#log');
    await go('#accounts');
    expect(last()).toBe('/api/admin/accounts?q=Mo%25r_&state=suspended&sort=items&dir=desc&page=2');
    expect($<HTMLInputElement>('input[name=q]').value.trim()).toBe('Mo%r_');
  });

  it('a failed read says so in place', async () => {
    route('GET', '/api/admin/accounts', { status: 400, body: { error: 'bad_request' } });
    await boot('#accounts');
    expect($('.fail > span').textContent).toBe('Could not read this: the server did not accept it.');
  });
});

describe('the admin page: one account', () => {
  beforeEach(() => {
    route('GET', '/api/admin/accounts', json(accounts([row()])));
    route('GET', PATH, json(detail({ own: { runBytes: 200 * MB, notesPerDay: 0 }, log: [entry(7, { action: 'account.limits', target: 'moria-runner', note: `runBytes 50 MB → 200 MB ${HOSTILE}` })] })));
  });
  const field = (n: string) => $<HTMLInputElement>(`.own input[name=${n}]`);
  const edit = async (): Promise<void> => {
    await boot('#accounts/moria-runner');
    buttonIn(view(), 'Change').click();
    await settle();
  };
  const save = (): HTMLElement => {
    buttonIn($('.save'), 'Save…').click();
    return dialog() as HTMLElement;
  };

  it('unfolds in its row: the meters against its limits, the facts, its log; hostile text stays text', async () => {
    await boot('#accounts');
    const b = await openRow('moria-runner');
    expect(location.hash).toBe('#accounts/moria-runner');
    expect(textsOf('.use p', b)).toEqual(['Saved logs172 MB of 200 MB', 'Synced items204 of 2,000', 'Published logs15 of 150', 'Own images0 of 50']);
    expect(Array.from(b.querySelectorAll<HTMLElement>('.meter i')).map((f) => f.style.width)).toEqual(['86.0%', '10.2%', '10.0%', '0.0%']);
    const f = factsOf(b);
    expect(f.Account).toMatch(/^Active, created 1[45] Nov, last seen (today|yesterday), 2 logins \(in a browser\), used (today|yesterday)$/);
    expect(f.Storage).toBe('179 MB: 27 saved logs 172 MB, 15 published logs 6.3 MB, synced items 717 KB, own images 0 B');
    expect(f.Community).toBe('9 in the Hall of Fame, 41 votes given, 12 comments, 3 notes, 1 report made, no open report on it');
    expect(f.Limits).toBe('Saved logs, total size 200 MB, Random Runes notes a day 0. Otherwise the defaults. Change');
    buttonIn(b, 'Show the entry').click();
    await settle();
    expect($('.entries').textContent).toContain(`Saved logs, total size 50 MB → 200 MB ${HOSTILE}`);
    noMarkup();
  });

  it('an address with an account that the list does not show: over the list; an unknown one says so', async () => {
    route('GET', '/api/admin/account/*', json(detail({ account: { name: HOSTILE } })));
    await boot(`#accounts/${encodeURIComponent(HOSTILE)}`);
    expect(names()).toEqual([HOSTILE, 'moria-runner']);
    expect(rowOf(HOSTILE).getAttribute('aria-expanded')).toBe('true');
    noMarkup();
    state.routes.delete('GET /api/admin/account/*');
    await go('#accounts/ghost');
    expect(view().textContent).toContain('No account is named “ghost”.');
  });

  it('its limits: sizes read to bytes, a default-equal value left out, the changes listed, a warning under use; PUT with X-WC and the note', async () => {
    route('PUT', `${PATH}/limits`, json({}));
    await edit();
    expect(textsOf('.own label').length).toBe(14);
    expect([field('runBytes').value, field('notesPerDay').value, field('items').value]).toEqual(['200 MB', '0', '2,000']);
    expect($('.save').hidden).toBe(true);
    type(field('runBytes'), '100 MB');
    type(field('items'), '2 000'); // as it is: no change
    type(field('itemMaxBytes'), '1.5'); // a bare number is MB
    type(field('commentsPerHour'), '40');
    type(field('notesPerDay'), '');
    expect($('.save').textContent).toContain('4 changes not saved');
    const m = save();
    expect($('h2', m).textContent).toBe('Change the limits of moria-runner?');
    expect(textsOf('li', m)).toEqual(['Largest synced item: 1 MB → 1.5 MB', 'Saved logs, total size: 200 MB → 100 MB', 'Comments an hour: 20 → 40', 'Random Runes notes a day: 0 → 5']);
    expect($('.note', m).textContent).toBe('Saved logs, total size: moria-runner uses 172 MB, more than 100 MB. Nothing is deleted; what would grow past the limit is refused.');
    expect(writes()).toEqual([]);
    type($<HTMLInputElement>('input[name=note]', m), `asked ${HOSTILE}`);
    buttonIn(m, 'Save').click();
    await settle();
    expect(writes()).toEqual([{ path: `${PATH}/limits`, method: 'PUT', headers: { 'content-type': 'application/json', 'x-wc': '1' }, body: { limits: { itemMaxBytes: 1.5 * MB, runBytes: 100 * MB, commentsPerHour: 40 }, note: `asked ${HOSTILE}` } }]);
    expect(dialog()).toBeNull();
    expect(said()).toBe('The limits of moria-runner are saved.');
    expect(gets().filter((p) => p === PATH).length).toBe(2);
  });

  it('CR1: own byte limits shown exactly survive a save that changes another field (100 KB, 1,000 B, 1.5 MB)', async () => {
    route('GET', PATH, json(detail({ own: { itemMaxBytes: 102_400, itemBytes: 1000, runMaxBytes: 1.5 * MB, payloadMaxBytes: 5 * MB + 1 } })));
    route('PUT', `${PATH}/limits`, json({}));
    await edit();
    expect(['itemMaxBytes', 'itemBytes', 'runMaxBytes', 'payloadMaxBytes'].map((n) => field(n).value)).toEqual(['100 KB', '1,000 B', '1.5 MB', '5,242,881 B']);
    type(field('items'), '3000');
    const m = save();
    expect(textsOf('li', m)).toEqual(['Synced items: 2,000 → 3,000']);
    buttonIn(m, 'Save').click();
    await settle();
    expect(writes().map((w) => w.body)).toEqual([{ limits: { items: 3000, itemBytes: 1000, itemMaxBytes: 102_400, runMaxBytes: 1.5 * MB, payloadMaxBytes: 5 * MB + 1 } }]);
  });

  it('CR8: an account at 50 MiB reads 50 MB in the list and on its meter, which turns red', async () => {
    const full = { itemBytes: 0, pubBytes: 0, runBytes: 50 * MB, bytes: 50 * MB };
    route('GET', '/api/admin/accounts', json(accounts([row(full)])));
    route('GET', PATH, json(detail({ account: full })));
    await boot('#accounts');
    const b = await openRow('moria-runner');
    expect(textsOf('.c', rowOf('moria-runner')).at(-1)).toBe('50 MB');
    expect(textsOf('.use p', b)[0]).toBe('Saved logs50 MB of 50 MB');
    expect($('.meter', b).className).toBe('meter is-near');
  });

  it('a bad value or one over 20 × the built-in stops before anything is sent', async () => {
    await edit();
    type(field('items'), '12 MB');
    type(field('runBytes'), '2 GB');
    buttonIn($('.save'), 'Save…').click();
    expect(dialog()).toBeNull();
    expect($('.save-t').textContent).toBe('Synced items: write a whole number. Saved logs, total size: at most 1,000 MB, 20 times the built-in 50 MB.');
    expect(field('items').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field('items'));
    expect(writes()).toEqual([]);
    buttonIn($('.save'), 'Undo').click();
    await settle();
    expect(field('items').value).toBe('2,000');
    expect($('.save').hidden).toBe(true);
  });

  it('Back to the defaults asks first and sends limits: null; not offered without limits of its own', async () => {
    await edit();
    buttonIn(view(), 'Back to the defaults').click();
    const m = dialog() as HTMLElement;
    expect(textsOf('li', m)).toContain('Saved logs, total size: 200 MB → 50 MB');
    buttonIn(m, 'Back to the defaults').click();
    await settle();
    expect(writes().map((c) => [c.method, c.path, c.body, c.headers['x-wc']])).toEqual([['PUT', `${PATH}/limits`, { limits: null }, '1']]);
    route('GET', PATH, json(detail()));
    await edit();
    expect(view().textContent).not.toContain('Back to the defaults');
  });

  it('Log out everywhere and Suspend ask first and post the action; Restore for a suspended account', async () => {
    await boot('#accounts/moria-runner');
    buttonIn(view(), 'Log out everywhere').click();
    expect($('h2', dialog() as HTMLElement).textContent).toBe('Log out moria-runner everywhere?');
    buttonIn(dialog() as HTMLElement, 'Cancel').click();
    expect(writes()).toEqual([]);
    buttonIn(view(), 'Log out everywhere').click();
    type($<HTMLInputElement>('.ask input[name=note]'), 'lost phone');
    buttonIn(dialog() as HTMLElement, 'Log out').click();
    await settle();
    expect(said()).toBe('Logged out moria-runner everywhere.');
    buttonIn(view(), 'Suspend').click();
    expect(dialog()?.textContent).toContain('cannot publish, edit its logs, vote, comment, write notes or report');
    buttonIn(dialog() as HTMLElement, 'Suspend').click();
    await settle();
    expect(writes().map((c) => [c.method, c.path, c.body, c.headers['x-wc']])).toEqual([['POST', PATH, { action: 'end-sessions', note: 'lost phone' }, '1'], ['POST', PATH, { action: 'suspend' }, '1']]);
    route('GET', PATH, json(detail({ account: { state: 'suspended' } })));
    await boot('#accounts/moria-runner');
    state.calls = [];
    buttonIn(view(), 'Restore account').click();
    buttonIn(dialog() as HTMLElement, 'Restore').click();
    await settle();
    expect(writes().map((c) => c.body)).toEqual([{ action: 'restore' }]);
  });

  it('Delete wants the name typed (any case), sends it as confirm, and closes the row', async () => {
    await boot('#accounts/moria-runner');
    buttonIn(view(), 'Delete account').click();
    const m = dialog() as HTMLElement, ok = buttonIn(m, 'Delete account'), name = $<HTMLInputElement>('input[name=confirm]', m);
    expect($('h2', m).textContent).toBe('Delete the account moria-runner?');
    expect(ok.disabled).toBe(true);
    type(name, 'moria');
    expect(ok.disabled).toBe(true);
    type(name, 'MORIA-RUNNER');
    expect(ok.disabled).toBe(false);
    route('GET', '/api/admin/accounts', json(accounts([])));
    ok.click();
    await settle();
    expect(writes().map((c) => [c.method, c.path, c.body])).toEqual([['POST', PATH, { action: 'delete', confirm: 'MORIA-RUNNER' }]]);
    expect(location.hash).toBe('#accounts');
    expect(said()).toBe('Deleted the account moria-runner.');
    expect(view().textContent).toContain('No accounts yet.');
  });

  it('a refused action keeps the box open with the reason', async () => {
    route('POST', PATH, { status: 409, body: { error: 'conflict' } });
    await boot('#accounts/moria-runner');
    buttonIn(view(), 'Suspend').click();
    buttonIn(dialog() as HTMLElement, 'Suspend').click();
    await settle();
    expect($('.ask-err').textContent).toBe('Could not do it: the account changed meanwhile; try again.');
    expect(buttonIn(dialog() as HTMLElement, 'Suspend').disabled).toBe(false);
  });
});
