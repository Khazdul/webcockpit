// The built-in panes, drawn from the web client's own models with simpler
// means: text, bars and icons, no portraits, tokens or rings.

import type { GameState } from '../../../src/gmcp/state';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { SettingsStore } from '../../../src/settings/store';
import { PANE_LABELS } from '../../../src/layout/types';
import { ICONS } from '../../../src/panes/icons';
import { signalColors } from '../../../src/panes/palette';
import { type TimerGroupView, timersModel, timersTimed } from '../../../src/panes/timers-model';
import type { Pane } from '../cockpit';
import { BOLD, type Hot, type Scene, fit, hex, mix } from '../scene';

export interface PaneEnv {
  game: GameState;
  settings: SettingsStore;
  send(command: string): void;
  /** The character is in the game. */
  playing(): boolean;
  /** MUME takes a command now: in the game, and it reads no answer of its own. */
  canCommand(): boolean;
  /** Draw the pane again at this time. */
  wake(pane: Pane, at: number): void;
  changed(pane: Pane): void;
}

const inks = (t: PaneTheme): { text: number; label: number; mid: number; track: number; bg: number } => ({
  text: hex(t.ramp.vtext),
  label: hex(t.ramp.label),
  mid: hex(t.ramp.mid),
  track: hex(t.ramp.track),
  bg: hex(t.bg),
});
export const tipText = (title: string | null, tip: string | null): string => [title, tip].filter((x, i, a) => x && a.indexOf(x) === i).join('\n');
/** An icon in two cells. */
const icon = (s: Scene, x: number, y: number, v: { icon: keyof typeof ICONS; color: string }): void => s.icon(x, y + 0.08, 0.84, ICONS[v.icon], hex(v.color));

// ------------------------------------------------------------------- timers

export class TimersView implements Pane {
  readonly id = 'timers';
  /** The list of herblores to start is open. */
  private menu = false;
  private top = 0;
  private hidden = 0;
  constructor(private readonly env: PaneEnv) {}
  title = (): string => PANE_LABELS.timers;

  onWheel(_dx: number, dy: number): boolean {
    const to = Math.max(0, Math.min(this.top + this.hidden, this.top + dy));
    if (to === this.top) return false;
    this.top = to;
    return true;
  }

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const now = Date.now();
    const st = settings.get().timers;
    const view = game.timers.view(now);
    const groups = timersModel({ view, settings: st, now, light: t.light, width: cols, charW: 1 });
    const ink = inks(t);
    if (this.menu) {
      this.hidden = Math.max(0, view.herbs.length - (rows - 1) - this.top);
      return herbList(s, cols, rows, t, view.herbs, this.top, (key) => {
        if (key) game.timers.addHerb(key);
        this.open(false);
      });
    }
    let y = -this.top;
    const shown = (): boolean => y >= 0 && y < rows;
    for (const g of groups) {
      const color = hex(g.color);
      if (st.headers || g.pinnedHeader) {
        if (g.items.length === 0 && !this.env.playing()) continue;
        if (shown()) {
          icon(s, 0, y, g);
          s.text(2.5, y, g.label, ink.label);
          if (g.addHerb) {
            s.text(cols - 2, y, '+', ink.label, BOLD);
            s.hot({ x: cols - 3, y, w: 3, h: 1, tip: 'Start a herblore', go: () => this.open(true) });
          }
        }
        y++;
      }
      y = this.items(s, g, y, cols, rows, color, t);
    }
    const height = y + this.top;
    this.hidden = Math.max(0, height - rows - this.top);
    if (this.hidden > 0) s.right(cols, rows - 1, ` ↓ ${this.hidden} more`, 0xd4a04e);
    if (timersTimed(groups)) this.env.wake(this, now + 1000 - (now % 1000));
  }

  private items(s: Scene, g: TimerGroupView, y0: number, cols: number, rows: number, color: number, t: PaneTheme): number {
    const ink = inks(t);
    const gap = 1;
    const w = Math.floor((cols - gap * (g.cols - 1)) / g.cols);
    const signal = signalColors(t.light);
    let x = 0;
    let y = y0;
    const next = (): void => {
      x = 0;
      y++;
    };
    for (const it of g.items) {
      const lead = it.chipIcon ? 2.5 : 0.5;
      const need = Math.ceil(lead + it.name.length + (it.time ? it.time.length + 1 : 0) + 0.5);
      const width = g.layout === 'grid' ? w : Math.min(cols, need);
      if (x > 0 && x + width > cols) next();
      if (y >= 0 && y < rows) {
        const end = it.ending ? hex(signal.ending) : null;
        s.rect(x, y + 0.06, width, 0.88, ink.track);
        s.rect(x, y + 0.06, width * it.pct, 0.88, mix(ink.bg, color, t.light ? 0.4 : 0.55));
        if (it.chipIcon) icon(s, x + 0.25, y, { icon: it.icon, color: `#${color.toString(16).padStart(6, '0')}` });
        s.text(x + lead, y, fit(it.name, Math.floor(width - lead - (it.time ? it.time.length + 1 : 0))), it.kind === 'untimed' ? ink.label : ink.text);
        if (it.time) s.right(x + width - 0.5, y, it.time, end ?? ink.text, end ? BOLD : 0);
        const hot: Hot = { x, y, w: width, h: 1, tip: `${it.full}\n${it.tip}${it.remove ? `\nClick: ${it.remove === 'herb' ? 'stop it' : 'forget it'}` : ''}`, glow: 'lighten' };
        if (it.remove === 'charm') hot.go = () => this.env.game.timers.dropCharm(it.id);
        if (it.remove === 'herb' && it.herbKey) hot.go = () => this.env.game.timers.removeHerb(it.herbKey!);
        s.hot(hot);
      }
      x += width + gap;
      if (x >= cols) next();
    }
    return x > 0 ? y + 1 : y;
  }

  private open(on: boolean): void {
    this.menu = on;
    this.top = 0;
    this.env.changed(this);
  }
}

/** The herblores to start; `done` with the one picked, or none. */
export function herbList(s: Scene, cols: number, rows: number, t: PaneTheme, list: ReturnType<GameState['timers']['view']>['herbs'], top: number, done: (key: string | null) => void): void {
  const ink = inks(t);
  s.text(0, 0, 'Start a herblore', ink.label);
  s.text(cols - 2, 0, '×', ink.label, BOLD);
  s.hot({ x: cols - 3, y: 0, w: 3, h: 1, tip: 'Close', go: () => done(null) });
  list.slice(top, top + rows - 1).forEach((h, i) => {
    s.text(1, i + 1, fit(h.name, cols - 1), h.active ? ink.mid : ink.text);
    s.hot({ x: 0, y: i + 1, w: cols, h: 1, go: () => done(h.key) });
  });
}
