// The built-in panes, drawn from the web client's own models with simpler
// means: text, bars and icons, no portraits, tokens or rings.

import type { GameState } from '../../../src/gmcp/state';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { SettingsStore } from '../../../src/settings/store';
import { type ClickId, type ClickView, CARD_TABS, type CardEnv, type CardTab, Pending, SENSES, clickCommand, iconsView, loreView, quietText, ringView, shieldsView, statsView, statusView, vitalView, VITAL_LABEL, wimpyAt } from '../../../src/panes/character-model';
import { type BarView, type IconView, type MemberEnv, fightView, groupVitals, memberView, tankIcon } from '../../../src/panes/group-model';
import { ICONS } from '../../../src/panes/icons';
import { groupColors, resolveColor, signalColors } from '../../../src/panes/palette';
import { type TimerGroupView, timersModel, timersTimed } from '../../../src/panes/timers-model';
import type { Pane } from '../cockpit';
import { BOLD, type Hot, type Scene, fit, hex, mix } from '../scene';

export interface PaneEnv {
  game: GameState;
  settings: SettingsStore;
  send(command: string): void;
  /** The character is in the game. */
  playing(): boolean;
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
const tipText = (title: string | null, tip: string | null): string => [title, tip].filter((x, i, a) => x && a.indexOf(x) === i).join('\n');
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
  title = (): string => 'Timers';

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
    if (this.menu) return this.herbs(s, cols, rows, t, view.herbs);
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

  private herbs(s: Scene, cols: number, rows: number, t: PaneTheme, list: ReturnType<GameState['timers']['view']>['herbs']): void {
    const ink = inks(t);
    s.text(0, 0, 'Start a herblore', ink.label);
    s.text(cols - 2, 0, '×', ink.label, BOLD);
    s.hot({ x: cols - 3, y: 0, w: 3, h: 1, tip: 'Close', go: () => this.open(false) });
    list.slice(this.top, this.top + rows - 1).forEach((h, i) => {
      s.text(1, i + 1, fit(h.name, cols - 1), h.active ? ink.mid : ink.text);
      s.hot({
        x: 0,
        y: i + 1,
        w: cols,
        h: 1,
        go: () => {
          this.env.game.timers.addHerb(h.key);
          this.open(false);
        },
      });
    });
    this.hidden = Math.max(0, list.length - (rows - 1) - this.top);
  }
}

// -------------------------------------------------------------------- group

export class GroupView implements Pane {
  readonly id = 'group';
  constructor(private readonly env: PaneEnv) {}
  title = (): string => 'Group';

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const { light } = t;
    const ink = inks(t);
    const colors = groupColors(light);
    const now = Date.now();
    const members = game.group.displayed({ showPlayers: st.group.showPlayers, npcMode: st.group.npcMode });
    const fight = game.group.fight();
    const sanct = members.some((m) => m.flags.sanctuary) ? game.timers.cellsIn('sanct', now) : [];
    const env: MemberEnv = {
      light,
      colors,
      vitals: groupVitals(st, light),
      sanct: resolveColor(st.timers.groups.sanct.color, 'sanct', light),
      away: st.group.away,
      isAway: (m) => game.group.isAway(m),
      tankId: fight.tankId,
      sanctCell: (id) => sanct.find((c) => c.id === `sanct:${id}`),
      now,
    };
    const bar = (x: number, y: number, w: number, b: BarView, h: number): void => {
      s.bar(x, y, w, h, b.pct / 100, hex(b.color || '#808080'), ink.track);
      s.hot({ x, y, w, h: 1, tip: tipText(b.title, b.tip) });
    };
    let y = 0;
    const f = st.group.fight ? fightView(fight, fight.tankId === null ? null : (game.group.get(fight.tankId) ?? null), game.char.name, env) : null;
    if (f && rows >= 3) {
      const half = f.tank ? Math.floor((cols - 3) / 2) : cols;
      if (f.tank) {
        icon(s, 0, 0, tankIcon(colors.gold, true));
        s.text(2.5, 0, fit(f.tank.name, half - 3), ink.text);
        if (f.tank.bar) bar(0, 1, half, f.tank.bar, 0.4);
        s.text(half + 1, 0, '⚔', hex(colors.fight));
      }
      const x = f.tank ? half + 3 : 0;
      s.text(x, 0, fit(f.foe.name, half), hex(colors.enemy), BOLD);
      if (f.foe.word && f.foe.name.length + f.foe.word.length + 1 < half) s.right(x + half, 0, f.foe.word, ink.label);
      bar(x, 1, half, f.foe.bar, 0.4);
      y = 2.5;
    }
    const per = members.length * 2 <= rows - y ? 2 : 1;
    const room = Math.floor((rows - y) / per);
    const cut = members.length > room;
    let ticking = false;
    for (const m of members.slice(0, cut ? room - 1 : room)) {
      const v = memberView(m, env);
      const name = v.dim ? ink.label : ink.text;
      icon(s, 0, y, v.marker);
      let end = per === 1 ? Math.max(12, Math.floor(cols * 0.5)) : cols;
      const barsAt = end + 1;
      const icons: IconView[] = [...(v.tank ? [tankIcon(colors.gold, f !== null)] : []), ...v.statuses, ...(v.position ? [v.position] : [])];
      for (const i of icons.reverse()) {
        if (end - 2 < 8) break;
        if (i.time) {
          s.right(end, y, i.time, hex(i.color));
          end -= i.time.length;
          ticking = true;
        }
        end -= 2;
        icon(s, end, y, i);
        s.hot({ x: end, y, w: 2, h: 1, tip: tipText(i.title, i.tip) });
      }
      const label = fit(v.title, end - 3);
      s.text(2.5, y, label, name, v.player ? BOLD : 0);
      s.hot({ x: 0, y, w: label.length + 2.5, h: 1, tip: tipText(v.title, v.nameTip) });
      if (v.room && end - label.length > 9) s.text(label.length + 4, y, fit(v.room, end - label.length - 5), ink.mid);
      const from = per === 1 ? barsAt : 2.5;
      const w = (cols - from - (v.bars.length - 1)) / v.bars.length;
      v.bars.forEach((b, i) => {
        const x = from + i * (w + 1);
        const n = per === 2 && b.num.length + 5 < w ? b.num : '';
        bar(x, y + per - 1, w - (n ? n.length + 1 : 0), b, 0.4);
        if (n) s.right(x + w, y + 1, n, ink.label);
      });
      y += per;
    }
    if (cut) s.text(0, y, `↓ ${members.length - room + 1} more members`, 0xd4a04e);
    if (ticking) this.env.wake(this, now + 1000 - (now % 1000));
  }
}

// ---------------------------------------------------------------- character

export class CharacterView implements Pane {
  readonly id = 'character';
  private tab: CardTab = 'status';
  private readonly pending = new Pending();
  constructor(private readonly env: PaneEnv) {}
  title = (): string => this.env.game.char.name ?? 'Character';

  /** GMCP said something about the character. */
  settle(): void {
    this.pending.settle(this.env.game.char.view());
  }

  private click(id: ClickId, fighting: boolean): void {
    const now = Date.now();
    this.pending.expire(now);
    const v = this.env.game.char.view();
    const command = clickCommand(id, v, fighting);
    if (!command || this.pending.has(id) || !this.env.playing()) return;
    this.pending.start(id, v, now);
    this.env.send(command);
    this.env.changed(this);
  }

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const v = game.char.view();
    const ink = inks(t);
    const now = Date.now();
    this.pending.expire(now);
    const fighting = game.group.fight().opponent !== null;
    const e: CardEnv = { clicks: this.env.playing(), fighting, pending: this.pending };
    const hot = (x: number, y: number, w: number, c: ClickView): void => s.hot({ x, y, w, h: 1, tip: tipText(c.tipTitle, c.tip), ...(c.command && !c.pending ? { go: () => this.click(c.id, fighting) } : {}) });

    // Level, experience and travel points; the switches at the right.
    const r = ringView(v);
    s.text(0, 0, `Lv ${r.level}`, ink.text, BOLD);
    const icons = iconsView(v, e);
    const iconsAt = cols - icons.length * 2.5 + 0.5;
    icons.forEach((c, i) => {
      const x = iconsAt + i * 2.5;
      s.icon(x, 0.08, 0.84, ICONS[c.icon], c.pending ? 0xd4a04e : c.on ? ink.text : mix(ink.bg, ink.label, 0.5));
      hot(x, 0, 2, c);
    });
    const barAt = r.level.length + 4;
    const barW = iconsAt - barAt - 1.5;
    if (barW > 3) {
      s.rect(barAt, 0.22, barW, 0.24, ink.track);
      s.rect(barAt, 0.22, barW * r.base, 0.24, 0x8a7440);
      s.rect(barAt + barW * r.base, 0.22, barW * Math.min(r.gain, 1 - r.base), 0.24, 0xe0b85a);
      s.bar(barAt, 0.12, barW, 0.2, r.tp, 0x5d86b8, ink.track);
      s.hot({ x: 0, y: 0, w: barAt + barW, h: 1, tip: tipText(r.title, r.tip) });
    }
    // Vitals.
    const vit = groupVitals(st, t.light);
    let y = 1;
    for (const k of ['hp', 'mana', 'mp'] as const) {
      if ((k === 'mana' && !v.mana) || y >= rows) continue;
      const b = vitalView(k, v.vitals[k], vit[k], t.light, 'full');
      const num = b.value ? b.value + b.max : (v.vitals[k].word ?? '');
      const x = 6;
      const w = cols - x - 12;
      s.text(0, y, VITAL_LABEL[k], ink.label);
      s.bar(x, y, w, 0.5, b.fill / 100, hex(b.color), ink.track);
      if (b.span) s.rect(x + (w * b.span.lo) / 100, y + 0.25, (w * (b.span.hi - b.span.lo)) / 100, 0.5, mix(ink.track, hex(b.color), 0.5));
      const at = k === 'hp' ? wimpyAt(v.wimpy, v.maxhp) : null;
      if (at !== null) {
        s.rect(x + (w * at) / 100, y + 0.12, 0.2, 0.76, ink.text);
        s.hot({ x, y, w, h: 1, tip: `Wimpy ${v.wimpy}` });
      }
      s.right(cols, y, num, ink.text);
      y++;
    }
    if (rows <= y) return;
    // Tabs.
    let x = 0;
    for (const tab of CARD_TABS) {
      const on = tab.id === this.tab;
      s.text(x, y, tab.label, on ? ink.text : ink.label, on ? BOLD : 0);
      if (on) s.rect(x, y + 0.94, tab.label.length, 0.06, 0xd4a04e);
      s.hot({
        x: x - 0.5,
        y,
        w: tab.label.length + 1,
        h: 1,
        go: () => {
          this.tab = tab.id;
          this.env.changed(this);
        },
      });
      x += tab.label.length + 2;
    }
    y++;
    const info = game.info.answer;
    if (this.tab === 'status') {
      const half = Math.floor(cols / 2);
      const signal = signalColors(t.light);
      statusView(v, e, Math.max(4, half - 13)).forEach((f, i) => {
        const fx = (i % 2) * half;
        const fy = y + Math.floor(i / 2);
        if (fy >= rows) return;
        const c = f.signal === 'critical' ? hex(signal.vitalCritical) : f.signal === 'low' ? hex(signal.vitalLow) : ink.text;
        s.text(fx, fy, f.label, ink.label);
        s.text(fx + 10, fy, f.value, f.click?.pending ? 0xd4a04e : c);
        if (f.click) hot(fx, fy, 10 + f.value.length, f.click);
        else if (f.tip) s.hot({ x: fx, y: fy, w: 10 + f.value.length, h: 1, tip: f.tip });
      });
      y += 2;
      if (y >= rows) return;
      const w = Math.floor(cols / 4);
      shieldsView(info).forEach((q, i) => {
        s.text(i * w, y, q.key.toUpperCase(), ink.label);
        s.text(i * w + 4, y, q.value, ink.text, BOLD);
        s.hot({ x: i * w, y, w: 4 + q.value.length, h: 1, tip: q.tip });
      });
      return;
    }
    if (!info) return void s.text(0, y, fit(quietText({ replay: false, fetch: st.character.fetchInfo }), cols), ink.label);
    const pairs: [string, string, string?][] = [];
    if (this.tab === 'stats') {
      const a = statsView(info, v.race, v.subrace);
      for (const q of a.abilities) pairs.push([q.key.slice(0, 3).toUpperCase(), q.delta ? `${q.value} ${q.delta}` : q.value, q.tip ?? undefined]);
      SENSES.forEach((q, i) => pairs.push([q.label, a.senses[i]!]));
      pairs.push(['Age', [a.age.years, a.age.name, a.age.next].filter(Boolean).join(' · ')]);
    } else {
      const l = loreView(info, v.raceLine ?? v.race);
      pairs.push(['Race', l.race], ['Alignment', l.alignment], ['Citizen', l.citizen], ['War fame', `${l.warFame} ${l.warPoints}`.trim()]);
      if (l.purse) pairs.push(['Purse', `${l.purse[0]} g ${l.purse[1]} s ${l.purse[2]} c`]);
      pairs.push(['Size', `${l.height} · ${l.weight}`], ['Birthday', l.birthday]);
    }
    // As many columns as hold the longest of them; a long one takes a row of its own.
    const n = this.tab === 'stats' ? Math.max(2, Math.floor(cols / 16)) : 1;
    const w = Math.floor(cols / n);
    let c = 0;
    for (const [label, value, tip] of pairs) {
      const wide = label.length + value.length + 2 > w;
      if (wide && c > 0) (c = 0), y++;
      if (y >= rows) return;
      const lx = c * w;
      const at = Math.max(label.length + 1, n === 1 ? 10 : wide ? 0 : 9);
      s.text(lx, y, label, ink.label);
      s.text(lx + at, y, fit(value, cols - lx - at), ink.text);
      if (tip) s.hot({ x: lx, y, w: at + value.length, h: 1, tip });
      if (wide || ++c === n) (c = 0), y++;
    }
  }
}
