// @vitest-environment happy-dom
// The admin page's Reports and Hidden (stage 64 C3, stage 65 C4; rows since
// stage 105, A1): what each row says, the actions with their confirmations
// and the exact calls, and reported texts shown as text.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AdminHiddenItem, AdminReportItem } from '../../shared/cloud/api.ts';
import { QUEUE_SHOWN } from '../../worker/admin/reports.ts';
import { readFileSync } from 'node:fs';
import { $, HOSTILE, MB, NOW, boot, buttonIn, detail, dialog, factsOf, gets, json, local, noMarkup, openRow, route, rowOf, said, settle, setup, state, teardown, textsOf, type, view, writes } from './admin-page-harness.ts';

beforeEach(setup);
afterEach(teardown);

const H = 3_600_000;
const RUN: AdminReportItem = { kind: 'run', target: 'Zp6Wd3Fg5uNa', title: HOSTILE, sender: 'loud_orc', state: 'active', reasons: { harassment: 2, other: 1 }, reporters: 3, newest: NOW - 2 * H, text: `bad ${HOSTILE}` };
const COMMENT: AdminReportItem = { kind: 'comment', target: 'cM2nP4qR6sT8', title: 'Moria', sender: 'tarn', state: 'active', content: `line one\n${HOSTILE}`, pub: 'kL1mN3oP5qR7', reasons: { real_life: 1 }, reporters: 1, newest: NOW - 5 * H };
const NOTE: AdminReportItem = { kind: 'note', target: 'nT2uV4wX6yZ8', title: '', sender: '', state: 'hidden', hiddenReason: 'reports', content: 'selling a key', reasons: { rules: 5 }, reporters: 5, newest: NOW - 26 * H };
const queue = (items: AdminReportItem[]): void => route('GET', '/api/admin/reports', json({ items }));
const confirm = async (text: string, note = ''): Promise<void> => {
  const m = dialog() as HTMLElement;
  if (note) type($<HTMLInputElement>('input[name=note]', m), note);
  buttonIn(m, text).click();
  await settle();
};
const ask = async (item: AdminReportItem, act: string): Promise<HTMLElement> => {
  queue([item]);
  await boot(`#reports/${item.kind}/${item.target}`);
  buttonIn(view(), act).click();
  return dialog() as HTMLElement;
};

describe('the admin page: Reports', () => {
  it('a row for each: what, its state, why, when; unfolded the whole text, the reporter’s words, the writer; all as text', async () => {
    queue([RUN, COMMENT, NOTE]);
    route('GET', '/api/admin/account/loud_orc', json(detail({ account: { name: 'loud_orc', state: 'suspended' } })));
    route('GET', `/api/admin/pub/${RUN.target}`, json({ id: RUN.target, character: HOSTILE, level: 34, bytes: 1.2 * MB, views: 61, created: NOW - 48 * H }));
    await boot('#reports');
    expect(textsOf('.row .t')).toEqual([`Log “${HOSTILE}”`, 'Comment on “Moria”', 'Note on Random Runes']);
    expect(rowOf(`run/${RUN.target}`).textContent).toContain('Still shown, 3 reports');
    expect(rowOf(`run/${RUN.target}`).textContent).toContain('. Harassment, Other.');
    expect(rowOf(`note/${NOTE.target}`).textContent).toContain('Hidden after 5 reports');
    expect(textsOf('.row time.c, .row .c time')).toEqual(['2 h ago', '5 h ago', 'yesterday']);
    const b = await openRow(`run/${RUN.target}`), f = factsOf(b);
    expect(f.Reasons).toBe('Harassment (2), Other (1)');
    expect(f.Reported).toBe(`by 3 accounts, last ${local(NOW - 2 * H)}`);
    expect(f['A reporter wrote']).toBe(`“bad ${HOSTILE}”`);
    expect(f.By).toBe('loud_orc Suspended Restore the account');
    expect(f['About it']).toContain(`${HOSTILE} (level 34), published 14 Nov, 1.2 MB, 61 views. Watch it`);
    const watch = Array.from(b.querySelectorAll('a')).find((a) => a.textContent === 'Watch it');
    expect([watch?.getAttribute('href'), watch?.target, watch?.rel]).toEqual([`/r/${RUN.target}?admin`, '_blank', 'noopener noreferrer']);
    const c = factsOf(await openRow(`comment/${COMMENT.target}`));
    expect(c['The comment']).toBe(`line one\n${HOSTILE}`);
    expect(factsOf(await openRow(`note/${NOTE.target}`)).By).toBe('An account that is gone');
    noMarkup();
  });

  it('the figures of the log that cannot be read leave the way to watch it', async () => {
    queue([RUN]);
    await boot(`#reports/run/${RUN.target}`);
    expect(factsOf($('.body'))['About it']).toBe('Watch it');
  });

  it('the page’s word of the queue’s length is the Worker’s', () => {
    const src = readFileSync('worker/moderation.ts', 'utf8');
    expect(Number(/QUEUE_MAX = (\d+)/.exec(src)?.[1])).toBe(QUEUE_SHOWN);
  });

  it('Hide: Cancel sends nothing; confirmed it posts with X-WC and the note, reads again and closes the row', async () => {
    const m = await ask(RUN, 'Hide');
    expect($('h2', m).textContent).toBe(`Hide “${HOSTILE}”?`);
    expect(m.textContent).toContain('It moves to Hidden, where you can show it again.');
    expect(m.textContent).toContain('Its 3 open reports are marked as handled.');
    noMarkup();
    buttonIn(m, 'Cancel').click();
    expect([dialog(), writes()]).toEqual([null, []]);
    buttonIn(view(), 'Hide').click();
    queue([]);
    state.calls = [];
    await confirm('Hide', `names ${HOSTILE}`);
    expect(writes()).toEqual([{ path: `/api/admin/pub/${RUN.target}`, method: 'POST', headers: { 'content-type': 'application/json', 'x-wc': '1' }, body: { action: 'hide', note: `names ${HOSTILE}` } }]);
    expect(gets()).toContain('/api/admin/reports');
    expect(said()).toBe(`Hid “${HOSTILE}”. It is under Hidden now.`);
    expect(view().textContent).toContain('No open reports.');
    expect(location.hash).toBe('#reports');
    expect(document.activeElement).toBe($('h1'));
  });

  it('a hidden item offers Show again, not Hide; Dismiss says that it stays hidden (CR6)', async () => {
    const hidden = { ...RUN, state: 'hidden' as const, hiddenReason: 'reports' as const };
    let m = await ask(hidden, 'Dismiss reports');
    expect(textsOf('.acts button')).toEqual(['Show again', 'Dismiss reports', 'Delete']);
    expect(m.textContent).toContain('It stays hidden, and you find it under Hidden.');
    await confirm('Dismiss reports');
    m = await ask(hidden, 'Show again');
    expect(m.textContent).toContain('New reports reach you but no longer hide it.');
    await confirm('Show again');
    expect(writes().map((c) => c.body)).toEqual([{ action: 'dismiss' }, { action: 'restore' }]);
  });

  it('Delete a log wants its id typed exactly', async () => {
    const m = await ask(RUN, 'Delete'), ok = buttonIn(m, 'Delete'), id = $<HTMLInputElement>('input[name=confirm]', m);
    expect(ok.disabled).toBe(true);
    type(id, RUN.target.toLowerCase());
    expect(ok.disabled).toBe(true);
    type(id, RUN.target);
    expect(ok.disabled).toBe(false);
    await confirm('Delete');
    expect(writes().map((c) => [c.path, c.body])).toEqual([[`/api/admin/pub/${RUN.target}`, { action: 'delete' }]]);
  });

  it('a comment and a note: their text in the box, no typed id, their own paths', async () => {
    let m = await ask(COMMENT, 'Delete');
    expect($('.quote', m).textContent).toBe(COMMENT.content);
    expect(m.querySelector('input[name=confirm]')).toBeNull();
    noMarkup();
    await confirm('Delete', 'an insult');
    m = await ask(COMMENT, 'Hide');
    expect(m.textContent).toContain('The log’s number of comments goes down by one.');
    await confirm('Hide');
    m = await ask(NOTE, 'Show again');
    expect(m.textContent).not.toContain('number of comments');
    await confirm('Show again');
    await ask(NOTE, 'Dismiss reports');
    await confirm('Dismiss reports');
    expect(writes().map((c) => [c.path, c.body])).toEqual([
      [`/api/admin/comment/${COMMENT.target}`, { action: 'delete', note: 'an insult' }], [`/api/admin/comment/${COMMENT.target}`, { action: 'hide' }],
      [`/api/admin/note/${NOTE.target}`, { action: 'restore' }], [`/api/admin/note/${NOTE.target}`, { action: 'dismiss' }],
    ]);
  });

  it('Suspend the writer from the row; the row stays open', async () => {
    const m = await ask(COMMENT, 'Suspend');
    expect($('h2', m).textContent).toBe('Suspend tarn?');
    await confirm('Suspend');
    expect(writes().map((c) => [c.path, c.body])).toEqual([['/api/admin/account/tarn', { action: 'suspend' }]]);
    expect(rowOf(`comment/${COMMENT.target}`).getAttribute('aria-expanded')).toBe('true');
  });

  it('a refused action keeps the box open with the reason as text; Escape closes it', async () => {
    route('POST', '/api/admin/pub/*', { status: 410, body: { error: 'gone' } });
    await ask(RUN, 'Hide');
    await confirm('Hide');
    expect($('.ask-err').textContent).toBe('Could not do it: it is deleted already.');
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(dialog()).toBeNull();
  });
});

describe('the admin page: an address whose thing is not listed', () => {
  it('Reports, Hidden and Log say so, as text; nothing is said of one that is', async () => {
    for (const [hash, text] of [
      [`#reports/run/${encodeURIComponent(HOSTILE)}`, 'not among the open reports'], ['#hidden/run/gone', 'not hidden any more'], ['#log/999', 'Entry 999 is not among the entries listed here.'],
      [`#log/${encodeURIComponent(HOSTILE)}`, `Entry ${HOSTILE} is not`],
    ] as const) {
      await boot(hash);
      expect($('.note', view()).textContent, hash).toContain(text);
      noMarkup();
    }
    for (const hash of ['#reports', '#hidden', '#log']) {
      await boot(hash);
      expect(view().querySelector('.note'), hash).toBeNull();
    }
  });
});

describe('the admin page: Hidden', () => {
  const ITEMS: AdminHiddenItem[] = [
    { kind: 'run', target: 'hW1xY3zA5bC7', title: 'Warg hunt', sender: 'tarn', created: NOW - 99 * H, hiddenReason: 'admin', hiddenAt: NOW - 50 * H, note: `asked ${HOSTILE}`, openReports: 0 },
    { kind: 'comment', target: 'hC2dE4fG6hJ8', title: 'Bree', sender: 'loud_orc', content: HOSTILE, pub: 'p', created: NOW - 99 * H, hiddenReason: 'reports', hiddenAt: null, openReports: 5 },
    { kind: 'note', target: 'hN2dE4fG6hJ8', title: '', sender: 'x', content: 'y', created: NOW - 99 * H, hiddenAt: null, openReports: 0 },
  ];
  it('everything hidden, by whom, when and the note; an unknown time is not made up; more than listed is said', async () => {
    route('GET', '/api/admin/hidden', json({ items: ITEMS, total: 203 }));
    await boot('#hidden');
    expect(textsOf('.row .d')).toEqual([`Hidden by you. Note: asked ${HOSTILE}`, 'Hidden after 5 reports', 'Hidden']);
    expect(textsOf('.row .c')).toEqual(['14 Nov', '–', '–']);
    expect($('.note').textContent).toBe('The 3 hidden last, of 203.');
    const f = factsOf(await openRow('run/hW1xY3zA5bC7'));
    expect(f.Hidden).toBe(`by you, ${local(NOW - 50 * H)}`);
    expect(textsOf('.acts button')).toEqual(['Show again', 'Delete']);
    const c = factsOf(await openRow('comment/hC2dE4fG6hJ8'));
    expect(c.Hidden).toBe('after 5 reports, it is not known when');
    expect($('.body a[href^="#reports/"]').getAttribute('href')).toBe('#reports/comment/hC2dE4fG6hJ8');
    expect(textsOf('.acts button')).toEqual(['Show again', 'Dismiss reports', 'Delete']);
    noMarkup();
  });
  it('Show again posts restore and the item leaves; empty says so', async () => {
    route('GET', '/api/admin/hidden', json({ items: ITEMS.slice(0, 1), total: 1 }));
    await boot('#hidden/run/hW1xY3zA5bC7');
    buttonIn(view(), 'Show again').click();
    route('GET', '/api/admin/hidden', json({ items: [], total: 0 }));
    await confirm('Show again');
    expect(writes().map((c) => [c.path, c.body])).toEqual([['/api/admin/pub/hW1xY3zA5bC7', { action: 'restore' }]]);
    expect(view().textContent).toContain('Nothing is hidden.');
  });
});
