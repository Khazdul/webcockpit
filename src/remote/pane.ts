// Remote editing panes (stage 23, ADR 0208 §2, §5, §7, §8, §11): the
// editor MUME's `MUME.Client.Edit` opens and the read-only viewer of
// `MUME.Client.View`. A lazy chunk (CodeMirror), loaded by the remote-edit
// service on the first Edit or View.
//
//   ┌ Mail to Gimli ──────────────────────────────┐
//   │Dear Gimli,                         ┆        │   79-column guide, no soft wrap
//   │…                                            │
//   │[Send ^S] [Cancel Esc] [Justify] [Quote]     │   the action row
//   │3:12  812/2000 bytes                         │   the status row
//   └─────────────────────────────────────────────┘
//
// - Each pane is a temporary pane (`remote/~edit-<id>`, `remote/~view-<n>`):
//   floating, closable, above the other panes, never in the settings, as a
//   script's temporary pane (ADR 0053). The player's last rectangle for an
//   editor (and for a viewer) is kept per device (temp-places.ts) under
//   one key, so the next one opens there. On the phone it lies over the
//   game text, clamped to it (see ADR 0208 addendum: no tab strip there).
// - The editor: plain-text CodeMirror, monospace, no soft wrap, the guide
//   after column 79, the part of a line past it marked, characters outside
//   `allowed-ranges` marked with their code point. The status row shows
//   line:column, bytes of `max-size` and the checks; submit is blocked
//   over the limit or with a character not allowed, and the action row
//   then offers to replace the usual typographic characters with plain
//   ones when that helps.
// - Keys: Ctrl/Cmd+S sends, Tab types two spaces, Esc closes (unchanged: CancelEdit; changed: a
//   question in the status row, Send / Discard / Keep editing), Alt+J
//   justifies the paragraph or the selected lines to 79 columns, Alt+Q
//   quotes the selected lines (or all). The pane owns its keys
//   (`data-wc-own-keys`): Esc never opens the menu from here, no macro
//   runs, and a click inside does not give the keys back to the game.
// - Disconnected (the service's `setState('disconnected')`): the title says
//   so, Send becomes Copy and Download; closing a changed text asks first.
// - The viewer: the text with its ANSI colours (the output pane's rows),
//   scrollable, selectable; Esc closes it while it has the focus.

import { defaultKeymap, history, historyKeymap, indentLess } from '@codemirror/commands';
import { EditorSelection, EditorState, type Extension, RangeSetBuilder } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, keymap } from '@codemirror/view';
import type { Cockpit } from '../layout/cockpit';
import { saveTempPlace, tempPlace } from '../layout/temp-places';
import { type ScriptPaneId, tempPaneId } from '../layout/types';
import { PaneShell } from '../panes/pane';
import { parseSgr } from '../text/sgr';
import { renderLine } from '../ui/output-pane';
import { OWN_KEYS_ATTR } from '../ui/input-pane';
import { ownKeyboardExtension } from '../editor/own-keyboard-cm';
import type { EditPort, EditState, EditView, RemoteUi, ViewView } from './service';
import {
  type AllowedRanges,
  JUSTIFY_COLS,
  checkText,
  codePointName,
  findDisallowed,
  fixableCount,
  justify,
  quoteLines,
  replaceTypographic,
} from './text';
import type { ViewRequest } from './text';
import './remote.css';

/** The script name of the panes' ids (`remote/~…`). */
const OWNER = 'remote';
/** Where the player's rectangle is kept (one for every editor, one for every viewer). */
const EDIT_PLACE = tempPaneId(OWNER, 'edit');
const VIEW_PLACE = tempPaneId(OWNER, 'view');

/** The editor's content size in cells: 80 columns and a caret, 20 text rows and two bars. */
const EDIT_COLS = 81;
const EDIT_TEXT_ROWS = 20;
const BAR_ROWS = 2;

export interface RemoteUiDeps {
  cockpit: Cockpit;
  /** Copies text to the clipboard (absent: navigator.clipboard). */
  copy?: (text: string) => Promise<void>;
}

/** The panes for the remote-edit service. */
export function createRemoteUi(deps: RemoteUiDeps): RemoteUi {
  const open = new Set<{ close(): void }>();
  return {
    openEdit(port) {
      const p = new EditPane(deps, port, () => open.delete(p));
      open.add(p);
      return p;
    },
    openView(req, n, onClosed) {
      const p = new ViewPane(deps, req, n, () => {
        open.delete(p);
        onClosed();
      });
      open.add(p);
      return p;
    },
    dispose() {
      for (const p of [...open]) p.close();
    },
  };
}

/** A temporary pane's shell with nothing drawn by the cockpit's grid. */
class RemoteShell extends PaneShell {
  private readonly resized: () => void;
  constructor(cockpit: Cockpit, id: ScriptPaneId, label: string, resized: () => void) {
    super(cockpit.paneContext, id, { label, blankWhenInactive: false });
    this.resized = resized;
    this.content.classList.add('wc-re');
    this.content.setAttribute(OWN_KEYS_ATTR, '');
  }
  protected override render(): void {
    this.resized();
  }
}

/** Adds `shell` as a temporary pane at the player's last place for `key`, shifted for each one already open. */
function show(cockpit: Cockpit, shell: PaneShell, key: ScriptPaneId, size: { rows: number; cols: number }, stack: number, onClose: () => void): void {
  const saved = tempPlace(key);
  const rect = saved && stack > 0 ? { ...saved, x: saved.x + 2 * stack, y: saved.y + stack } : saved;
  cockpit.addPane(shell, {
    ...size,
    at: 'center',
    rect,
    onClose,
    onPlace: () => {
      const r = cockpit.tempPane(shell.id)?.rect;
      if (r) saveTempPlace(key, { x: r.x - 2 * stack, y: r.y - stack, w: r.w, h: r.h });
    },
  });
}

const openCount = { edit: 0, view: 0 };

function button(doc: Document, label: string, title: string, fn: () => void): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = 'wc-re-btn';
  b.textContent = `[${label}]`;
  b.title = title;
  // The focus stays in the editor.
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', (e) => {
    e.preventDefault();
    fn();
  });
  return b;
}

// ------------------------------------------------------------------ marks

const badMarks = new Map<number, Decoration>();
function badMark(cp: number): Decoration {
  let d = badMarks.get(cp);
  if (!d) {
    d = Decoration.mark({ class: 'wc-re-bad', attributes: { title: `${codePointName(cp)} is not allowed in this text` } });
    badMarks.set(cp, d);
  }
  return d;
}
const longMark = Decoration.mark({ class: 'wc-re-long' });

function marks(view: EditorView, ranges: AllowedRanges | null): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  for (const { from, to } of view.visibleRanges) {
    let line = doc.lineAt(from);
    for (;;) {
      const text = line.text;
      const bad = findDisallowed(text, ranges, 500);
      // Past the guide, by code points (a pair is one column).
      let cut = -1;
      if (text.length > JUSTIFY_COLS) {
        let cols = 0;
        for (let i = 0; i < text.length; ) {
          if (cols === JUSTIFY_COLS) {
            cut = i;
            break;
          }
          i += text.codePointAt(i)! > 0xffff ? 2 : 1;
          cols++;
        }
      }
      // In document order: bad characters before the cut, the long part (with any inside it).
      const all: [number, number, Decoration][] = bad.map((c) => [c.from, c.to, badMark(c.cp)]);
      if (cut >= 0) all.push([cut, text.length, longMark]);
      all.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      for (const [a, c, d] of all) b.add(line.from + a, line.from + c, d);
      if (line.to >= to || line.number >= doc.lines) break;
      line = doc.line(line.number + 1);
    }
  }
  return b.finish();
}

function marksPlugin(ranges: AllowedRanges | null): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = marks(view, ranges);
      }
      update(u: ViewUpdate): void {
        if (u.docChanged || u.viewportChanged) this.decorations = marks(u.view, ranges);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

// ------------------------------------------------------------------ edit

type Ask = null | 'close' | 'lose';

class EditPane implements EditView {
  private readonly deps: RemoteUiDeps;
  private readonly port: EditPort;
  private readonly shell: RemoteShell;
  private readonly view: EditorView;
  private readonly bar: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly title: string;
  private state: EditState = 'open';
  private note: string | null = null;
  private ask: Ask = null;
  private closed = false;
  private readonly onGone: () => void;
  private readonly original: string;

  constructor(deps: RemoteUiDeps, port: EditPort, onGone: () => void) {
    this.deps = deps;
    this.port = port;
    this.onGone = onGone;
    const req = port.request;
    this.title = req.title || `Edit ${req.id}`;
    this.original = req.text;
    const cockpit = deps.cockpit;
    const doc = cockpit.paneContext.doc;
    this.shell = new RemoteShell(cockpit, tempPaneId(OWNER, `edit-${req.id}`), this.title, () => (this.view as EditorView | undefined)?.requestMeasure());
    this.shell.content.classList.add('wc-re-edit');
    const host = doc.createElement('div');
    host.className = 'wc-re-editor';
    this.bar = doc.createElement('div');
    this.bar.className = 'wc-re-bar';
    this.status = doc.createElement('div');
    this.status.className = 'wc-re-status';
    this.status.setAttribute('aria-live', 'polite');
    this.shell.content.append(host, this.bar, this.status);
    this.view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: req.text,
        selection: EditorSelection.cursor(0),
        extensions: [
          history({ minDepth: 200 }),
          keymap.of([
            { key: 'Mod-s', run: () => (this.send(), true), preventDefault: true },
            { key: 'Escape', run: () => (this.escape(), true) },
            { key: 'Alt-j', run: () => (this.justify(), true), preventDefault: true },
            { key: 'Alt-q', run: () => (this.quote(), true), preventDefault: true },
            // Tab stays in the text (ADR 0108: it never moves the focus): two spaces, Shift+Tab takes an indent away.
            { key: 'Tab', run: (v) => (v.dispatch(v.state.replaceSelection('  '), { scrollIntoView: true, userEvent: 'input' }), true), shift: indentLess },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.domEventHandlers({ keydown: (e) => this.askKey(e) }),
          marksPlugin(req.ranges),
          EditorView.contentAttributes.of({
            spellcheck: 'true',
            autocorrect: 'off',
            autocapitalize: 'sentences',
            'aria-label': this.title,
            'data-wc-native-mouse': '',
          }),
          ownKeyboardExtension(),
          EditorView.updateListener.of((u) => {
            if (u.docChanged || u.selectionSet) this.refresh();
          }),
          EditorView.theme({
            '&': { height: '100%', backgroundColor: 'transparent', color: 'inherit' },
            '&.cm-focused': { outline: 'none' },
            '.cm-scroller': {
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--font-size)',
              lineHeight: 'var(--cell-h)',
              letterSpacing: 'var(--cell-ls)',
              fontVariantLigatures: 'none',
            },
            '.cm-content': { padding: '0', caretColor: 'var(--c-cursor, currentColor)' },
            '.cm-line': { padding: '0' },
          }),
        ],
      }),
    });
    const lines = req.text.split('\n').length;
    show(cockpit, this.shell, EDIT_PLACE, { cols: EDIT_COLS, rows: Math.max(12, Math.min(EDIT_TEXT_ROWS, lines + 4)) + BAR_ROWS }, openCount.edit++, () => this.escape());
    this.refresh();
    // The text goes where the player is: they just asked for this editor.
    requestAnimationFrame(() => {
      if (!this.closed) this.view.focus();
    });
  }

  private get text(): string {
    return this.view.state.doc.toString();
  }

  private get changed(): boolean {
    return this.text !== this.original;
  }

  setState(state: EditState, note?: string): void {
    if (this.closed) return;
    this.state = state;
    this.note = note ?? null;
    if (state === 'disconnected') this.ask = null;
    this.shell.setLabel(state === 'disconnected' ? `${this.title} (disconnected)` : this.title);
    this.shell.content.toggleAttribute('data-disconnected', state === 'disconnected');
    this.refresh();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    openCount.edit = Math.max(0, openCount.edit - 1);
    const cockpit = this.deps.cockpit;
    const hadFocus = this.shell.el.contains(cockpit.paneContext.doc.activeElement);
    this.view.destroy();
    cockpit.removePane(this.shell.id);
    this.shell.dispose();
    this.onGone();
    if (hadFocus) cockpit.focusInput();
  }

  // ---------------------------------------------------------- actions

  private send(): void {
    if (this.ask) this.ask = null;
    if (this.state === 'disconnected') {
      this.note = 'The connection is gone: copy or download the text.';
      return this.refresh();
    }
    if (this.state !== 'open') return;
    const c = this.check();
    if (c.over || c.bad > 0) {
      this.note = c.over ? 'Too long to send.' : 'Some characters are not allowed: replace or remove them first.';
      return this.refresh();
    }
    this.note = null;
    this.port.submit(this.text);
    this.refresh();
  }

  /** Esc and the close cross. */
  private escape(): void {
    if (this.ask) {
      this.ask = null;
      return this.refresh();
    }
    if (this.state === 'sending') return;
    if (this.state === 'disconnected') {
      if (!this.changed && this.text === '') return this.finish();
      this.ask = 'lose';
      this.refresh();
      return this.view.focus();
    }
    if (!this.changed) return this.port.cancel();
    this.ask = 'close';
    this.refresh();
    // The question's keys (S, D, K) are the editor's: also after the close cross.
    this.view.focus();
  }

  private discard(): void {
    this.ask = null;
    if (this.state === 'disconnected') return this.finish();
    this.port.cancel();
  }

  /** A disconnected editor goes (nothing to send). */
  private finish(): void {
    this.port.closed();
  }

  private async copy(): Promise<void> {
    const text = this.text;
    try {
      await (this.deps.copy ? this.deps.copy(text) : this.shell.content.ownerDocument.defaultView!.navigator.clipboard.writeText(text));
      this.note = 'Copied to the clipboard.';
    } catch {
      this.note = 'Copying failed: select the text and copy it, or download it.';
    }
    this.refresh();
  }

  private download(): void {
    const doc = this.shell.content.ownerDocument;
    const url = URL.createObjectURL(new Blob([this.text], { type: 'text/plain;charset=utf-8' }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = `${(this.title.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || 'mume-text').slice(0, 60)}.txt`;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    this.note = 'Downloaded.';
    this.refresh();
  }

  /** The selected lines (or the paragraph at the caret, or everything) through `fn`. */
  private reshape(fn: (s: string) => string, whole: 'paragraph' | 'all'): void {
    const st = this.view.state;
    const sel = st.selection.main;
    let from: number;
    let to: number;
    if (!sel.empty) {
      from = st.doc.lineAt(sel.from).from;
      to = st.doc.lineAt(sel.to).to;
    } else if (whole === 'all') {
      from = 0;
      to = st.doc.length;
    } else {
      // The paragraph: the non-blank lines around the caret.
      let a = st.doc.lineAt(sel.head);
      let b = a;
      if (a.text.trim() === '') return;
      while (a.number > 1 && st.doc.line(a.number - 1).text.trim() !== '') a = st.doc.line(a.number - 1);
      while (b.number < st.doc.lines && st.doc.line(b.number + 1).text.trim() !== '') b = st.doc.line(b.number + 1);
      from = a.from;
      to = b.to;
    }
    const before = st.sliceDoc(from, to);
    const after = fn(before);
    if (after === before) return;
    this.view.dispatch({ changes: { from, to, insert: after }, selection: { anchor: from + after.length }, scrollIntoView: true, userEvent: 'input' });
    this.view.focus();
  }

  private justify(): void {
    this.reshape((s) => justify(s, JUSTIFY_COLS), 'paragraph');
  }

  private quote(): void {
    this.reshape(quoteLines, 'all');
  }

  private plain(): void {
    const ranges = this.port.request.ranges;
    const text = this.text;
    const next = replaceTypographic(text, ranges);
    if (next === text) return;
    this.view.dispatch({ changes: { from: 0, to: text.length, insert: next }, userEvent: 'input' });
    this.note = null;
    this.view.focus();
  }

  // ---------------------------------------------------------- the rows

  private check(): ReturnType<typeof checkText> {
    const r = this.port.request;
    return checkText(this.text, r.maxSize, r.ranges);
  }

  /** The question's keys: S, D, K (C when disconnected); Esc is the keymap's. */
  private askKey(e: KeyboardEvent): boolean {
    if (!this.ask || e.ctrlKey || e.altKey || e.metaKey) return false;
    const k = e.key.toLowerCase();
    if (this.ask === 'close') {
      if (k === 's') this.send();
      else if (k === 'd') this.discard();
      else if (k === 'k') {
        this.ask = null;
        this.refresh();
      } else if (e.key.length !== 1) return false;
    } else {
      if (k === 'c') void this.copy().then(() => this.finish());
      else if (k === 'd') this.discard();
      else if (k === 'k') {
        this.ask = null;
        this.refresh();
      } else if (e.key.length !== 1) return false;
    }
    e.preventDefault();
    return true;
  }

  private refresh(): void {
    if (this.closed) return;
    const doc = this.shell.content.ownerDocument;
    const req = this.port.request;
    const c = this.check();
    const head = this.view.state.selection.main.head;
    const line = this.view.state.doc.lineAt(head);
    const off = this.state === 'disconnected';

    // The action row.
    const btns: HTMLButtonElement[] = [];
    if (this.ask === 'close') {
      btns.push(
        button(doc, 'Send', 'Send the text to MUME (S)', () => this.send()),
        button(doc, 'Discard', 'Throw the changes away and cancel (D)', () => this.discard()),
        button(doc, 'Keep editing', 'Back to the text (K, Esc)', () => {
          this.ask = null;
          this.refresh();
          this.view.focus();
        }),
      );
    } else if (this.ask === 'lose') {
      btns.push(
        button(doc, 'Copy and close', 'Copy the text to the clipboard and close (C)', () => void this.copy().then(() => this.finish())),
        button(doc, 'Discard', 'Close and lose the text (D)', () => this.discard()),
        button(doc, 'Keep', 'Back to the text (K, Esc)', () => {
          this.ask = null;
          this.refresh();
          this.view.focus();
        }),
      );
    } else {
      if (off) {
        btns.push(
          button(doc, 'Copy', 'Copy the text to the clipboard', () => void this.copy()),
          button(doc, 'Download', 'Save the text as a file', () => this.download()),
          button(doc, 'Close', 'Close the editor (Esc)', () => this.escape()),
        );
      } else {
        const send = button(doc, 'Send ^S', 'Send the text to MUME (Ctrl+S)', () => this.send());
        send.disabled = this.state !== 'open' || c.over || c.bad > 0;
        btns.push(send, button(doc, 'Cancel', 'Close without sending (Esc)', () => this.escape()));
      }
      btns.push(
        button(doc, 'Justify', `Fill the paragraph or the selected lines to ${JUSTIFY_COLS} columns (Alt+J)`, () => this.justify()),
        button(doc, 'Quote', 'Put > before the selected lines, or every line (Alt+Q)', () => this.quote()),
      );
      if (c.bad > 0) {
        const n = fixableCount(findDisallowed(this.text, req.ranges), this.text, req.ranges);
        if (n > 0) btns.push(button(doc, 'Plain quotes', 'Replace smart quotes, dashes, … and no-break spaces with plain ones', () => this.plain()));
      }
    }
    this.bar.replaceChildren(...btns);

    // The status row.
    let text: string;
    let tone = '';
    if (this.ask === 'close') {
      text = 'The text has changed: send it, discard it, or keep editing?';
      tone = 'ask';
    } else if (this.ask === 'lose') {
      text = 'Disconnected: closing loses the text.';
      tone = 'ask';
    } else if (this.state === 'sending') {
      text = 'Sending…';
    } else {
      const parts = [`${line.number}:${head - line.from + 1}`];
      parts.push(req.maxSize !== null ? `${c.bytes}/${req.maxSize} bytes` : `${c.bytes} bytes`);
      if (c.over) {
        parts.push(`${c.bytes - req.maxSize!} too many`);
        tone = 'bad';
      }
      if (c.bad > 0) {
        const first = findDisallowed(this.text, req.ranges, 1)[0];
        parts.push(`${c.bad} not allowed${first ? ` (${this.text.slice(first.from, first.to)} ${codePointName(first.cp)})` : ''}`);
        tone = 'bad';
      }
      if (off) {
        parts.push('disconnected: nothing can be sent');
        tone = 'bad';
      }
      if (this.note) parts.push(this.note);
      text = parts.join('  ·  ');
    }
    this.status.textContent = text;
    if (tone) this.status.dataset.tone = tone;
    else delete this.status.dataset.tone;
  }
}

// ------------------------------------------------------------------ view

class ViewPane implements ViewView {
  private readonly deps: RemoteUiDeps;
  private readonly shell: RemoteShell;
  private closed = false;
  private readonly onGone: () => void;

  constructor(deps: RemoteUiDeps, req: ViewRequest, n: number, onGone: () => void) {
    this.deps = deps;
    this.onGone = onGone;
    const cockpit = deps.cockpit;
    const doc = cockpit.paneContext.doc;
    const title = req.title || 'View';
    this.shell = new RemoteShell(cockpit, tempPaneId(OWNER, `view-${n}`), title, () => {});
    const box = doc.createElement('div');
    box.className = 'wc-re-view';
    box.tabIndex = -1;
    box.setAttribute('role', 'document');
    box.setAttribute('aria-label', title);
    const lines = req.text.endsWith('\n') ? req.text.slice(0, -1).split('\n') : req.text.split('\n');
    let width = 0;
    for (const raw of lines) {
      const { text, runs } = parseSgr(raw);
      width = Math.max(width, [...text].length);
      box.appendChild(renderLine(doc, { text, runs, tags: [], prompt: false, raw, ts: 0 }));
    }
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        this.close();
      }
    });
    const bar = doc.createElement('div');
    bar.className = 'wc-re-bar';
    bar.append(button(doc, 'Close', 'Close the text (Esc)', () => this.close()));
    this.shell.content.classList.add('wc-re-viewer');
    this.shell.content.append(box, bar);
    const cols = Math.max(40, Math.min(100, width + 1));
    const rows = Math.max(6, Math.min(30, lines.length)) + 1;
    show(cockpit, this.shell, VIEW_PLACE, { cols, rows }, openCount.view++, () => this.close());
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    openCount.view = Math.max(0, openCount.view - 1);
    const cockpit = this.deps.cockpit;
    const hadFocus = this.shell.el.contains(cockpit.paneContext.doc.activeElement);
    cockpit.removePane(this.shell.id);
    this.shell.dispose();
    this.onGone();
    if (hadFocus) cockpit.focusInput();
  }
}
