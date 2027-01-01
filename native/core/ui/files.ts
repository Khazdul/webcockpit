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
/** Throws for a file that is no text: the importer would keep every line of it "as it was". */
export function mustBeText(b: Uint8Array): Uint8Array {
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return b;
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) throw new Error('That is a zip file or a Mudlet package: unpack it, and import the file in it.');
  const head = b.subarray(0, 65_536);
  // (Tabs, ends of lines and pages, and the escapes of coloured text are at home in one.)
  const odd = head.reduce((n, c) => n + Number(c === 127 || (c < 32 && (c < 7 || c > 13) && c !== 27)), 0);
  if (head.includes(0) || odd * 50 > head.length) throw new Error('That is not a text file.');
  return b;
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
