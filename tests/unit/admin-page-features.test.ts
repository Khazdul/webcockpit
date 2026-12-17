// @vitest-environment happy-dom
// The admin page's Features, Limits and Images (stage 66 C1, ADR 0157; stage
// 81 part F, ADR 0177; stage 105, ADR 0209): the switches and their info
// boxes, the default limits, the shared looks with their blocks.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FLAG_TEXTS, LIMIT_TEXTS } from '../../shared/cloud/admin-texts.ts';
import { $, HOSTILE, MB, NOW, boot, buttonIn, dialog, factsOf, flag, gets, json, limits, noMarkup, route, said, settle, setup, state, stats, teardown, textsOf, type, view, writes } from './admin-page-harness.ts';

beforeEach(setup);
afterEach(teardown);

const toggle = (k: string): HTMLElement => $(`[data-k="switch:${k}"]`);
const press = async (b: HTMLElement): Promise<void> => {
  b.click();
  await settle();
};
const JSON_HEADERS = { 'content-type': 'application/json', 'x-wc': '1' };

describe('the admin page: features', () => {
  it('each flag by its name, line and switch; not at the default is said; what has no effect is said', async () => {
    route('GET', '/api/admin/stats', json(stats({ gallery: flag(false, false), runes: flag(true, false) })));
    await boot('#features');
    expect(textsOf('.row .t')).toEqual(Object.values(FLAG_TEXTS).map((t) => t.name));
    expect(toggle('gallery').getAttribute('aria-checked')).toBe('false');
    expect(toggle('gallery').getAttribute('aria-label')).toBe(FLAG_TEXTS.gallery.name);
    const runes = toggle('runes').closest('.row')?.textContent;
    expect(runes).toContain(`No effect while ${FLAG_TEXTS.gallery.name} is off`);
    expect(runes).toContain('Default is off');
    await boot();
    expect($('.warns').textContent).toBe('Players see nothing of 3 features that are on: Random Runes, MUME boxes, Discord posts.');
  });

  it('on at once, off without a question where nobody notices: PUT with X-WC, then read again', async () => {
    route('GET', '/api/admin/stats', json(stats({ looks: flag(false, true) })));
    route('PUT', '/api/admin/flags/looks', json(flag(true, true)));
    route('PUT', '/api/admin/flags/stats', json(flag(false, true)));
    await boot('#features');
    state.calls = [];
    await press(toggle('looks'));
    expect(writes()).toEqual([{ path: '/api/admin/flags/looks', method: 'PUT', headers: JSON_HEADERS, body: { value: true } }]);
    expect(gets()).toContain('/api/admin/stats');
    expect(said()).toBe('Shared looks is on.');
    expect(FLAG_TEXTS.stats.risk).toBe(0);
    await press(toggle('stats'));
    expect(writes().at(-1)?.body).toEqual({ value: false });
  });

  it('a flag that players notice asks first when turned off, with what happens', async () => {
    route('PUT', '/api/admin/flags/share', json(flag(false, true)));
    await boot('#features');
    for (const k of Object.keys(FLAG_TEXTS).filter((x) => FLAG_TEXTS[x as keyof typeof FLAG_TEXTS].risk > 0)) {
      toggle(k).click();
      expect(dialog()?.textContent, k).toContain(FLAG_TEXTS[k as keyof typeof FLAG_TEXTS].off);
      buttonIn(dialog() as HTMLElement, 'Cancel').click();
    }
    expect(writes()).toEqual([]);
    toggle('share').click();
    expect($('h2', dialog() as HTMLElement).textContent).toBe('Turn off Share links?');
    expect(dialog()?.textContent).toContain(FLAG_TEXTS.share.danger);
    expect(document.activeElement?.textContent).toBe('Cancel');
    buttonIn(dialog() as HTMLElement, 'Turn off').click();
    await settle();
    expect(writes().map((c) => [c.path, c.body])).toEqual([['/api/admin/flags/share', { value: false }]]);
  });

  it('a refused switch says so and stays as it was', async () => {
    route('PUT', '/api/admin/flags/stats', { status: 403, body: { error: 'forbidden' } });
    await boot('#features');
    await press(toggle('stats'));
    expect(said()).toBe('Could not switch Usage counting: refused: reload the page and try again.');
    expect(toggle('stats').getAttribute('aria-checked')).toBe('true');
    expect((toggle('stats') as HTMLButtonElement).disabled).toBe(false);
  });

  it('the info box: on, off, needs, the log’s name; Follow the default only for a flag of one’s own, DELETE', async () => {
    route('GET', '/api/admin/stats', json(stats({ gallery: flag(false, false), runes: flag(true, false), share: flag(true, true) })));
    route('DELETE', '/api/admin/flags/runes', json(flag(false, false)));
    await boot('#features');
    $('[data-k="info:runes"]').click();
    const f = factsOf($('.pop'));
    expect([f.On, f.Off]).toEqual([FLAG_TEXTS.runes.on, FLAG_TEXTS.runes.off]);
    expect(f.Needs).toContain('has no effect');
    expect($('.fi-foot').textContent).toContain('Set by you. The built-in default is off.');
    expect($('.fi-foot').textContent).toContain('Its name in the log is runes.');
    await press(buttonIn($('.pop'), 'Follow the default'));
    expect(writes()).toEqual([{ path: '/api/admin/flags/runes', method: 'DELETE', headers: JSON_HEADERS, body: {} }]);
    expect(said()).toBe('Random Runes follows the default, off.');
    $('[data-k="info:share"]').click();
    expect($('.pop').textContent).not.toContain('Follow the default');
    expect(Object.keys(factsOf($('.pop')))).toContain('Partly needs');
    // The server goes on asking mume.org without the Community, so nothing here may say that it does nothing.
    $('[data-k="info:mume"]').click();
    expect(factsOf($('.pop')).Needs).toContain('is off now, so players see nothing of the boxes, but the server still asks mume.org.');
    expect(toggle('mume').closest('.row')?.textContent).toContain('Not shown while');
  });
});

describe('the admin page: default limits', () => {
  const field = (n: string) => $<HTMLInputElement>(`input[name=${n}]`);
  const save = (): HTMLElement => {
    buttonIn($('.save'), 'Save…').click();
    return dialog() as HTMLElement;
  };

  it('every limit with its name, help and value; the built-in value where it differs; what is fixed', async () => {
    route('GET', '/api/admin/limits', json(limits({ runBytes: 100 * MB })));
    await boot('#limits');
    expect(view().querySelectorAll('input').length).toBe(Object.keys(LIMIT_TEXTS).length);
    expect(view().textContent).toContain(LIMIT_TEXTS.runBytes.help);
    expect(field('runBytes').value).toBe('100 MB');
    expect(textsOf('.def')).toEqual(['Built in: 50 MB']);
    expect($('.save').hidden).toBe(true);
    expect(view().textContent).toContain('Comments on one log');
    expect(view().textContent).toContain('1,000');
  });

  it('Save: lists the changes, PUTs only the fields unlike the built-in, with the note', async () => {
    route('GET', '/api/admin/limits', json(limits({ runBytes: 100 * MB })));
    route('PUT', '/api/admin/limits', json(limits()));
    await boot('#limits');
    type(field('sharedRuns'), '300');
    type(field('itemBytes'), '2 MB'); // as it is
    type(field('runBytes'), '512 KB');
    const m = save();
    expect(textsOf('li', m)).toEqual(['Saved logs, total size: 100 MB → 512 KB', 'Published logs: 150 → 300']);
    type($<HTMLInputElement>('input[name=note]', m), 'more room');
    buttonIn(m, 'Save').click();
    await settle();
    expect(writes()).toEqual([{ path: '/api/admin/limits', method: 'PUT', headers: JSON_HEADERS, body: { defaults: { runBytes: 512 * 1024, sharedRuns: 300 }, note: 'more room' } }]);
    expect(said()).toBe('The default limits are saved.');
    // The typed values are gone: what holds is shown.
    expect(field('sharedRuns').value).toBe('150');
  });

  it('CR1: a default byte limit shown exactly survives a save that changes another field', async () => {
    route('GET', '/api/admin/limits', json(limits({ itemMaxBytes: 102_400, itemBytes: 1000 })));
    await boot('#limits');
    expect([field('itemMaxBytes').value, field('itemBytes').value]).toEqual(['100 KB', '1,000 B']);
    type(field('sharedRuns'), '300');
    const m = save();
    expect(textsOf('li', m)).toEqual(['Published logs: 150 → 300']);
    buttonIn(m, 'Save').click();
    await settle();
    expect(writes().map((w) => w.body)).toEqual([{ defaults: { itemBytes: 1000, itemMaxBytes: 102_400, sharedRuns: 300 } }]);
  });

  it('a value over 20 × the built-in or not a number stops before anything is sent', async () => {
    await boot('#limits');
    type(field('notesPerDay'), '101');
    type(field('votesPerHour'), 'lots');
    expect(save()).toBeNull();
    expect($('.save-t').textContent).toBe('Votes an hour: write a whole number. Random Runes notes a day: at most 100, 20 times the built-in 5.');
    expect(writes()).toEqual([]);
  });

  it('Back to the built-in limits asks first and sends defaults: null; not offered when nothing differs', async () => {
    route('GET', '/api/admin/limits', json(limits({ notesPerDay: 0 })));
    await boot('#limits');
    buttonIn(view(), 'Back to the built-in limits').click();
    expect(textsOf('li', dialog() as HTMLElement)).toEqual(['Random Runes notes a day: 0 → 5']);
    buttonIn(dialog() as HTMLElement, 'Back to built in').click();
    await settle();
    expect(writes().map((c) => [c.method, c.body])).toEqual([['PUT', { defaults: null }]]);
    route('GET', '/api/admin/limits', json(limits()));
    await boot('#limits');
    expect(view().textContent).not.toContain('Back to the built-in limits');
  });

  it('a failed read says so in place', async () => {
    route('GET', '/api/admin/limits', { status: 503, body: { error: 'unavailable' } });
    await boot('#limits');
    expect($('.fail > span').textContent).toBe('Could not read this: the database did not answer.');
  });
});

describe('the admin page: shared looks and blocked images', () => {
  const IMG = 'Q2xvdWRzQ2xvdWRzQ2xvdW';
  const look = (over: Record<string, unknown> = {}) => json({ name: 'rasta', race: 'elf', subrace: 'noldo', sex: 'female', token: null, updated: NOW, image: IMG, imagesBlocked: false, ...over });
  const lookUp = async (name: string): Promise<void> => {
    type($<HTMLInputElement>('input[name=look]'), name);
    await press(buttonIn(view(), 'Look up'));
  };

  it('a name with a picture: shown through the admin’s way, Block the picture posts by the name with the note', async () => {
    route('GET', '/api/admin/look/Rasta', look());
    await boot('#images');
    expect(view().textContent).toContain('12 characters in the directory');
    expect(view().textContent).toContain('Nothing is blocked.');
    await lookUp(' Rasta ');
    expect($<HTMLImageElement>('img').getAttribute('src')).toBe(`/api/admin/look-img/${IMG}`);
    expect(factsOf($('.look')).Shared).toBe('elf, noldo, female');
    expect(textsOf('.look .acts button')).toEqual(['Block the picture', 'Block all of the player’s', 'Remove']);
    buttonIn(view(), 'Block the picture').click();
    expect($('h2', dialog() as HTMLElement).textContent).toBe('Block the picture of Rasta?');
    expect(dialog()?.textContent).toContain('may see it for up to a day');
    type($<HTMLInputElement>('.ask input[name=note]'), 'reported by mail');
    await press(buttonIn(dialog() as HTMLElement, 'Block'));
    expect(writes()).toEqual([{ path: '/api/admin/look-blocks', method: 'POST', headers: JSON_HEADERS, body: { kind: 'image', name: 'rasta', note: 'reported by mail' } }]);
  });

  it('Block all and Remove; a blocked player has no button for it; an unknown name and a bad one say so', async () => {
    route('GET', '/api/admin/look/Rasta', look());
    route('GET', '/api/admin/look/Dubb', look({ name: 'dubb', image: null, imagesBlocked: true }));
    await boot('#images');
    await lookUp('Rasta');
    buttonIn(view(), 'Block all of the player’s').click();
    await press(buttonIn(dialog() as HTMLElement, 'Block all'));
    buttonIn(view(), 'Remove').click();
    await press(buttonIn(dialog() as HTMLElement, 'Remove'));
    expect(writes().map((c) => [c.method, c.path, c.body])).toEqual([['POST', '/api/admin/look-blocks', { kind: 'owner', name: 'rasta' }], ['DELETE', '/api/admin/look/rasta', {}]]);
    await lookUp('Dubb');
    expect(view().querySelector('img')).toBeNull();
    expect(factsOf($('.look'))['Own picture']).toBe('None: this player’s pictures are blocked');
    expect(textsOf('.look .acts button')).toEqual(['Remove']);
    await lookUp('Ghost');
    expect(view().textContent).toContain('Nothing is shared for that name.');
    state.calls = [];
    await lookUp('orc1');
    expect(view().textContent).toContain('A character’s name is 2 to 20 letters.');
    expect(state.calls).toEqual([]);
  });

  it('the list of blocks, as text, with Unblock: DELETE by kind and id', async () => {
    route('GET', '/api/admin/look-blocks', json({ blocks: [{ kind: 'owner', id: 'o'.repeat(43), name: 'dubb', created: NOW, note: '' }, { kind: 'image', id: IMG, name: '', created: NOW, note: HOSTILE }] }));
    await boot('#images');
    expect(textsOf('.wrap .t')).toEqual(['Dubb', `Picture ${IMG}`]);
    expect(textsOf('.wrap .d')).toEqual(['Every picture of the player, since 16 Nov', `One picture, since 16 Nov. Note: ${HOSTILE}`]);
    noMarkup();
    $(`[data-k="unblock:image:${IMG}"]`).click();
    expect($('h2', dialog() as HTMLElement).textContent).toBe('Unblock this picture?');
    await press(buttonIn(dialog() as HTMLElement, 'Unblock'));
    expect(writes()).toEqual([{ path: `/api/admin/look-blocks/image/${IMG}`, method: 'DELETE', headers: JSON_HEADERS, body: {} }]);
  });
});
