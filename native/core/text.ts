// The game's text to the window: lines, prompts, echoes and our own lines
// in the colours of the settings. The game has one, and a run that is played
// (player.ts) another.

import type { Bus } from '../../src/core/bus';
import type { Line, StyleRun } from '../../src/core/types';
import { type RoomNotes, isExitsLine } from '../../src/map/notes';
import { PLAYING_COMMANDS } from '../../src/net/session';
import type { StyledRow } from '../../src/ui/output-pane';
import type { ExitsLine } from './exits-line';
import { type WireLink, linksOf } from './links';
import { type OwnColor, ownColor } from './look';

/** [start, end, fg, bg, flags], colours -1 for the default. Ours are the window's (`ownColor`): a line shown keeps up with the settings. */
type WireRun = [number, number, number, number, number];
export type TextWire =
  | ['line', string, WireRun[], 0 | 1 | 2] // game text, a prompt, a local line
  | ['links', WireLink[]] // of the line just sent, when it has any
  | ['partial', string, WireRun[]]
  | ['echo', string]
  | ['anchor', number] // the line just sent may get others after it
  | ['append', number, string, WireRun[], WireLink[]] // at the end of that line; before any `after` of it
  | ['after', number, string, WireRun[]];

const wireRuns = (runs: readonly StyleRun[]): WireRun[] =>
  runs.map((r) => [r.start, r.end, r.fg ?? -1, r.bg ?? -1, (r.bold ? 1 : 0) | (r.italic ? 2 : 0) | (r.underline ? 4 : 0) | (r.inverse ? 8 : 0) | (r.blink ? 16 : 0)]);

/** The colours and the styles of src/ui/ui.css; bold 1, italic 2. */
const CLS_COLOR: Record<string, number> = Object.fromEntries(
  Object.entries({ 'wc-msg': 'item', 'wc-msg-state': 'body', 'wc-msg-neg': 'note', 'wc-syn-cmd': 'syn-cmd', 'wc-syn-brace': 'syn-brace', 'wc-syn-delim': 'syn-delim', 'wc-syn-var': 'syn-var', 'wc-syn-code': 'syn-code', 'wc-syn-comment': 'body', 'wc-help-group': 'section', 'wc-help-heading': 'title', 'wc-help-syntax': 'active', 'wc-help-text': 'body', 'wc-help-note': 'hint', 'wc-help-code': 'item', 'wc-note-text': 'hint', 'wc-note-label': 'fg', 'wc-own-label': 'item', 'wc-own-text': 'body' } satisfies Record<string, OwnColor>)
    .map(([k, c]) => [k, ownColor(c)]),
);
const CLS_STYLE: Record<string, number> = { 'wc-help-group': 1, 'wc-help-heading': 1, 'wc-help-syntax': 1, 'wc-note-label': 1, 'wc-own-label': 1, 'wc-own-text': 2, 'wc-note-text': 2 };

export class GameText {
  private anchorSeq = 0;

  /** `events`: whether spells, kills and what scripts report are shown (the web's UI pane, off by default there). */
  constructor(private readonly out: (w: TextWire) => void, private readonly events: () => boolean) {}

  /** Rows that are ours, not the game's: no rule sees them. */
  print(rows: readonly StyledRow[], after?: number): void {
    for (const row of rows) {
      let text = '';
      const runs: WireRun[] = [];
      for (const s of row.segs) {
        const cls = (s.cls ?? row.cls).split(' ').pop()!;
        const at = text.length;
        text += s.text;
        if (text.length === at) continue;
        runs.push(s.run ? wireRuns([{ start: at, end: text.length, ...s.run }])[0]! : [at, text.length, CLS_COLOR[cls] ?? -1, -1, CLS_STYLE[cls] ?? 0]);
      }
      this.out(after === undefined ? ['line', text, runs, 2] : ['after', after, text, runs]);
    }
  }

  private show(l: Line, kind: 0 | 1 | 2): void {
    this.out(['line', l.text, wireRuns(l.runs), kind]);
    const links = l.tags.length > 0 ? linksOf(l) : null;
    if (links) this.out(['links', links]);
  }

  /** From now on what the bus says is shown. */
  attach(bus: Bus, notes: RoomNotes, exits?: ExitsLine): void {
    /** Exits lines: what the map knows of the exits comes at their end, a room's note after them. */
    const anchors = new WeakMap<Line, number>();
    bus.on('text.display', ({ line, source, local }) => {
      this.show(line, local ? 2 : source.prompt ? 1 : 0);
      if (local || !(notes.wanted() || exits?.wanted()) || !isExitsLine(source)) return;
      anchors.set(line, ++this.anchorSeq);
      this.out(['anchor', this.anchorSeq]);
    });
    if (exits) exits.append = (id, t) => this.out(['append', id, t.text, t.runs, t.links]);
    notes.attach(bus, {
      watchAnchor: (line, info) => {
        const id = anchors.get(line);
        if (id !== undefined) exits?.line(info, id);
      },
      insertAfter: (line, rows) => {
        const id = anchors.get(line);
        if (id !== undefined) this.print(rows, id);
        return id !== undefined;
      },
    });
    bus.on('text.displayPartial', ({ line }) => this.out(['partial', line.text, wireRuns(line.runs)]));
    bus.on('sys.message', ({ text }) => {
      const t = `[SYSTEM] ${text}`;
      this.out(['line', t, [[0, t.length, ownColor('yellow'), -1, 0]], 2]);
    });
    // There is no UI pane. What went wrong is always said here; its system
    // lines are in `sys.message` already.
    bus.on('ui.message', (m) => {
      if (m.kind === 'system' || (m.kind !== 'error' && m.kind !== 'warn' && !this.events())) return;
      const t = `[${m.name ?? m.tag ?? m.kind.toUpperCase()}] ${m.parts.map((p) => (typeof p === 'string' ? p : p.value)).join('')}`;
      this.out(['line', t, [[0, t.length, ownColor(m.kind === 'error' ? 'err' : m.kind === 'warn' ? 'note' : 'item'), -1, 0]], 2]);
    });
    bus.on('cmd.sent', (c) => {
      // The width commands sent at the login: unseen then, so when played too (as the web's output pane).
      if (c.replay && PLAYING_COMMANDS.includes(c.text)) return;
      if (!c.secret && c.echo !== false && c.text !== '') this.out(['echo', c.text]);
    });
  }
}
