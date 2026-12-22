// The Character pane: the web's card (src/panes/character.ts) as sheets. A
// part is drawn again only when what it shows has changed, so a bar that
// moves is one small picture.

import { VITAL_KINDS } from '../../../src/gmcp/bands';
import type { GameState } from '../../../src/gmcp/state';
import { type CardBox, cardLayout, type CardLayout, crossDepth } from '../../../src/panes/character-layout';
import { type CardEnv, CARD_TABS, type CardTab, type ClickId, type ClickView, Pending, clickCommand, hpTip, iconsView, loreView, quietText, ringView, shieldsView, statsView, statusView, vitalDigits, vitalView, wimpyAt } from '../../../src/panes/character-model';
import { STONE_TONES, type StoneRows, type StoneTone, type StoneView, charmStoneMinutes, purseFit, purseTip, spellStonesOn, spellsPaneShown, stoneRows, stoneTime, stoneTip, stoneView } from '../../../src/panes/character-stones';
import { groupVitals } from '../../../src/panes/group-model';
import { timerGroupColor } from '../../../src/panes/timers-model';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { type PortraitId, type Sex, loadDraw, sizeFor } from '../../../src/panes/portraits';
import { portraitOf } from '../../../src/panes/portrait';
import { paneLook } from '../../../src/settings/types';
import { paneEffectiveBg } from '../../../src/theme/color';
import type { Pane } from '../cockpit';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { type Card, barBoxes, cell, dataRoom, dataSheet, folder, frame, iconBoxes, icons, lore, purse, quiet, ring, ringBox, shields, stats, statusPlan, stoneBoxes, stones, tabBoxes, vital } from '../ui/card';
import { paneInk, thin } from '../ui/pane';
import { display, width } from '../ui/svg';
import { type PaneEnv, herbList, tipText } from './builtin';

/** Hack's advance, em. */
const ADVANCE = 0.60205;

export class CharacterView implements Pane {
  readonly id = 'character';
  private tab: CardTab = 'status';
  private readonly pending = new Pending();
  private readonly parts = new Parts();
  /** How far down Stats or Lore is, px, and how far it goes. */
  private from = 0;
  private most = 0;
  /** The list of herblores to start is open, and how far down it is, rows. */
  private menu = false;
  private menuTop = 0;
  private menuMost = 0;
  private readonly art = new Map<string, string | null>();
  constructor(private readonly env: PaneEnv) {}
  title = (): string => 'Character';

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

  private select(tab: CardTab): void {
    this.tab = tab;
    this.from = 0;
    this.env.changed(this);
  }

  onWheel(_dx: number, dy: number): boolean {
    if (this.menu) return (this.menuTop = Math.max(0, Math.min(this.menuMost, this.menuTop + dy))) >= 0;
    const to = Math.max(0, Math.min(this.most, this.from + dy * 18));
    if (to === this.from) return false;
    this.from = to;
    return true;
  }

  /** The engraved drawing as SVG, fetched once. */
  private portrait(id: PortraitId, sex: Sex, disc: number): string | null {
    const size = sizeFor(disc);
    const key = `${id}|${sex}|${size}`;
    const have = this.art.get(key);
    if (have !== undefined) return have;
    this.art.set(key, null);
    void loadDraw(id).then((draw) => {
      if (!draw) return;
      this.art.set(key, draw({ sex, size, uid: 'face' }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''));
      this.env.changed(this);
    });
    return null;
  }

  private laid: { key: string; l: CardLayout } | null = null;
  private layout(b: CardBox): CardLayout {
    const key = JSON.stringify(b);
    if (this.laid?.key !== key) this.laid = { key, l: cardLayout(b) };
    return this.laid.l;
  }

  private stones(game: GameState, now: number): StoneView {
    const s = this.env.settings.get();
    return stoneView({
      view: game.timers.view(now),
      flags: game.group.selfFlags,
      wounds: game.group.selfWounds,
      lightWounds: game.group.selfLightWounds,
      show: s.character.stones,
      spells: spellStonesOn(s.character.stones.spells, spellsPaneShown(s.panes, s.phone, false)),
      player: false,
    });
  }

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const v = game.char.view();
    const now = Date.now();
    if (this.menu) {
      const { herbs } = game.timers.view(now);
      this.menuMost = Math.max(0, herbs.length - (rows - 1));
      return herbList(s, cols, rows, t, herbs, Math.min(this.menuTop, this.menuMost), (key) => {
        this.menuTop = 0;
        if (key) game.timers.addHerb(key);
        this.menu = false;
        this.env.changed(this);
      });
    }
    this.pending.expire(now);
    const fighting = game.group.fight().opponent !== null;
    const own = this.stones(game, now);
    const name = v.name ?? '—';
    const look = paneLook(st, this.id, s.place === 'dock');
    const c = paneInk(st, t, look);
    const { w: cw, h: ch, dpr } = s.cell;
    const px = cw / ADVANCE;
    const l = this.layout({
      w: cols * cw,
      h: rows * ch,
      px,
      adv: ADVANCE,
      lock: st.character.height,
      nameEm: Math.ceil((width(display(100, 0.04), name) / 100 + 0.15) * 100) / 100,
      digits: vitalDigits(v.vitals),
      cross: crossDepth({ phone: false, framed: s.framed, docked: s.place !== 'float', rowH: ch }),
      stones: own.stones.length,
      add: own.canStartHerb,
      mana: v.mana,
    });
    // The glass over the dock (weather.css): the pane's colour at 55 %; on a clear pane the tint at 62 % (`--card-back`).
    const base = s.place === 'dock' && !t.light ? thin(t.bg, 0.55) : s.place === 'float' && !look.glass ? thin(paneEffectiveBg(look.color, st.appearance.bg), 0.62) : t.bg;
    const k: Card = { l, c, dpr, px, base };
    // What every part follows from.
    const drawn = `${this.laid!.key}|${c.lamp}${c.iron}${c.ink}${c.label}${c.track}${t.light}${c.clear}|${base}|${dpr}`;
    const put = (key: string, state: string, make: () => ReturnType<typeof frame>): void => void s.sheets.push(this.parts.get(key, `${state}|${drawn}`, make));
    const e: CardEnv = { clicks: this.env.playing(), fighting, pending: this.pending };
    const go = (x: ClickView): (() => void) | null => (x.command && !x.pending ? () => this.click(x.id, fighting) : null);
    const wait = this.pending.version;
    let wake = this.pending.nextAt();
    const soon = (at: number): void => void (wake = wake === null ? at : Math.min(wake, at));

    // The portrait, its ring and the icons.
    const sex: Sex = game.sex ?? 'male';
    if (l.left.form === 'portrait') {
      const id = portraitOf(v.race, v.subrace);
      const art = this.portrait(id, sex, l.left.disc - 2 * l.left.frame);
      put('face', `${name}|${id}|${sex}|${art !== null}`, () => frame(k, name, art ? { svg: art } : null));
      const r = ringView(v);
      put('ring', `${r.level}|${r.base}|${r.gain}|${r.tp}`, () => ring(k, r));
      const b = ringBox(l);
      s.spot(b.x, b.y, b.w, b.h, null, tipText(r.title, r.tip));
    }

    // The folder and its tabs. In a low pane only Status shows.
    const tab: CardTab = l.tabs.on ? this.tab : 'status';
    const info = game.info.answer;
    const place = l.area.stones;
    const hasRow = place.rows > 0 || l.area.line2;
    const foot = tab !== 'status' && info !== null && l.info.ageChars >= 2;
    const dense = `${info ? game.info.at : ''}|${v.race}|${v.subrace}|${v.raceLine}`;
    let withStones = hasRow && tab !== 'lore';
    let data = null;
    if (tab !== 'status' && info) {
      const make = (room: ReturnType<typeof dataRoom>) => (tab === 'stats' ? stats(k, statsView(info, v.race, v.subrace), room) : lore(k, loreView(info, v.raceLine), room));
      let room = dataRoom(l, foot, withStones);
      data = make(room);
      // Stats keeps the stones only where everything has room.
      if (withStones && data.h - room.h > 1) {
        withStones = false;
        room = dataRoom(l, foot, false);
        data = make(room);
      }
    }
    if (l.sheet.on && l.tabs.on) {
      const over = CARD_TABS.some((q) => q.id === s.over) ? s.over : null;
      put('folder', `${tab}|${withStones}|${over}`, () => folder(k, tab, withStones, over));
    }
    // (The tabs lie over what the data's window takes.)
    if (tab === 'status') {
      this.most = 0;
      const views = statusView(v, e, l.status.chars).filter((f) => l.mana || f.key !== 'casts');
      const plan = statusPlan(l, views.length, withStones);
      views.forEach((f, i) => {
        const b = plan.cells[i]!;
        const over = s.over === f.key;
        put(f.key, `${f.value}|${f.step}|${f.click?.pending}|${f.click?.command != null}|${over}|${wait}`, () => cell(k, b, f, i % l.status.cols === 0, over));
        s.spot(b.x, b.y, b.w, b.h, f.key, tipText(f.tipTitle, f.tip), f.click && go(f.click));
      });
      if (plan.shields.length) {
        const q = shieldsView(info);
        put('shields', q.map((x) => x.value).join(), () => shields(k, plan.shields, q));
        plan.shields.forEach((b, i) => s.spot(b.x, b.y, b.w, b.h, null, q[i]!.tip));
      }
    } else {
      const room = dataRoom(l, foot, withStones);
      if (data) {
        const { h, tips } = data;
        const d = data;
        this.most = Math.max(0, h - room.h);
        this.from = Math.min(this.from, this.most);
        const { from } = this;
        put('data', `${tab}|${dense}|${from}|${foot}|${withStones}`, () => dataSheet(k, room, d, from, foot, l.info.ageChars >= 7));
        for (const { at, tip } of tips) {
          const y = room.y + at.y - from;
          if (y >= room.y - 1 && y + at.h <= room.y + room.h + 1) s.spot(at.x, y, at.w, at.h, null, tip);
        }
      } else {
        this.most = 0;
        const text = quietText({ replay: false, fetch: st.character.fetchInfo });
        put('data', `quiet|${text}`, () => quiet(k, room, text));
      }
    }
    for (const [i, b] of tabBoxes(l).entries()) {
      const q = CARD_TABS[i]!;
      if (l.tabs.on) s.spot(b.x, b.y, b.w, b.h, q.id, l.tabs.words ? '' : q.label.charAt(0) + q.label.slice(1).toLowerCase(), q.id === tab ? null : () => this.select(q.id));
    }

    if (l.left.form === 'portrait' || l.area.line2) {
      const views = iconsView(v, e);
      const over = views.some((q) => q.id === s.over) ? s.over : null;
      put('icons', `${views.map((q) => `${q.on}${q.icon}${q.pending}${q.command !== null}`).join()}|${fighting}|${over}`, () => icons(k, views, fighting, over));
      iconBoxes(l).boxes.forEach((b, i) => s.spot(b.x, b.y, b.w, b.h, views[i]!.id, tipText(views[i]!.tipTitle, views[i]!.tip), go(views[i]!)));
    }

    if (withStones && place.rows > 0) {
      const plan = statusPlan(l, 4, true).stones;
      const at = stoneRows(own.stones, { width: place.w, size: place.size, gap: place.gap, bar: place.bar, rows: place.rows, add: own.canStartHerb }, now, st.timers.warnAt);
      if (this.drawStones(s, k, plan, at, now, put)) soon(now - (now % 1000) + 1000);
      const purses = tab === 'status' ? (info?.purse ?? null) : null;
      const n = purseFit(at.free, purses, l.area.purse);
      if (purses && n) {
        const top = (at.rows - 1) * (place.size + place.bar + place.gap) + Math.round((place.size - l.area.purse.coin) / 2) - 1;
        put('purse', `${purses.gold}|${purses.silver}|${purses.copper}|${n}|${top}`, () => purse(k, plan, top, purses, n));
        const tip = purseTip(purses, n);
        if (tip) s.spot(plan.x + plan.w - 100, plan.y, 100, plan.h, null, tip);
      }
    }

    // The bars.
    const colors = groupVitals(st, t.light);
    const kinds = VITAL_KINDS.filter((q) => l.mana || q !== 'mana');
    barBoxes(l, kinds.length).forEach((b, i) => {
      const kind = kinds[i]!;
      const q = vitalView(kind, v.vitals[kind], colors[kind], t.light, l.foot.form);
      const at = kind === 'hp' ? wimpyAt(v.wimpy, v.maxhp) : null;
      put(`bar-${kind}`, `${JSON.stringify(q)}|${at}|${kinds.length}`, () => vital(k, b, kind, q, at));
      const tip = kind === 'hp' ? hpTip(v.vitals.hp, v.wimpy) : null;
      if (tip?.tip) s.spot(b.x, b.y, b.w, b.h, null, tipText(tip.title, tip.tip));
    });
    if (wake !== null) this.env.wake(this, wake);
  }

  /** True: one of them counts down. */
  private drawStones(s: Scene, k: Card, box: ReturnType<typeof ringBox>, rows: StoneRows, now: number, put: (key: string, state: string, make: () => ReturnType<typeof frame>) => void): boolean {
    const { game, settings } = this.env;
    const st = settings.get();
    const { warnAt, groups } = st.timers;
    const { light } = k.c;
    const tones = Object.fromEntries(STONE_TONES.map((q) => [q, timerGroupColor(groups[q].color, q, light)])) as Record<StoneTone, string>;
    const at = stoneBoxes(k.l, box, rows);
    const times = rows.entries.map((q) => (q.k === 'stone' ? stoneTime(q.stone, now, warnAt) : null));
    // In steps of half a px, so that a long one is not drawn every second.
    const steps = Math.max(1, Math.round(k.l.area.stones.size * 2));
    const fills = times.map((q) => (q && q.state !== 'untimed' ? Math.ceil(q.fill * steps - 1e-9) / steps : null));
    const ending = times.map((q) => q?.ending ?? false);
    const inside = s.over !== null && (s.over === 'row' || s.over === 'add' || s.over.startsWith('stone:'));
    const over = s.over === 'add' ? 'add' : null;
    const state = rows.entries.map((q) => (q.k === 'stone' ? `${q.stone.icon}${q.stone.tone}${q.stone.expiresAt !== null}${q.stone.tracked}${q.stone.dim}` : q.k === 'more' ? q.rest.length : '+')).join();
    put('stones', `${state}|${fills.join()}|${ending.join()}|${inside}|${over}|${Object.values(tones).join()}|${box.y}`, () => stones(k, box, rows, tones, fills, ending, inside, over));
    s.spot(box.x, box.y, box.w, box.h, 'row', '');
    rows.entries.forEach((q, i) => {
      const b = at[i]!;
      if (q.k === 'add') return s.spot(b.x, b.y, b.w, b.h, 'add', 'Herblores\nClick: start a herblore.', () => ((this.menu = true), this.env.changed(this)));
      if (q.k === 'more') return s.spot(b.x, b.y, b.w, b.h, 'stone:more', q.rest.map((r) => `${r.label}  ${charmStoneMinutes(r, now) !== null ? `${charmStoneMinutes(r, now)}m` : (stoneTime(r, now, warnAt).text ?? 'on')}`).join('\n'));
      const { stone } = q;
      const tip = stoneTip(stone, now, warnAt);
      const stop = stone.herbKey !== null ? () => game.timers.removeHerb(stone.herbKey!) : stone.charmId ? () => game.timers.dropCharm(stone.charmId!) : null;
      const does = stone.herbKey !== null ? 'Click: stop it' : stone.charmId ? 'Click: forget it' : '';
      s.spot(b.x, b.y, b.w, b.h, `stone:${stone.id}`, tipText(tip.title, [tip.tip, does].filter(Boolean).join('\n')), stop);
    });
    return times.some((q) => q?.state === 'timed');
  }
}
