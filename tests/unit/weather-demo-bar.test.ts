// @vitest-environment happy-dom
// The weather demo's progress bar (ADR 0205): a Web Animation handed to the quiet page's 20 Hz steps, not a CSS
// transition on the browser's clock (which kept Firefox under `layout.frame_rate` 0 painting for the whole demo).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const taken: unknown[] = [];
vi.mock('../../src/core/quiet-page', () => ({
  quietStep: <A>(a: A): A => {
    taken.push(a);
    return a;
  },
}));

import { Caption } from '../../src/weather/demo';

interface FakeAnim {
  kf: Keyframe[];
  o: KeyframeAnimationOptions;
  target: HTMLElement;
  cancel: ReturnType<typeof vi.fn>;
  finished: Promise<void>;
}

describe('the demo caption\'s bar', () => {
  let anims: FakeAnim[];
  let root: HTMLElement;
  const step = (n: number, from: number, to: number, ms: number) => ({ n, title: `step ${n}`, look: 'look', signal: '', left: '0:30', from, to, ms });

  beforeEach(() => {
    vi.useFakeTimers();
    taken.length = 0;
    anims = [];
    HTMLElement.prototype.animate = vi.fn(function (this: HTMLElement, kf: Keyframe[], o: KeyframeAnimationOptions) {
      const a: FakeAnim = { kf, o, target: this, cancel: vi.fn(), finished: new Promise<void>(() => {}) };
      anims.push(a);
      return a as unknown as Animation;
    }) as never;
    root = document.createElement('div');
    document.body.append(root);
  });
  afterEach(() => {
    vi.useRealTimers();
    root.remove();
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  });

  it('runs each step as a linear Web Animation handed to the quiet page, from the last step\'s end, no CSS transition', () => {
    const c = new Caption(root, root, 3);
    const fill = root.querySelector<HTMLElement>('.wc-wdemo-fill')!;
    c.show(step(1, 0, 0.25, 5000));
    expect(anims).toHaveLength(1);
    expect(anims[0]!.target).toBe(fill);
    expect(anims[0]!.kf).toEqual([{ transform: 'scaleX(0)' }, { transform: 'scaleX(0.25)' }]);
    expect(anims[0]!.o).toEqual({ duration: 5000, easing: 'linear' });
    expect(taken).toEqual([anims[0]]);
    // held at the step's end by the style once the run is over (no fill mode); never a transition
    expect(fill.style.transform).toBe('scaleX(0.25)');
    expect(fill.style.transition).toBe('');
    vi.advanceTimersByTime(5000);
    c.show(step(2, 0.25, 0.75, 10000));
    expect(anims[0]!.cancel).toHaveBeenCalledTimes(1);
    expect(anims[1]!.kf).toEqual([{ transform: 'scaleX(0.25)' }, { transform: 'scaleX(0.75)' }]);
    expect(taken).toEqual([anims[0], anims[1]]);
    expect(fill.style.transform).toBe('scaleX(0.75)');
  });

  it('cancels a run still stepped when the box goes (a demo stopped mid-step)', () => {
    const c = new Caption(root, root, 3);
    c.show(step(1, 0, 0.5, 30000));
    c.close();
    expect(anims[0]!.cancel).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(anims[0]!.cancel).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.wc-wdemo')).toBeNull();
  });

  it('without Web Animations the bar is set to the step\'s end', () => {
    (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
    const c = new Caption(root, root, 3);
    c.show(step(1, 0, 0.4, 5000));
    expect(root.querySelector<HTMLElement>('.wc-wdemo-fill')!.style.transform).toBe('scaleX(0.4)');
    expect(taken).toEqual([]);
  });
});
