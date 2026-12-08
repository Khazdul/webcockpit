// @vitest-environment happy-dom
// The Statistics pane's slide-ins (ADR 0200): handed to the quiet page's
// steps in Blink, left on the browser's clock elsewhere.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type QuietPage, startQuietPage } from '../../src/core/quiet-page';
import { slide } from '../../src/chrome/stats-pane';

const FRAMES: Keyframe[] = [
  { transform: 'translateY(10px)', opacity: 0 },
  { transform: 'translateY(0)', opacity: 1 },
];

let page: QuietPage | null = null;
afterEach(() => {
  page?.destroy();
  page = null;
  document.body.replaceChildren();
});

function card(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'wc-st-card';
  document.body.append(el);
  return el;
}

describe('the Statistics slide-ins (slide)', () => {
  it('in Blink: 200 ms, paused at once under the quiet page\'s steps', () => {
    page = startQuietPage(window);
    const a = slide(card(), FRAMES, true);
    expect(Number(a.effect?.getComputedTiming().duration)).toBe(200);
    expect(a.playState).toBe('paused');
    expect(page.stepped()).toBe(1);
    expect(page.adopts()).toBe(1);
  });

  it('elsewhere (Gecko, WebKit): on the browser\'s own clock, nothing handed over', () => {
    page = startQuietPage(window);
    const a = slide(card(), FRAMES, false);
    expect(a.playState).toBe('running');
    expect(page.stepped()).toBe(0);
    expect(page.adopts()).toBe(0);
  });

  it('in Blink without a quiet page (unit tests, the exported HTML replay): on the browser\'s clock', () => {
    const a = slide(card(), FRAMES, true);
    expect(a.playState).toBe('running');
  });
});

describe('the pane\'s slide-ins go through slide(), gated by isBlink() once per page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('the pane has no other animate() call: the row\'s (slideIn) and the card\'s both call slide()', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/chrome/stats-pane.ts'), 'utf8');
    expect(src.match(/\.animate\(/g)).toHaveLength(1);
    expect(src).toMatch(/const a = e\.animate\(frames, SLIDE\);/);
    expect(src).toMatch(/private slideIn\(i: number\): void \{[^}]*\n\s+slide\(row, \[/);
    expect(src).toMatch(/\n\s+slide\(this\.card, \[/);
  });

  const withAgent = async (ua: string) => {
    vi.resetModules();
    vi.stubGlobal('navigator', { userAgent: ua });
    const qp = await import('../../src/core/quiet-page');
    const sp = await import('../../src/chrome/stats-pane');
    return { qp, sp };
  };

  it('by default: stepped with a Chrome agent string, on the browser\'s clock with Firefox\'s', async () => {
    const chrome = await withAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
    page = chrome.qp.startQuietPage(window);
    const a = chrome.sp.slide(card(), FRAMES);
    expect(a.playState).toBe('paused');
    expect(page.adopts()).toBe(1);
    page.destroy();

    const firefox = await withAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0');
    page = firefox.qp.startQuietPage(window);
    const b = firefox.sp.slide(card(), FRAMES);
    expect(b.playState).toBe('running');
    expect(page.adopts()).toBe(0);
  });
});
