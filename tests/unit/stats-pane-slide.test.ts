// @vitest-environment happy-dom
// The Statistics pane's slide-ins (ADR 0200): handed to the quiet page's
// steps in Blink, left on the browser's clock elsewhere.
import { afterEach, describe, expect, it } from 'vitest';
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

  it('in Blink without a quiet page (the log player, tests): on the browser\'s clock', () => {
    const a = slide(card(), FRAMES, true);
    expect(a.playState).toBe('running');
  });
});
