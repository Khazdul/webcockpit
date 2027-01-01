// @vitest-environment happy-dom
// The admin page's Log (stage 66 C1, ADR 0157; sentences and rows since
// stage 105): newest first, the kind and the search, older pages, the seal
// in each state, entries older than it, hostile notes and targets as text.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { $, HOSTILE, boot, buttonIn, choose, debounce, entry, factsOf, gets, holdNext, json, logPage, noMarkup, openRow, route, rowOf, settle, setup, teardown, textsOf, type, view } from './admin-page-harness.ts';

beforeEach(setup);
afterEach(teardown);

const lastLog = (): string => gets().filter((p) => p.startsWith('/api/admin/log')).at(-1) ?? '';
const said = (): string[] => textsOf('.row .t');

describe('the admin page: the audit log', () => {
  it('each action as a sentence with its kind; a note with the limits’ names; hostile text stays text', async () => {
    const all = [
      ['account.delete', HOSTILE, `Deleted the account ${HOSTILE}`, 'Accounts'], ['account.suspend', 'loud_orc', 'Suspended loud_orc', 'Accounts'], ['account.end-sessions', 'tarn', 'Logged out everywhere: tarn', 'Accounts'],
      ['account.limits', 'tarn', 'Changed the limits of tarn', 'Limits'], ['limits.default', 'defaults', 'Changed the default limits', 'Limits'], ['flag.on', 'gallery', 'Turned on Community and Hall of Fame', 'Features'],
      ['flag.default', 'stats', 'Usage counting follows the default again', 'Features'], ['pub.hide', '3mQ0aZ1x', 'Hid the log 3mQ0aZ1x', 'Moderation'], ['note.restore', '9fA2Lw0q', 'Showed again the note 9fA2Lw0q', 'Moderation'],
      ['comment.dismiss', 'c1', 'Dismissed the reports on the comment c1', 'Moderation'], ['look.block-owner', 'dubb', 'Blocked every picture of the player behind Dubb', 'Moderation'], ['look.unblock-image', 'dubb', 'Unblocked the picture of Dubb', 'Moderation'],
      ['new.thing', 'x', 'new.thing x', ''], ['pub.constructor', 'x', 'pub.constructor x', 'Moderation'],
    ] as const;
    route('GET', '/api/admin/log', json(logPage(all.map(([action, target], i) => entry(i + 1, { action, target, note: action === 'account.limits' ? `runBytes 50 MB → 200 MB, items 2000 → 3000 — items ${HOSTILE}` : '' })))));
    await boot('#log');
    expect(said()).toEqual(all.map((a) => a[2]));
    expect(textsOf('.row .c')).toEqual(all.map((a) => a[3]));
    const f = factsOf(await openRow('4'));
    expect(f.Note).toBe(`Saved logs, total size 50 MB → 200 MB, Synced items 2000 → 3000 — items ${HOSTILE}`);
    expect(f['In the log']).toBe('account.limits, entry 4, by aX3f9k2Q');
    expect($('.body a').getAttribute('href')).toBe('#accounts/tarn');
    noMarkup();
  });

  it('the seal: none altered; an entry older than it says so', async () => {
    route('GET', '/api/admin/log', json(logPage([entry(2), entry(1, { by: '', sealed: false })], { total: 57, chain: { state: 'intact', sealed: 56, unsealed: 1, brokenAt: null, broken: [], brokenCount: 0, head: 'q3Zt8pLm09wE' } })));
    await boot('#log');
    expect($('.lead .ok').textContent).toBe('None altered');
    expect(view().querySelector('.is-bad')).toBeNull();
    expect(factsOf(await openRow('1')).Seal).toBe('None: the entry is older than the seal (November 2026).');
    $('[data-k="info:seal"]').click();
    const box = factsOf($('.pop'));
    expect([box.Sealed, box['Not sealed'], box['Newest seal']]).toEqual(['56 entries', '1, older than the seal (November 2026)', 'q3Zt8pLm09wE']);
    expect($('.pager').textContent).toBe('1–2 of 57');
  });

  it('a broken chain is red and names every entry that does not match (S3), and says when there are more', async () => {
    route('GET', '/api/admin/log', json(logPage([entry(3)], { chain: { state: 'broken', sealed: 40, unsealed: 0, brokenAt: 17, broken: [17, 23], brokenCount: 2, head: `ab${HOSTILE}` } })));
    await boot('#log');
    expect($('.lead .warn').textContent).toBe('Altered');
    expect($('.note.is-bad').textContent).toBe('2 entries have been altered or removed outside this page: entry 17, entry 23.');
    noMarkup();
    const broken = Array.from({ length: 20 }, (_, i) => i + 1);
    route('GET', '/api/admin/log', json(logPage([entry(3)], { chain: { state: 'broken', sealed: 0, unsealed: 0, brokenAt: 1, broken, brokenCount: 31, head: '' } })));
    await boot('#log');
    expect($('.note.is-bad').textContent).toMatch(/^31 entries have .*entry 20 and more\.$/);
  });

  it('S2: a log that cannot be checked is red, not whole', async () => {
    route('GET', '/api/admin/log', json(logPage([entry(3)], { chain: { state: 'unkeyed', sealed: 4, unsealed: 0, brokenAt: null, broken: [], brokenCount: 0, head: 'q' } })));
    await boot('#log');
    expect(view().querySelector('.ok')).toBeNull();
    expect($('.note.is-bad').textContent).toBe('The log cannot be checked: a server secret is missing (AUTH_PEPPER).');
  });

  it('CR3: a slow answer that arrives after a newer one is dropped', async () => {
    route('GET', '/api/admin/log', (c) => json(logPage([entry(1, { target: c.path.includes('q=orc') ? 'orc' : 'stale-one' })])));
    await boot('#log');
    const release = holdNext();
    choose($<HTMLSelectElement>('select[name=kind]'), 'flags');
    await settle();
    type($<HTMLInputElement>('input[name=q]'), 'orc');
    await debounce();
    expect(said()).toEqual(['Suspended orc']);
    await release();
    expect(said()).toEqual(['Suspended orc']);
  });

  it('Show older asks with before=next and adds the rows, none twice; the end hides it', async () => {
    route('GET', '/api/admin/log', (c) =>
      c.path.includes('before=101')
        ? json(logPage([entry(100), entry(101), entry(102)], { next: null, total: 102 }))
        : json(logPage(Array.from({ length: 100 }, (_, i) => entry(i + 1)), { next: 101, total: 102 })),
    );
    await boot('#log');
    expect(said().length).toBe(100);
    buttonIn(view(), 'Show older').click();
    await settle();
    expect(lastLog()).toBe('/api/admin/log?before=101');
    expect(said().length).toBe(102);
    expect($('.pager').textContent).toBe('1–102 of 102');
    expect(rowOf('102')).toBeTruthy();
  });

  it('the kind and the search start again from the newest', async () => {
    route('GET', '/api/admin/log', (c) => json(logPage(c.path.includes('q=') ? [] : [entry(1)], { next: c.path.includes('q=') ? null : 9 })));
    await boot('#log');
    choose($<HTMLSelectElement>('select[name=kind]'), 'accounts');
    await settle();
    expect(lastLog()).toBe('/api/admin/log?kind=accounts');
    buttonIn(view(), 'Show older').click();
    await settle();
    expect(lastLog()).toBe('/api/admin/log?before=9&kind=accounts');
    type($<HTMLInputElement>('input[name=q]'), ' moria & co ');
    await debounce();
    expect(lastLog()).toBe('/api/admin/log?kind=accounts&q=moria%20%26%20co');
    expect(view().textContent).toContain('No entry matches.');
    expect(Array.from(document.querySelectorAll('select[name=kind] option')).map((o) => (o as HTMLOptionElement).value)).toEqual(['', 'moderation', 'accounts', 'limits', 'flags']);
  });

  it('a failed read says so in place', async () => {
    route('GET', '/api/admin/log', { status: 503, body: { error: 'unavailable' } });
    await boot('#log');
    expect($('.fail > span').textContent).toBe('Could not read this: the database did not answer.');
  });
});
