import { expect, it } from 'vitest';
import { openersOf } from '../core/openers';

const a = (pattern: string, body: string): { pattern: string; body: string } => ({ pattern, body });
it('knows the words that open the map\'s search or a menu, and no others', () => {
  const o = openersOf([a('ms %1', 'mapsearch %1'), a('far', 'look;ms inn'), a('opt', '#settings'), a('k %1', 'kill %1'), a('^go$', '#if {$x} {mapsearch inn}'), a('%1 inn', 'mapsearch inn'), a('t', 'say mapsearch is good'), a('x', '#settingsfoo')]);
  expect(o.words).toEqual(['mapsearch', 'ms', 'opt', 'go', 'far']);
  expect([o.says('far'), o.says('say far'), o.says('kill orc;opt')]).toEqual([true, false, true]);
});
it('tells the plain parts of a pattern that begins with anything', () => {
  const of = (pattern: string, body = 'mapsearch %1'): string[] => openersOf([a(pattern, body)]).shapes;
  expect([of('%1 inn'), of('^go%1 far$'), of('find%1')]).toEqual([['~\0\0 inn'], ['~$\0go\0 far'], ['~\0find\0']]);
  expect([of('%1'), of('%1 %2'), of('{a|b} inn'), of('$x inn'), of('%1 inn', 'say %1'), of('ms %1')]).toEqual([[], [], [], [], [], []]);
});
it('leaves the word to the player\'s own alias', () => {
  expect(openersOf([a('mapsearch', 'say no'), a('m', 'mapsearch')]).words).toEqual([]);
});
