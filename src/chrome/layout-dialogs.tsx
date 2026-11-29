// The dialogs of the player's own layouts (stage 83 part K, ADR 0175
// addendum): what the Panes popup's Layouts section asks before it saves,
// renames, replaces or deletes one (src/menubar/panes-popup.ts `LayoutAsk`).
// Each is the look kit's `Dialog` (kit/look-overlay.tsx) in a frame stack
// of its own, mounted over the whole cockpit as the look picker is
// (src/looks/picker.tsx), above the Panes popup, which stays open under
// the veil.
//
//   save       `data-dlg="layout-save"`      a name (a validated Field)      Enter saves
//   rename     `data-dlg="layout-rename"`    the name, selected              Enter renames
//   replace    `data-dlg="layout-replace"`   three are saved: which one the  1 2 3, ↑ ↓ + Enter,
//                                            present layout replaces         a click
//   overwrite  `data-dlg="layout-overwrite"` yes or no                       Y; any other key cancels
//   delete     `data-dlg="layout-delete"`    yes or no                       Y; any other key cancels
//
// A name is 1 to 24 characters, trimmed; one that another layout has, or
// "Default", is refused in the dialog (`layoutNameError`), as a taken
// profile name is. Esc and Cancel close without a change. The work is done
// here (src/layout/preset-state.ts); `done(name)` tells the popup which
// row to give the focus back to.

import { type VNode, render } from 'preact';
import type { Ref } from 'preact';
import { useState } from 'preact/hooks';
import { deleteLayout, findSavedLayout, overwriteLayout, renameLayout, saveLayout } from '../layout/preset-state';
import type { LayoutAsk } from '../menubar/panes-popup';
import { cleanLayoutName } from '../settings/migrate';
import { LAYOUT_NAME_MAX, SAVED_LAYOUTS_MAX } from '../settings/types';
import { isLight } from '../theme/color';
import { type ChromeServices, ServicesCtx, useServices, useSettings } from './kit/hooks';
import { Dialog, Field, lookFrame, useListCursor } from './kit/look';
import { FrameStack, useKeyLayer } from './kit/stack';
import './layout-dialogs.css';

export interface LayoutDialogOptions {
  ask: LayoutAsk;
  /** The dialog closed: the saved layout it was about (still there, or new), or null. */
  onClose(name: string | null): void;
}

export interface LayoutDialogHandle {
  /** Closes it as Cancel would, without `onClose` (the cockpit hides). */
  dispose(): void;
}

interface FrameProps {
  ask: LayoutAsk;
  done(name: string | null): void;
}

/** The hint under the name field. */
export const LAYOUT_NAME_HINT = `1 to ${LAYOUT_NAME_MAX} characters`;

const LayoutFrame = lookFrame(function LayoutFrame(p: FrameProps): VNode {
  const { settings } = useServices();
  const saved = useSettings().savedLayouts;
  const ask = p.ask;
  const from = 'name' in ask ? ask.name : null;
  const [value, setValue] = useState(ask.kind === 'rename' ? ask.name : '');
  const [error, setError] = useState<string | null>(null);
  const cancel = (): void => p.done(from);

  const replace = (i: number): void => {
    const l = saved[i];
    if (!l) return;
    overwriteLayout(settings, l.name);
    p.done(l.name);
  };
  const pick = useListCursor({ count: ask.kind === 'replace' ? saved.length : 0, wrap: true, onActivate: replace });
  // Over the dialog's own keys: the rows of "replace" (and 1 2 3).
  useKeyLayer((e, nk) => {
    if (ask.kind !== 'replace') return false;
    if (!e.ctrlKey && !e.altKey && !e.metaKey && /^[1-9]$/.test(e.key) && Number(e.key) <= saved.length) {
      if (!e.repeat) replace(Number(e.key) - 1);
      return true;
    }
    return pick.key(e, nk);
  });

  if (ask.kind === 'save' || ask.kind === 'rename') {
    const rename = ask.kind === 'rename';
    const confirm = (): void => {
      const err = rename ? renameLayout(settings, ask.name, value) : saveLayout(settings, value);
      if (err) return setError(err);
      p.done(findSavedLayout(settings.get(), cleanLayoutName(value))?.name ?? null);
    };
    return (
      <Dialog
        title={rename ? 'Rename Layout' : 'Save Layout'}
        dlg={rename ? 'layout-rename' : 'layout-save'}
        error={error}
        onCancel={cancel}
        buttons={[
          { id: 'CANCEL', label: 'Cancel', run: cancel },
          { id: 'OK', label: rename ? 'Rename' : 'Save', primary: true, run: confirm },
        ]}
      >
        <p class="wc-lk-q">
          {rename ? (
            <>
              Rename <b class="wc-ld-name">{ask.name}</b> to:
            </>
          ) : (
            'Save the present layout as:'
          )}
        </p>
        <Field
          id="name"
          value={value}
          placeholder="My layout"
          hint={LAYOUT_NAME_HINT}
          maxLength={LAYOUT_NAME_MAX + 8}
          autoFocus
          selectAll={rename}
          onInput={(v) => {
            setValue(v);
            setError(null);
          }}
        />
      </Dialog>
    );
  }

  if (ask.kind === 'replace') {
    return (
      <Dialog title="Save Layout" dlg="layout-replace" onCancel={cancel} buttons={[{ id: 'CANCEL', label: 'Cancel', run: cancel }]}>
        <p class="wc-lk-q">Replace which layout with the present one?</p>
        <p class="wc-lk-qn">
          {SAVED_LAYOUTS_MAX} layouts are saved, and that is the most. The one you choose keeps its name.
        </p>
        <div class="wc-lk-rows wc-ld-rows" role="listbox" aria-label="Replace" ref={pick.scrollRef as unknown as Ref<HTMLDivElement>}>
          {saved.map((l, i) => (
            <div key={l.name} class={'wc-lk-row' + (i === pick.i ? ' is-on is-cur' : '')} role="option" aria-selected={i === pick.i} data-name={l.name} {...pick.rowProps(i)}>
              <span class="wc-ld-pname">{l.name}</span>
              <span class="wc-lk-dim wc-ld-key">{i + 1}</span>
            </div>
          ))}
        </div>
      </Dialog>
    );
  }

  const del = ask.kind === 'delete';
  const yes = (): void => {
    if (del) deleteLayout(settings, ask.name);
    else overwriteLayout(settings, ask.name);
    p.done(del ? null : ask.name);
  };
  return (
    <Dialog
      title={del ? 'Delete Layout' : 'Replace Layout'}
      dlg={del ? 'layout-delete' : 'layout-overwrite'}
      anyKeyCancels
      onCancel={cancel}
      buttons={[
        { id: 'CANCEL', label: 'Cancel', letter: 'n', primary: true, run: cancel },
        { id: 'YES', label: del ? 'Yes, delete' : 'Yes, replace', letter: 'y', danger: del, run: yes },
      ]}
    >
      <p class="wc-lk-q">
        {del ? 'Delete the layout ' : 'Replace '}
        <b class="wc-ld-name">{ask.name}</b>
        {del ? '?' : ' with the present layout?'}
      </p>
      <p class="wc-lk-qn">{del ? 'What is on the screen now stays as it is.' : 'What it holds now is lost.'}</p>
    </Dialog>
  );
});

/** Mounts the dialog for `opts.ask` into `host` (a full-window layer over the cockpit). */
export function mountLayoutDialog(host: HTMLElement, services: ChromeServices, opts: LayoutDialogOptions): LayoutDialogHandle {
  let open = true;
  const close = (): void => {
    open = false;
    render(null, host);
    host.remove();
  };
  const done = (name: string | null): void => {
    if (!open) return;
    close();
    opts.onClose(name);
  };
  host.classList.add('wc-look', 'wc-ld-host');
  if (isLight(services.settings.get().appearance.bg)) host.dataset.light = '';
  render(
    <ServicesCtx.Provider value={services}>
      <FrameStack root={<LayoutFrame ask={opts.ask} done={done} />} active={true} onRootBack={() => done('name' in opts.ask ? opts.ask.name : null)} />
    </ServicesCtx.Provider>,
    host,
  );
  return {
    dispose() {
      if (open) close();
    },
  };
}
