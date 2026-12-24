// The Mapper settings (src/chrome/popups/mapper-settings.tsx): one page for
// the Settings popup's Mapper tab and the popup of the Map pane's Gear.

import { mapBgChoice, seasonNow, tilesetCreditNow } from '../../../src/chrome/mapper-model';
import { NPC_MODE_CHOICES } from '../../../src/chrome/pane-options-model';
import { MAP_BACKGROUNDS } from '../../../src/map/backgrounds';
import { TILESET_CARDS, chooseTileset, tilesetChoice, tilesetPreviewPath } from '../../../src/map/tilesets';
import type { SettingsStore } from '../../../src/settings/store';
import type { MapHoverMode, MapHoverSize } from '../../../src/settings/types';
import { mix } from '../../../src/theme/color';
import type { Cockpit } from '../cockpit';
import type { MapStyle } from '../lab';
import { lab } from '../lab-now';
import type { MapFiles } from '../map-files';
import { fogRows } from './fog-rows';
import { layersButton, layersPage } from './layer-rows';
import { type Option, type Pen, alpha } from './popup';
import { type Rect, Svg, wrap } from './svg';

const STYLES: readonly Option<MapStyle>[] = [
  { value: 'flat', label: 'Flat' },
  { value: 'land', label: 'Landscape' },
  { value: 'board', label: 'Board' },
  { value: 'parchment', label: 'Parchment' },
];
/** What a player must know of a style, under them. */
const NEEDS: Partial<Record<MapStyle, string>> = {
  land: 'Right button turns it. Slow to draw the first time.',
  board: 'Right button turns it.',
  parchment: 'Right button turns it.',
};
const HOVER: readonly Option<MapHoverMode>[] = [
  { value: 'off', label: 'Off' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'full', label: 'Full' },
];
const SIZES: readonly Option<MapHoverSize>[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];
/** The two token settings as one choice; Off leaves the arc as it is. */
const TOKENS: readonly Option<'off' | 'on' | 'hp'>[] = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
  { value: 'hp', label: 'With HP arc' },
];

/** `tallest`: as the style with the most rows has it, to measure by. */
export function mapperRows(p: Pen, store: SettingsStore, cockpit: Cockpit, files: MapFiles, tallest = false): void {
  if (layersPage(p)) return;
  const { e, sf, at } = p;
  const m = store.get().mapper;
  const l = lab.get().map;
  const style = tallest ? 'flat' : l.style;
  const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  p.y += e(0.31);
  cards(p, 'popup-styles', STYLES.length, 4, e(0.62), 0.625, (i) => {
    const { value, label } = STYLES[i]!;
    return { id: `map-style-${value}`, label, on: value === style, press: () => (lab.update({ map: { style: value } }), p.p.ui.changed()), draw: (s, r) => image(s, `style:${value}`, r) };
  });
  // (The line keeps its place: the rows under it stay where they are.)
  p.text(left, p.y, e(1.23), NEEDS[style] ?? '', sf.faint, { k: 0.846, max: right - left });
  p.y += e(1.4);
  fogRows(p);
  layersButton(p);

  p.sub('On the map');
  const third = at.w / 3;
  const row = p.y;
  const toggle = (i: number, label: string, id: string, on: boolean, set: (on: boolean) => void): void => {
    p.y = row;
    p.setting(label, (x, y) => p.toggle(id, x, y, on, set), { from: at.x + i * third, wide: third });
  };
  toggle(0, 'Map pane', 'map', cockpit.isOn('map'), (on) => cockpit.setOn('map', on));
  toggle(1, 'Search', 'map-search', l.search, (search) => (lab.update({ map: { search } }), p.p.ui.changed()));
  toggle(2, 'My pins', 'map-pins', l.pins, (pins) => (lab.update({ map: { pins } }), p.p.ui.changed()));
  p.setting('Tokens', (x, y) => p.segmented('tokens', x, y, TOKENS, !m.tokens ? 'off' : m.tokenHp ? 'hp' : 'on', (v) => store.update({ mapper: v === 'off' ? { tokens: false } : { tokens: true, tokenHp: v === 'hp' } })));
  p.setting('NPC visibility', (x, y) => p.segmented('npcs', x, y, NPC_MODE_CHOICES, m.npcMode, (npcMode) => store.update({ mapper: { npcMode } })));
  p.setting('Room info on hover', (x, y) => p.segmented('hover', x, y, HOVER, m.hover, (hover) => store.update({ mapper: { hover } })));
  const size = (): void => p.setting('Hover text size', (x, y) => p.segmented('hover-size', x, y, SIZES, m.hoverSize, (hoverSize) => store.update({ mapper: { hoverSize } })));
  if (m.hover === 'off') p.s.group('opacity="0.45"', size);
  else size();
  file(p, files);

  // What only some styles are drawn with.
  if (style === 'flat')
    p.setting('Background colour', (x, y) =>
      p.dropdown('mapbg', x, y, MAP_BACKGROUNDS.map((c) => ({ value: c.hex, label: c.name, swatch: c.hex })), mapBgChoice(m.background), (background) => store.update({ mapper: { background } })),
    );
  if (style === 'parchment') return;
  // The tilesets: the label with the credit right of it, then the cards.
  p.y += e(0.54);
  const lw = p.text(left, p.y, e(1.23), style === 'land' ? 'Tileset, for the signs' : 'Tileset', mix(sf.dim, sf.fg, 0.3));
  p.text(right, p.y, e(1.23), tilesetCreditNow(m.tileset), sf.faint, { k: 0.846, anchor: 'end', max: right - left - lw - e(0.92) });
  p.y += e(1.23 + 0.46);
  const chosen = tilesetChoice(m.tileset).id;
  cards(p, 'popup-tiles', TILESET_CARDS.length, 5, e(0.46), 1, (i) => {
    const c = TILESET_CARDS[i]!;
    return { id: `tile-${c.id}`, label: c.label, on: c.id === chosen, press: () => store.update({ mapper: chooseTileset(store.get().mapper, c.id) }), draw: (s, r) => tile(s, c.id, r, p) };
  });
}

interface Card {
  id: string;
  label: string;
  on: boolean;
  press(): void;
  draw(s: Svg, r: Rect): void;
}
/** Pictures with a name under them, one of them chosen; `tall`: a picture's height by its width. */
function cards(p: Pen, id: string, n: number, cols: number, gap: number, tall: number, card: (i: number) => Card): void {
  const { e, sf, s, at } = p;
  const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  const w = (right - left - (cols - 1) * gap) / cols;
  const pad = e(0.23);
  const [iw, ih] = [w - 2 * pad - 2, (w - 2 * pad - 2) * tall];
  const k = Math.min(0.846, (0.15 * iw) / p.em);
  const h = 2 + pad + ih + e(0.31) + e(k * 1.27) + e(0.31);
  const rows = Math.ceil(n / cols);
  const all = Array.from({ length: n }, (_, i) => ({ c: card(i), r: { x: left + (i % cols) * (w + gap), y: p.y + Math.floor(i / cols) * (h + gap), w, h } }));
  const inside = (r: Rect): Rect => ({ x: r.x + 1 + pad, y: r.y + 1 + pad, w: iw, h: ih });
  for (const { c, r } of all) {
    const hot = p.hot(c.id);
    s.box(r, { r: 4, border: c.on ? sf.hot : hot ? sf.borderHot : sf.line, fill: [c.on ? sf.hover : sf.field] });
    p.text(r.x + 1 + pad, r.y + 1 + pad + ih + e(0.31), e(k * 1.27), c.label, c.on || hot ? sf.hot : sf.fg, { k, max: iw });
    p.control({ id: c.id, rect: r, press: c.press });
    p.ring(c.id, r, 1);
  }
  p.pictures(id, { x: left, y: p.y, w: right - left, h: rows * (h + gap) }, (o) => {
    for (const { c, r } of all) {
      const at = inside(r);
      o.clip(at, () => {
        o.box(at, { fill: [sf.bg] });
        c.draw(o, at);
        if (!c.on && !p.hot(c.id)) o.box(at, { fill: ['rgba(0,0,0,.08)'] });
      }, 2);
      if (c.on) tick(o, at, p);
    }
  });
  p.y += rows * h + (rows - 1) * gap + e(0.31);
}
/** The mark of the chosen one. */
function tick(s: Svg, r: Rect, p: Pen): void {
  const { e, sf } = p;
  const d = e(0.846);
  const b = { x: r.x + r.w - e(0.23) - d, y: r.y + e(0.23), w: d, h: d };
  s.box(b, { r: 2, border: sf.hot, fill: [sf.hot], shadow: [{ spread: 1, color: alpha(sf.bg, 0.5) }] });
  s.drawing(b.x + 1, b.y + 1, d - 2, 12, '<path d="M2.5 6.2l2.4 2.4 4.6-5"/>', sf.bg, 1.8);
}
const image = (s: Svg, href: string, r: Rect): void => void s.raw(`<image href="${href}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`);

/** The map file: what it is, its two buttons, and how the last import went. */
function file(p: Pen, files: MapFiles): void {
  const { e, sf, at } = p;
  const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  const top = p.y + e(0.54);
  const from = p.button('bundled', right, top, 'Use bundled map', () => files.bundled(), { off: !files.imported });
  const end = p.button('import', from - e(0.46), top, 'Import map file…', () => files.choose());
  p.text(left, top + e(0.3), e(1.23), 'Map file', mix(sf.dim, sf.fg, 0.3), { max: end - left - e(0.46) });
  const k = 0.846;
  let y = top + e(1.846) + 2;
  for (const [text, color] of [[files.line, sf.faint], [files.note.text, files.note.fail ? sf.danger : sf.dim]] as const) {
    for (const l of text ? wrap(p.font(k), text, right - left) : []) {
      p.text(left, y, e(1.27 * k), l, color, { k });
      y += e(1.27 * k);
    }
  }
  p.y = y + e(0.3);
}

/** A tileset's picture; a family's is its seasons, the one drawn now at full strength. */
function tile(s: Svg, id: string, r: Rect, p: Pen): void {
  const { sf } = p;
  const pic = (of: string): void => image(s, `map/${tilesetPreviewPath(of)}`, r);
  const family = tilesetChoice(id).family;
  if (!family) return pic(id);
  const now = seasonNow();
  const half = r.w / 2;
  // Clockwise from spring in the north-west.
  for (const [season, x, y] of [['spring', 0, 0], ['summer', 1, 0], ['autumn', 1, 1], ['winter', 0, 1]] as const) {
    const q = { x: r.x + x * half, y: r.y + y * half, w: half, h: half };
    s.clip(q, () => {
      if (season === now) return pic(family.seasons[season]);
      const grey = s.def((d) => `<filter id="${d}" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.6"/></filter>`);
      s.group(`filter="${grey}"`, () => pic(family.seasons[season]));
      s.box(q, { fill: ['rgba(0,0,0,.28)'] });
    });
  }
  s.box({ x: r.x + half - 0.5, y: r.y, w: 1, h: r.h }, { fill: [sf.bg] });
  s.box({ x: r.x, y: r.y + half - 0.5, w: r.w, h: 1 }, { fill: [sf.bg] });
}
