// The TextDecoder of core/shim.js: V8 alone has none.

import { createContext, runInContext } from 'node:vm';
import { expect, it } from 'vitest';
import shim from '../core/shim.js?raw';

const quiet = new Proxy({}, {
  get: (_, k) => ({ encode: (s: string) => Uint8Array.from(Buffer.from(s)).buffer, decode: (b: Uint8Array) => Buffer.from(b).toString('utf8') })[k as string] ?? ((): null => null),
});
const world = createContext({ host: quiet, WebAssembly });
runInContext(shim, world);
const Decoder = runInContext('TextDecoder', world) as typeof TextDecoder;

it('refuses what is not UTF-8 when it is asked to, as an old file of one-byte letters', () => {
  const strict = () => new Decoder('utf-8', { fatal: true });
  expect(() => strict().decode(Uint8Array.from([0x68, 0xe5, 0x6c]))).toThrow(/not valid/);
  expect(strict().decode(Uint8Array.from(Buffer.from('hål \ufffd')))).toBe('hål \ufffd');
  expect(new Decoder().decode(Uint8Array.from([0x68, 0xe5]))).toBe('h\ufffd');
});
