// Remote editing panes (stage 23, ADR 0208 §2, §5, §7, §8, §11): the
// editor MUME's `MUME.Client.Edit` opens and the read-only viewer of
// `MUME.Client.View`. A lazy chunk (CodeMirror), loaded by the remote-edit
// service on the first Edit or View.
//
//   ┌──────────────── Mail to Gimli ────────────────────── ◐ ▢ ▣ × ┐   the look buttons on hover
//   │Dear Gimli,                                                   │   no soft wrap; past column 79 shaded
//   │…                                                             │
//   ├╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┤   a hairline in the pane's tint
//   │(➤ Send ⌃S) ✕ Cancel ≡ Justify ┃ Quote   3:12 ▬▭ 812/2000     │   the footer strip
//   └──────────────────────────────────────────────────────────────┘
//
// - The look (ADR 0208 addendum 2): the Colour, Border and Background
//   buttons of every floating pane (ADR 0095), kept in the settings under
//   `remote/edit` (every editor) and `remote/view` (every viewer), so a
//   look the player gives one comes back with the next. The shells name
//   that entry (`PaneShellOptions.look`); the cockpit does the rest.
// - The footer strip (addendum 2): two cells under a hairline; the action
//   buttons at the left (Send a pill in the accent with its keycap, the
//   others quiet icon-and-label buttons in the pane's shades, muted with the
//   reason in the tooltip when they cannot act), the status at the right
//   (a note, the not-allowed count as a red pill, line:column, the bytes
//   with a slim meter that turns yellow from 90 % and red over the limit).
//   A question (Esc on a changed text) takes the strip: the question, then
//   its answers with their keys. A narrow pane drops labels, then the
//   meter and the words (remote.css, container queries); on a touch screen
//   the strip is taller.
// - Each pane is a temporary pane (`remote/~edit-<id>`, `remote/~view-<n>`):
//   floating, closable, above the other panes, never in the settings, as a
//   script's temporary pane (ADR 0053). The player's last rectangle for an
//   editor (and for a viewer) is kept per device (temp-places.ts) under
//   one key, so the next one opens there. On the phone it lies over the
//   game text, clamped to it (see ADR 0208 addendum: no tab strip there).
// - The editor: plain-text CodeMirror, monospace, no soft wrap, no column
//   guide, the part of a line past column 79 shaded, characters outside
//   `allowed-ranges` marked with their code point. The status shows
//   line:column, bytes of `max-size` and the checks; submit is blocked
//   over the limit or with a character not allowed, and the action row
//   then offers to replace the usual typographic characters with plain
//   ones when that helps.
// - Keys: Ctrl/Cmd+S sends, Tab types two spaces, Esc closes (unchanged: CancelEdit; changed: a
//   question in the footer, Send / Discard / Keep editing), Alt+J
//   justifies the paragraph or the selected lines to 79 columns, Alt+Q
//   quotes the selected lines (or all). The pane owns its keys
//   (`data-wc-own-keys`): Esc never opens the menu from here, no macro
//   runs, and a click inside does not give the keys back to the game.
//   While the Esc question is up no text is typed (`EditorView.inputHandler`:
//   the phone keyboard's letters, which come as text, not as keys).
// - On a phone or a tablet (ADR 0208 addendum 4) the phone layout's own
//   keyboard types in the editor (`ownKeyboardExtension`: the content
//   element asks the device for no keyboard and is registered; the game
//   layout's mount, src/phone/index.ts, takes it as a field of a pane): a
//   tap in the text opens it, the keys follow the focus between the
//   editor and the command line, Enter is a line break, the history arrows
//   move the caret a line up and down, and when the editor closes the keys
//   go back to the line. Esc and Tab have no key there: Cancel is the
//   footer's button.
// - Disconnected (the service's `setState('disconnected')`): the title says
//   so, Send becomes Copy and Download; closing a changed text asks first.
// - The viewer: the text with its ANSI colours (the output pane's rows),
//   scrollable, selectable; Esc closes it while it has the focus.

import { defaultKeymap, history, historyKeymap, indentLess } from '@codemirror/commands';
import { EditorSelection, EditorState, type Extension, RangeSetBuilder } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, keymap } from '@codemirror/view';
import type { Cockpit } from '../layout/cockpit';
import { saveTempPlace, tempPlace } from '../layout/temp-places';
import { type ScriptPaneId, scriptPaneId, tempPaneId } from '../layout/types';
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
/**
 * The settings entries of their look (colour, border, background; ADR 0208
 * addendum 2): one for every editor, one for every viewer, in
 * `Settings.panes` like any pane's look, so it syncs and comes back. The
 * panes themselves stay temporary (`remote/~…`, never in the settings).
 */
export const EDIT_LOOK = scriptPaneId(OWNER, 'edit');
export const VIEW_LOOK = scriptPaneId(OWNER, 'view');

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
  constructor(cockpit: Cockpit, id: ScriptPaneId, look: ScriptPaneId, label: string, resized: () => void) {
    super(cockpit.paneContext, id, { label, look, blankWhenInactive: false });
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

/** True on a Mac or an iPhone/iPad: the keycaps say ⌘ there. */
function onMac(doc: Document): boolean {
  const nav = doc.defaultView?.navigator;
  return !!nav && /Mac|iPhone|iPad/.test(nav.platform || nav.userAgent);
}

/** The action row's icons: 16 × 16, strokes in `currentColor`, no ids (as the pane buttons' icons). */
const ICONS = {
  send: '<path d="M14 2 2.5 6.8l4.7 2 2 4.7z"/><path d="M14 2 7.2 8.8"/>',
  cancel: '<path d="m4.5 4.5 7 7m0-7-7 7"/>',
  justify: '<path d="M2.5 3.5h11m-11 3h11m-11 3h11m-11 3h6.5"/>',
  quote: '<path d="M3.5 3v10" stroke-width="2"/><path d="M6.5 4.5h7m-7 3.5h7m-7 3.5h4.5"/>',
  plain: '<path d="M5.5 3v4.5m3-4.5v4.5"/><path d="M3 12.5h10"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3 10.5V4A1.5 1.5 0 0 1 4.5 2.5H11"/>',
  download: '<path d="M8 2.5v7.5M5 7.2l3 3 3-3M3 13h10"/>',
  discard: '<path d="M3 4.5h10M6.2 4.5V2.8h3.6v1.7M4.6 4.5l.7 8.7h5.4l.7-8.7"/>',
  keep: '<path d="M10.6 2.6l2.8 2.8L6 12.8H3.2V10z"/>',
} as const;

type Icon = keyof typeof ICONS;

/** One of the action row's buttons (`button`). */
interface Act {
  /** The visible label (also the accessible name). */
  label: string;
  /** The tooltip: what it does, its key, and why it is muted when it is. */
  title: string;
  icon?: Icon;
  /** A keycap after the label (`⌃S`), or before it in a question (`S`). */
  key?: string;
  /** The primary action (Send): filled with the accent. */
  primary?: boolean;
  /** Muted: it shows why in the tooltip, and a click still runs `fn` (which says why). */
  muted?: boolean;
  /** The first to give up its label when the row is crowded (Justify, Quote). */
  minor?: boolean;
  fn: () => void;
}

function button(doc: Document, a: Act, keyFirst = false): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = 'wc-re-btn';
  if (a.primary) b.dataset.kind = 'primary';
  if (a.muted) b.setAttribute('aria-disabled', 'true');
  if (a.minor) b.dataset.minor = '';
  b.title = a.title;
  b.setAttribute('aria-label', a.label);
  const parts: string[] = [];
  if (a.icon) parts.push(`<svg class="wc-re-ico" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[a.icon]}</svg>`);
  const key = a.key ? `<kbd class="wc-re-key" aria-hidden="true">${a.key}</kbd>` : '';
  if (keyFirst) parts.unshift(key);
  parts.push(`<span class="wc-re-btn-l">${a.label}</span>`);
  if (!keyFirst) parts.push(key);
  b.innerHTML = parts.join('');
  // The focus stays in the editor.
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', (e) => {
    e.preventDefault();
    a.fn();
  });
  return b;
}

/** A span with `cls` and `text`. */
function span(doc: Document, cls: string, text: string): HTMLSpanElement {
  const e = doc.createElement('span');
  e.className = cls;
  e.textContent = text;
  return e;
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
      // Past column 79, by code points (a pair is one column).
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
  private readonly foot: HTMLDivElement;
  private readonly acts: HTMLDivElement;
  private readonly status: HTMLDivElement;
  /** The buttons the action row shows (`refresh` makes them again only when they change). */
  private actsKey = '';
  private readonly mac: boolean;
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
    this.shell = new RemoteShell(cockpit, tempPaneId(OWNER, `edit-${req.id}`), EDIT_LOOK, this.title, () => (this.view as EditorView | undefined)?.requestMeasure());
    this.shell.content.classList.add('wc-re-edit');
    const host = doc.createElement('div');
    host.className = 'wc-re-editor';
    this.mac = onMac(doc);
    this.foot = doc.createElement('div');
    this.foot.className = 'wc-re-foot';
    this.acts = doc.createElement('div');
    this.acts.className = 'wc-re-acts';
    this.status = doc.createElement('div');
    this.status.className = 'wc-re-status';
    this.status.setAttribute('aria-live', 'polite');
    this.foot.append(this.acts, this.status);
    this.shell.content.append(host, this.foot);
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
          // While the question is up no text is typed (a physical key is the question's, `askKey`):
          // the phone's own keyboard types through this path, not through keydown.
          EditorView.inputHandler.of(() => this.ask !== null),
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
    const keepEditing = (): void => {
      this.ask = null;
      this.refresh();
      this.view.focus();
    };

    // The action row: the buttons, and in a question the question's keys before their labels.
    const acts: Act[] = [];
    if (this.ask === 'close') {
      acts.push(
        { label: 'Send', title: 'Send the text to MUME (S)', icon: 'send', key: 'S', primary: true, fn: () => this.send() },
        { label: 'Discard', title: 'Throw the changes away and cancel (D)', icon: 'discard', key: 'D', fn: () => this.discard() },
        { label: 'Keep editing', title: 'Back to the text (K, Esc)', icon: 'keep', key: 'K', fn: keepEditing },
      );
    } else if (this.ask === 'lose') {
      acts.push(
        { label: 'Copy and close', title: 'Copy the text to the clipboard and close (C)', icon: 'copy', key: 'C', primary: true, fn: () => void this.copy().then(() => this.finish()) },
        { label: 'Discard', title: 'Close and lose the text (D)', icon: 'discard', key: 'D', fn: () => this.discard() },
        { label: 'Keep', title: 'Back to the text (K, Esc)', icon: 'keep', key: 'K', fn: keepEditing },
      );
    } else {
      if (off) {
        acts.push(
          { label: 'Copy', title: 'Copy the text to the clipboard', icon: 'copy', primary: true, fn: () => void this.copy() },
          { label: 'Download', title: 'Save the text as a file', icon: 'download', fn: () => this.download() },
          { label: 'Close', title: 'Close the editor (Esc)', icon: 'cancel', fn: () => this.escape() },
        );
      } else {
        const why =
          this.state === 'sending' ? 'Sending…'
          : c.over ? `Too long: ${c.bytes - req.maxSize!} bytes over MUME's limit of ${req.maxSize}`
          : c.bad > 0 ? `${c.bad} ${c.bad === 1 ? 'character is' : 'characters are'} not allowed here (marked red): replace or remove ${c.bad === 1 ? 'it' : 'them'} first`
          : null;
        const mod = this.mac ? 'Cmd' : 'Ctrl';
        acts.push(
          {
            label: 'Send',
            title: why ? `Send: ${why}` : `Send the text to MUME (${mod}+S)`,
            icon: 'send',
            key: this.mac ? '⌘S' : '⌃S',
            primary: true,
            muted: why !== null,
            fn: () => this.send(),
          },
          { label: 'Cancel', title: 'Close without sending (Esc)', icon: 'cancel', fn: () => this.escape() },
        );
      }
      acts.push(
        { label: 'Justify', title: `Fill the paragraph or the selected lines to ${JUSTIFY_COLS} columns (Alt+J)`, icon: 'justify', minor: true, fn: () => this.justify() },
        { label: 'Quote', title: 'Put > before the selected lines, or every line (Alt+Q)', icon: 'quote', minor: true, fn: () => this.quote() },
      );
      // Disconnected, nothing is sent: the checks give their room to Copy and Download (the marks stay).
      if (c.bad > 0 && !off) {
        const n = fixableCount(findDisallowed(this.text, req.ranges), this.text, req.ranges);
        if (n > 0) acts.push({ label: 'Plain quotes', title: 'Replace smart quotes, dashes, … and no-break spaces with plain ones', icon: 'plain', fn: () => this.plain() });
      }
    }
    const key = `${this.ask}|${acts.map((a) => `${a.label}:${a.title}:${a.muted ? 1 : 0}`).join('|')}`;
    if (key !== this.actsKey) {
      this.actsKey = key;
      this.acts.replaceChildren(...acts.map((a) => button(doc, a, this.ask !== null)));
    }
    this.foot.toggleAttribute('data-ask', this.ask !== null);

    // The status: the question, or the note, the caret, the size against the limit and the checks.
    let tone = '';
    const parts: HTMLElement[] = [];
    if (this.ask === 'close') {
      parts.push(span(doc, 'wc-re-q', 'The text has changed.'));
      tone = 'ask';
    } else if (this.ask === 'lose') {
      parts.push(span(doc, 'wc-re-q', 'Disconnected: closing loses the text.'));
      tone = 'ask';
    } else {
      const notes: string[] = [];
      if (this.state === 'sending') notes.push('Sending…');
      if (off) notes.push('Disconnected: nothing can be sent');
      if (this.note) notes.push(this.note);
      if (notes.length) {
        const n = span(doc, 'wc-re-note', notes.join(' · '));
        n.title = n.textContent!;
        parts.push(n);
      }
      if (off) tone = 'bad';
      if (c.bad > 0 && !off) {
        const first = findDisallowed(this.text, req.ranges, 1)[0];
        const badge = span(doc, 'wc-re-badge', `${c.bad}`);
        badge.append(span(doc, 'wc-re-badge-l', ' not allowed'));
        if (first) {
          const what = `${this.text.slice(first.from, first.to)} ${codePointName(first.cp)}`;
          badge.title = `The first: ${what}`;
          badge.append(span(doc, 'wc-re-first', ` (${what})`));
        }
        parts.push(badge);
        tone = 'bad';
      }
      parts.push(span(doc, 'wc-re-pos', `${line.number}:${head - line.from + 1}`));
      const size = span(doc, 'wc-re-size', '');
      if (req.maxSize !== null) {
        const meter = span(doc, 'wc-re-meter', '');
        const fill = span(doc, 'wc-re-fill', '');
        fill.style.width = `${Math.min(100, req.maxSize > 0 ? (c.bytes / req.maxSize) * 100 : 100)}%`;
        meter.append(fill);
        size.append(meter, `${c.bytes}/${req.maxSize}`, span(doc, 'wc-re-unit', ' bytes'));
        if (c.over) {
          size.dataset.tone = 'over';
          size.append(span(doc, 'wc-re-over', ` · ${c.bytes - req.maxSize} too many`));
          tone = 'bad';
        } else if (c.bytes >= req.maxSize * 0.9) size.dataset.tone = 'near';
        size.title = `${c.bytes} of the ${req.maxSize} bytes MUME takes (UTF-8)`;
      } else size.append(`${c.bytes}`, span(doc, 'wc-re-unit', ' bytes'));
      parts.push(size);
    }
    this.status.replaceChildren(...parts);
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
    this.shell = new RemoteShell(cockpit, tempPaneId(OWNER, `view-${n}`), VIEW_LOOK, title, () => {});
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
    const foot = doc.createElement('div');
    foot.className = 'wc-re-foot';
    const acts = doc.createElement('div');
    acts.className = 'wc-re-acts';
    acts.append(button(doc, { label: 'Close', title: 'Close the text (Esc)', icon: 'cancel', fn: () => this.close() }));
    const status = doc.createElement('div');
    status.className = 'wc-re-status';
    status.append(span(doc, 'wc-re-pos', `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`));
    foot.append(acts, status);
    this.shell.content.classList.add('wc-re-viewer');
    this.shell.content.append(box, foot);
    const cols = Math.max(40, Math.min(100, width + 1));
    const rows = Math.max(6, Math.min(30, lines.length)) + BAR_ROWS;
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
