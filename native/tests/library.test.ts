// The bundled script whose work the app does itself (core/library.ts): not
// seen and not run, and what the account has of it stays as it is.

import { expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { NEW_USER_SCRIPTS } from '../../src/scripts/bundled';
import { ScriptLibrary } from '../../src/scripts/library';
import { AppLibrary, appManual } from '../core/library';
import { MapFinder } from '../core/views/map-finder';

it('does not show or run mapsearch, and does not write it off', async () => {
  const factory = new IDBFactory();
  const web = new ScriptLibrary({ factory });
  await web.init();
  await web.enableForNewUser(NEW_USER_SCRIPTS);
  await web.setEnabled('almanac', true);
  web.storeSet('mapsearch', 'query', { text: 'sage', field: 'note' });
  await web.flush();

  const app = new AppLibrary({ factory });
  await app.init();
  expect(web.list().map((s) => s.name)).toContain('mapsearch');
  expect(app.list().map((s) => s.name)).toEqual(web.list().map((s) => s.name).filter((n) => n !== 'mapsearch'));
  expect(app.list()).toBe(app.list());
  expect(app.get('mapsearch')).toBeNull();
  expect(app.enabledNames()).toEqual(['almanac']);
  // The name is still the web's.
  expect((await app.importFile('mapsearch.lua', '-- @name mapsearch\nprint(1)')).name).toBe('mapsearch_2');
  await app.setEnabled('almanac', false);
  await app.flush();

  const again = new ScriptLibrary({ factory });
  await again.init();
  expect(again.enabledNames()).toEqual(['mapsearch']);
  expect(again.storeGet('mapsearch', 'query')).toEqual({ text: 'sage', field: 'note' });
});
it('has a script manual that does not speak of it', () => {
  expect(appManual().flatMap((q) => q.text).filter((t) => t.startsWith('- mapsearch'))).toEqual([]);
  expect(appManual().length).toBeGreaterThan(10);
});
it('opens the search with its key and closes it again; mapsearch never writes a note', () => {
  const said: { t: string; query?: { text: string; scope: string } }[] = [];
  const focus = vi.fn();
  const f = new MapFinder({ show: () => true, glance: () => {}, own: { all: () => [], in: () => undefined }, button: () => true, pins: () => true, say: (m: never) => said.push(m), changed: () => {}, wake: () => {}, focus, copy: () => {}, tip: () => {}, sys: () => {}, run: () => {}, box: () => ({ close: () => {}, wanted: false, hurried: false }) } as never);
  f.toggle();
  expect(f.searching).toBe(true);
  expect(focus).toHaveBeenLastCalledWith(1);
  f.toggle();
  expect(f.searching).toBe(false);
  expect(focus).toHaveBeenLastCalledWith(null);
  f.look('note sage');
  expect(said.at(-1)).toMatchObject({ t: 'seek', query: { text: 'note sage', scope: 'all' } });
  f.look('note:sage');
  expect(said.at(-1)).toMatchObject({ t: 'seek', query: { text: 'sage', scope: 'note' } });
  f.closeList();
});
