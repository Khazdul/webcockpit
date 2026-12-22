// The links in a line of the game (ADR 0187): what the window may open.

import type { Line } from '../../src/core/types';

/** [start, end, address] */
export type WireLink = [number, number, string];

/**
 * An address that may go to the browser: http or https with a host, printable
 * ASCII. (There is no `URL` here; what a browser would have to mend is no link.)
 */
export const safeHref = (raw: string | undefined): string | null =>
  raw !== undefined && raw.length <= 2000 && /^https?:\/\/[^/?#\\][^\\"<>^`{|}]*$/i.test(raw) && /^[\x21-\x7e]+$/.test(raw) ? raw : null;

/** The line's links in order, none over another; null when there is none, as in nearly every line. */
export function linksOf(line: Pick<Line, 'text' | 'tags'>): WireLink[] | null {
  let out: WireLink[] | null = null;
  for (const t of line.tags) {
    if (t.tag !== 'link') continue;
    const href = safeHref(t.attrs?.href);
    const [a, b] = [Math.max(0, t.start), Math.min(line.text.length, t.end)];
    if (href !== null && b > a) (out ??= []).push([a, b, href]);
  }
  return out && out.sort((p, q) => p[0] - q[0]).filter((l, i, all) => i === 0 || l[0] >= all[i - 1]![1]);
}
