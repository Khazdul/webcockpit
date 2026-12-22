// Where script panes appear: the web client's CockpitPaneSurface
// (src/panes/script-surface.ts) on this client's cockpit.

import { type LayoutModel, type PaneId, isBuiltinPaneId } from '../../src/layout/types';
import { findPane } from '../../src/layout/model';
import type { PaneContent } from '../../src/panes/script-content';
import { type PaneState, type ScriptPaneEvents, type ScriptPaneSpec, type ScriptPaneSurface, type ScriptPaneView, tempPlacement } from '../../src/panes/script-surface';
import type { SettingsStore } from '../../src/settings/store';
import type { Cockpit } from './cockpit';
import { ScriptView } from './views/script';

export class PaneSurface implements ScriptPaneSurface {
  constructor(
    private readonly cockpit: Cockpit,
    private readonly settings: SettingsStore,
  ) {}

  open(spec: ScriptPaneSpec, content: PaneContent, events: ScriptPaneEvents): ScriptPaneView {
    const { id, temporary: temp } = spec;
    const { cockpit } = this;
    const pane = new ScriptView(id, content, events, () => this.settings.get().appearance.fg);
    const close = (): void => {
      if (cockpit.has(id)) cockpit.remove(id);
    };
    const bare = !temp && spec.place.border === false;
    if (temp) {
      cockpit.add(pane, {
        temp: { ...temp, onClose: () => (events.onClose ? events.onClose() : close()), onPlace: () => events.onPlace?.() },
      });
    } else {
      cockpit.place(id, spec.place);
      cockpit.add(pane, { bare });
    }
    let last = '';
    let applies = false;
    let title = content.title;
    return {
      changed: () => {
        cockpit.changed(id);
        if (title !== content.title) {
          title = content.title;
          cockpit.relayout();
        }
      },
      setOn: (on) => cockpit.setOn(id, on),
      isOn: () => cockpit.has(id) && cockpit.isOn(id),
      size: () => cockpit.size(id),
      close,
      focusField: (n, select) => cockpit.focusField(id, n, select),
      dock: () => (temp ? 'float' : cockpit.dockOf(id)),
      want: (rows, cols) => {
        if (temp) return false;
        // The same wish at the same place changes nothing: a size the player dragged stays.
        const key = `${placeKey(this.settings.get().layout, id)}|${rows}|${cols ?? ''}`;
        if (key === last) return applies;
        last = key;
        return (applies = cockpit.want(id, rows, cols, !bare));
      },
      wheel: (on) => void (pane.wheelOn = on),
      theme: () => cockpit.theme(id),
      ...(temp ? { placement: () => tempPlacement(cockpit.temp(id) ?? { ...temp, rect: null, on: false }) } : {}),
    };
  }

  states = (): PaneState[] => this.cockpit.states();

  setOn(id: PaneId, on: boolean): boolean {
    if (!isBuiltinPaneId(id) && !this.cockpit.has(id)) return false;
    this.cockpit.setOn(id, on);
    return true;
  }

  onStates = (fn: () => void): (() => void) => this.cockpit.onLayout(fn);
}

function placeKey(m: LayoutModel, id: PaneId): string {
  const at = findPane(m, id);
  return at ? `${at.dock}|${at.track}` : 'float';
}
