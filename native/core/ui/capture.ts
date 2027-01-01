// Which key a macro is bound to: the web's rule for it (`keyBindability`,
// src/script/keys.ts), asked with the names the window gives keys.

import { keyBindability } from '../../../src/script/keys';

export type Step = { kind: 'wait' } | { kind: 'cancel' } | { kind: 'error'; error: string } | { kind: 'bind'; name: string };

/** What the browser keeps is free here. */
const FREE = /^The browser keeps/;

export function captureStep(raw: string): Step {
  if (raw === 'Escape') return { kind: 'cancel' };
  if (/^(Shift|Control|Alt|AltGraph|Super|Meta|CapsLock|NumLock|Hyper|Fn|FnLock|)$/.test(raw) || raw === 'Paste') return { kind: 'wait' };
  const b = keyBindability(raw);
  if (b.ok) return { kind: 'bind', name: b.name };
  return b.name && FREE.test(b.reason) ? { kind: 'bind', name: b.name } : { kind: 'error', error: b.reason };
}
