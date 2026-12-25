import { expect, it } from 'vitest';
import { openersOf } from '../core/openers';

const a = (pattern: string, body: string): { pattern: string; body: string } => ({ pattern, body });
it('knows the words that open the map\'s search or a menu, and no others', () => {
  const o = openersOf([a('ms %1', 'mapsearch %1'), a('far', 'look;ms inn'), a('opt', '#settings'), a('k %1', 'kill %1'), a('^go$', '#if {$x} {mapsearch inn}'), a('%1 inn', 'mapsearch inn'), a('t', 'say mapsearch is good'), a('x', '#settingsfoo')]);
  expect(o.words).toEqual(['mapsearch', 'ms', 'opt', 'go', 'far']);
  expect([o.says('far'), o.says('say far'), o.says('kill orc;opt')]).toEqual([true, false, true]);
});
it('leaves the word to the player\'s own alias', () => {
  expect(openersOf([a('mapsearch', 'say no'), a('m', 'mapsearch')]).words).toEqual([]);
});
