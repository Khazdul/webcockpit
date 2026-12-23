// MUME's texts to edit and read (src/remote/service.ts), each in a plain
// window of its own (app/src/editor.rs).

import type { EditPort, EditState, RemoteUi } from '../../src/remote/service';
import { findDisallowed, finishText, fixableCount, justify, quoteLines, replaceTypographic, utf8Length } from '../../src/remote/text';

export type RemoteWire =
  | ['edit', string, string, string, boolean, number | null] // key, title, text, only to read, MUME's limit in bytes
  // `put`: the text a part of it was made into.
  | ['editState', string, EditState | 'closed' | 'put', string];
/** What the player did: `justify` and `quote` come with the lines they are for, `plain` with all. */
export type EditDoes = 'send' | 'close' | 'justify' | 'quote' | 'plain';

/** Why MUME would not take this text, or ''. */
export function refusal(text: string, { maxSize, ranges }: EditPort['request']): string {
  const over = maxSize === null ? 0 : utf8Length(finishText(text)) - maxSize;
  if (over > 0) return `Too long: ${over} bytes over MUME's limit of ${maxSize}.`;
  const all = findDisallowed(text, ranges);
  const bad = all[0];
  if (!bad) return '';
  const line = text.slice(0, text.indexOf(String.fromCodePoint(bad.cp))).split('\n').length;
  const n = fixableCount(all, text, ranges);
  return `MUME does not take the character ${String.fromCodePoint(bad.cp)} (line ${line}).${n ? ` Alt+P writes ${n > 1 ? `${n} such` : 'it'} with plain signs.` : ''}`;
}

export class RemoteWindows implements RemoteUi {
  private readonly open = new Map<string, { port?: EditPort; gone?: () => void }>();
  private seq = 0;
  constructor(private readonly out: (w: RemoteWire) => void) {}

  openEdit(port: EditPort): ReturnType<RemoteUi['openEdit']> {
    const key = `edit-${++this.seq}`;
    this.open.set(key, { port });
    this.out(['edit', key, port.request.title || `Edit ${port.request.id}`, port.request.text, false, port.request.maxSize]);
    return { setState: (state, note) => this.out(['editState', key, state, note ?? '']), close: () => this.close(key) };
  }
  openView(req: { title: string; text: string }, n: number, onClosed: () => void): { close(): void } {
    const key = `view-${++this.seq}`;
    this.open.set(key, { gone: onClosed });
    this.out(['edit', key, req.title || `Text ${n}`, req.text, true, null]);
    return { close: () => this.close(key) };
  }
  private close(key: string): void {
    if (this.open.delete(key)) this.out(['editState', key, 'closed', '']);
  }

  done(key: string, does: EditDoes, text: string): void {
    const o = this.open.get(key);
    if (!o) return;
    const put = { justify, quote: quoteLines, plain: (t: string) => replaceTypographic(t, o.port?.request.ranges ?? null) };
    if (does in put) return this.out(['editState', key, 'put', put[does as keyof typeof put](text)]);
    if (does === 'close') {
      this.close(key);
      o.port?.cancel();
      return o.gone?.();
    }
    if (!o.port) return;
    const why = refusal(text, o.port.request);
    if (why) this.out(['editState', key, 'open', why]);
    else o.port.submit(text);
  }
  dispose(): void {
    for (const key of [...this.open.keys()]) this.close(key);
  }
}
