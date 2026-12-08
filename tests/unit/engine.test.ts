import { describe, expect, it } from 'vitest';
import { isBlink } from '../../src/core/engine';

// Real agent strings (desktop and mobile), as the browsers send them.
const UA = {
  chrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  opera: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0',
  chromium: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chromium/120.0.6099.224 Chrome/120.0.6099.224 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iosEdge: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.2903.68 Mobile/15E148 Safari/605.1.15',
  iosFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
};

describe('isBlink', () => {
  it('the agent string (no client hints: plain http, or none): Blink browsers yes', () => {
    for (const k of ['chrome', 'edge', 'opera', 'chromium', 'android', 'samsung'] as const) expect(isBlink({ userAgent: UA[k] }), k).toBe(true);
  });

  it('the agent string: Gecko and WebKit (every iOS browser included) no', () => {
    for (const k of ['firefox', 'firefoxAndroid', 'safari', 'iosSafari', 'iosChrome', 'iosEdge', 'iosFirefox'] as const) {
      expect(isBlink({ userAgent: UA[k] }), k).toBe(false);
    }
  });

  it('client hints win over the agent string: a Chromium brand is Blink', () => {
    const brave = [
      { brand: 'Brave', version: '131' },
      { brand: 'Chromium', version: '131' },
      { brand: 'Not_A Brand', version: '24' },
    ];
    expect(isBlink({ userAgent: UA.chrome, userAgentData: { brands: brave } })).toBe(true);
    // A brand list without Chromium (a spoofed agent string) is not.
    expect(isBlink({ userAgent: UA.chrome, userAgentData: { brands: [{ brand: 'Other' }] } })).toBe(false);
    // An empty list says nothing: the agent string decides.
    expect(isBlink({ userAgent: UA.firefox, userAgentData: { brands: [] } })).toBe(false);
    expect(isBlink({ userAgent: UA.edge, userAgentData: { brands: [] } })).toBe(true);
  });

  it('no navigator, or an empty one: no', () => {
    expect(isBlink(null)).toBe(false);
    expect(isBlink({})).toBe(false);
  });

  it('known false positives of the agent string, accepted (ADR 0200, r21 F7): legacy EdgeHTML', () => {
    expect(isBlink({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.102 Safari/537.36 Edge/18.19045' })).toBe(true);
  });
});
