// The appearance settings the window draws with itself (app/src/look.rs):
// the game text's colours, the input line's, the size of the letters.

import type { Settings } from '../../src/settings/types';
import { boldFg, themeColors } from '../../src/theme/apply';
import { hexToRgb, isLight, normalizeHex, rgbToHex } from '../../src/theme/color';
import { type FontInfo, fontInfo } from '../../src/theme/fonts';
import { DEFAULT_INPUT_COLOR, INPUT_COLORS } from '../../src/theme/presets';

/** A family's files in public/fonts, those asked first first (none: Hack, which the window has), and its sizes. */
export interface FontFiles {
  regular: string[];
  bold: string[];
  advance: number;
  block: number;
  margin: number;
}
export function fontFiles(f: FontInfo): FontFiles {
  const of = (w: 'regular' | 'bold'): string[] => (f.family === 'Hack' ? [] : [...(f.overrides ?? []).map((o) => o[w]), f[w] ?? f.regular!, ...(f.fallbacks ?? []).map((o) => o[w])]);
  return { regular: of('regular'), bold: of('bold'), advance: f.advanceEm, block: f.blockEm, margin: f.cellMargin ?? 0 };
}

/** What our own lines in the game text are coloured by (src/theme/apply.ts `themeColors`), in the window's order. */
const OWN = ['item', 'body', 'note', 'syn-cmd', 'syn-brace', 'syn-delim', 'syn-var', 'syn-code', 'section', 'title', 'active', 'hint', 'err', 'yellow'] as const;
export type OwnColor = (typeof OWN)[number] | 'fg';
/** Such a colour, as the window knows it (app/src/look.rs `FG`, `OWN`): it follows the settings, also in a line already shown. */
export const ownColor = (c: OwnColor): number => 0x300_0000 + (c === 'fg' ? 1 : 4 + OWN.indexOf(c));

export interface Look {
  /** Logical px. */
  size: number;
  font: FontFiles;
  /** Round the client, logical px. */
  padding: number;
  fg: number;
  bg: number;
  /** What the player types, and its echo. */
  input: number;
  ansi: number[];
  /** Bold brightens the palette's first eight; `boldFg`: and uncoloured text to this. */
  bright: boolean;
  boldFg: number;
  /** The colours of `ownColor`, readable on `bg`. */
  own: number[];
  cursor: string;
  blink: boolean;
  autosuggest: boolean;
  autoClear: boolean;
  scrollback: number;
}

const lin = (v: number): number => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number): number => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
function oklab(hex: string): [number, number, number] {
  const c = hexToRgb(hex);
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab(L: number, A: number, B: number): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return rgbToHex({
    r: gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  });
}

/** CSS `color-mix(in oklab, a pct%, b)`. */
export function mixOklab(a: string, b: string, pct: number): string {
  const [p, q] = [oklab(a), oklab(b)];
  const at = (i: 0 | 1 | 2): number => (p[i] * pct + q[i] * (100 - pct)) / 100;
  return fromOklab(at(0), at(1), at(2));
}
/** The dot of a pane tint's swatch: `oklch(from ink L min(calc(c * 8), 0.12) h)` (menubar.css). */
export function tintDot(ink: string, light: boolean): string {
  const [, a, b] = oklab(ink);
  const c = Math.hypot(a, b);
  const k = c > 1e-4 ? Math.min(c * 8, 0.12) / c : 0;
  return fromOklab(light ? 0.62 : 0.74, a * k, b * k);
}

/** The input colour as a colour (src/theme/apply.ts `inputColor` leaves it to CSS). */
export function inputHex(id: keyof typeof INPUT_COLORS, fg: string, bg: string): string {
  const { mix } = INPUT_COLORS[id] ?? INPUT_COLORS[DEFAULT_INPUT_COLOR];
  return mix ? mixOklab(fg, isLight(bg) ? mix.light : mix.dark, mix.pct) : fg;
}

let own = { bg: '', colors: [] as number[] };
function ownOn(bg: string): number[] {
  if (own.bg !== bg) {
    const { ui } = themeColors(bg);
    own = { bg, colors: OWN.map((k) => parseInt(ui[k]!.slice(1), 16)) };
  }
  return own.colors;
}

export function lookOf(s: Readonly<Settings>): Look {
  const a = s.appearance;
  const n = (c: string): number => parseInt((normalizeHex(c) ?? '#c0c0c0').slice(1), 16);
  return {
    size: a.size, font: fontFiles(fontInfo(a.font)), padding: a.padding, fg: n(a.fg), bg: n(a.bg), input: n(inputHex(a.inputColor, a.fg, a.bg)), ansi: a.ansi.map(n),
    bright: a.boldBright, boldFg: n(a.boldBright ? boldFg(a) : a.fg), own: ownOn(a.bg),
    cursor: a.cursorStyle, blink: a.cursorBlink, autosuggest: s.input.autosuggest, autoClear: s.input.autoClear, scrollback: s.output.scrollback,
  };
}

let accent = { bg: '', color: '' };
/** The page's accent (`--c-accent`): amber, or a brown on a light page. */
export function accentOn(bg: string): string {
  if (accent.bg !== bg) accent = { bg, color: themeColors(bg).ui.accent! };
  return accent.color;
}
