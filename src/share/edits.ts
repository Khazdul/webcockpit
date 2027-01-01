// The export editor's document (ADR 0019 "Export doc", Inv §7.7): what the
// owner cut away and the comments they added to one session, saved in the
// `exports` store (DB v6) under the chain's first run id. Pure: the model,
// its defaults, the file name and the edit operations the editor applies.
//
// Anchors are entry log µs, never line numbers, so a chain that grows later
// does not shift them:
//
//   excludes   sorted, non-overlapping half-open ranges [fromUs, toUs) of
//              entry log µs; toUs null = to the end of the log. Adjacent
//              ranges are merged (the same entries are excluded either way).
//              In the store the last range ends where the log ended when it
//              was cut (`closeEnd`), so what is played after it is not cut
//              away too; the editor works with null (`openEnd`, ADR 0213).
//   comments   { beforeUs, text }: shown before the entry with log µs
//              beforeUs (null = after the last entry), in array order among
//              comments with the same anchor. Kept sorted by anchor.
//
// A comment is one paragraph: whitespace collapsed to single spaces, at
// most 600 characters, shown as lines of at most 80 columns that each start
// with `## ` (colour `#ffd75f`). In the HTML replay it holds playback for
// clamp(2 + length / 15, 5, 20) seconds of real time.

import { localStamp } from '../capture/format';

export const EXPORT_SCHEMA = 1;
/** Longest comment, characters (after whitespace collapse). */
export const COMMENT_MAX = 600;
/** Comment lines are at most this wide, prefix included. */
export const COMMENT_COLS = 80;
export const COMMENT_PREFIX = '## ';
export const COMMENT_COLOR = '#ffd75f';

export type ExportFormat = 'html' | 'text';
/** Half-open range of entry log µs; `to` null = end of log. */
export type ExcludeRange = [fromUs: number, toUs: number | null];

export interface ExportComment {
  /** The comment shows before the entry with this log µs; null = after the last entry. */
  beforeUs: number | null;
  text: string;
}

export interface ExportDoc {
  /** The chain's first run id (the store's keyPath). */
  sessionId: string;
  schema: 1;
  /** '' = the default title. */
  title: string;
  /** The format last exported (ADR 0115 §4); default 'html'. */
  format: ExportFormat;
  excludes: ExcludeRange[];
  comments: ExportComment[];
}

/** The document of a session nobody has edited. */
export function defaultExportDoc(sessionId: string): ExportDoc {
  return { sessionId, schema: EXPORT_SCHEMA, title: '', format: 'html', excludes: [], comments: [] };
}

// ------------------------------------------------------------- validation

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * A valid document from stored or restored data, or null when it is not one
 * (no session id). Bad ranges and comments are dropped; ranges are sorted
 * and merged, comments collapsed and sorted.
 */
export function normalizeExportDoc(raw: unknown): ExportDoc | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.sessionId !== 'string' || o.sessionId === '') return null;
  const doc = defaultExportDoc(o.sessionId);
  if (typeof o.title === 'string') doc.title = o.title.slice(0, 200);
  if (o.format === 'text') doc.format = 'text';
  if (Array.isArray(o.excludes)) {
    for (const r of o.excludes) {
      if (!Array.isArray(r) || !isNum(r[0]) || !(r[1] === null || isNum(r[1]))) continue;
      if (r[1] !== null && r[1] <= r[0]) continue;
      doc.excludes.push([r[0], r[1]]);
    }
  }
  if (Array.isArray(o.comments)) {
    for (const c of o.comments) {
      if (typeof c !== 'object' || c === null) continue;
      const x = c as Record<string, unknown>;
      if (!(x.beforeUs === null || isNum(x.beforeUs)) || typeof x.text !== 'string') continue;
      const text = collapseComment(x.text);
      if (text) doc.comments.push({ beforeUs: x.beforeUs, text });
    }
  }
  doc.excludes = mergeRanges(doc.excludes);
  doc.comments = sortComments(doc.comments);
  return doc;
}

/** Sorted, merged ranges (overlapping or touching ranges become one). */
export function mergeRanges(ranges: readonly ExcludeRange[]): ExcludeRange[] {
  const end = (r: ExcludeRange): number => r[1] ?? Infinity;
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || end(a) - end(b));
  const out: ExcludeRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= end(last)) {
      if (end(r) > end(last)) last[1] = r[1];
    } else out.push([r[0], r[1]]);
  }
  return out;
}

function anchorKey(us: number | null): number {
  return us === null ? Infinity : us;
}

/** Comments sorted by anchor (null last), keeping the order among equal anchors. */
function sortComments(cs: readonly ExportComment[]): ExportComment[] {
  return cs
    .map((c, i) => ({ c, i }))
    .sort((a, b) => anchorKey(a.c.beforeUs) - anchorKey(b.c.beforeUs) || a.i - b.i)
    .map((x) => x.c);
}

// ------------------------------------------------------------------ title

/** Replaces characters that are unsafe in a file name with `-`. */
export function sanitizeFileName(s: string): string {
  // eslint-disable-next-line no-control-regex
  const out = s.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '-').trim();
  return out.replace(/^\.+/, '-') || 'mume';
}

/** `mume-<char>-<YYYY-MM-DDTHH-MM-SS>` (the first run's start, local time), file-name safe. */
export function defaultTitle(character: string, startUs: number): string {
  return sanitizeFileName(`mume-${character}-${localStamp(new Date(startUs / 1000))}`);
}

/** The export's title: the doc's own, or the default. */
export function exportTitle(doc: ExportDoc, character: string, startUs: number): string {
  const t = doc.title.trim();
  return t ? sanitizeFileName(t) : defaultTitle(character, startUs);
}

/** The download name: `<title>.html` or `<title>.txt`. */
export function exportFileName(doc: ExportDoc, character: string, startUs: number): string {
  return `${exportTitle(doc, character, startUs)}.${doc.format === 'html' ? 'html' : 'txt'}`;
}

// --------------------------------------------------------------- comments

/** One paragraph: whitespace (newlines included) collapsed, trimmed, at most 600 characters. */
export function collapseComment(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, COMMENT_MAX).trimEnd();
}

/**
 * A comment as shown: word-wrapped lines of at most 80 columns, each
 * starting with `## `. A word longer than a line is broken.
 */
export function commentLines(text: string, cols = COMMENT_COLS): string[] {
  const width = Math.max(1, cols - COMMENT_PREFIX.length);
  const words = collapseComment(text).split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (let w of words) {
    while (w.length > width) {
      if (cur) {
        lines.push(cur);
        cur = '';
      }
      lines.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!w) continue;
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur || lines.length === 0) lines.push(cur);
  return lines.map((l) => COMMENT_PREFIX + l);
}

/** How long a comment holds the HTML replay, ms: clamp(1 + length / 30, 2.5, 10) s. */
export function commentHoldMs(text: string): number {
  const s = 1 + collapseComment(text).length / 30;
  return Math.round(Math.max(2.5, Math.min(10, s)) * 1000);
}

// ---------------------------------------------------------- the log's end

/**
 * The document as stored: what is anchored to the log's end (a cut's null,
 * a comment's null) is anchored to `endUs`, the end of the log as it is now.
 * A session played on after that keeps its cuts and shows the new part.
 */
export function closeEnd(doc: ExportDoc, endUs: number): ExportDoc {
  const last = doc.excludes.at(-1);
  const cut = last !== undefined && last[1] === null && last[0] <= endUs;
  if (!cut && !doc.comments.some((c) => c.beforeUs === null)) return doc;
  return {
    ...doc,
    excludes: cut ? [...doc.excludes.slice(0, -1), [last[0], endUs + 1]] : doc.excludes,
    comments: doc.comments.map((c) => (c.beforeUs === null ? { ...c, beforeUs: endUs + 1 } : c)),
  };
}

/** The other way: what lies past the last entry (`lastUs`) is the log's end again. */
export function openEnd(doc: ExportDoc, lastUs: number): ExportDoc {
  const last = doc.excludes.at(-1);
  const cut = last !== undefined && last[1] !== null && last[0] <= lastUs && last[1] > lastUs;
  const past = (c: ExportComment): boolean => c.beforeUs !== null && c.beforeUs > lastUs;
  if (!cut && !doc.comments.some(past)) return doc;
  return {
    ...doc,
    excludes: cut ? [...doc.excludes.slice(0, -1), [last[0], null]] : doc.excludes,
    comments: doc.comments.map((c) => (past(c) ? { ...c, beforeUs: null } : c)),
  };
}

// --------------------------------------------------------------- queries

/** The exclusion range holding `us`, or -1. */
export function rangeAt(doc: ExportDoc, us: number): number {
  return doc.excludes.findIndex((r) => us >= r[0] && (r[1] === null || us < r[1]));
}

export function isExcluded(doc: ExportDoc, us: number): boolean {
  return rangeAt(doc, us) >= 0;
}

/**
 * Whether a comment before the entry `beforeUs` is left out of what is shared: its line is cut away, and so is the one
 * before it. Above the first line of a cut it stays, for there it stands after a line that is kept; a comment after the
 * last entry (null) stands after the log, whatever is cut. `firstUs`: the log's first entry (nothing is kept before it).
 */
export function commentExcluded(doc: ExportDoc, beforeUs: number | null, firstUs: number): boolean {
  if (beforeUs === null) return false;
  const r = doc.excludes[rangeAt(doc, beforeUs)];
  return r !== undefined && (beforeUs > r[0] || firstUs >= r[0]);
}

/** How many of the entries (log µs, ascending) are excluded. */
export function excludedCount(doc: ExportDoc, keys: readonly number[]): number {
  let n = 0;
  let r = 0;
  const ex = doc.excludes;
  for (const us of keys) {
    while (r < ex.length && ex[r]![1] !== null && us >= ex[r]![1]!) r++;
    if (r < ex.length && us >= ex[r]![0]) n++;
  }
  return n;
}

// ------------------------------------------------------------ edit ops
//
// Every op returns a new document (the input is not changed); a no-op
// returns the input itself.

/**
 * EXCLUDE (ADR 0115 §3): excludes the half-open range `[fromUs, toUs)` of
 * entry log µs (`toUs` null = to the end of the log), merged with the ranges
 * already there. A no-op when it is already all excluded or empty.
 */
export function excludeRange(doc: ExportDoc, fromUs: number, toUs: number | null): ExportDoc {
  if (toUs !== null && toUs <= fromUs) return doc;
  const excludes = mergeRanges([...doc.excludes, [fromUs, toUs]]);
  return sameRanges(excludes, doc.excludes) ? doc : { ...doc, excludes };
}

/**
 * INCLUDE (ADR 0115 §3): takes the half-open range `[fromUs, toUs)` out of
 * every exclusion (`toUs` null = to the end of the log); a range that
 * straddles it is split. `keys` (the entries' log µs, ascending) lets a
 * bounded piece that holds no entry go too. A no-op when nothing in it was
 * excluded.
 */
export function includeRange(
  doc: ExportDoc,
  fromUs: number,
  toUs: number | null,
  keys?: readonly number[],
): ExportDoc {
  if (toUs !== null && toUs <= fromUs) return doc;
  const end = (v: number | null): number => v ?? Infinity;
  const out: ExcludeRange[] = [];
  for (const [a, b] of doc.excludes) {
    if (end(b) <= fromUs || (toUs !== null && a >= toUs)) {
      out.push([a, b]);
      continue;
    }
    if (a < fromUs) out.push([a, fromUs]);
    if (toUs !== null && end(b) > toUs) out.push([toUs, b]);
  }
  const kept = keys ? out.filter((r) => r[1] === null || holdsKey(keys, r[0], r[1])) : out;
  return sameRanges(kept, doc.excludes) ? doc : { ...doc, excludes: kept };
}

/** Whether some key (ascending) lies in `[from, to)`. */
function holdsKey(keys: readonly number[], from: number, to: number): boolean {
  let lo = 0;
  let hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid]! < from) lo = mid + 1;
    else hi = mid;
  }
  return lo < keys.length && keys[lo]! < to;
}

function sameRanges(a: readonly ExcludeRange[], b: readonly ExcludeRange[]): boolean {
  return a.length === b.length && a.every((r, i) => r[0] === b[i]![0] && r[1] === b[i]![1]);
}

/**
 * How many of the entries `lo`..`hi` (indices into `keys`, the entries' log
 * µs ascending, inclusive) are excluded. Binary searches per range, so a
 * selection over a 5 h log costs nothing.
 */
export function excludedBetween(doc: ExportDoc, keys: readonly number[], lo: number, hi: number): number {
  if (hi < lo) return 0;
  const at = (us: number): number => {
    let a = 0;
    let b = keys.length;
    while (a < b) {
      const mid = (a + b) >> 1;
      if (keys[mid]! < us) a = mid + 1;
      else b = mid;
    }
    return a;
  };
  let n = 0;
  for (const [from, to] of doc.excludes) {
    const first = Math.max(lo, at(from));
    const last = Math.min(hi, (to === null ? keys.length : at(to)) - 1);
    if (last >= first) n += last - first + 1;
  }
  return n;
}

/**
 * Adds a comment before the entry `beforeUs` (null: after the last one).
 * `slot` is its place among the comments already on that anchor (0 = first,
 * default last). An empty text is a no-op.
 */
export function addComment(doc: ExportDoc, beforeUs: number | null, text: string, slot = Infinity): ExportDoc {
  const t = collapseComment(text);
  if (!t) return doc;
  const cs = [...doc.comments];
  const key = anchorKey(beforeUs);
  let at = cs.findIndex((c) => anchorKey(c.beforeUs) > key);
  if (at < 0) at = cs.length;
  let first = at;
  while (first > 0 && anchorKey(cs[first - 1]!.beforeUs) === key) first--;
  cs.splice(Math.min(at, first + Math.max(0, slot)), 0, { beforeUs, text: t });
  return { ...doc, comments: cs };
}

/** Replaces comment `index`'s text; an empty text deletes it. */
export function editComment(doc: ExportDoc, index: number, text: string): ExportDoc {
  const c = doc.comments[index];
  if (!c) return doc;
  const t = collapseComment(text);
  if (!t) return deleteComment(doc, index);
  if (t === c.text) return doc;
  const cs = [...doc.comments];
  cs[index] = { beforeUs: c.beforeUs, text: t };
  return { ...doc, comments: cs };
}

export function deleteComment(doc: ExportDoc, index: number): ExportDoc {
  if (!doc.comments[index]) return doc;
  return { ...doc, comments: doc.comments.filter((_, i) => i !== index) };
}

export function setTitle(doc: ExportDoc, title: string): ExportDoc {
  const t = title.replace(/\s+/g, ' ').trim().slice(0, 200);
  return t === doc.title ? doc : { ...doc, title: t };
}

/** The format last exported (ADR 0115 §4): the panel marks its button, the title shows its extension. */
export function setFormat(doc: ExportDoc, format: ExportFormat): ExportDoc {
  return doc.format === format ? doc : { ...doc, format };
}
