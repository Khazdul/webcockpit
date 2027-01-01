// Whether the weather effects can run here (stage 28, ADR 0091). Its own
// file so Options can ask without pulling in the hook or the engine.

/** Gecko by its user agent (`Gecko/<date>`; WebKit and Chromium say `like Gecko`). */
const isGecko = (ua: string): boolean => /\bGecko\/\d/.test(ua);

/**
 * False where a CSS backdrop blur over the animated weather canvases costs
 * too much: Gecko (Firefox), where the panes' glass blur (ADR 0091
 * "Frames", addendum: glass rim and nameplate) cost 16–30 % more CPU in
 * heavy rain and a sunset whatever the radius; Chromium ~5 %. There the
 * glass is a denser tint without blur (weather.css `data-weather-flat`).
 */
export function glassBlurCheap(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return !isGecko(ua);
}

/**
 * True where the weather takes the page path (ADR 0194, 0195; the addendum
 * of stage 102): Gecko only. The path exists for Firefox's early composite
 * of a worker canvas's placeholder, which holds the game text's picture
 * back a screen refresh; no other engine has that. Everywhere else
 * (Chromium, WebKit) the worker draws on the placeholders always, as
 * before stage 95: no second pair of canvases, no frames posted.
 */
export function weatherPagePath(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return isGecko(ua);
}

/** True where a worker can draw on a transferred canvas (OffscreenCanvas). */
export function weatherAvailable(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'transferControlToOffscreen' in HTMLCanvasElement.prototype
  );
}
