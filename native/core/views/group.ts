// The Group pane: the web's cards (src/panes/group.ts) as sheets. A row is
// drawn again only when what it shows has changed, and its bars and its HP
// arc apart from the rest: in a fight they are what moves.

import { type BarView, type MemberEnv, arcShown, fightView, groupRows, groupVitals, memberSig, memberView, tokenSig } from '../../../src/panes/group-model';
import { groupColors, resolveColor } from '../../../src/panes/palette';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { paneLook } from '../../../src/settings/types';
import { paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import type { Pane } from '../cockpit';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { type Looks, faceSig } from '../looks';
import { engrave } from '../ui/frame';
import { type GroupInk, type SightView, arc, bars, fight, fightPlan, fightSide, over, plan, row, ticks, timed, token } from '../ui/group';
import { paneInk, thin } from '../ui/pane';
import type { Rect, Svg } from '../ui/svg';
import { type PaneEnv, tipText } from './builtin';

/** Hack's advance, em. */
const ADVANCE = 0.60205;
const barSig = (b: BarView | null | undefined): string => (b ? `${b.pct}${b.color}${b.num}` : '-');

/** On the row of the one whom the map follows. */
const FOLLOWED = (color: string): SightView => ({ icon: 'pin', sight: true, color, title: 'On the map', tip: 'The map follows them. Press the name to go back to yourself.' });

export class GroupView implements Pane {
  readonly id = 'group';
  private readonly parts = new Parts();
  constructor(
    private readonly env: PaneEnv,
    private readonly looks: Looks,
    /** Null: a played run's, where none is chosen. */
    private readonly openLook: ((who: { name: string; self: boolean }) => void) | null,
    /** Whom the map follows; null: a played run's, where names are not pressed. */
    private readonly map: { follows(): number | null; follow(id: number): void } | null = null,
  ) {}
  title = (): string => 'Group';

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const { light } = t;
    const colors = groupColors(light);
    const now = this.env.now();
    const look = paneLook(st, this.id, s.place === 'dock');
    const c = paneInk(st, t, look);
    const border = paneBorder(look.color, st.appearance.bg);
    const { w: cw, h: ch, dpr } = s.cell;
    const k: GroupInk = { c, border, engrave: engrave(border), back: c.clear ? thin(paneEffectiveBg(look.color, st.appearance.bg), 0.62) : 'rgba(0,0,0,0)', mid: t.ramp.mid!, gold: colors.gold, foe: colors.foe, dpr, w: cols * cw, cw, ch, px: cw / ADVANCE };

    const members = game.group.displayed({ showPlayers: st.group.showPlayers, npcMode: st.group.npcMode });
    const f = game.group.fight();
    const sanct = members.some((m) => m.flags.sanctuary) ? game.timers.cellsIn('sanct', now) : [];
    const env: MemberEnv = {
      light,
      colors,
      vitals: groupVitals(st, light),
      sanct: resolveColor(st.timers.groups.sanct.color, 'sanct', light),
      away: st.group.away,
      isAway: (m) => game.group.isAway(m),
      tankId: f.tankId,
      sanctCell: (id) => sanct.find((q) => q.id === `sanct:${id}`),
      now,
    };
    const fv = st.group.fight ? fightView(f, f.tankId === null ? null : (game.group.get(f.tankId) ?? null), game.char.name, env) : null;
    const l = groupRows(members.length, fv !== null, rows * ch, ch);

    // What every part follows from; its place is not of it.
    const drawn = `${k.w}|${cw}|${ch}|${dpr}|${c.lamp}${c.ink}${c.label}${c.track}${light}|${k.back}|${border}`;
    const put = (key: string, y: number, state: string, make: () => Svg): void => void s.sheets.push({ ...this.parts.get(key, `${state}|${drawn}`, make), at: { x: 0, y } });
    const hovered = (key: string): string | null => (s.over?.startsWith(`${key}:`) ? s.over.slice(key.length + 1) : null);
    const spot = (y: number, b: Rect, name: string, tip: string): void => s.spot(b.x, b.y + y, b.w, b.h, name, tip);
    const barTip = (b: BarView): string => tipText(b.title, b.tip);

    let y = 0;
    if (fv && l.fight) {
      const p = fightPlan(k, fv, l.fight);
      const { tank, foe } = fv;
      const on = hovered('fight');
      put('fight', 0, `${l.fight}|${tank?.name}|${tank?.bar === null}|${foe.name}|${on === 'tank' || on === 'foe' ? on : ''}`, () => fight(k, p, fv, on));
      if (p.tankBar) put('fight:a', 0, `${l.fight}|${barSig(tank?.bar)}|${tank?.numbers}`, () => fightSide(k, p.tankBar!, tank?.bar ?? null, p.tankSub, tank?.numbers ?? '', false));
      put('fight:b', 0, `${l.fight}|${tank === null}|${barSig(foe.bar)}|${foe.word}|${p.foeBar.b.x}`, () => fightSide(k, p.foeBar, foe.bar, p.foeSub, foe.word ?? '', true));
      const wide = (b: Rect): Rect => ({ x: b.x, y: b.y - (ch - b.h) / 2, w: b.w, h: ch });
      if (p.shield && tank) spot(0, p.shield, 'fight:tank', p.card ? tipText('Tanking', 'Takes the hits: your fight buffer.') : tipText(`${tank.name} tanks`, tank.bar?.title ?? 'Your fight buffer.'));
      if (p.tank && tank) spot(0, p.tank, 'fight:', tipText(tank.name, 'Tanking (Char.Vitals buffer).'));
      if (p.tankBar && tank?.bar) spot(0, wide(p.tankBar.b), 'fight:', barTip(tank.bar));
      spot(0, wide(p.foeBar.b), 'fight:', barTip(foe.bar));
      if (p.foe) spot(0, p.foe, 'fight:', tipText(foe.name, !p.card ? (foe.word ?? 'Your opponent.') : tank ? 'Your opponent: not a group member (Char.Vitals).' : 'Your opponent. You take the hits yourself.'));
      if (p.foeSub && foe.word) spot(0, p.foeSub, 'fight:', barTip(foe.bar));
      spot(0, p.foeIcon, 'fight:foe', p.card || !tank ? tipText('Your opponent', 'Whom you fight.') : tipText(foe.name, foe.word ?? 'Your opponent.'));
      y = p.card ? 3.5 * ch : ch;
    }

    const form = `${l.lines}|${l.h}|${st.group.tokens ? l.token : '-'}|${l.bar}`;
    let ticking = false;
    for (const m of members.slice(0, l.shown)) {
      const v = memberView(m, env);
      const led = !!this.map && v.player && this.map.follows() === m.id;
      if (led) v.statuses.unshift(FOLLOWED(c.ink));
      const { key } = v;
      const p = plan(k, v, l, st.group.tokens);
      const at = hovered(key);
      const on = at === null || p.icons.some((q) => q.v.icon === at) ? at : '';
      const times = p.icons.map((q) => q.time?.w ?? 0).join();
      put(key, y, `${memberSig(v, form, colors.gold)}|${times}|${on}`, () => row(k, p, v, on));
      if (p.token) {
        const b = p.token;
        const q = this.looks.member(m);
        const dim = v.dim ? (p.one ? 0.25 : 0.5) : 1;
        const face = this.looks.face(q.look, q.alt, 't');
        put(`${key}:tk`, y, `${form}|${tokenSig(q)}|${v.marker.color}|${faceSig(face)}|${dim}`, () => token(k, b, q.ring, face, v.marker, dim));
        if (arcShown(v.hp)) put(`${key}:arc`, y, `${form}|${v.hp}|${v.arc}|${dim}`, () => arc(k, b, v.hp!, v.arc, dim));
      }
      put(`${key}:bars`, y, `${form}|${v.dim}|${v.bars.map(barSig).join()}`, () => bars(k, p, v));

      spot(y, { x: 0, y: 0, w: k.w, h: l.h }, `${key}:`, '');
      s.spot(p.lead.x, p.lead.y + y, p.lead.w, p.lead.h, `${key}:mk`, tipText(v.marker.title, p.token && this.openLook ? `${v.marker.tip} Click to choose a look.` : v.marker.tip), p.token && this.openLook ? () => this.openLook!({ name: m.name, self: false }) : null);
      // (Animals and hirelings are only known in the player's own room.)
      const go = this.map && v.player ? () => this.map!.follow(m.id) : null;
      s.spot(p.name.x, p.name.y + y, p.name.w, p.name.h, `${key}:name`, tipText(v.title, go ? `${v.nameTip} ${led ? 'The map follows: press to go back to yourself.' : 'Press to follow on the map.'}` : v.nameTip), go);
      if (p.where) spot(y, p.where, `${key}:room`, tipText('Not in your room', `At ${v.room}.`));
      p.bars.forEach((b, i) => {
        const hot = p.one ? { ...b.b, y: 0, h: l.h } : b.num ? { x: b.b.x, y: b.num.y - 2, w: b.num.x + b.num.w - b.b.x, h: b.num.h + 4 } : { ...b.b, y: ch, h: l.h - ch };
        spot(y, hot, `${key}:bar`, barTip(v.bars[i]!));
      });
      for (const q of p.icons) {
        const hot = on === q.v.icon;
        if (ticks(q.v)) {
          put(`${key}:time`, y, `${form}|${q.b.x}|${q.v.time}|${q.v.ring!.frac!.toFixed(3)}|${q.v.color}|${hot}`, () => timed(k, p, q, hot));
          ticking = true;
        }
        spot(y, q.b, `${key}:${q.v.icon}`, tipText(q.v.title, q.v.tip));
      }
      if (p.more) spot(y, p.more.b, `${key}:more`, tipText('Also', p.more.rest.map((q) => q.title).join(', ')));
      y += l.h;
    }
    if (l.more > 0) put('more', y, `${l.more}`, () => over(k, l.more));
    this.parts.sweep();
    if (ticking) this.env.wake(this, now + 1000 - (now % 1000));
  }
}
