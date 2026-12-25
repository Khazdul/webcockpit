// The Mapper settings (src/chrome/popups/mapper-settings.tsx): for
// the Settings popup's Mapper tab and the popup of the Map pane's Gear. In
// pages, none higher than the popup's other tabs are.

import { type LevelName, QUALITIES, type Quality, titled } from '../map3d/levels';
import type { Ties } from '../map3d/ties';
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
import { TERRAIN_LAYER, shownLayers } from '../map-layers';
import { fogRows } from './fog-rows';
import { layersPage } from './layer-rows';
import { type Option, type Pen, type Popup, alpha } from './popup';
import { type Rect, Svg, wrap } from './svg';

const TURNS = 'The right button turns it.';
/** The looks, the first the one the app comes with; what each is. */
const STYLES: readonly (Option<MapStyle> & { is: string })[] = [
  { value: 'land', label: 'Landscape', is: `Middle-earth from above. ${TURNS}` },
  { value: 'board', label: 'Board', is: `The tiles as pieces on a table. ${TURNS}` },
  { value: 'parchment', label: 'Parchment', is: `Drawn in ink on old paper. ${TURNS}` },
  { value: 'flat', label: 'Flat', is: 'The tiles from straight above, as in the web client.' },
];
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
const TIES: readonly Option<Ties>[] = [
  { value: 'off', label: 'Off' },
  { value: 'near', label: 'Near' },
  { value: 'all', label: 'All' },
];
const TOKENS: readonly Option<'off' | 'on' | 'hp'>[] = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
  { value: 'hp', label: 'With HP arc' },
];

/** How fine Landscape is, and what each asks of the computer (map3d/levels.ts). */
const FINE: readonly Option<Quality>[] = QUALITIES.map((value) => ({ value, label: titled(value) }));
const FINE_IS: Readonly<Record<LevelName, string>> = {
  low: 'Light on the graphics card and the battery',
  medium: 'A little softer on a large map. Not calmer on battery',
  high: 'What Auto begins with. Not calmer on battery',
  max: 'Wants a strong graphics card. Not calmer on battery',
  extreme: 'Only for a desktop with a very strong graphics card',
};

/** What is changed often is on the first page; what one sets once, on the others. */
export const MAP_PAGES = ['map', 'layers', 'tiles'] as const;
export type MapPage = (typeof MAP_PAGES)[number];
/** The page each popup shows: it opens with the first. */
const shown = new WeakMap<Popup, MapPage>();

/** `only`: that page, to measure by. */
export function mapperRows(p: Pen, store: SettingsStore, cockpit: Cockpit, files: MapFiles, only?: MapPage): void {
  const page = only ?? shown.get(p.p) ?? 'map';
  pageTabs(p, page);
  if (page === 'layers') layersPage(p);
  else if (page === 'tiles') tilesPage(p, store, files);
  else mapPage(p, store, cockpit);
}

/** The pages' names over all of the width. */
function pageTabs(p: Pen, page: MapPage): void {
  const { e, sf, s, at } = p;
  const lit = shownLayers(lab.get().map.layers).length + Number(lab.get().map.layers.includes(TERRAIN_LAYER));
  const names: Record<MapPage, string> = { map: 'Map', layers: lit ? `Layers (${lit} lit)` : 'Layers', tiles: 'Tiles and file' };
  const go = (to: MapPage): void => {
    if (to === page) return;
    shown.set(p.p, to);
    p.p.toTop();
    p.p.ui.changed();
  };
  const box = { x: at.x + e(1.077), y: p.y + e(0.15), w: at.w - 2 * e(1.077), h: e(1.9) };
  s.box(box, { r: 4, border: sf.line, fill: [sf.field] });
  const w = box.w / MAP_PAGES.length;
  MAP_PAGES.forEach((id, i) => {
    const r = { x: box.x + i * w, y: box.y, w, h: box.h };
    const on = id === page;
    if (on) s.box({ x: r.x, y: r.y, w: r.w, h: r.h }, { r: 4, border: sf.borderHot, fill: [sf.hover] });
    p.text(r.x + w / 2, r.y, r.h, names[id], on ? sf.hot : p.hot(`map-page-${id}`) ? sf.fg : sf.dim, { anchor: 'middle', max: w - e(0.6) });
    p.hots.push({ id: `map-page-${id}`, rect: r, press: () => (p.p.pressed('map-pages'), go(id)) });
  });
  const step = (d: number): true => (go(MAP_PAGES[(MAP_PAGES.indexOf(page) + d + MAP_PAGES.length) % MAP_PAGES.length]!), true);
  p.controls.push({ id: 'map-pages', rect: box, press: () => {}, key: (n) => (n === 'ArrowLeft' ? step(-1) : n === 'ArrowRight' ? step(1) : false) });
  p.ring('map-pages', box);
  p.y = box.y + box.h + e(0.62);
}

/** Where three switches beside each other begin, by what their names need. */
const THREE = [0, 0.3, 0.7, 1];
function mapPage(p: Pen, store: SettingsStore, cockpit: Cockpit): void {
  const { e, sf, at } = p;
  const m = store.get().mapper;
  const { style, search, pins, grid, grey, connections, quality, auto } = lab.get().map;
  const left = at.x + e(1.077);
  cards(p, 'popup-styles', STYLES.length, 4, e(0.62), 0.625, (i) => {
    const { value, label } = STYLES[i]!;
    return { id: `map-style-${value}`, label, on: value === style, press: () => (lab.update({ map: { style: value } }), p.p.ui.changed()), draw: (s, r) => image(s, `style:${value}`, r) };
  });
  p.text(left, p.y, e(1.23), STYLES.find((q) => q.value === style)!.is, sf.faint, { k: 0.846, max: at.w - 2 * e(1.077) });
  p.y += e(1.5);
  fogRows(p);
  pale(p, style !== 'land', () => p.setting('Quality', (x, y) => p.segmented('map-quality', x, y, FINE, quality, (v) => (lab.update({ map: { quality: v } }), p.p.ui.changed())), { help: quality === 'auto' ? `As this graphics card bears: ${titled(auto)} now. Calmer on battery` : FINE_IS[quality] }));
  pale(p, style !== 'land' && style !== 'parchment', () => {
    const { y } = p;
    p.setting('Room grid', (x, v) => p.toggle('map-grid', x, v, grid, (on) => (lab.update({ map: { grid: on } }), p.p.ui.changed())), { from: at.x, wide: at.w * 0.4 });
    p.y = y;
    p.setting('Grey empty land', (x, v) => p.toggle('map-grey', x, v, grey, (on) => (lab.update({ map: { grey: on } }), p.p.ui.changed())), { from: at.x + at.w * 0.4, wide: at.w * 0.6 });
  });
  p.setting('Connections', (x, y) => p.segmented('ties', x, y, TIES, connections[style], (v) => (lab.update({ map: { connections: { [style]: v } } }), p.p.ui.changed())), { help: 'Lines to rooms further away, on this kind of map' });
  const row = p.y;
  const toggle = (i: number, label: string, id: string, on: boolean, set: (on: boolean) => void): void => {
    p.y = row;
    p.setting(label, (x, y) => p.toggle(id, x, y, on, set), { from: at.x + THREE[i]! * at.w, wide: (THREE[i + 1]! - THREE[i]!) * at.w });
  };
  toggle(0, 'Map pane', 'map', cockpit.isOn('map'), (on) => cockpit.setOn('map', on));
  toggle(1, 'Search button', 'map-search', search, (on) => (lab.update({ map: { search: on } }), p.p.ui.changed()));
  toggle(2, 'My pins', 'map-pins', pins, (on) => (lab.update({ map: { pins: on } }), p.p.ui.changed()));
  p.setting('Tokens', (x, y) => p.segmented('tokens', x, y, TOKENS, !m.tokens ? 'off' : m.tokenHp ? 'hp' : 'on', (v) => store.update({ mapper: v === 'off' ? { tokens: false } : { tokens: true, tokenHp: v === 'hp' } })));
  p.setting('NPC visibility', (x, y) => p.segmented('npcs', x, y, NPC_MODE_CHOICES, m.npcMode, (npcMode) => store.update({ mapper: { npcMode } })));
  p.setting('Room info on hover', (x, y) => p.segmented('hover', x, y, HOVER, m.hover, (hover) => store.update({ mapper: { hover } })));
  pale(p, m.hover === 'off', () => p.setting('Hover text size', (x, y) => p.segmented('hover-size', x, y, SIZES, m.hoverSize, (hoverSize) => store.update({ mapper: { hoverSize } }))));
}

/** The file the map is read from, and the tiles it is drawn with. */
function tilesPage(p: Pen, store: SettingsStore, files: MapFiles): void {
  const { e, sf, at } = p;
  const m = store.get().mapper;
  const { style } = lab.get().map;
  const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  file(p, files);
  p.sub('How the map is drawn');
  pale(p, style !== 'flat', () =>
    p.setting('Background colour', (x, y) =>
      p.dropdown('mapbg', x, y, MAP_BACKGROUNDS.map((c) => ({ value: c.hex, label: c.name, swatch: c.hex })), mapBgChoice(m.background), (background) => store.update({ mapper: { background } })),
    { help: 'Round the rooms of the Flat map' }),
  );
  p.y += e(0.54);
  const lw = p.text(left, p.y, e(1.23), 'Tileset', mix(sf.dim, sf.fg, 0.3));
  p.text(right, p.y, e(1.23), tilesetCreditNow(m.tileset), sf.faint, { k: 0.846, anchor: 'end', max: right - left - lw - e(0.92) });
  p.y += e(1.23 + 0.1);
  p.text(left, p.y, e(1.07), 'The ground of Flat and Board only.', sf.faint, { k: 0.846, max: right - left });
  p.y += e(1.07 + 0.46);
  const chosen = tilesetChoice(m.tileset).id;
  cards(p, 'popup-tiles', TILESET_CARDS.length, 5, e(0.46), 1, (i) => {
    const c = TILESET_CARDS[i]!;
    return { id: `tile-${c.id}`, label: c.label, on: c.id === chosen, press: () => store.update({ mapper: chooseTileset(store.get().mapper, c.id) }), draw: (s, r) => tile(s, c.id, r, p) };
  });
}

/** What has no say just now is pale, and can be changed all the same. */
function pale(p: Pen, on: boolean, rows: () => void): void {
  if (on) p.s.group('opacity="0.45"', rows);
  else rows();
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
