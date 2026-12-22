// A paste in the menus' one-line fields.

import { expect, it } from 'vitest';
import { Field } from '../core/ui/lantern';

it('joins the lines of a paste and takes what there is room for', () => {
  const f = new Field('name', false, 12);
  f.key('Paste', 'one\r\ntwo\n\nthree\n');
  expect(f.text).toBe('one two thre');
  const p = new Field('password', true);
  p.key('Paste', 'long pass\nphrase\n');
  expect(p.text).toBe('long passphrase');
});
