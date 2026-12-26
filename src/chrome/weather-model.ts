// The weather (stage 28, ADR 0091): the rows and help texts of the Settings
// popup's Weather tab (popups/settings-popup.tsx) and of the phone's page.
// Decoration over the whole client, driven by GMCP: three switches, none
// under another (stage 109, ADR 0217), loaded and unloaded at once
// (src/weather/hook.ts). The weather's categories are under the first and
// fade their effects in or out live. No UI here.

import type { WEATHER_CATEGORIES } from '../settings';

type Category = Exclude<(typeof WEATHER_CATEGORIES)[number], 'body'>;

/** The rows under Weather: labels and their one-line help, in the page's order (Blue day sky is under Sky). */
export const WEATHER_ROWS: ReadonlyArray<{ key: Category; label: string; help: string }> = [
  { key: 'sky', label: 'Sky', help: 'Sky, clouds, sunrise and sunset, moon and stars outdoors.' },
  { key: 'precipitation', label: 'Precipitation', help: 'Rain with drips along the panes; snow that builds up.' },
  { key: 'lightning', label: 'Lightning', help: 'A bolt when the game reports a lightning flash.' },
  { key: 'fog', label: 'Fog', help: 'Light or dense fog drifting low over the screen.' },
  { key: 'darkness', label: 'Darkness', help: 'A red bleed when a darkness spell spreads, a lift when it fades.' },
];

export const WEATHER_ROW = { label: 'Weather', help: 'Sky, rain and fog behind the game. Decoration only; text and keys are never slowed.' } as const;

/** What befalls the character: a switch by itself (ADR 0217). */
export const BODY_ROW = { label: 'Character effects', help: 'What befalls your character: stunned, incapacitated and dying.' } as const;

/** The balloon notices' row (stage 69, ADR 0159): a switch by itself (ADR 0217). */
export const BALLOONS_ROW = { label: 'Balloons', help: 'A companion in a hot-air balloon reacts to what happens in the game. Desktop only.' } as const;

export const DAY_SKY_HELP = 'The blue sky by day. Off: the page background; clouds, sun and night sky stay.';
export const WEATHER_UNSUPPORTED = 'Not supported in this browser (needs OffscreenCanvas).';
