// What the built-in panes have in common: what they are given, their
// tooltips, and the Character card's list of herblores in cells.

import type { GameState } from '../../../src/gmcp/state';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { SettingsStore } from '../../../src/settings/store';
import type { Pane } from '../cockpit';
import { BOLD, type Scene, fit, hex } from '../scene';

export interface PaneEnv {
  game: GameState;
  settings: SettingsStore;
  /** ms: a played run's own time in one. */
  now(): number;
  /** Of a played run: nothing is asked for, sent or written in it. */
  still?: boolean;
  send(command: string): void;
  /** The character is in the game. */
  playing(): boolean;
  /** MUME takes a command now: in the game, and it reads no answer of its own. */
  canCommand(): boolean;
  /** Draw the pane again at this time. */
  wake(pane: Pane, at: number): void;
  changed(pane: Pane): void;
}

export const tipText = (title: string | null, tip: string | null): string => [title, tip].filter((x, i, a) => x && a.indexOf(x) === i).join('\n');

/** The herblores to start; `done` with the one picked, or none. */
export function herbList(s: Scene, cols: number, rows: number, t: PaneTheme, list: ReturnType<GameState['timers']['view']>['herbs'], top: number, done: (key: string | null) => void): void {
  const ink = { text: hex(t.ramp.vtext), label: hex(t.ramp.label), mid: hex(t.ramp.mid) };
  s.text(0, 0, 'Start a herblore', ink.label);
  s.text(cols - 2, 0, '×', ink.label, BOLD);
  s.hot({ x: cols - 3, y: 0, w: 3, h: 1, tip: 'Close', go: () => done(null) });
  list.slice(top, top + rows - 1).forEach((h, i) => {
    s.text(1, i + 1, fit(h.name, cols - 1), h.active ? ink.mid : ink.text);
    s.hot({ x: 0, y: i + 1, w: cols, h: 1, go: () => done(h.key) });
  });
}
