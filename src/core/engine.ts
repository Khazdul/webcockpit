// The browser's engine, for the few places where a measured cost differs by
// engine (ADR 0200: the Statistics pane's slide-ins are stepped in Blink
// only).
//
// A positive test on Blink (review r20 F6): `!Gecko` would also take in
// WebKit (Safari, and every iOS browser, Chrome's CriOS included), which was
// never measured. User-Agent Client Hints first: `navigator.userAgentData`
// exists only in Chromium browsers and only in a secure context, and its
// brands name 'Chromium' in Chrome, Edge, Opera, Brave, Vivaldi and Samsung
// Internet. Elsewhere (plain http, or no hints) the agent string: Blink's
// say `Chrome/<n>` (or `Chromium/<n>`); Firefox's and Safari's do not, nor do
// the iOS browsers' (`CriOS/`, `EdgiOS/`, `FxiOS/`, `OPiOS/`, all WebKit).

interface NavLike {
  userAgent?: string;
  userAgentData?: { brands?: ReadonlyArray<{ brand: string }> } | null;
}

/** True in a Blink browser (Chrome, Edge, Opera, Brave, Samsung Internet …); false in Gecko, WebKit and unknown ones. */
export function isBlink(nav: NavLike | null = typeof navigator === 'undefined' ? null : navigator): boolean {
  if (!nav) return false;
  const brands = nav.userAgentData?.brands;
  if (Array.isArray(brands) && brands.length > 0) return brands.some((b) => b.brand === 'Chromium');
  const ua = nav.userAgent ?? '';
  return /\b(?:Chrome|Chromium)\/\d/.test(ua) && !/\b(?:CriOS|EdgiOS|FxiOS|OPiOS)\//.test(ua);
}
