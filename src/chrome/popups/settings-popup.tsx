// The Settings popup (stage 30 S5, mockup 30a-3, ADR 0107): above the
// menu bar's Settings icon, five tabs of modern controls. Every change goes
// straight to the settings store and applies live (ADR 0010). The start
// page lost Options in stage 32 and the phone's ESC menu its Options pages
// in stage 55; the phone has its own settings page (src/phone). The pure
// helpers are in ../appearance-model.ts and ../weather-model.ts.
//
//   SETTINGS                                                   ×
//   Appearance  Text input  Mapper  Docks  Weather
//   Font              [DejaVu Sans Mono      v]
//   Size              ───●──────── 15 px
//   …
//
// - Every tab page is drawn, stacked in one grid cell, and only the chosen
//   one is visible: the popup keeps one width and the height of its
//   tallest page, so switching tabs never moves it. The last tab chosen is
//   kept while the page lives.
// - Appearance: font (`fontChoices`, a stored font that is not installed
//   shows as the one drawn, `effectiveFont`), size and padding (sliders),
//   font colour, background (`backgroundPatch`: a preset background sets
//   its font colour and palette), input colour, bold brightens, scrollback,
//   the 16-colour ANSI palette (a click on a swatch chooses it and puts
//   the keys in its hex field; its Picker button opens the browser's
//   colour picker), Reset palette, Reset appearance and a small live preview. A colour that
//   is not in a list is shown by its hex and kept (`colorChoices`).
// - Text input: auto-clear, autosuggest, cursor style, cursor blink.
// - Mapper: popups/mapper-settings.tsx (also the map pane's gear popup).
// - Docks (stage 83 part K, ADR 0178 addendum; it was a section of the
//   Panes popup): the one look of every dock, `dockLook`. Theme (only
//   while more than one is built), Colour (the seven pane tints, the Dock
//   popup's swatches), Border and Background. A docked pane's Dock button
//   opens the same four in its own popup (src/menubar/dock-look.ts).
// - Weather: three switches, none under another (ADR 0217). Weather, with
//   its categories under it (they dim while it is off) and Blue day sky
//   under Sky; Character effects; Balloons. A browser without
//   OffscreenCanvas is told so at the first two.

import type { RefObject, VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  CURSOR_STYLES,
  type CursorStyle,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  PADDING_MAX,
  PADDING_MIN,
  PADDING_STEP,
  SCROLLBACK_CHOICES,
  type WeatherSettings,
} from '../../settings';
import { DOCK_BACKGROUNDS, type AppearanceSettings, type DockBackground, type DockTheme, type FontId } from '../../settings/types';
import { BUILT_DOCK_THEMES, DOCK_THEME_LABELS } from '../../layout/dock-themes/built';
import { PANE_COLORS, type PaneColor } from '../../layout/types';
import { DOCK_BG_LABELS, dockLookRows, setDockLook, tintToken } from '../../menubar/dock-look';
import { inputColor } from '../../theme/apply';
import { FONTS, effectiveFont, fontChoices } from '../../theme/fonts';
import {
  ANSI_NAMES,
  DOS_PALETTE,
  INPUT_COLORS,
  INPUT_COLOR_IDS,
  type NamedColor,
  PANE_TINTS,
  TERMINAL_BG_PRESETS,
  TERMINAL_FG_PRESETS,
  backgroundPatch,
  backgroundTheme,
  presetName,
} from '../../theme/presets';
import { weatherAvailable } from '../../weather/support';
import {
  PREVIEW,
  PREVIEW_AFTER,
  PREVIEW_ECHO,
  PREVIEW_PROMPT,
  type PreviewLine,
  colorChoices,
  groupDigits,
  parseHex,
} from '../appearance-model';
import { BALLOONS_ROW, BODY_ROW, DAY_SKY_HELP, WEATHER_ROW, WEATHER_ROWS, WEATHER_UNSUPPORTED } from '../weather-model';
import { useServices, useSettings } from '../kit/hooks';
import { type Choice, type DropdownOption, Dropdown, GhostButton, Row, Segmented, Slider, SwatchGrid, Tabs, Toggle, stepIndex } from './controls';
import { MapperSettings } from './mapper-settings';
import { type PopupPlace, PopupPanel, useHold } from './panel';

export type SettingsTab = 'appearance' | 'input' | 'mapper' | 'docks' | 'weather';

export const SETTINGS_TABS: readonly Choice<SettingsTab>[] = [
  { value: 'appearance', label: 'Appearance' },
  { value: 'input', label: 'Text input' },
  { value: 'mapper', label: 'Mapper' },
  { value: 'docks', label: 'Docks' },
  { value: 'weather', label: 'Weather' },
];

/** The tab chosen last (kept while the page lives). */
let lastTab: SettingsTab = 'appearance';

/** `steel` → `Steel`, `bright black` → `Bright black`. */
export const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/**
 * A colour list's options: the presets by name, with an off-palette value
 * first by its hex (as `colorChoices` cycles them), so it shows and stays.
 */
export function colorOptions(presets: readonly NamedColor[], cur: string): DropdownOption<string>[] {
  return colorChoices(presets, cur).map((hex) => ({ value: hex, label: capital(presetName(presets, hex) ?? hex), swatch: hex }));
}

/** The scrollback choices, with a stored value outside them kept. */
export function scrollbackOptions(cur: number): DropdownOption<number>[] {
  const list = SCROLLBACK_CHOICES.includes(cur) ? SCROLLBACK_CHOICES : [...SCROLLBACK_CHOICES, cur].sort((a, b) => a - b);
  return list.map((n) => ({ value: n, label: `${groupDigits(n)} lines` }));
}

export const CURSOR_CHOICES: readonly Choice<CursorStyle>[] = CURSOR_STYLES.map((c) => ({
  value: c,
  label: c === 'beam' ? 'Bar' : capital(c),
}));

export interface SettingsPopupProps {
  place: PopupPlace;
  onClose: () => void;
}

export function SettingsPopup(p: SettingsPopupProps): VNode {
  const [tab, setTabState] = useState<SettingsTab>(lastTab);
  const setTab = (t: SettingsTab): void => {
    lastTab = t;
    setTabState(t);
  };
  const pages: Record<SettingsTab, () => VNode> = {
    appearance: () => <AppearancePage />,
    input: () => <TextInputPage />,
    mapper: () => <MapperSettings />,
    docks: () => <DocksPage />,
    weather: () => <WeatherPage />,
  };
  return (
    <PopupPanel cls="wc-sp-settings" label="Settings" title="Settings" place={p.place} onClose={p.onClose}>
      <Tabs label="Settings" value={tab} tabs={SETTINGS_TABS} onChange={setTab} />
      <div class="wc-sp-body">
        {SETTINGS_TABS.map((t) => (
          <div
            class={`wc-sp-page${t.value === tab ? '' : ' is-off'}`}
            role="tabpanel"
            aria-label={t.label}
            aria-hidden={t.value === tab ? undefined : 'true'}
            data-page={t.value}
          >
            {pages[t.value]()}
          </div>
        ))}
      </div>
    </PopupPanel>
  );
}

// ----------------------------------------------------------- appearance

function AppearancePage(): VNode {
  const { settings } = useServices();
  const s = useSettings();
  const a = s.appearance;
  const hold = useHold();
  const [sel, setSel] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const palWrap = useRef<HTMLSpanElement>(null);
  const hexInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (noteTimer.current && clearTimeout(noteTimer.current)), []);

  const set = (patch: Partial<AppearanceSettings>): void => settings.update({ appearance: patch });
  const setAnsi = (i: number, hex: string): void =>
    settings.update((d) => {
      d.appearance.ansi[i] = hex;
    });
  const flash = (text: string): void => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(''), 3000);
  };

  // A swatch chooses the colour and puts the keys in its hex field. The
  // browser's own picker opens only from the Picker button: it is a native
  // window that holds the keys while open, so the hex field could not be
  // typed in beside it (owner, 30c).
  const choose = (i: number): void => {
    setSel(i);
    // After the render that shows the field (and its new value).
    requestAnimationFrame(() => {
      const f = hexInput.current;
      if (!f) return;
      f.focus({ preventScroll: true });
      f.select();
    });
  };
  // The browser's colour picker, laid over the chosen swatch so it opens there.
  const openPicker = (): void => {
    const i = sel;
    const input = picker.current;
    const wrap = palWrap.current;
    if (i === null || !input || !wrap) return;
    const el = wrap.querySelectorAll<HTMLElement>('.wc-ck-pc')[i];
    if (el) {
      const r = el.getBoundingClientRect();
      const w = wrap.getBoundingClientRect();
      input.style.left = `${r.left - w.left}px`;
      input.style.top = `${r.top - w.top}px`;
      input.style.width = `${r.width}px`;
      input.style.height = `${r.height}px`;
    }
    input.value = settings.get().appearance.ansi[i]!;
    try {
      if (typeof input.showPicker === 'function') input.showPicker();
      else input.click();
    } catch {
      input.click();
    }
  };

  const font = effectiveFont(a.font);
  const fonts: DropdownOption<FontId>[] = fontChoices().map((id) => ({
    value: id,
    label: FONTS[id].label,
    // Each name in its own font (owner, 30c): opening the list fetches the
    // families' regular files once (about 1.3 MB in all), then they are cached.
    font: FONTS[id].stack,
  }));
  const inputs: DropdownOption<(typeof INPUT_COLOR_IDS)[number]>[] = INPUT_COLOR_IDS.map((id) => ({
    value: id,
    label: INPUT_COLORS[id].label,
    swatch: inputColor(id, a.bg),
  }));
  const names = ANSI_NAMES.map(capital);
  return (
    <div class="wc-sp-appearance">
      <Row label="Font">
        <Dropdown label="Font" value={font} options={fonts} onChange={(f) => set({ font: f })} />
      </Row>
      <Row label="Size">
        <Slider label="Size" value={a.size} min={FONT_SIZE_MIN} max={FONT_SIZE_MAX} unit="px" onHold={hold} onChange={(size) => set({ size })} />
      </Row>
      <Row label="Padding">
        <Slider
          label="Padding"
          value={a.padding}
          min={PADDING_MIN}
          max={PADDING_MAX}
          step={PADDING_STEP}
          unit="px"
          onHold={hold}
          onChange={(padding) => set({ padding })}
        />
      </Row>
      <Row label="Font colour">
        <Dropdown label="Font colour" value={a.fg.toLowerCase()} options={colorOptions(TERMINAL_FG_PRESETS, a.fg)} onChange={(fg) => set({ fg })} />
      </Row>
      <Row label="Background">
        <Dropdown
          label="Background"
          value={a.bg.toLowerCase()}
          options={colorOptions(TERMINAL_BG_PRESETS, a.bg)}
          onChange={(bg) => set(backgroundPatch(settings.get().appearance.bg, bg))}
        />
      </Row>
      <Row label="Input colour">
        <Dropdown label="Input colour" value={a.inputColor} options={inputs} onChange={(inputColor) => set({ inputColor })} />
      </Row>
      <Row label="Bold brightens colours">
        <Toggle label="Bold brightens colours" on={a.boldBright} onChange={(boldBright) => set({ boldBright })} />
      </Row>
      <Row label="Scrollback">
        <Dropdown
          label="Scrollback"
          value={s.output.scrollback}
          options={scrollbackOptions(s.output.scrollback)}
          onChange={(scrollback) => settings.update({ output: { scrollback } })}
        />
      </Row>
      <Row
        label="ANSI palette"
        top
        help={sel === null ? 'Click a colour to change it' : `${sel} ${names[sel]}`}
        class="wc-sp-palrow"
      >
        <span class="wc-sp-palw" ref={palWrap}>
          <SwatchGrid label="ANSI palette" colors={a.ansi} names={names} selected={sel} onPick={choose} />
          <input
            ref={picker}
            type="color"
            class="wc-sp-picker"
            tabIndex={-1}
            aria-hidden="true"
            onInput={(e) => {
              const hex = parseHex((e.currentTarget as HTMLInputElement).value);
              if (sel !== null && hex) setAnsi(sel, hex);
            }}
          />
          {/* Its room is kept while no colour is chosen, so choosing one does not move the popup. */}
          {/* Keyed by the colour, so the field starts with its value and the
              selection made when it is chosen is not reset by a later sync. */}
          <HexField
            key={sel ?? -1}
            index={sel ?? 0}
            value={a.ansi[sel ?? 0]!}
            shown={sel !== null}
            inputRef={hexInput}
            onSet={(hex) => sel !== null && setAnsi(sel, hex)}
            onPicker={openPicker}
          />
        </span>
      </Row>
      <Preview />
      <div class="wc-ck-btns wc-ck-foot">
        <span class="wc-ck-note" aria-live="polite">
          {note}
        </span>
        <GhostButton
          class="wc-sp-resetpal"
          onClick={() => {
            set({ ansi: (backgroundTheme(settings.get().appearance.bg)?.ansi ?? DOS_PALETTE).slice() });
            flash('Palette reset.');
          }}
        >
          Reset palette
        </GhostButton>
        <GhostButton
          class="wc-sp-reset"
          onClick={() => {
            settings.update({ appearance: settings.defaults().appearance });
            setSel(null);
            flash('Appearance reset.');
          }}
        >
          Reset appearance
        </GhostButton>
      </div>
    </div>
  );
}

/**
 * A palette colour as `#rrggbb`: a full hex applies as typed; `#rgb` on
 * Enter or when the field is left. The Picker button beside it opens the
 * browser's colour picker for the same colour.
 */
function HexField(p: {
  index: number;
  value: string;
  shown: boolean;
  inputRef: RefObject<HTMLInputElement>;
  onSet: (hex: string) => void;
  onPicker: () => void;
}): VNode {
  const [draft, setDraft] = useState(p.value);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(p.value);
    setBad(false);
  }, [p.value, p.index]);
  const commit = (): void => {
    const hex = parseHex(draft);
    if (!hex) return setBad(true);
    setBad(false);
    setDraft(hex);
    if (hex !== p.value.toLowerCase()) p.onSet(hex);
  };
  return (
    <span class={`wc-sp-hexrow${p.shown ? '' : ' is-off'}`} aria-hidden={p.shown ? undefined : 'true'}>
      <input
        ref={p.inputRef}
        type="text"
        class={`wc-ck-hex${bad ? ' is-bad' : ''}`}
        value={draft}
        maxLength={7}
        spellcheck={false}
        autocomplete="off"
        aria-label={`ANSI colour ${p.index}`}
        aria-invalid={bad ? 'true' : undefined}
        onInput={(e) => {
          const v = (e.currentTarget as HTMLInputElement).value;
          setDraft(v);
          setBad(false);
          if (/^#?[0-9a-f]{6}$/i.test(v.trim())) {
            const hex = parseHex(v)!;
            if (hex !== p.value.toLowerCase()) p.onSet(hex);
          }
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          e.stopPropagation();
          commit();
        }}
        onBlur={commit}
      />
      <GhostButton class="wc-sp-pick" onClick={p.onPicker} label={`Pick ANSI colour ${p.index}`}>
        Picker…
      </GhostButton>
      <span class="wc-ck-hint">{bad ? 'Use #rrggbb' : '#rrggbb'}</span>
    </span>
  );
}

/** The sample lines in the terminal's colours, font and background. */
function Preview(): VNode {
  const line = ([text, ansi, bold = 0]: PreviewLine): VNode => {
    const color = ansi === null ? 'var(--term-fg)' : `var(--ansi-${ansi})`;
    return (
      <div class="wc-sp-pl">
        {bold > 0 && <span class="wc-bold wc-f1">{text.slice(0, bold)}</span>}
        <span style={{ color }}>{bold > 0 ? text.slice(bold) : text}</span>
      </div>
    );
  };
  return (
    <div class="wc-sp-preview" aria-label="Preview">
      {PREVIEW.map(line)}
      <div class="wc-sp-pl">
        <span style={{ color: 'var(--term-fg)' }}>{PREVIEW_PROMPT}</span>
        <span style={{ color: 'var(--term-echo)' }}>{PREVIEW_ECHO}</span>
      </div>
      {PREVIEW_AFTER.map(line)}
    </div>
  );
}

// ----------------------------------------------------------- text input

function TextInputPage(): VNode {
  const { settings } = useServices();
  const s = useSettings();
  const { input, appearance: a } = s;
  return (
    <div class="wc-sp-input">
      <Row label="Auto-clear input">
        <Toggle label="Auto-clear input" on={input.autoClear} onChange={(autoClear) => settings.update({ input: { autoClear } })} />
      </Row>
      <Row label="Autosuggest">
        <Toggle label="Autosuggest" on={input.autosuggest} onChange={(autosuggest) => settings.update({ input: { autosuggest } })} />
      </Row>
      <Row label="Cursor style">
        <Segmented
          label="Cursor style"
          value={a.cursorStyle}
          options={CURSOR_CHOICES}
          onChange={(cursorStyle) => settings.update({ appearance: { cursorStyle } })}
        />
      </Row>
      <Row label="Cursor blink">
        <Toggle label="Cursor blink" on={a.cursorBlink} onChange={(cursorBlink) => settings.update({ appearance: { cursorBlink } })} />
      </Row>
    </div>
  );
}

// ---------------------------------------------------------------- docks

export const DOCK_THEME_CHOICES: readonly Choice<DockTheme>[] = BUILT_DOCK_THEMES.map((t) => ({ value: t, label: DOCK_THEME_LABELS[t] }));
export const DOCK_BG_CHOICES: readonly Choice<DockBackground>[] = DOCK_BACKGROUNDS.map((b) => ({ value: b, label: DOCK_BG_LABELS[b] }));

/** The seven pane tints as swatches, one chosen (`role=radiogroup`; ←→ pick the next). The Dock popup's look (menubar.css `.wc-dk-sw`). */
function TintSwatches(p: { value: PaneColor; onChange: (c: PaneColor) => void; label: string }): VNode {
  const ref = useRef<HTMLSpanElement>(null);
  const at = PANE_COLORS.indexOf(p.value);
  const onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.key === 'ArrowUp' || e.key === 'ArrowDown') return;
    const next = stepIndex(e.key, Math.max(0, at), PANE_COLORS.length);
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    p.onChange(PANE_COLORS[next]!);
    ref.current?.querySelectorAll<HTMLElement>('.wc-dk-sw')[next]?.focus({ preventScroll: true });
  };
  return (
    <span class="wc-dk-sws" role="radiogroup" aria-label={p.label} ref={ref} onKeyDown={onKey}>
      {PANE_COLORS.map((c, i) => {
        const on = i === at;
        return (
          <button
            type="button"
            role="radio"
            class={`wc-dk-sw${on ? ' is-on' : ''}`}
            aria-checked={on ? 'true' : 'false'}
            aria-label={PANE_TINTS[c].label}
            title={PANE_TINTS[c].label}
            tabIndex={on || (at < 0 && i === 0) ? 0 : -1}
            data-value={c}
            style={{ '--sw-bg': `var(--pane-bg-${tintToken(c)})`, '--sw-ink': `var(--pane-border-${tintToken(c)})` }}
            onClick={(e) => {
              e.stopPropagation();
              p.onChange(c);
            }}
          >
            <i />
          </button>
        );
      })}
    </span>
  );
}

/** The look of every dock at once (ADR 0178): the rows of the Dock popup, as a settings page. */
function DocksPage(): VNode {
  const { settings } = useServices();
  const l = useSettings().dockLook;
  const rows = dockLookRows();
  return (
    <div class="wc-sp-docks">
      <p class="wc-sp-dk-note">The look of every dock. A floating pane keeps its own colour, frame and glass.</p>
      {rows.includes('theme') && (
        <Row label="Theme" class="wc-sp-dk-theme">
          <Segmented label="Theme" value={l.theme} options={DOCK_THEME_CHOICES} onChange={(theme) => setDockLook(settings, { theme })} />
        </Row>
      )}
      <Row label="Colour" class="wc-sp-dk-color">
        <TintSwatches label="Colour" value={l.color} onChange={(color) => setDockLook(settings, { color })} />
      </Row>
      <Row label="Border" top help="The edge toward the game text and the lines between panes" class="wc-sp-dk-border">
        <Toggle label="Border" on={l.border} onChange={(border) => setDockLook(settings, { border })} />
      </Row>
      <Row label="Background" top help="Themed is the theme's own surface; Clear is none" class="wc-sp-dk-background">
        <Segmented label="Background" value={l.background} options={DOCK_BG_CHOICES} onChange={(background) => setDockLook(settings, { background })} />
      </Row>
    </div>
  );
}

// -------------------------------------------------------------- weather

function WeatherPage(): VNode {
  const { settings } = useServices();
  const w = useSettings().weather;
  const flip = (k: Exclude<keyof WeatherSettings, 'apart' | 'rested' | 'woken' | 'scenery' | 'life'>, on: boolean): void =>
    settings.update((d) => {
      d.weather[k] = on;
    });
  const available = weatherAvailable();
  return (
    <div class="wc-sp-weather">
      <Row label={WEATHER_ROW.label} top help={available ? WEATHER_ROW.help : WEATHER_UNSUPPORTED} class="wc-sp-master">
        <Toggle label={WEATHER_ROW.label} on={w.enabled} onChange={(on) => flip('enabled', on)} />
      </Row>
      <div class="wc-sp-wxrows">
        {WEATHER_ROWS.map((r) => (
          <>
            <Row label={r.label} top help={r.help} dim={!w.enabled} class={`wc-sp-wx-${r.key} is-sub`}>
              <Toggle label={r.label} on={w[r.key]} onChange={(on) => flip(r.key, on)} />
            </Row>
            {r.key === 'sky' && (
              <Row label="Blue day sky" top help={DAY_SKY_HELP} dim={!w.enabled || !w.sky} class="wc-sp-wx-daySky is-sub is-sub2">
                <Toggle label="Blue day sky" on={w.daySky} onChange={(on) => flip('daySky', on)} />
              </Row>
            )}
          </>
        ))}
      </div>
      <Row label={BODY_ROW.label} top help={available ? BODY_ROW.help : WEATHER_UNSUPPORTED} class="wc-sp-master wc-sp-wx-body">
        <Toggle label={BODY_ROW.label} on={w.body} onChange={(on) => flip('body', on)} />
      </Row>
      <Row label={BALLOONS_ROW.label} top help={BALLOONS_ROW.help} class="wc-sp-master wc-sp-wx-balloons">
        <Toggle label={BALLOONS_ROW.label} on={w.balloons} onChange={(on) => flip('balloons', on)} />
      </Row>
    </div>
  );
}
