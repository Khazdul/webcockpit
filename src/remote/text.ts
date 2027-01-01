// Remote editing (stage 23, ADR 0208): the pure part. Parsing MUME's
// `MUME.Client.*` payloads, the checks a text must pass before it is
// written back, and the editor's text tools. No DOM, no CodeMirror.
//
// - `max-size` is counted as UTF-8 bytes of the text that is sent (ADR 0208
//   §4): never fewer than MUME's own count, whatever it counts.
// - `allowed-ranges` as an array of inclusive `[start, end]` code-point
//   pairs is checked; a string (`ansi-sgr`, `emoji`), an absent field or a
//   malformed array checks nothing (§5). Newline is always allowed.
// - CR is never sent: CRLF and CR become LF. A non-empty text without a
//   trailing newline gets one on submit (§9).
// - Justify (to 79 columns) and quote lines follow MUME's line editor
//   (`%j`) and the usual mail quoting; MMapper's behaviour, not its code.

import { utf8Length } from '../capture/format';

export { utf8Length };

/** The column the guide is drawn after and justify wraps at. */
export const JUSTIFY_COLS = 79;

/** Inclusive code-point ranges, sorted by start. */
export type AllowedRanges = readonly (readonly [number, number])[];

/** A parsed `MUME.Client.Edit`. */
export interface EditRequest {
  id: number;
  /** MUME's title, or '' when it sent none. */
  title: string;
  /** The text, newlines normalised to LF. */
  text: string;
  /** Most UTF-8 bytes the written text may have; null: no limit given. */
  maxSize: number | null;
  /** Checked ranges; null: the client checks nothing. */
  ranges: AllowedRanges | null;
  /** `allowed-ranges` when it was a string (`ansi-sgr`, `emoji`), for the status row. */
  rangesName: string | null;
}

/** A parsed `MUME.Client.View`. */
export interface ViewRequest {
  title: string;
  text: string;
}

/** A parsed `MUME.Client.Write` / `CancelEdit` reply. */
export interface EditReply {
  /** The edit it answers, when MUME named it. */
  id: number | null;
  /** True, or MUME's error text. */
  result: true | string;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** A non-negative integer id, or null. */
export function editId(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
}

/** CRLF and lone CR become LF. */
export function normaliseNewlines(s: string): string {
  return s.indexOf('\r') < 0 ? s : s.replace(/\r\n?/g, '\n');
}

/** The text as it is written back: LF only, and a non-empty text ends in a newline. */
export function finishText(s: string): string {
  const t = normaliseNewlines(s);
  return t === '' || t.endsWith('\n') ? t : t + '\n';
}

/**
 * `allowed-ranges`: an array of `[start, end]` pairs of code points
 * (inclusive, start ≤ end), sorted and merged. Anything else is null (no
 * client check): a string, an absent field, or an array with a bad pair.
 */
export function parseAllowedRanges(v: unknown): AllowedRanges | null {
  if (!Array.isArray(v)) return null;
  const pairs: [number, number][] = [];
  for (const p of v) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const [a, b] = p as unknown[];
    const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 0x10ffff;
    if (!ok(a) || !ok(b) || a > b) return null;
    pairs.push([a, b]);
  }
  pairs.sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const p of pairs) {
    const last = out[out.length - 1];
    if (last && p[0] <= last[1] + 1) last[1] = Math.max(last[1], p[1]);
    else out.push([p[0], p[1]]);
  }
  return out;
}

/** Parses `MUME.Client.Edit`; an error text when it cannot be opened (no valid id). */
export function parseEdit(data: unknown): EditRequest | { error: string } {
  if (!isObj(data)) return { error: 'the message has no fields' };
  const id = editId(data.id);
  if (id === null) return { error: 'the message has no valid id' };
  const size = data['max-size'];
  const ar = data['allowed-ranges'];
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    text: typeof data.text === 'string' ? normaliseNewlines(data.text) : '',
    maxSize: typeof size === 'number' && Number.isFinite(size) && size >= 0 ? Math.floor(size) : null,
    ranges: parseAllowedRanges(ar),
    rangesName: typeof ar === 'string' ? ar : null,
  };
}

/** Parses `MUME.Client.View`. */
export function parseView(data: unknown): ViewRequest {
  if (!isObj(data)) return { title: '', text: typeof data === 'string' ? normaliseNewlines(data) : '' };
  return {
    title: typeof data.title === 'string' ? data.title : '',
    text: typeof data.text === 'string' ? normaliseNewlines(data.text) : '',
  };
}

/** Parses a `Write` / `CancelEdit` reply. A missing or odd result is an error text. */
export function parseReply(data: unknown): EditReply {
  if (data === true) return { id: null, result: true };
  if (!isObj(data)) return { id: null, result: typeof data === 'string' && data !== '' ? data : 'no result' };
  const r = data.result;
  return {
    id: editId(data.id),
    result: r === true ? true : typeof r === 'string' && r !== '' ? r : r === undefined ? 'no result' : JSON.stringify(r),
  };
}

/** The message of a `MUME.Client.Error`. */
export function errorMessage(data: unknown): string {
  if (isObj(data) && typeof data.message === 'string' && data.message !== '') return data.message;
  if (typeof data === 'string' && data !== '') return data;
  return 'unknown error';
}

/** True when code point `cp` may be sent (newline always). */
export function isAllowed(cp: number, ranges: AllowedRanges | null): boolean {
  if (ranges === null || cp === 10) return true;
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = ranges[mid]!;
    if (cp < r[0]) hi = mid - 1;
    else if (cp > r[1]) lo = mid + 1;
    else return true;
  }
  return false;
}

/** A character that may not be sent: its place in the text (UTF-16 offsets) and code point. */
export interface BadChar {
  from: number;
  to: number;
  cp: number;
}

/** The characters of `text` outside `ranges` (none when `ranges` is null), at most `max`. */
export function findDisallowed(text: string, ranges: AllowedRanges | null, max = Infinity): BadChar[] {
  const out: BadChar[] = [];
  if (ranges === null) return out;
  for (let i = 0; i < text.length && out.length < max; ) {
    const cp = text.codePointAt(i)!;
    const n = cp > 0xffff ? 2 : 1;
    if (cp !== 13 && !isAllowed(cp, ranges)) out.push({ from: i, to: i + n, cp });
    i += n;
  }
  return out;
}

/** The plain stand-ins of the usual typographic characters (ADR 0208 §5). */
export const PLAIN_FOR: Readonly<Record<string, string>> = {
  '‘': "'", // ‘
  '’': "'", // ’
  '‚': "'", // ‚
  '‛': "'", // ‛
  '′': "'", // ′
  '“': '"', // “
  '”': '"', // ”
  '„': '"', // „
  '‟': '"', // ‟
  '″': '"', // ″
  '«': '"', // «
  '»': '"', // »
  '‐': '-', // hyphen
  '‑': '-', // non-breaking hyphen
  '‒': '-', // figure dash
  '–': '-', // –
  '—': '--', // —
  '―': '--', // horizontal bar
  '−': '-', // minus
  '…': '...', // …
  ' ': ' ', // no-break space
  ' ': ' ', // figure space
  ' ': ' ', // thin space
  ' ': ' ', // narrow no-break space
  '\t': '    ',
};

/**
 * `text` with every character outside `ranges` that has a plain stand-in
 * (smart quotes, dashes, the ellipsis, the no-break spaces) replaced by it,
 * when the stand-in itself is allowed. Others are left as they are.
 */
export function replaceTypographic(text: string, ranges: AllowedRanges | null): string {
  if (ranges === null) return text;
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const plain = PLAIN_FOR[ch];
    if (plain !== undefined && !isAllowed(cp, ranges) && [...plain].every((c) => isAllowed(c.codePointAt(0)!, ranges))) out += plain;
    else out += ch;
  }
  return out;
}

/** How many of the characters outside `ranges` `replaceTypographic` would fix. */
export function fixableCount(bad: readonly BadChar[], text: string, ranges: AllowedRanges | null): number {
  if (ranges === null) return 0;
  let n = 0;
  for (const b of bad) {
    const plain = PLAIN_FOR[text.slice(b.from, b.to)];
    if (plain !== undefined && [...plain].every((c) => isAllowed(c.codePointAt(0)!, ranges))) n++;
  }
  return n;
}

/** What blocks a submit: too many bytes, characters not allowed. Empty: none. */
export interface TextCheck {
  /** UTF-8 bytes of the text as it would be sent (`finishText`). */
  bytes: number;
  over: boolean;
  bad: number;
}

export function checkText(text: string, maxSize: number | null, ranges: AllowedRanges | null): TextCheck {
  const sent = finishText(text);
  const bytes = utf8Length(sent);
  return { bytes, over: maxSize !== null && bytes > maxSize, bad: findDisallowed(sent, ranges).length };
}

/** The quote prefix of a line (`> `, `>> `, `> > `), or ''. */
function quotePrefix(line: string): string {
  return /^(?:> ?)+/.exec(line)?.[0] ?? '';
}

/**
 * Justifies `text` to `width` columns: each paragraph (lines between blank
 * lines) is refilled word by word. Lines that share a quote prefix keep it;
 * the first line's leading indent is kept. A word longer than the width
 * stands on a line of its own. A trailing newline is kept.
 */
export function justify(text: string, width = JUSTIFY_COLS): string {
  const trail = text.endsWith('\n');
  const lines = (trail ? text.slice(0, -1) : text).split('\n');
  const out: string[] = [];
  let para: string[] = [];
  const flush = (): void => {
    if (para.length === 0) return;
    const prefix = quotePrefix(para[0]!);
    const same = para.every((l) => quotePrefix(l) === prefix);
    const body = same ? para.map((l) => l.slice(prefix.length)) : para;
    const pre = same ? prefix : '';
    const indent = /^[ \t]*/.exec(body[0]!)![0];
    const words = body.join(' ').split(/[ \t]+/).filter((w) => w !== '');
    const room = Math.max(1, width - pre.length);
    let line = indent;
    let has = false;
    for (const w of words) {
      if (!has) {
        line += w;
        has = true;
      } else if (line.length + 1 + w.length <= room) line += ' ' + w;
      else {
        out.push(pre + line);
        line = w;
      }
    }
    if (has) out.push(pre + line);
    para = [];
  };
  for (const l of lines) {
    if (l.trim() === '' || /^(?:> ?)+\s*$/.test(l)) {
      flush();
      out.push(l);
    } else para.push(l);
  }
  flush();
  return out.join('\n') + (trail ? '\n' : '');
}

/** Quotes every line: `> ` before it (`>` alone on an empty line). A trailing newline is kept. */
export function quoteLines(text: string): string {
  const trail = text.endsWith('\n');
  const lines = (trail ? text.slice(0, -1) : text).split('\n');
  return lines.map((l) => (l === '' ? '>' : l.startsWith('>') ? '>' + l : '> ' + l)).join('\n') + (trail ? '\n' : '');
}

/** A code point as `U+00E9`. */
export function codePointName(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}
