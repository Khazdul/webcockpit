// Remote editing sessions (stage 23, ADR 0208): MUME's `MUME.Client.Edit`
// and `View` in, our `Write` and `CancelEdit` out. Keeps the protocol; the
// panes (src/remote/pane.ts, loaded on the first Edit or View) keep the
// editing.
//
// - An edit session is keyed by MUME's id: open → writing → done (Write
//   true), back to open (Write refused, `MUME.Client.Error`), or cancelled;
//   or disconnected when the connection leaves (its id dies with the
//   link: the editor stays, marked, and offers copy and download; nothing
//   is sent after a reconnect).
// - An Edit without a non-negative integer id is ignored with a system
//   message. An Edit whose id is already open replaces that editor.
// - `Write` / `CancelEdit` go through the session's GMCP (the negotiated
//   charset). A reply that is not `true` and every `MUME.Client.Error` are
//   system messages; a refused Write leaves the editor open with its text.
//   A reply names its edit by id; one without an id answers the oldest
//   edit waiting for that kind of reply.
// - A replay (or a run recorded before this stage) never opens a pane: an
//   Edit prints `[edited: <title>]`, a View `[viewed: <title>]`.
// - Our Write is announced as `remote.write` (id, title, size) for the
//   recorder's marker; the text itself goes nowhere but MUME.

import type { Bus } from '../core/bus';
import { gmcpKey } from '../core/types';
import { type EditRequest, type ViewRequest, errorMessage, finishText, parseEdit, parseReply, parseView, utf8Length } from './text';

/** What the protocol side tells an open editor. */
export interface EditView {
  /** `sending`: a Write is out; `open`: editable (again); `disconnected`: the id is gone. */
  setState(state: EditState, note?: string): void;
  /** Takes the pane away (the session is over). */
  close(): void;
}

export type EditState = 'open' | 'sending' | 'disconnected';

/** What an editor may ask of its session. */
export interface EditPort {
  readonly request: EditRequest;
  /** Sends the text (normalised, a trailing newline added). False when it could not be sent. */
  submit(text: string): boolean;
  /** Sends CancelEdit (nothing when disconnected) and ends the session. */
  cancel(): void;
  /** The pane went away on its own (disconnected editor closed). */
  closed(): void;
}

export interface ViewView {
  close(): void;
}

/** The panes (src/remote/pane.ts), loaded lazily. */
export interface RemoteUi {
  openEdit(port: EditPort): EditView;
  openView(req: ViewRequest, n: number, onClosed: () => void): ViewView;
  dispose(): void;
}

export interface RemoteEditOptions {
  bus: Bus;
  /** Sends a GMCP message; false when it could not be sent. */
  send(pkg: string, data: unknown): boolean;
  /** True while the connection is a replay. */
  isReplay(): boolean;
  /** A system message in the game text. */
  sys(text: string): void;
  /** Loads the panes; absent (tests without a cockpit): sessions without panes. */
  loadUi?: () => Promise<RemoteUi>;
}

interface EditSession {
  req: EditRequest;
  state: 'open' | 'writing' | 'cancelling' | 'disconnected';
  view: EditView | null;
  /** The pane must not be opened any more (closed before the UI loaded). */
  gone: boolean;
}

/** The label of a title in messages: `"<title>"`, or `edit <id>`. */
function named(req: { title: string; id?: number }): string {
  return req.title !== '' ? `"${req.title}"` : req.id !== undefined ? `edit ${req.id}` : 'text';
}

export class RemoteEditService {
  private readonly o: RemoteEditOptions;
  private readonly edits = new Map<number, EditSession>();
  private readonly views = new Map<number, ViewView | null>();
  private viewSeq = 0;
  private uiP: Promise<RemoteUi> | null = null;
  private ui: RemoteUi | null = null;
  private readonly unsubs: (() => void)[] = [];
  private disposed = false;

  constructor(o: RemoteEditOptions) {
    this.o = o;
    this.unsubs.push(
      o.bus.on('gmcp', (m) => this.onGmcp(gmcpKey(m), m.data)),
      o.bus.on('conn.state', (s) => {
        if (s.state !== 'playing' && s.state !== 'login') this.disconnected();
      }),
    );
  }

  /** The open edit sessions' ids and states (tests, `#help`). */
  sessions(): { id: number; title: string; state: EditSession['state'] }[] {
    return [...this.edits.values()].map((s) => ({ id: s.req.id, title: s.req.title, state: s.state }));
  }

  private onGmcp(key: string, data: unknown): void {
    if (!key.startsWith('mume.client.')) return;
    switch (key) {
      case 'mume.client.edit':
        return this.onEdit(data);
      case 'mume.client.view':
        return this.onView(data);
      case 'mume.client.write':
        return this.onReply('write', data);
      case 'mume.client.canceledit':
        return this.onReply('cancel', data);
      case 'mume.client.error':
        return this.onError(data);
    }
  }

  private onEdit(data: unknown): void {
    const req = parseEdit(data);
    if (this.o.isReplay()) {
      const t = 'error' in req ? '' : req.title;
      this.o.sys(t ? `[edited: ${t}]` : '[edited]');
      return;
    }
    if ('error' in req) {
      this.o.sys(`Remote editing: MUME asked to edit a text, but ${req.error}; ignored.`);
      return;
    }
    const old = this.edits.get(req.id);
    if (old) this.end(old);
    const s: EditSession = { req, state: 'open', view: null, gone: false };
    this.edits.set(req.id, s);
    this.withUi(
      (ui) => {
        if (s.gone || this.edits.get(req.id) !== s) return;
        s.view = ui.openEdit(this.port(s));
        if (s.state === 'disconnected') s.view.setState('disconnected');
      },
      () => {
        // No editor could be opened: MUME must not wait for an answer.
        if (s.state === 'open') this.cancel(s);
      },
    );
  }

  private port(s: EditSession): EditPort {
    return {
      request: s.req,
      submit: (text) => this.write(s, text),
      cancel: () => this.cancel(s),
      closed: () => this.end(s),
    };
  }

  private write(s: EditSession, text: string): boolean {
    if (s.state !== 'open' || this.edits.get(s.req.id) !== s) return false;
    const out = finishText(text);
    if (!this.o.send('MUME.Client.Write', { id: s.req.id, text: out })) {
      this.markDisconnected(s);
      return false;
    }
    s.state = 'writing';
    s.view?.setState('sending');
    this.o.bus.emit('remote.write', { id: s.req.id, title: s.req.title, size: utf8Length(out) });
    return true;
  }

  private cancel(s: EditSession): void {
    if (this.edits.get(s.req.id) !== s) return;
    if (s.state === 'disconnected') return this.end(s);
    // An editor waiting for a Write reply is not cancelled under it.
    if (s.state === 'writing') return;
    this.o.send('MUME.Client.CancelEdit', { id: s.req.id });
    s.state = 'cancelling';
    // The pane goes now; the session waits for MUME's reply (an error is shown).
    s.gone = true;
    s.view?.close();
    s.view = null;
  }

  /** The session is over: its pane goes, nothing is sent. */
  private end(s: EditSession): void {
    s.gone = true;
    if (this.edits.get(s.req.id) === s) this.edits.delete(s.req.id);
    s.view?.close();
    s.view = null;
  }

  private onReply(kind: 'write' | 'cancel', data: unknown): void {
    if (this.o.isReplay()) return;
    const r = parseReply(data);
    const want = kind === 'write' ? 'writing' : 'cancelling';
    let s = r.id !== null ? this.edits.get(r.id) : undefined;
    if (!s || s.state !== want) s = [...this.edits.values()].find((e) => e.state === want);
    const what = kind === 'write' ? 'save' : 'cancel';
    if (!s) {
      if (r.result !== true) this.o.sys(`Remote editing: MUME could not ${what} ${r.id !== null ? `edit ${r.id}` : 'a text'}: ${r.result}`);
      return;
    }
    if (r.result === true) {
      this.end(s);
      return;
    }
    if (kind === 'write') {
      this.o.sys(`Remote editing: MUME did not take ${named(s.req)}: ${r.result}`);
      s.state = 'open';
      s.view?.setState('open', r.result);
    } else {
      this.o.sys(`Remote editing: MUME could not cancel ${named(s.req)}: ${r.result}`);
      this.end(s);
    }
  }

  private onError(data: unknown): void {
    if (this.o.isReplay()) return;
    const msg = errorMessage(data);
    this.o.sys(`Remote editing error from MUME: ${msg}`);
    // No reply follows the error: an editor waiting for one is editable again.
    for (const s of [...this.edits.values()]) {
      if (s.state === 'writing') {
        s.state = 'open';
        s.view?.setState('open', msg);
      } else if (s.state === 'cancelling') this.end(s);
    }
  }

  private onView(data: unknown): void {
    const req = parseView(data);
    if (this.o.isReplay()) {
      this.o.sys(req.title ? `[viewed: ${req.title}]` : '[viewed]');
      return;
    }
    const n = ++this.viewSeq;
    this.views.set(n, null);
    this.withUi(
      (ui) => {
        if (!this.views.has(n)) return;
        this.views.set(n, ui.openView(req, n, () => this.views.delete(n)));
      },
      () => this.views.delete(n),
    );
  }

  private markDisconnected(s: EditSession): void {
    if (s.state === 'cancelling') return this.end(s);
    s.state = 'disconnected';
    s.view?.setState('disconnected');
  }

  /** The connection left: every open id is gone with it. */
  private disconnected(): void {
    for (const s of [...this.edits.values()]) if (s.state !== 'disconnected') this.markDisconnected(s);
  }

  private withUi(fn: (ui: RemoteUi) => void, failed: () => void): void {
    const load = this.o.loadUi;
    if (!load) return;
    if (this.ui) return fn(this.ui);
    this.uiP ??= load();
    this.uiP.then(
      (ui) => {
        if (this.disposed) return ui.dispose();
        this.ui = ui;
        fn(ui);
      },
      (err: unknown) => {
        this.uiP = null;
        if (this.disposed) return;
        this.o.sys(`Remote editing: the editor could not load (${err instanceof Error ? err.message : String(err)}).`);
        failed();
      },
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const u of this.unsubs.splice(0)) u();
    for (const s of this.edits.values()) {
      s.gone = true;
      s.view?.close();
    }
    this.edits.clear();
    for (const v of this.views.values()) v?.close();
    this.views.clear();
    this.ui?.dispose();
  }
}
