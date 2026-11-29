// The pane settings' logic (Inv §2.7.6, §2.6.3, §2.3; ADR 0107): what the
// panes' gear popups (popups/pane-settings.tsx) show and do. (The old
// Options → Panes pages shared it until stage 55.) No UI
// here; every change goes to the settings store at once (ADR 0010).
//
// - Comm: the ten fixed channels with their label and colour, and the
//   sparse filter toggle (missing = on, `false` = off). The filters
//   choose the channels Public shows (ADR 0134); `npcs` whether Public
//   shows NPCs' talk.
// - Timers (ADR 0122): the choices of the look and ending-soon settings
//   and the per-group patch.
// - Group: the NPC visibility and away labels, the vital colours, and
//   `setGroup` for every other Group setting.
// - Character (stage 77): the height choices and `setCharacter`.
// - Colours (ADR 0122): a colour setting's name.

import { COMM_CHANNEL_ORDER, DEFAULT_CAPTIONS, channelColor, channelEnabled, channelLabel } from '../gmcp/comm';
import {
  COMM_CHAT_WINDOWS,
  type ColorSetting,
  type CommChatWindow,
  GROUP_AWAY_MODES,
  GROUP_NPC_MODES,
  type GroupAwayMode,
  type GroupNpcMode,
  type SettingsStore,
  TIMER_COLS_MAX,
  TIMER_COLS_MIN,
  TIMER_GROUP_LAYOUTS,
  TIMER_LAYOUTS,
  TIMER_SIGNALS,
  TIMER_STYLES,
  TIMER_WARN_CHOICES,
  type TimerCols,
  type TimerGroupLayout,
  type TimerGroupSettings,
  type TimerLayout,
  type TimerSignal,
  type TimerStyle,
  type TimerWarnAt,
  type TimersSettings,
} from '../settings';
import { PICKER_COLORS } from '../panes/palette';
import type { CharacterHeight, CharacterPollOn, CharacterSettings, CharacterStones, GroupSettings, SpellStonesMode } from '../settings/types';
import type { TimerGroup } from '../timers/entry';

// ------------------------------------------------------------------ comm

/** One channel row: its name, label, colour and whether it is shown. */
export interface CommChannelRow {
  name: string;
  label: string;
  color: string;
  on: boolean;
}

/** The ten channels in the fixed order, as `filters` has them. */
export function commChannelRows(filters: Readonly<Record<string, boolean>>): CommChannelRow[] {
  return COMM_CHANNEL_ORDER.map((name) => ({
    name,
    label: channelLabel({ name, caption: DEFAULT_CAPTIONS[name] ?? '' }),
    color: channelColor(name),
    on: channelEnabled(filters, name),
  }));
}

/** Shows channel `name` (`on`) or hides it; the filters stay sparse. */
export function setCommChannel(settings: SettingsStore, name: string, on: boolean): void {
  settings.update((d) => {
    if (on) delete d.comm.filters[name];
    else d.comm.filters[name] = false;
  });
}

/** Public shows NPCs' talk (`on`) or not. */
export function setCommNpcs(settings: SettingsStore, on: boolean): void {
  settings.update({ comm: { npcs: on } });
}

/** "Show chats active in the last …" (ADR 0134): the choices and their labels. */
export const COMM_CHAT_WINDOW_CHOICES: readonly { value: string; label: string }[] = COMM_CHAT_WINDOWS.map((w) => ({
  value: String(w),
  label: w === 'all' ? 'All' : `${w} min`,
}));

/** The chat window from a choice's value. */
export function chatWindowOf(v: string): CommChatWindow {
  return v === 'all' ? 'all' : (COMM_CHAT_WINDOWS.find((w) => String(w) === v) ?? 30);
}

/** Sets the chat window. */
export function setChatWindow(settings: SettingsStore, w: CommChatWindow): void {
  settings.update({ comm: { chatWindow: w } });
}

// ---------------------------------------------------------------- timers

export const TIMER_STYLE_LABEL: Readonly<Record<TimerStyle, string>> = { bars: 'Bars', circles: 'Circles' };
export const TIMER_LAYOUT_LABEL: Readonly<Record<TimerLayout, string>> = { flow: 'Flow', grid: 'Grid' };
export const TIMER_GROUP_LAYOUT_LABEL: Readonly<Record<TimerGroupLayout, string>> = { default: 'Default', flow: 'Flow', grid: 'Grid' };
export const TIMER_SIGNAL_LABEL: Readonly<Record<TimerSignal, string>> = { text: 'Time text', pulse: 'Pulse', none: 'None' };

const choices = <T extends string>(xs: readonly T[], label: Readonly<Record<T, string>>): readonly { value: T; label: string }[] =>
  xs.map((value) => ({ value, label: label[value] }));

export const TIMER_STYLE_CHOICES = choices(TIMER_STYLES, TIMER_STYLE_LABEL);
export const TIMER_LAYOUT_CHOICES = choices(TIMER_LAYOUTS, TIMER_LAYOUT_LABEL);
export const TIMER_GROUP_LAYOUT_CHOICES = choices(TIMER_GROUP_LAYOUTS, TIMER_GROUP_LAYOUT_LABEL);
export const TIMER_SIGNAL_CHOICES = choices(TIMER_SIGNALS, TIMER_SIGNAL_LABEL);

/** Warn at, as strings (a segmented control's values). */
export const TIMER_WARN_OPTIONS: readonly { value: string; label: string }[] = TIMER_WARN_CHOICES.map((n) => ({ value: String(n), label: `${n}s` }));

/** The grid column choices: Auto, then 1–6. */
export const TIMER_COLS_CHOICES: readonly TimerCols[] = [
  'auto',
  ...Array.from({ length: TIMER_COLS_MAX - TIMER_COLS_MIN + 1 }, (_, i) => TIMER_COLS_MIN + i),
];

/** A column choice's label. */
export const colsLabel = (c: TimerCols): string => (c === 'auto' ? 'Auto' : String(c));

/** Writes `patch` into the Timers settings (not the groups). */
export function setTimers(settings: SettingsStore, patch: Partial<Omit<TimersSettings, 'groups'>>): void {
  settings.update({ timers: patch });
}

/** Warn at from a segmented value. */
export const warnAtOf = (v: string): TimerWarnAt => (TIMER_WARN_CHOICES.find((n) => String(n) === v) ?? 20);

/** Writes `patch` into timer group `g`. */
export function patchTimerGroup(settings: SettingsStore, g: TimerGroup, patch: Partial<TimerGroupSettings>): void {
  settings.update({ timers: { groups: { [g]: patch } } });
}

// ----------------------------------------------------------------- group

export const NPC_MODE_LABEL: Readonly<Record<GroupNpcMode, string>> = {
  off: 'Off',
  labeled: 'Labeled',
  all: 'All',
};

/** The NPC visibility choices in order. */
export const NPC_MODE_CHOICES: readonly { value: GroupNpcMode; label: string }[] = GROUP_NPC_MODES.map((value) => ({
  value,
  label: NPC_MODE_LABEL[value],
}));

/** The Away members labels (ADR 0122). */
export const AWAY_MODE_LABEL: Readonly<Record<GroupAwayMode, string>> = {
  room: 'Room name',
  dim: 'Dim only',
};

/** The Away members choices in order. */
export const AWAY_MODE_CHOICES: readonly { value: GroupAwayMode; label: string }[] = GROUP_AWAY_MODES.map((value) => ({
  value,
  label: AWAY_MODE_LABEL[value],
}));

/** The vital bars with a colour setting, in the pane's order. */
export const VITAL_COLOR_ROWS: readonly { key: 'hp' | 'mana' | 'mp'; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'mana', label: 'Mana' },
  { key: 'mp', label: 'Moves' },
];

/** Writes `patch` into the Group settings (not the colours). */
export function setGroup(settings: SettingsStore, patch: Partial<Omit<GroupSettings, 'colors'>>): void {
  settings.update({ group: patch });
}

export const CHARACTER_HEIGHT_CHOICES: readonly { value: CharacterHeight; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'large', label: 'Large' },
  { value: 'medium', label: 'Medium' },
];

/** The info poll's repeat (`character.pollEvery`, seconds) as the gear's choices. */
export const CHARACTER_POLL_EVERY_CHOICES: readonly { value: string; label: string }[] = [
  { value: '10', label: '10 s' },
  { value: '30', label: '30 s' },
  { value: '60', label: '1 min' },
  { value: '300', label: '5 min' },
];

/** The info poll's events (`character.pollOn`), each a switch. */
export const CHARACTER_POLL_ON_ROWS: readonly { key: keyof CharacterPollOn; label: string }[] = [
  { key: 'mood', label: 'Mood changes' },
  { key: 'position', label: 'Position changes' },
  { key: 'equipment', label: 'Wear or remove' },
  { key: 'affects', label: 'Affects start or end' },
  { key: 'herblore', label: 'Herblore started' },
];

/** The stone groups that are a switch (all of `character.stones` but the Spells mode). */
export type CharacterStoneSwitch = { [K in keyof CharacterStones]: CharacterStones[K] extends boolean ? K : never }[keyof CharacterStones];

/** The card's stone groups (`character.stones`, stage 77 F2a), each a switch. */
export const CHARACTER_STONE_ROWS: readonly { key: CharacterStoneSwitch; label: string; help?: string }[] = [
  { key: 'buffs', label: 'Buffs' },
  { key: 'debuffs', label: 'Debuffs' },
  { key: 'herblores', label: 'Herblores', help: 'And the + that starts one' },
  { key: 'flags', label: 'Flags', help: 'Poisoned, blind, snared, wounded, hungry, thirsty' },
  { key: 'sanctuary', label: 'Your sanctuary' },
];

/** The Spells pane's groups as stones (`character.stones.spells`, stage 86). */
export const SPELL_STONES_CHOICES: readonly { value: SpellStonesMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'always', label: 'Always' },
  { value: 'off', label: 'Off' },
];
export const SPELL_STONES_LABEL = 'Spells';
export const SPELL_STONES_HELP = 'Auto: while the Spells pane is closed';

/** Writes `patch` into the Character settings. */
export function setCharacter(settings: SettingsStore, patch: Partial<CharacterSettings>): void {
  settings.update({ character: patch });
}

/** Writes one vital's colour setting. */
export function setVitalColor(settings: SettingsStore, key: 'hp' | 'mana' | 'mp', color: ColorSetting): void {
  settings.update({ group: { colors: { [key]: color } } });
}

// ---------------------------------------------------------------- colours

/** A colour setting's name: Auto, a picker colour's name, or the hex. */
export function colorName(c: ColorSetting): string {
  if (c === 'auto') return 'Auto';
  return PICKER_COLORS.find((p) => p.hex.toLowerCase() === c.toLowerCase())?.label ?? c.toLowerCase();
}
