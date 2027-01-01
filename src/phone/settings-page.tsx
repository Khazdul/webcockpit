// The phone's settings page (ADR 0136 §10): a small selection of the
// settings, laid out for a thumb. Everything else keeps its stored value
// and is edited on a computer.
//
// The page is data: `SETTINGS_GROUPS` lists the groups, each a list of rows
// of a few kinds (stepper, segmented, switch, pick from a list). A stage
// adds its group to the list when what it sets works (stage 51 rule 3: no
// row before its feature): Text (51b), Map lens (51c), Panes and Comm
// (51d); Quick buttons (the compass and the hot keys) and Connection (51f);
// Keyboard (53d: our own keyboard's layout).
// Stage 52: a `link` row opens a sub-page of the same kind of groups
// (`SETTINGS_PAGES`): "Timers and Group", the settings of those two panes
// that show in the pane strip. They are the desktop gear popups' keys and
// value sets (src/chrome/popups/pane-settings.tsx, ADR 0122); the labels
// repeat src/chrome/pane-options-model.ts and src/timers/entry.ts, which
// this chunk may not import as values (kit.ts): a unit test holds them
// equal.
//
// The Text group changes the same keys the desktop does (`appearance.size`,
// the background with its ink and palette, `appearance.font`,
// `appearance.inputColor`). The theme, font and input colour helpers come through the phone kit (kit.ts), not by import.
//
// Controls: the segmented control and the switch are the look kit's (`Seg`,
// `Toggle`, src/chrome/kit/look-controls.tsx, handed in with the phone
// kit: kit.ts); the kit has no stepper, so
// `Stepper` here is two 44 px keys round the value (the menu sheet uses it
// too). Nothing takes the DOM focus: a tap never raises the keyboard.

import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BODY_ROW, WEATHER_ROW } from '../chrome/weather-model';
import type { SettingsStore } from '../settings';
import type { LookPageRender } from './menu-sheet';
import { canWakeLock } from './wake-lock';
import { canVibrate } from './haptics';
import { okbLayout } from './keyboard-model';
import type {
  CharacterPollEvery,
  CharacterPollOn,
  CharacterStones,
  SpellStonesMode,
  FontId,
  GroupAwayMode,
  GroupNpcMode,
  PhoneKeyboardLayout,
  PhoneLensLevel,
  PhoneUnread,
  Settings,
  SettingsPatch,
  TimerLayout,
  TimerSignal,
  TimerStyle,
  TimerWarnAt,
} from '../settings/types';
import type { InputColor } from '../theme/presets';
import type { TimerGroup } from '../timers/entry';
import { hotkeyCount, stepHotkeyCount } from './hotkey-model';
import { moveEntry, setEntry } from './strip-model';
import { phoneControls, phoneKit } from './kit';
import { PHONE_THEMES, type PhoneTheme, stepSize, themeBg, themeOf } from './text-settings';

/** The font size limits, from the kit. */
const sizeLimits = (): { min: number; max: number } => ({ min: phoneKit().fontSizeMin, max: phoneKit().fontSizeMax });

type S = Readonly<Settings>;

/** A row of the page. `set` returns the settings patch of the new value. */
export type SettingsRow =
  | {
      kind: 'stepper';
      id: string;
      label: string;
      get(s: S): number;
      /** The value one step (−1 or +1) on. */
      step(value: number, d: number): number;
      /** The value is a text size: a step up must leave the game its least columns and rows (`fits`). */
      screen?: boolean;
      set(value: number, s: S): SettingsPatch;
      /** The keys' texts and names. */
      less: { text: string; label: string };
      more: { text: string; label: string };
    }
  | {
      kind: 'seg';
      id: string;
      label: string;
      options: readonly { value: string; label: string }[];
      /** The chosen option, or '' when the stored value is none of them. */
      get(s: S): string;
      set(value: string, s: S): SettingsPatch;
    }
  | {
      kind: 'toggle';
      id: string;
      label: string;
      get(s: S): boolean;
      set(on: boolean, s: S): SettingsPatch;
      /** False where the browser lacks what the row switches: the row is then absent, not dimmed. Absent: always there. */
      available?(): boolean;
    }
  | {
      /** A list whose items are switched on or off and moved up or down (one row each). */
      kind: 'order';
      id: string;
      /** What the list is, for the keys' names (`Move Timers up`). */
      label: string;
      items(s: S): { id: string; label: string; on: boolean }[];
      toggle(id: string, on: boolean, s: S): SettingsPatch;
      move(id: string, dir: -1 | 1, s: S): SettingsPatch;
    }
  | {
      /** A value picked from a list on a page of its own. */
      kind: 'pick';
      id: string;
      label: string;
      /** The choices; `swatch` (a CSS colour) puts a colour chip by the option's name. */
      options(s: S): { value: string; label: string; swatch?: string }[];
      get(s: S): string;
      set(value: string, s: S): SettingsPatch;
    }
  | {
      /** A row that does one thing when tapped (a reset). Dimmed while there is nothing to do. */
      kind: 'action';
      id: string;
      label: string;
      /** The state shown at the row's end. */
      value(s: S): string;
      /** Whether a tap would change anything. */
      enabled(s: S): boolean;
      run(s: S): SettingsPatch;
    }
  | {
      /** A row that opens the look page for your character (stage 80 part F). Absent where the page has no look page; dimmed before the game named the character. */
      kind: 'look';
      id: string;
      label: string;
    }
  | {
      /** A row that opens a sub-page (`SETTINGS_PAGES`). */
      kind: 'link';
      id: string;
      label: string;
      /** The sub-page's id. */
      page: string;
    };

export interface SettingsGroup {
  id: string;
  title: string;
  rows: SettingsRow[];
  /** A line under the group's card. */
  caption?: string;
  /** False where the group's feature is not there: the group is then absent. Absent: always there. */
  available?(): boolean;
}

/** Text: size, theme, font, input colour (the desktop's Appearance keys). */
export const TEXT_GROUP: SettingsGroup = {
  id: 'text',
  title: 'Text',
  rows: [
    {
      kind: 'stepper',
      id: 'size',
      label: 'Text size',
      get: (s) => s.appearance.size,
      step: (size, d) => stepSize(size, d, sizeLimits()),
      screen: true,
      set: (size) => ({ appearance: { size } }),
      less: { text: 'A−', label: 'Smaller text' },
      more: { text: 'A+', label: 'Larger text' },
    },
    {
      kind: 'seg',
      id: 'theme',
      label: 'Theme',
      options: PHONE_THEMES,
      get: (s) => themeOf(s.appearance.bg) ?? '',
      set: (theme, s) => ({ appearance: phoneKit().backgroundPatch(s.appearance.bg, themeBg(theme as PhoneTheme)) }),
    },
    {
      kind: 'pick',
      id: 'font',
      label: 'Font',
      options: () =>
        phoneKit()
          .fontChoices()
          .map((id) => ({ value: id, label: phoneKit().fontLabel(id) })),
      // A stored font that is not installed here shows (and renders) as its stand-in (ADR 0049).
      get: (s) => phoneKit().effectiveFont(s.appearance.font),
      set: (font) => ({ appearance: { font: font as FontId } }),
    },
    {
      // The desktop's Appearance → Input colour (ADR 0035): the same options, each with its colour
      // on the current background.
      kind: 'pick',
      id: 'input-color',
      label: 'Input colour',
      options: (s) =>
        phoneKit()
          .inputColors()
          .map((c) => ({ value: c.id, label: c.label, swatch: phoneKit().inputColor(c.id, s.appearance.bg) })),
      get: (s) => s.appearance.inputColor,
      set: (inputColor) => ({ appearance: { inputColor: inputColor as InputColor } }),
    },
  ],
};

/**
 * Map lens: show, the zoom it opens at (`phone.lens`, ADR 0136 §4, §13),
 * and the way back to its default place and size (round 53k: it is moved
 * and resized by dragging it, not here). No size row since stage 52: the
 * default size follows the screen (lens-zoom.ts `lensFullPx`).
 */
/** Whether the lens was moved or resized in either orientation (`phone.lens.portrait`, `.landscape`). */
function lensMoved(s: S): boolean {
  const l = s.phone.lens;
  return [l.portrait, l.landscape].some((w) => w.x !== null || w.y !== null || w.size !== null);
}

export const LENS_LEVEL_OPTIONS: readonly { value: PhoneLensLevel; label: string }[] = [
  { value: 'z1', label: 'Near' },
  { value: 'z2', label: 'Mid' },
  { value: 'z3', label: 'Far' },
  { value: 'z4', label: 'Area' },
];

export const LENS_GROUP: SettingsGroup = {
  id: 'lens',
  title: 'Map lens',
  rows: [
    {
      kind: 'toggle',
      id: 'lens-show',
      label: 'Show map',
      get: (s) => s.phone.lens.show,
      set: (show) => ({ phone: { lens: { show } } }),
    },
    {
      kind: 'seg',
      id: 'lens-opens',
      label: 'Opens at',
      // Four levels since round 53k: 0.6.1's middle is the nearest.
      options: LENS_LEVEL_OPTIONS,
      get: (s) => s.phone.lens.opensAt,
      set: (opensAt) => ({ phone: { lens: { opensAt: opensAt as PhoneLensLevel } } }),
    },
    {
      // The way back from a lens dragged somewhere or resized (round 53k), in both orientations.
      kind: 'action',
      id: 'lens-reset',
      label: 'Reset place and size',
      value: (s) => (lensMoved(s) ? 'Moved' : 'Default'),
      enabled: lensMoved,
      run: () => ({ phone: { lens: { portrait: { x: null, y: null, size: null }, landscape: { x: null, y: null, size: null } } } }),
    },
  ],
  caption: 'Drag the lens to move it. Hold it still, then drag, to resize it.',
};

/** The names of the strip's built-in panes (the panes' own labels). */
const STRIP_LABELS: Readonly<Record<string, string>> = { timers: 'Spells', group: 'Group', character: 'Character', statistics: 'Statistics' };

/**
 * Panes: which built-in panes are pages of the strip, and their order
 * (`phone.strip`, ADR 0136 §5, §13), and the fight card over the game text
 * (`phone.fightCard`, round 53k: it is what the Group pane's card is on a
 * computer, so its switch stands with the panes).
 */
export const PANES_GROUP: SettingsGroup = {
  id: 'panes',
  title: 'Panes',
  rows: [
    {
      kind: 'order',
      id: 'strip-panes',
      label: 'Panes',
      items: (s) => s.phone.strip.panes.map((e) => ({ id: e.id, label: STRIP_LABELS[e.id] ?? e.id, on: e.on })),
      toggle: (id, on, s) => ({ phone: { strip: { panes: setEntry(s.phone.strip.panes, id, on) } } }),
      move: (id, dir, s) => ({ phone: { strip: { panes: moveEntry(s.phone.strip.panes, id, dir) } } }),
    },
    {
      kind: 'toggle',
      id: 'fight-card',
      label: 'Fight card while fighting',
      get: (s) => s.phone.fightCard,
      set: (fightCard) => ({ phone: { fightCard } }),
    },
    {
      // Stage 77: the Character gear's switch (no gear on a phone).
      kind: 'toggle',
      id: 'fetch-info',
      label: 'Fetch Stats and Lore from the game',
      get: (s) => s.character.fetchInfo,
      set: (fetchInfo) => ({ character: { fetchInfo } }),
    },
    { kind: 'link', id: 'character-fetch', label: 'Character', page: 'character' },
    { kind: 'link', id: 'timers-group', label: 'Spells and Group', page: 'timers-group' },
  ],
  caption: 'Swipe the strip to change pane',
};

/** Comm: what the Comm key counts, and NPCs in Public (`phone.unread`; `comm.npcs`, the desktop gear's switch). */
export const COMM_GROUP: SettingsGroup = {
  id: 'comm',
  title: 'Comm',
  rows: [
    {
      kind: 'seg',
      id: 'comm-unread',
      label: 'Count unread',
      options: [
        { value: 'private', label: 'Private' },
        { value: 'all', label: 'All' },
      ],
      get: (s) => s.phone.unread,
      set: (unread) => ({ phone: { unread: unread as PhoneUnread } }),
    },
    {
      kind: 'toggle',
      id: 'comm-npcs',
      label: 'Show NPCs in Public',
      get: (s) => s.comm.npcs,
      set: (npcs) => ({ comm: { npcs } }),
    },
  ],
};

/**
 * Quick buttons: how many hot keys there are (`phone.hotkeyCount`; ADR
 * 0136 §8; stage 52). The keys' size is not a setting: small in portrait,
 * large in landscape (compass-size.ts). The group's id stays `compass`
 * (`data-group`).
 */
export const COMPASS_GROUP: SettingsGroup = {
  id: 'compass',
  title: 'Quick buttons',
  rows: [
    {
      kind: 'stepper',
      id: 'hotkey-count',
      label: 'Number of K keys',
      get: (s) => hotkeyCount(s.phone.hotkeyCount),
      step: stepHotkeyCount,
      set: (n) => ({ phone: { hotkeyCount: n } }),
      less: { text: '−', label: 'Fewer K keys' },
      more: { text: '+', label: 'More K keys' },
    },
    {
      // One switch for every key that is pressed: the compass, the hot keys and our own keyboard
      // (ADR 0138 §7). Only where the browser can vibrate (not on an iPhone).
      kind: 'toggle',
      id: 'vibrate',
      label: 'Vibrate on key press',
      get: (s) => s.phone.vibrate,
      set: (vibrate) => ({ phone: { vibrate } }),
      available: () => canVibrate(globalThis.navigator),
    },
  ],
  caption: 'More than three stand in a second column. Hold a K key to change it.',
};

/** The browser's languages, for the layout that `auto` stands for. */
const browserLanguages = (): readonly string[] | string | undefined => {
  const nav = globalThis.navigator as Navigator | undefined;
  return nav?.languages?.length ? nav.languages : nav?.language;
};

/**
 * Keyboard: the layout of our own keyboard (`phone.keyboard.layout`; ADR
 * 0138 §4). Stored as `auto` until one is chosen: the row then shows the
 * layout of the browser's language, which is the one in use.
 */
export const KEYBOARD_GROUP: SettingsGroup = {
  id: 'keyboard',
  title: 'Keyboard',
  rows: [
    {
      kind: 'seg',
      id: 'keyboard-layout',
      label: 'Layout',
      options: [
        { value: 'sv', label: 'Swedish' },
        { value: 'en', label: 'English' },
      ],
      get: (s) => okbLayout(s.phone.keyboard.layout === 'auto' ? null : s.phone.keyboard.layout, browserLanguages()),
      set: (layout) => ({ phone: { keyboard: { layout: layout as PhoneKeyboardLayout } } }),
    },
  ],
};

/**
 * Connection: the screen kept on, the automatic reconnect, the weather and
 * the character effects (`phone.wakeLock`, `phone.autoReconnect`;
 * `weather.enabled` and `weather.body`, two of the desktop's three switches
 * under Settings → Weather; there are no balloons on a phone). ADR 0136 §10,
 * §11, ADR 0217.
 */
export const CONNECTION_GROUP: SettingsGroup = {
  id: 'connection',
  title: 'Connection',
  rows: [
    {
      kind: 'toggle',
      id: 'wake-lock',
      label: 'Keep screen on while connected',
      get: (s) => s.phone.wakeLock,
      set: (wakeLock) => ({ phone: { wakeLock } }),
      available: () => canWakeLock(globalThis.navigator),
    },
    {
      kind: 'toggle',
      id: 'auto-reconnect',
      label: 'Reconnect automatically',
      get: (s) => s.phone.autoReconnect,
      set: (autoReconnect) => ({ phone: { autoReconnect } }),
    },
    {
      kind: 'toggle',
      id: 'weather',
      label: WEATHER_ROW.label,
      get: (s) => s.weather.enabled,
      set: (enabled) => ({ weather: { enabled } }),
    },
    {
      kind: 'toggle',
      id: 'body',
      label: BODY_ROW.label,
      get: (s) => s.weather.body,
      set: (body) => ({ weather: { body } }),
    },
  ],
  caption: 'Reconnects once when you come back to a lost link. MUME asks for your name and password as usual.',
};

/** The page's groups, top to bottom (ADR 0136 §10). */
export const SETTINGS_GROUPS: readonly SettingsGroup[] = [TEXT_GROUP, COMPASS_GROUP, KEYBOARD_GROUP, LENS_GROUP, PANES_GROUP, COMM_GROUP, CONNECTION_GROUP];

/** The groups that are there on this device. */
export function groupsShown(groups: readonly SettingsGroup[]): SettingsGroup[] {
  return groups.filter((g) => g.available?.() ?? true);
}

// ------------------------------------------------- Timers and Group (stage 52)

/** A switch row of the Timers settings (not the groups). */
const timersToggle = (id: string, label: string, key: 'headers' | 'timeText' | 'soonestFirst'): SettingsRow => ({
  kind: 'toggle',
  id,
  label,
  get: (s) => s.timers[key],
  set: (on) => ({ timers: { [key]: on } }),
});

/** The Timers pane's style choices, as the desktop gear's (pane-options-model.ts). */
export const TIMER_STYLE_OPTIONS: readonly { value: TimerStyle; label: string }[] = [
  { value: 'bars', label: 'Bars' },
  { value: 'circles', label: 'Circles' },
];
export const TIMER_LAYOUT_OPTIONS: readonly { value: TimerLayout; label: string }[] = [
  { value: 'flow', label: 'Flow' },
  { value: 'grid', label: 'Grid' },
];
export const TIMER_SIGNAL_OPTIONS: readonly { value: TimerSignal; label: string }[] = [
  { value: 'text', label: 'Time text' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'none', label: 'None' },
];
/** Grid columns: Auto, then 1 to 6 (`TIMER_COLS_MIN` … `TIMER_COLS_MAX`). */
export const TIMER_COLS_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) })),
];
export const TIMER_WARN_OPTIONS: readonly { value: string; label: string }[] = [10, 20, 30, 60].map((n) => ({ value: String(n), label: `${n}s` }));

/** Spells (the pane `timers`): how the pane draws (the desktop gear's `timers.*` keys). Colours are left to a computer. */
export const TIMERS_GROUP: SettingsGroup = {
  id: 'timers',
  title: 'Spells',
  rows: [
    {
      kind: 'seg',
      id: 'timers-style',
      label: 'Style',
      options: TIMER_STYLE_OPTIONS,
      get: (s) => s.timers.style,
      set: (style) => ({ timers: { style: style as TimerStyle } }),
    },
    {
      kind: 'seg',
      id: 'timers-layout',
      label: 'Layout',
      options: TIMER_LAYOUT_OPTIONS,
      get: (s) => s.timers.layout,
      set: (layout) => ({ timers: { layout: layout as TimerLayout } }),
    },
    {
      kind: 'pick',
      id: 'timers-cols',
      label: 'Grid columns',
      options: () => TIMER_COLS_OPTIONS.map((o) => ({ ...o })),
      get: (s) => String(s.timers.cols),
      set: (v) => ({ timers: { cols: v === 'auto' ? 'auto' : Number(v) } }),
    },
    timersToggle('timers-headers', 'Group headers', 'headers'),
    timersToggle('timers-time', 'Time text', 'timeText'),
    {
      kind: 'pick',
      id: 'timers-signal',
      label: 'Signal',
      options: () => TIMER_SIGNAL_OPTIONS.map((o) => ({ ...o })),
      get: (s) => s.timers.signal,
      set: (signal) => ({ timers: { signal: signal as TimerSignal } }),
    },
    {
      kind: 'pick',
      id: 'timers-warn',
      label: 'Warn at',
      options: () => TIMER_WARN_OPTIONS.map((o) => ({ ...o })),
      get: (s) => String(s.timers.warnAt),
      set: (v) => ({ timers: { warnAt: Number(v) as TimerWarnAt } }),
    },
    timersToggle('timers-soonest', 'Soonest first', 'soonestFirst'),
  ],
  caption: 'Grid columns apply to the Grid layout. Signal is how a timer that ends soon shows.',
};

/** The timer groups in the pane's order with their names (src/timers/entry.ts `TIMER_GROUPS`, `TIMER_GROUP_LABELS`). */
export const TIMER_GROUP_NAMES: readonly { id: TimerGroup; label: string }[] = [
  { id: 'herb', label: 'Herblores' },
  { id: 'sanct', label: 'Sanctuary' },
  { id: 'spell', label: 'Spells' },
  { id: 'buff', label: 'Buffs' },
  { id: 'debuff', label: 'Debuffs' },
  { id: 'stored', label: 'Stored' },
  { id: 'blind', label: 'Blinds' },
  { id: 'charm', label: 'Charmies' },
];

/** Timer groups: each shown or not (`timers.groups.<g>.enabled`, the desktop gear's switch). */
export const TIMER_GROUPS_GROUP: SettingsGroup = {
  id: 'timer-groups',
  title: 'Timer groups',
  rows: TIMER_GROUP_NAMES.map(
    (g): SettingsRow => ({
      kind: 'toggle',
      id: `timers-group-${g.id}`,
      label: g.label,
      get: (s) => s.timers.groups[g.id].enabled,
      set: (enabled) => ({ timers: { groups: { [g.id]: { enabled } } } }),
    }),
  ),
};

export const GROUP_NPC_OPTIONS: readonly { value: GroupNpcMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'labeled', label: 'Labeled' },
  { value: 'all', label: 'All' },
];
export const GROUP_AWAY_OPTIONS: readonly { value: GroupAwayMode; label: string }[] = [
  { value: 'room', label: 'Room name' },
  { value: 'dim', label: 'Dim only' },
];

/** Group: who the pane lists and how (the desktop gear's `group.*` keys). Colours are left to a computer. */
export const GROUP_GROUP: SettingsGroup = {
  id: 'group',
  title: 'Group',
  rows: [
    {
      kind: 'toggle',
      id: 'group-players',
      label: 'Show players',
      get: (s) => s.group.showPlayers,
      set: (showPlayers) => ({ group: { showPlayers } }),
    },
    {
      kind: 'pick',
      id: 'group-npcs',
      label: 'NPC visibility',
      options: () => GROUP_NPC_OPTIONS.map((o) => ({ ...o })),
      get: (s) => s.group.npcMode,
      set: (npcMode) => ({ group: { npcMode: npcMode as GroupNpcMode } }),
    },
    {
      kind: 'pick',
      id: 'group-away',
      label: 'Away members',
      options: () => GROUP_AWAY_OPTIONS.map((o) => ({ ...o })),
      get: (s) => s.group.away,
      set: (away) => ({ group: { away: away as GroupAwayMode } }),
    },
    {
      kind: 'toggle',
      id: 'group-fight',
      // The pane's own card; the phone's fight card over the game has its own switch (Panes, `phone.fightCard`).
      label: 'Fight card in the pane',
      get: (s) => s.group.fight,
      set: (fight) => ({ group: { fight } }),
    },
    {
      kind: 'toggle',
      id: 'group-tokens',
      // Each member's look as a round token (stage 80 §8).
      label: 'Tokens',
      get: (s) => s.group.tokens,
      set: (tokens) => ({ group: { tokens } }),
    },
  ],
};

/** The Character gear's poll choices (src/chrome/pane-options-model.ts, held equal by a unit test). */
export const CHARACTER_EVERY_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '10', label: '10 s' },
  { value: '30', label: '30 s' },
  { value: '60', label: '1 min' },
  { value: '300', label: '5 min' },
];
export const CHARACTER_POLL_ON_NAMES: readonly { key: keyof CharacterPollOn; label: string }[] = [
  { key: 'mood', label: 'Mood changes' },
  { key: 'position', label: 'Position changes' },
  { key: 'equipment', label: 'Wear or remove' },
  { key: 'affects', label: 'Affects start or end' },
  { key: 'herblore', label: 'Herblore started' },
];

/** Character: how often the card's values are fetched, and what fetches them at once (stage 77 F1). */
export const CHARACTER_FETCH_GROUP: SettingsGroup = {
  id: 'character-fetch',
  title: 'Fetch Stats and Lore',
  rows: [
    {
      kind: 'seg',
      id: 'character-every',
      label: 'Fetch every',
      options: CHARACTER_EVERY_OPTIONS,
      get: (s) => String(s.character.pollEvery),
      set: (v) => ({ character: { pollEvery: Number(v) as CharacterPollEvery } }),
    },
    ...CHARACTER_POLL_ON_NAMES.map(
      (r): SettingsRow => ({
        kind: 'toggle',
        id: `character-on-${r.key}`,
        label: r.label,
        get: (s) => s.character.pollOn[r.key],
        set: (on) => ({ character: { pollOn: { [r.key]: on } } }),
      }),
    ),
  ],
  caption: 'At once when: the switches. Only while the card shows.',
};

/** The Character gear's stone switches (src/chrome/pane-options-model.ts, held equal by a unit test). */
export const CHARACTER_STONE_NAMES: readonly { key: Exclude<keyof CharacterStones, 'spells'>; label: string }[] = [
  { key: 'buffs', label: 'Buffs' },
  { key: 'debuffs', label: 'Debuffs' },
  { key: 'herblores', label: 'Herblores' },
  { key: 'flags', label: 'Flags' },
  { key: 'sanctuary', label: 'Your sanctuary' },
];

/** The Spells mode's choices (src/chrome/pane-options-model.ts `SPELL_STONES_CHOICES`, held equal by a unit test). */
export const SPELL_STONES_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'always', label: 'Always' },
  { value: 'off', label: 'Off' },
];

/** Character: the stone groups the card shows (stage 77 F2a). */
export const CHARACTER_STONES_GROUP: SettingsGroup = {
  id: 'character-stones',
  title: 'Stones',
  rows: [
    ...CHARACTER_STONE_NAMES.map(
      (r): SettingsRow => ({
        kind: 'toggle',
        id: `character-stone-${r.key}`,
        label: r.label,
        get: (s) => s.character.stones[r.key],
        set: (on) => ({ character: { stones: { [r.key]: on } } }),
      }),
    ),
    {
      kind: 'seg',
      id: 'character-stone-spells',
      label: 'Spells',
      options: SPELL_STONES_OPTIONS,
      get: (s) => s.character.stones.spells,
      set: (v) => ({ character: { stones: { spells: v as SpellStonesMode } } }),
    },
  ],
  caption: 'Flags: poisoned, blind, snared, wounded, hungry, thirsty. Spells: Spells, Stored and Charmies; Auto while Spells is off in the strip.',
};

/** Character: your look (stage 80 part F: the look page) and its sharing with other players (part E; the picker's switch too). */
export const CHARACTER_LOOK_GROUP: SettingsGroup = {
  id: 'character-look',
  title: 'Look',
  rows: [
    { kind: 'look', id: 'character-look-open', label: 'Look…' },
    {
      kind: 'toggle',
      id: 'character-share-look',
      label: 'Show my look to other MUME Cockpit players',
      get: (s) => s.character.shareLook,
      set: (shareLook) => ({ character: { shareLook } }),
    },
  ],
  caption: 'Your race, sex and a library token. Your own images are never sent.',
};

export interface SettingsSubPage {
  id: string;
  title: string;
  groups: readonly SettingsGroup[];
}

/** The sub-pages a `link` row opens, by id. */
export const SETTINGS_PAGES: Readonly<Record<string, SettingsSubPage>> = {
  'timers-group': { id: 'timers-group', title: 'Spells and Group', groups: [TIMERS_GROUP, TIMER_GROUPS_GROUP, GROUP_GROUP] },
  character: { id: 'character', title: 'Character', groups: [CHARACTER_FETCH_GROUP, CHARACTER_STONES_GROUP, CHARACTER_LOOK_GROUP] },
};

/** The rows of a group that are there on this device. */
export function rowsShown(g: SettingsGroup): SettingsRow[] {
  return g.rows.filter((r) => r.kind !== 'toggle' || (r.available?.() ?? true));
}

// ------------------------------------------------------------------ pieces

/** Presses never move the DOM focus (no keyboard on a tap). */
const keepFocus = (e: MouseEvent): void => e.preventDefault();

/** A 24 × 24 line icon in the mockups' style. */
export function PhIcon(p: { d: string; small?: boolean; class?: string; children?: ComponentChildren }): VNode {
  return (
    <svg class={`wc-ph-ico${p.small ? ' is-small' : ''}${p.class ? ` ${p.class}` : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={p.d} />
      {p.children}
    </svg>
  );
}

export const ICON_CHEVRON = 'M9 6l6 6-6 6';
export const ICON_BACK = 'M15 6l-6 6 6 6';
const ICON_CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const ICON_UP = 'M6 15l6-6 6 6';
const ICON_DOWN = 'M6 9l6 6 6-6';

/** Two 44 px keys round a value. A key at its end is dimmed and does nothing. */
export function Stepper(p: {
  label: string;
  value: number;
  less: { text: string; label: string; on: boolean };
  more: { text: string; label: string; on: boolean };
  onStep(d: -1 | 1): void;
}): VNode {
  const key = (k: { text: string; label: string; on: boolean }, d: -1 | 1): VNode => (
    <button
      type="button"
      class={`wc-ph-step-key${d < 0 ? ' is-less' : ' is-more'}`}
      tabIndex={-1}
      aria-label={k.label}
      aria-disabled={k.on ? undefined : 'true'}
      onMouseDown={keepFocus}
      onClick={(e) => {
        e.stopPropagation();
        if (k.on) p.onStep(d);
      }}
    >
      {k.text}
    </button>
  );
  return (
    <div class="wc-ph-step" role="group" aria-label={p.label}>
      {key(p.less, -1)}
      <span class="wc-ph-step-val" aria-live="polite">
        {p.value}
      </span>
      {key(p.more, 1)}
    </div>
  );
}

function Row(p: {
  row: SettingsRow;
  s: S;
  update(patch: SettingsPatch): void;
  pick(row: SettingsRow): void;
  /** Opens a sub-page (a `link` row). */
  open(page: string): void;
  /** Opens the look page (a `look` row): null while there is no character to set it for. */
  look: (() => void) | null;
  fits(size: number): boolean;
}): VNode | null {
  const { row, s } = p;
  const { Seg, Toggle } = phoneControls();
  switch (row.kind) {
    case 'stepper': {
      const v = row.get(s);
      return (
        <div class="wc-ph-srow" data-row={row.id}>
          <span class="wc-ph-srow-t">{row.label}</span>
          <Stepper
            label={row.label}
            value={v}
            less={{ ...row.less, on: row.step(v, -1) !== v }}
            more={{ ...row.more, on: row.step(v, 1) !== v && (!row.screen || p.fits(row.step(v, 1))) }}
            onStep={(d) => p.update(row.set(row.step(v, d), s))}
          />
        </div>
      );
    }
    case 'seg':
      return (
        <div class="wc-ph-srow" data-row={row.id}>
          <span class="wc-ph-srow-t">{row.label}</span>
          <Seg label={row.label} options={row.options.map((o) => ({ ...o }))} value={row.get(s)} onChange={(v) => p.update(row.set(v, s))} />
        </div>
      );
    case 'toggle':
      return (
        <div class="wc-ph-srow" data-row={row.id}>
          <span class="wc-ph-srow-t">{row.label}</span>
          <Toggle label={row.label} on={row.get(s)} only="switch" onChange={(on) => p.update(row.set(on, s))} />
        </div>
      );
    case 'order': {
      const items = row.items(s);
      const key = (id: string, name: string, dir: -1 | 1, on: boolean): VNode => (
        <button
          type="button"
          class="wc-ph-move"
          data-move={dir < 0 ? 'up' : 'down'}
          tabIndex={-1}
          aria-label={`Move ${name} ${dir < 0 ? 'up' : 'down'}`}
          aria-disabled={on ? undefined : 'true'}
          onMouseDown={keepFocus}
          onClick={(e) => {
            e.stopPropagation();
            if (on) p.update(row.move(id, dir, s));
          }}
        >
          <PhIcon d={dir < 0 ? ICON_UP : ICON_DOWN} small />
        </button>
      );
      return (
        <>
          {items.map((it, i) => (
            <div key={it.id} class="wc-ph-srow is-order" data-row={row.id} data-item={it.id}>
              {key(it.id, it.label, -1, i > 0)}
              {key(it.id, it.label, 1, i < items.length - 1)}
              <span class="wc-ph-srow-t">{it.label}</span>
              <Toggle label={it.label} on={it.on} only="switch" onChange={(on) => p.update(row.toggle(it.id, on, s))} />
            </div>
          ))}
        </>
      );
    }
    case 'action': {
      const on = row.enabled(s);
      return (
        <button
          type="button"
          class="wc-ph-srow is-pick is-action"
          data-row={row.id}
          tabIndex={-1}
          aria-disabled={on ? undefined : 'true'}
          onMouseDown={keepFocus}
          onClick={(e) => {
            e.stopPropagation();
            if (on) p.update(row.run(s));
          }}
        >
          <span class="wc-ph-srow-t">{row.label}</span>
          <span class="wc-ph-srow-v">{row.value(s)}</span>
        </button>
      );
    }
    case 'look': {
      const look = p.look;
      return (
        <button
          type="button"
          class="wc-ph-srow is-pick is-action"
          data-row={row.id}
          tabIndex={-1}
          aria-disabled={look ? undefined : 'true'}
          onMouseDown={keepFocus}
          onClick={(e) => {
            e.stopPropagation();
            look?.();
          }}
        >
          <span class="wc-ph-srow-t">{row.label}</span>
          {!look && <span class="wc-ph-srow-v">No character yet</span>}
          <PhIcon d={ICON_CHEVRON} small class="wc-ph-chev" />
        </button>
      );
    }
    case 'link':
      return (
        <button
          type="button"
          class="wc-ph-srow is-pick"
          data-row={row.id}
          tabIndex={-1}
          onMouseDown={keepFocus}
          onClick={(e) => {
            e.stopPropagation();
            p.open(row.page);
          }}
        >
          <span class="wc-ph-srow-t">{row.label}</span>
          <PhIcon d={ICON_CHEVRON} small class="wc-ph-chev" />
        </button>
      );
    case 'pick': {
      const cur = row.get(s);
      const chosen = row.options(s).find((o) => o.value === cur);
      return (
        <button
          type="button"
          class="wc-ph-srow is-pick"
          data-row={row.id}
          tabIndex={-1}
          onMouseDown={keepFocus}
          onClick={(e) => {
            e.stopPropagation();
            p.pick(row);
          }}
        >
          <span class="wc-ph-srow-t">{row.label}</span>
          {chosen?.swatch !== undefined && <Swatch color={chosen.swatch} />}
          <span class="wc-ph-srow-v">{chosen?.label ?? cur}</span>
          <PhIcon d={ICON_CHEVRON} small class="wc-ph-chev" />
        </button>
      );
    }
  }
}

/** A pick option's colour chip (the input colour's options). */
function Swatch(p: { color: string }): VNode {
  return <span class="wc-ph-tint" style={{ '--ph-tint': p.color }} aria-hidden="true" />;
}

/** The list a `pick` row opens: one option per row, the chosen one checked. */
function PickList(p: { row: Extract<SettingsRow, { kind: 'pick' }>; s: S; choose(value: string): void }): VNode {
  const cur = p.row.get(p.s);
  return (
    <section class="wc-ph-grp" data-pick={p.row.id}>
      <span class="wc-ph-grp-t">{p.row.label}</span>
      <div class="wc-ph-card" role="radiogroup" aria-label={p.row.label}>
        {p.row.options(p.s).map((o) => (
          <button
            key={o.value}
            type="button"
            class={`wc-ph-srow is-pick${o.value === cur ? ' is-on' : ''}`}
            role="radio"
            aria-checked={o.value === cur ? 'true' : 'false'}
            data-opt={o.value}
            tabIndex={-1}
            onMouseDown={keepFocus}
            onClick={(e) => {
              e.stopPropagation();
              p.choose(o.value);
            }}
          >
            {o.swatch !== undefined && <Swatch color={o.swatch} />}
            <span class="wc-ph-srow-t">{o.label}</span>
            {o.value === cur && <PhIcon d={ICON_CHECK} small class="wc-ph-check" />}
          </button>
        ))}
      </div>
    </section>
  );
}

export interface SettingsPageProps {
  /** The live settings (the caller re-renders on a change). */
  s: S;
  settings: SettingsStore;
  groups?: readonly SettingsGroup[];
  /** Whether the game still fits the screen at a text size (a larger one is not offered otherwise). */
  fits?(size: number): boolean;
  /** The group to bring into view when the page opens (`#panes` opens at Panes). */
  focus?: string;
  /** Back: to the menu sheet, or to the game when the page was opened by a command. */
  onBack(): void;
  /** Tells the caller how Back is handled now: a pick list open takes it first. */
  backRef: { current: (() => boolean) | null };
  /** The look page (a `look` row opens it over the page; Back returns here). Absent: no `look` row. */
  lookPage?: LookPageRender;
  /** Your character's name for the look page; null before the game named it. */
  lookSelf?: () => string | null;
}

/** What the column shows over the page itself: a sub-page, or a pick list. */
type Level = { at: 'sub'; page: SettingsSubPage } | { at: 'pick'; row: Extract<SettingsRow, { kind: 'pick' }> } | { at: 'look'; name: string };

/**
 * The settings page: an iron band with Back, the hood, and the groups in a
 * column that scrolls. A `link` row swaps the column for its sub-page and a
 * `pick` row for its list; Back (the key, Esc) returns one level, to where
 * the column was scrolled when the level was opened.
 */
export function SettingsPage(p: SettingsPageProps): VNode {
  const [levels, setLevels] = useState<readonly Level[]>([]);
  const groups = p.groups ?? SETTINGS_GROUPS;
  const col = useRef<HTMLDivElement>(null);
  /** The column's scroll position at each level left behind, and the one to put back after the next render. */
  const scrolls = useRef<number[]>([]);
  const restore = useRef<number | null>(null);
  useEffect(() => {
    if (!p.focus) return;
    col.current?.querySelector(`[data-group="${p.focus}"]`)?.scrollIntoView({ block: 'start' });
  }, [p.focus]);
  // After the column's content changed, before it is painted: a new level starts at its top, a
  // level returned to stands where it was left.
  useLayoutEffect(() => {
    if (restore.current === null || !col.current) return;
    col.current.scrollTop = restore.current;
    restore.current = null;
  }, [levels]);
  const update = (patch: SettingsPatch): void => p.settings.update(patch);
  const push = (l: Level): void => {
    scrolls.current.push(col.current?.scrollTop ?? 0);
    restore.current = 0;
    setLevels([...levels, l]);
  };
  const pop = (): void => {
    restore.current = scrolls.current.pop() ?? 0;
    setLevels(levels.slice(0, -1));
  };
  const top = levels[levels.length - 1] ?? null;
  const selfName = p.lookSelf?.() ?? null;
  const sub = [...levels].reverse().find((l): l is Extract<Level, { at: 'sub' }> => l.at === 'sub')?.page ?? null;
  // Esc and the back gesture ask here first.
  p.backRef.current = () => {
    if (!top) return false;
    pop();
    return true;
  };
  const back = (): void => {
    if (top) pop();
    else p.onBack();
  };
  const section = (g: SettingsGroup): VNode => (
    <section key={g.id} class="wc-ph-grp" data-group={g.id}>
      <span class="wc-ph-grp-t">{g.title}</span>
      <div class="wc-ph-card">
        {rowsShown(g).filter((row) => row.kind !== 'look' || p.lookPage).map((row) => (
          <Row
            key={row.id}
            row={row}
            s={p.s}
            update={update}
            pick={(r) => r.kind === 'pick' && push({ at: 'pick', row: r })}
            open={(id) => {
              const page = SETTINGS_PAGES[id];
              if (page) push({ at: 'sub', page });
            }}
            look={selfName ? () => push({ at: 'look', name: selfName }) : null}
            fits={(size) => p.fits?.(size) ?? true}
          />
        ))}
      </div>
      {g.caption && <span class="wc-ph-cap">{g.caption}</span>}
    </section>
  );
  // The look page stands over the whole page; its Back, Cancel and Use come back here.
  if (top?.at === 'look' && p.lookPage) return p.lookPage({ who: { name: top.name, self: true }, done: pop });
  const title = sub ? sub.title : 'Settings';
  // Where Back leads: out of a list to its page, out of a sub-page to the settings.
  const backTo = !top ? 'Back' : levels.length > 1 && sub ? `Back to ${sub.title}` : 'Back to settings';
  return (
    <div class="wc-ph-page" role="dialog" aria-label={title} data-page={!top ? 'settings' : top.at === 'pick' ? `pick:${top.row.id}` : top.at === 'sub' ? `sub:${top.page.id}` : 'look'}>
      <div class="wc-ph-band">
        <button
          type="button"
          class="wc-ph-back"
          tabIndex={-1}
          aria-label={backTo}
          onMouseDown={keepFocus}
          onClick={(e) => {
            e.stopPropagation();
            back();
          }}
        >
          <PhIcon d={ICON_BACK} />
        </button>
      </div>
      <div class="wc-ph-page-body">
        <span class="wc-ph-hood">{title}</span>
        <div class="wc-ph-col" ref={col}>
          {top?.at === 'pick' ? (
            <PickList
              row={top.row}
              s={p.s}
              choose={(v) => {
                update(top.row.set(v, p.s));
                pop();
              }}
            />
          ) : (
            groupsShown(top?.at === 'sub' ? top.page.groups : groups).map(section)
          )}
        </div>
      </div>
    </div>
  );
}
