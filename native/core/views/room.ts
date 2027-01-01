// The Room pane, the app's own (notes/lab/room.md): the room's name and
// ways out, and who is in it (room-chars.ts), foes first. Cards with a
// picture where they all have room; in a crowd one line each, your foes
// last to give theirs up. A press puts the name in the input line; nothing
// is ever sent from here.

import { type BarView, type IconView, barView, groupVitals, positionView } from '../../../src/panes/group-model';
import { groupColors } from '../../../src/panes/palette';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { Member, Vital } from '../../../src/gmcp/group';
import type { Bus } from '../../../src/core/bus';
import type { ScriptPaneId } from '../../../src/layout/types';
import { paneLook } from '../../../src/settings/types';
import { paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import type { Pane } from '../cockpit';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { type Looks, faceSig } from '../looks';
import { RoomChars, RoomInfo, type RoomRow, type RoomView as View, keyword, roomView } from '../room-chars';
import { engrave } from '../ui/frame';
import type { GroupInk } from '../ui/group';
import { paneInk, thin } from '../ui/pane';
import * as ui from '../ui/room';
import type { Rect, Svg } from '../ui/svg';
import { type PaneEnv, tipText } from './builtin';

/** A script's pane to the shared settings: the web client keeps its place and shows nothing. */
export const ROOM_PANE: ScriptPaneId = 'desktop/room';
const ADVANCE = 0.60205;
const TITLES = { foes: 'Foes', group: 'Your group', others: 'Others' } as const;
/** What a flag is to the player; others are said by their own word in the tooltip. */
const FLAG: Readonly<Record<string, [IconView['icon'], string]>> = {
  hidden: ['alertness', 'Hidden'], linkless: ['close', 'Linkless'], shrouded: ['blind', 'Shrouded'], sanctuary: ['sanct', 'Sanctuary'], glowing: ['spell', 'Glowing'],
};

export interface RoomEnv extends PaneEnv {
  bus: Bus;
  /** Puts a word in the input line, where the caret is. */
  fill(text: string): void;
}

export class RoomPane implements Pane {
  readonly id = ROOM_PANE;
  private readonly parts = new Parts();
  private readonly chars: RoomChars;
  private readonly info: RoomInfo;
  /** Px from the list's top. */
  private down = 0;
  private most = 0;
  private ch = 18;

  constructor(private readonly env: RoomEnv, private readonly looks: Looks) {
    this.chars = new RoomChars(env.bus);
    this.chars.subscribe(() => env.changed(this));
    this.info = new RoomInfo(env.bus, () => {
      this.down = 0;
      env.changed(this);
    });
  }
  title = (): string => 'Room';

  onWheel(_dx: number, dy: number): boolean {
    const to = Math.max(0, Math.min(this.most, this.down + dy * this.ch));
    if (to === this.down) return false;
    this.down = to;
    return true;
  }

  private view(): View {
    const { game } = this.env;
    return roomView(this.chars.list(), { self: game.char.name, members: game.group.displayed({ showPlayers: true, npcMode: 'all' }), fight: game.group.fight() });
  }

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const { light } = t;
    const colors = groupColors(light);
    const look = paneLook(st, this.id, s.place === 'dock');
    const c = paneInk(st, t, look);
    const border = paneBorder(look.color, st.appearance.bg);
    const { w: cw, h: ch, dpr } = s.cell;
    this.ch = ch;
    const k: GroupInk = { c, border, engrave: engrave(border), back: c.clear ? thin(paneEffectiveBg(look.color, st.appearance.bg), 0.62) : 'rgba(0,0,0,0)', mid: t.ramp.mid!, gold: colors.gold, foe: colors.foe, dpr, w: cols * cw, cw, ch, px: cw / ADVANCE };
    const drawn = `${k.w}|${cw}|${ch}|${dpr}|${c.lamp}${c.ink}${c.label}${c.track}${light}|${k.back}|${border}`;
    const H = rows * ch;
    const put = (key: string, y: number, state: string, make: () => Svg, cut?: Rect, x = 0): void => void s.sheets.push({ ...this.parts.get(key, `${state}|${drawn}`, make), at: { x, y }, ...(cut ? { cut } : {}) });

    const head = this.info.get(game.char.vitals.get('light'));
    // Without a room there is nobody in it.
    const v = head ? this.view() : { sections: [], count: 0 };
    let top = 0;
    if (head && rows > 3) {
      put('head', 0, JSON.stringify(head), () => ui.head(k, head).svg);
      const doors = head.exits.filter((e) => e.door).map((e) => `${e.dir}: ${e.closed ? 'closed door' : 'open door'}`);
      s.spot(0, 0, k.w, ui.headHeight(k) - 4, 'head', tipText(head.name, [head.terrain && `${head.terrain[0]!.toUpperCase()}${head.terrain.slice(1)}${head.dark ? ', dark' : ''}.`, ...doors.map((d) => `${d}.`)].filter(Boolean).join(' ')));
      top = ui.headHeight(k);
    }
    if (!v.sections.length) {
      put('none', top, head ? 'nobody' : 'nowhere', () => ui.word(k, head ? 'Nobody else is here.' : 'The room shows here when you play.'));
      this.most = 0;
      return this.parts.sweep();
    }

    // As much as there is room for: cards, then only the foes', then a line each.
    const all = v.sections.flatMap((q) => q.rows);
    const [one, two] = [ui.rowHeight(k, 1), ui.rowHeight(k, 2)];
    const gaps = (v.sections.length - 1) * 0.25 * ch;
    const titles = v.sections.length * ui.headingHeight(k);
    // (Colour alone tells the kinds apart where there is no room for more.)
    const headings = (v.sections.length > 1 || v.sections[0]!.kind !== 'others') && titles + gaps + all.length * one <= H - top;
    const fixed = gaps + (headings ? titles : 0);
    const tall = (big: (r: RoomRow) => boolean): number => fixed + all.reduce((a, r) => a + (big(r) ? two : one), 0);
    const steps: ((r: RoomRow) => boolean)[] = [() => true, (r) => r.kind === 'foe' || r.kind === 'group', (r) => r.kind === 'foe', (r) => r.opponent, () => false];
    const big = steps.find((f) => tall(f) <= H - top) ?? steps.at(-1)!;
    const height = tall(big);
    // What does not fit is counted in a row of its own under the list.
    const foot = height > H - top ? Math.min(1.3 * ch, (H - top) / 3) : 0;
    this.most = foot ? Math.ceil(height - (H - top - foot)) : 0;
    this.down = Math.min(this.down, this.most);
    const box: Rect = { x: 0, y: top, w: k.w, h: H - top - foot };
    const end = box.y + box.h;
    const clip = this.most > 0 ? box : undefined;

    const vitals = groupVitals(st, light);
    const fight = game.group.fight();
    let below = 0;
    let y = top - this.down;
    for (const sec of v.sections) {
      if (headings) {
        const color = sec.kind === 'foes' ? colors.foe : sec.kind === 'group' ? (light ? c.ink : c.lamp) : c.label;
        put(`h:${sec.kind}`, y, `${sec.count}|${color}`, () => ui.heading(k, TITLES[sec.kind], sec.count, color), clip);
        y += ui.headingHeight(k);
      }
      for (const r of sec.rows) {
        const lines = big(r) ? 2 : 1;
        const h = lines === 2 ? two : one;
        if (y + h > end + ch * 0.4) below += r.count;
        if (y + h > top && y < end) {
          const hp = this.hp(r, vitals.hp, colors.foe, light, fight.opponentWord);
          this.row(s, k, r, y, lines, hp, colors, put, clip, box);
        }
        y += h;
      }
      y += 0.25 * ch;
    }
    if (below > 0) {
      const over = s.over === 'more';
      const svg = ui.more(k, below, over);
      const at = { x: Math.round((k.w - svg.area.w + 5) / 2), y: Math.round(H - 1.18 * ch) };
      put('more', at.y, `${below}|${over}`, () => svg, undefined, at.x);
      s.spot(at.x, at.y, svg.area.w - 5, 1.1 * ch, 'more', '', () => (this.onWheel(0, rows / 2), this.env.changed(this)));
    }
    this.parts.sweep();
  }

  private hp(r: RoomRow, own: string, foe: string, light: boolean, word: string | null): BarView | null {
    const { char } = this.env.game;
    if (r.opponent) return word === null ? null : { ...barView('hp', { value: null, max: null, word }, foe, light), color: foe };
    if (r.member) return r.member.hp.value !== null || r.member.hp.word ? barView('hp', r.member.hp, own, light) : null;
    if (!r.you) return null;
    const n = (key: string): number | null => {
      const x = char.vitals.get(key);
      return typeof x === 'number' ? x : null;
    };
    const v: Vital = { value: n('hp'), max: n('maxhp'), word: null };
    return v.value !== null && v.max !== null ? barView('hp', v, own, light) : null;
  }

  private row(s: Scene, k: GroupInk, r: RoomRow, y: number, lines: 1 | 2, hp: BarView | null, colors: ReturnType<typeof groupColors>, put: (key: string, y: number, state: string, make: () => Svg, cut?: Rect) => void, clip: Rect | undefined, box: Rect): void {
    const pos = r.position === 'standing' && !r.riding ? null : positionView(r.position, r.riding, colors);
    const flags = r.flags.filter((f) => f in FLAG).map((f): IconView => ({ icon: FLAG[f]![0], color: colors.posN, title: FLAG[f]![1], tip: '' }));
    const icons = [...flags, ...(pos ? [pos] : [])];
    const p = ui.plan(k, r, icons, hp, lines);
    const who = this.looks.member(r.member ?? ({ id: r.id, type: !r.player ? 'npc' : r.type === 'player' ? (r.kind === 'ally' ? 'ally' : 'neutral') : (r.type ?? 'neutral'), name: r.name, label: null } as Member));
    const color = r.member && r.kind !== 'foe' ? who.ring : r.kind === 'foe' ? colors.foe : r.kind === 'ally' ? colors.ally : r.kind === 'neutral' ? colors.neutral : r.type === 'enemy' ? colors.enemy : r.you ? k.c.lamp : colors.npc;
    const name = `r:${r.key}`;
    const hot = s.over === name;
    put(r.key, y, JSON.stringify([lines, r.name, r.kind, r.you, r.count, r.flags, r.says, r.opponent, icons.map((i) => i.icon), hot, color, p.bar?.w]), () => ui.row(k, p, r, color, hot), clip);
    if (lines === 2) {
      const face = this.looks.face(who.look, who.alt, 't');
      const ring = color;
      put(`${r.key}:t`, y, `${faceSig(face)}|${ring}|${r.count > 1}|${r.kind}|${r.flags.includes('linkless')}`, () => ui.token(k, p, r, ring, face), clip);
    }
    if (hp && p.bar) put(`${r.key}:hp`, y, `${lines}|${hp.pct}|${hp.color}|${p.bar.x}|${p.bar.w}`, () => ui.condition(k, p, hp), clip);
    const from = Math.max(y, box.y);
    const to = Math.min(y + p.h, box.y + box.h);
    if (to - from < 4) return;
    const word = keyword(r.name, r.player);
    const about = [r.desc, ...r.says.map((q) => q.text), ...r.flags, hp?.title ?? ''].filter(Boolean).map((q) => `${q[0]!.toUpperCase()}${q.slice(1).replace(/\.$/, '')}.`).join(' ');
    s.spot(0, from, k.w, to - from, name, tipText(r.name, `${about}${about ? ' ' : ''}Click: ${word} in the input line.`), r.you ? null : () => this.env.fill(word));
  }
}
