// SGR text to style runs (ADR 0007): the export model, the preview image
// and the remote view pane (ADR 0208) read captured or received text with
// its colours through this.

import { type Color, type StyleRun, rgb } from '../core/types';

const BOLD = 1;
const ITALIC = 2;
const UNDERLINE = 4;
const BLINK = 8;
const INVERSE = 16;

/**
 * An inbound capture line (SGR kept, ADR 0007) as plain text and style
 * runs, the shape the output pane renders. Other escape sequences are
 * dropped.
 */
export function parseSgr(raw: string): { text: string; runs: StyleRun[] } {
  if (raw.indexOf('\x1b') < 0) return { text: raw, runs: [] };
  let text = '';
  const runs: StyleRun[] = [];
  let fg: Color | undefined;
  let bg: Color | undefined;
  let flags = 0;
  let pos = 0;
  const emit = (s: string): void => {
    if (!s) return;
    const start = text.length;
    text += s;
    if (fg === undefined && bg === undefined && flags === 0) return;
    const r: StyleRun = { start, end: text.length };
    if (fg !== undefined) r.fg = fg;
    if (bg !== undefined) r.bg = bg;
    if (flags & BOLD) r.bold = true;
    if (flags & ITALIC) r.italic = true;
    if (flags & UNDERLINE) r.underline = true;
    if (flags & BLINK) r.blink = true;
    if (flags & INVERSE) r.inverse = true;
    const last = runs[runs.length - 1];
    if (
      last &&
      last.end === start &&
      last.fg === r.fg &&
      last.bg === r.bg &&
      last.bold === r.bold &&
      last.italic === r.italic &&
      last.underline === r.underline &&
      last.blink === r.blink &&
      last.inverse === r.inverse
    )
      last.end = r.end;
    else runs.push(r);
  };
  while (pos < raw.length) {
    const esc = raw.indexOf('\x1b', pos);
    if (esc < 0) {
      emit(raw.slice(pos));
      break;
    }
    emit(raw.slice(pos, esc));
    if (raw[esc + 1] !== '[') {
      pos = esc + 2;
      continue;
    }
    let end = esc + 2;
    while (end < raw.length) {
      const c = raw.charCodeAt(end);
      if (c >= 0x40 && c <= 0x7e) break;
      end++;
    }
    if (end >= raw.length) break;
    if (raw[end] === 'm') {
      const ps = raw.slice(esc + 2, end).split(/[;:]/).map((s) => (s === '' ? 0 : Number(s)));
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]!;
        if (p === 0) {
          fg = undefined;
          bg = undefined;
          flags = 0;
        } else if (p === 1) flags |= BOLD;
        else if (p === 3) flags |= ITALIC;
        else if (p === 4) flags |= UNDERLINE;
        else if (p === 5 || p === 6) flags |= BLINK;
        else if (p === 7) flags |= INVERSE;
        else if (p === 22) flags &= ~BOLD;
        else if (p === 23) flags &= ~ITALIC;
        else if (p === 24) flags &= ~UNDERLINE;
        else if (p === 25) flags &= ~BLINK;
        else if (p === 27) flags &= ~INVERSE;
        else if (p >= 30 && p <= 37) fg = p - 30;
        else if (p === 39) fg = undefined;
        else if (p >= 40 && p <= 47) bg = p - 40;
        else if (p === 49) bg = undefined;
        else if (p >= 90 && p <= 97) fg = p - 90 + 8;
        else if (p >= 100 && p <= 107) bg = p - 100 + 8;
        else if (p === 38 || p === 48) {
          let c: Color | undefined;
          if (ps[i + 1] === 5 && i + 2 < ps.length) {
            c = ps[i + 2]! & 0xff;
            i += 2;
          } else if (ps[i + 1] === 2 && i + 4 < ps.length) {
            c = rgb(ps[i + 2]!, ps[i + 3]!, ps[i + 4]!);
            i += 4;
          } else break;
          if (p === 38) fg = c;
          else bg = c;
        }
      }
    }
    pos = end + 1;
  }
  return { text, runs };
}
