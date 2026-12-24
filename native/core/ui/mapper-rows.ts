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
import type { BoardLook, MapStyle } from '../lab';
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
const BOARDS: readonly Option<BoardLook>[] = [
  { value: 'slate', label: 'Slate and iron' },
  { value: 'oak', label: 'Wood and brass' },
  { value: 'plain', label: 'Plain' },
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
const TOKENS: readonly Option<'off' | 'on' | 'hp'>[] = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
  { value: 'hp', label: 'With HP arc' },
];

export function mapperRows(p: Pen, store: SettingsStore, cockpit: Cockpit, files: MapFiles): void {
  if (layersPage(p)) return;
  const { e, sf, s, at } = p;
  const m = store.get().mapper;
  const l = lab.get().map;
  p.setting('Map', (x, y) => p.segmented('map-style', x, y, STYLES, l.style, (style) => (lab.update({ map: { style } }), p.p.ui.changed())), { help: 'Flat, or one of three in 3D' });
  if (l.style === 'board') p.setting('Board', (x, y) => p.segmented('map-board', x, y, BOARDS, l.board, (board) => (lab.update({ map: { board } }), p.p.ui.changed())), { help: 'What it is made of' });
  fogRows(p);
  layersButton(p);
  let row = p.y;
  p.setting('Show map pane', (x, y) => p.toggle('map', x, y, cockpit.isOn('map'), (on) => cockpit.setOn('map', on)), { wide: at.w / 2 });
  p.y = row;
  p.setting('Room notes', (x, y) => p.toggle('notes', x, y, m.notes, (notes) => store.update({ mapper: { notes } })), { from: at.x + at.w / 2, wide: at.w / 2 });
  // What the exits line in the game text says more than MUME.
  row = p.y;
  const said = lab.get().text;
  const say = (text: Partial<typeof said>): void => (lab.update({ text }), p.p.ui.changed());
  p.setting('Hidden exits in text', (x, y) => p.toggle('hidden-exits', x, y, said.hiddenExits, (hiddenExits) => say({ hiddenExits })), { wide: at.w / 2 });
  p.y = row;
  p.setting('Exit warnings', (x, y) => p.toggle('exit-warnings', x, y, said.exitWarnings, (exitWarnings) => say({ exitWarnings })), { from: at.x + at.w / 2, wide: at.w / 2 });
  p.setting('Tokens', (x, y) => p.segmented('tokens', x, y, TOKENS, !m.tokens ? 'off' : m.tokenHp ? 'hp' : 'on', (v) => store.update({ mapper: v === 'off' ? { tokens: false } : { tokens: true, tokenHp: v === 'hp' } })));
  p.setting('NPC visibility', (x, y) => p.segmented('npcs', x, y, NPC_MODE_CHOICES, m.npcMode, (npcMode) => store.update({ mapper: { npcMode } })));
  p.setting('Room info on hover', (x, y) => p.segmented('hover', x, y, HOVER, m.hover, (hover) => store.update({ mapper: { hover } })));
  p.setting('Hover text size', (x, y) => p.segmented('hover-size', x, y, SIZES, m.hoverSize, (hoverSize) => store.update({ mapper: { hoverSize } })));
  const next = p.y;
  p.setting('Search button', (x, y) => p.toggle('map-search', x, y, l.search, (search) => (lab.update({ map: { search } }), p.p.ui.changed())), { wide: at.w / 2 });
  p.y = next;
  p.setting('My pins', (x, y) => p.toggle('map-pins', x, y, l.pins, (pins) => (lab.update({ map: { pins } }), p.p.ui.changed())), { from: at.x + at.w / 2, wide: at.w / 2 });
  p.setting('Background colour', (x, y) =>
    p.dropdown('mapbg', x, y, MAP_BACKGROUNDS.map((c) => ({ value: c.hex, label: c.name, swatch: c.hex })), mapBgChoice(m.background), (background) => store.update({ mapper: { background } })),
  );
  file(p, files);
  // The tilesets: the label with the credit right of it, then the cards.
  const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
  p.y += e(0.54);
  const lw = p.text(left, p.y, e(1.23), 'Tileset', mix(sf.dim, sf.fg, 0.3));
  p.text(right, p.y, e(1.23), tilesetCreditNow(m.tileset), sf.faint, { k: 0.846, anchor: 'end', max: right - left - lw - e(0.92) });
  p.y += e(1.23 + 0.46);
  const cols = 5;
  const gap = e(0.46);
  const w = (right - left - (cols - 1) * gap) / cols;
  const pad = e(0.23);
  const side = w - 2 * pad - 2;
  const lk = Math.min(0.846, (0.15 * side) / p.em);
  const h = 2 + pad + side + e(0.31) + e(lk * 1.27) + e(0.31);
  const chosen = tilesetChoice(m.tileset).id;
  const rows = Math.ceil(TILESET_CARDS.length / cols);
  const pics = new Svg({ x: left, y: p.y, w: right - left, h: rows * (h + gap) });
  TILESET_CARDS.forEach((c, i) => {
    const r = { x: left + (i % cols) * (w + gap), y: p.y + Math.floor(i / cols) * (h + gap), w, h };
    const [on, hot] = [c.id === chosen, p.hot(`tile-${c.id}`)];
    s.box(r, { r: 4, border: on ? sf.hot : hot ? sf.borderHot : sf.line, fill: [on ? sf.hover : sf.field] });
    p.text(r.x + 1 + pad, r.y + 1 + pad + side + e(0.31), e(lk * 1.27), c.label, on || hot ? sf.hot : sf.fg, { k: lk, max: side });
    tile(pics, c.id, { x: r.x + 1 + pad, y: r.y + 1 + pad, w: side, h: side }, on, hot, p);
    p.control({ id: `tile-${c.id}`, rect: r, press: () => store.update({ mapper: chooseTileset(store.get().mapper, c.id) }) });
    p.ring(`tile-${c.id}`, r, 1);
  });
  p.over.push({ id: 'popup-tiles', z: 31, rect: pics.area, svg: pics.toString() });
  p.y += rows * h + (rows - 1) * gap + e(0.31);
}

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
function tile(s: Svg, id: string, r: Rect, on: boolean, hot: boolean, p: Pen): void {
  const { e, sf } = p;
  const image = (of: string): void => void s.raw(`<image href="map/${tilesetPreviewPath(of)}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`);
  s.clip(r, () => {
    s.box(r, { fill: [sf.bg] });
    const family = tilesetChoice(id).family;
    if (!family) image(id);
    else {
      const now = seasonNow();
      const half = r.w / 2;
      // Clockwise from spring in the north-west.
      for (const [season, x, y] of [['spring', 0, 0], ['summer', 1, 0], ['autumn', 1, 1], ['winter', 0, 1]] as const) {
        const q = { x: r.x + x * half, y: r.y + y * half, w: half, h: half };
        s.clip(q, () => {
          if (season === now) return image(family.seasons[season]);
          const grey = s.def((d) => `<filter id="${d}" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.6"/></filter>`);
          s.group(`filter="${grey}"`, () => image(family.seasons[season]));
          s.box(q, { fill: ['rgba(0,0,0,.28)'] });
        });
      }
      s.box({ x: r.x + half - 0.5, y: r.y, w: 1, h: r.h }, { fill: [sf.bg] });
      s.box({ x: r.x, y: r.y + half - 0.5, w: r.w, h: 1 }, { fill: [sf.bg] });
    }
    if (!on && !hot) s.box(r, { fill: ['rgba(0,0,0,.08)'] });
  }, 2);
  const d = e(0.846);
  const b = { x: r.x + r.w - e(0.23) - d, y: r.y + e(0.23), w: d, h: d };
  s.box(b, { r: 2, border: on ? sf.hot : sf.borderHot, fill: [on ? sf.hot : alpha(sf.bg, 0.78)], shadow: [{ spread: 1, color: alpha(sf.bg, 0.5) }] });
  if (on) s.drawing(b.x + 1, b.y + 1, d - 2, 12, '<path d="M2.5 6.2l2.4 2.4 4.6-5"/>', sf.bg, 1.8);
}
