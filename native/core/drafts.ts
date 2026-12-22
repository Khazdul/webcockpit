// Text in an editor that is not saved yet, kept beside what is stored: it is
// offered again after a crash, a closed window or a new start of the app.

import { currentSpace } from '../../src/core/space';

export interface Draft {
  /** The text as it was, and what it was made from. */
  text: string;
  base: string;
  at: number;
}
/** Each account's own, and the ones without an account (`@`). */
const mine = (): string => {
  const s = currentSpace();
  return `native:draft:@${s.kind === 'account' ? s.nameKey : ''}:`;
};
const key = (kind: string, name: string): string => `${mine()}${kind}:${name}`;

export function keepDraft(kind: string, name: string, d: Draft | null): void {
  if (d) localStorage.setItem(key(kind, name), JSON.stringify(d));
  else localStorage.removeItem(key(kind, name));
}
export function draftOf(kind: string, name: string): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(key(kind, name)) ?? 'null') as Draft | null;
  } catch {
    return null;
  }
}
/** Whose drafts there are. */
export function drafts(): string[] {
  const out: string[] = [];
  const own = mine();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(own)) out.push(k.slice(own.length));
  }
  return out;
}
/** They go with the account that is logged out. */
export function dropDrafts(): void {
  for (const d of drafts()) localStorage.removeItem(mine() + d);
}
