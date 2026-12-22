// Files of the player's by their paths, for import and export: a name that
// Tab completes, and what an old file's letters are.

import { Dialog } from './kit';
import type { Ui } from './ui';

/** The name of a path completed as far as it is one thing (Tab). */
export function completePath(text: string, list: (dir: string) => string[]): string | null {
  const cut = text.lastIndexOf('/') + 1;
  const [dir, part] = [text.slice(0, cut), text.slice(cut)];
  const hits = list(dir || '~').filter((n) => n.startsWith(part) && (part.startsWith('.') || !n.startsWith('.')));
  if (!hits.length) return null;
  let end = hits[0]!;
  for (const h of hits) while (!h.startsWith(end)) end = end.slice(0, -1);
  return end.length > part.length ? dir + end : null;
}

/** Asks for a path; what `go` throws is said in the box, which it closes itself (`done`). */
export function askPath(ui: Ui, title: string, question: string, note: string, ok: string, value: string, go: (path: string) => Promise<void>): Dialog {
  const run = (): void => {
    const path = box.field!.text.trim();
    if (!path || path.endsWith('/')) return box.fail('Name a file.');
    void go(path).catch((e: unknown) => box.fail(e instanceof Error ? e.message : String(e)));
  };
  const box = new Dialog(ui, {
    title, question, note, wide: 620, field: { value, hint: 'a path; Tab fills it in', max: 1000, tab: (t) => completePath(t, (dir) => host.userList(dir)) },
    buttons: [{ id: 'cancel', label: 'Cancel', press: () => box.done() }, { id: 'ok', label: ok, primary: true, enter: true, press: run }],
    cancel: () => box.done(),
  });
  ui.push(box);
  return box;
}
/** A file that is there is replaced only when it is named twice. */
export function free(): (path: string) => void {
  let over = '';
  return (path) => {
    if (over === path || !host.userRead(path)) return;
    over = path;
    throw new Error('That file is there already. Export once more to replace it.');
  };
}
/** The importer's old one-byte texts: V8 alone reads UTF-8, so others are taken as Latin-1. */
export function utf8(b: Uint8Array): Uint8Array {
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return b;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(b);
    return b;
  } catch {
    return new TextEncoder().encode(Array.from(b, (c) => String.fromCharCode(c)).join(''));
  }
}
