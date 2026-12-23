// What the player imports is a text (core/ui/files.ts).

import { expect, it } from 'vitest';
import { mustBeText } from '../core/ui/files';

const of = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));

it('takes texts, old ones too', () => {
  for (const t of ['', '#alias {k} {kill %1}\n\t#nop\r\n', '#show {\x1b[1mr\xf6d\x07}', '\xff\xfe#\0a\0']) expect(mustBeText(of(t))).toHaveLength(t.length);
});
it('refuses what is none', () => {
  expect(() => mustBeText(of('#alias\0'))).toThrow('not a text file');
  expect(() => mustBeText(Uint8Array.from({ length: 3000 }, (_, i) => 1 + ((i * 97) % 255)))).toThrow('not a text file');
  expect(() => mustBeText(of('PK\x03\x04...'))).toThrow('unpack it');
});
