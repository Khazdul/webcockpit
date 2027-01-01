// The back button over the game (src/phone/back-steps.ts, ADR 0221): one
// entry of the history a level, and never one too many. Against a history
// that answers a step later, as a browser's does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BackSteps } from '../../src/phone/back-steps';

function build() {
  let entries: unknown[] = [null];
  let at = 0;
  const fns = new Set<(e: { state: unknown }) => void>();
  const go = (by: number): void =>
    void setTimeout(() => {
      at = Math.max(0, at + by);
      for (const f of [...fns]) f({ state: entries[at] });
    }, 5);
  const history = {
    get state() {
      return entries[at];
    },
    pushState: (s: unknown) => {
      entries = [...entries.slice(0, at + 1), s];
      at++;
    },
    go,
  };
  const win = { history, addEventListener: (_: string, f: (e: { state: unknown }) => void) => fns.add(f), removeEventListener: (_: string, f: (e: { state: unknown }) => void) => fns.delete(f) } as unknown as Window;
  const backs: number[] = [];
  const steps = new BackSteps(win, (to) => backs.push(to));
  return { steps, backs, back: () => go(-1), at: () => at, listeners: () => fns.size };
}
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => void vi.useFakeTimers());

describe('BackSteps', () => {
  it('a level is an entry; Back closes the last one', async () => {
    const h = build();
    h.steps.set(1);
    await tick();
    h.steps.set(3);
    await tick();
    expect(h.at()).toBe(3);
    h.back();
    await tick(10);
    expect(h.backs).toEqual([2]);
    expect(h.at()).toBe(2);
  });

  it('what closes by itself takes its entries along, and calls nothing', async () => {
    const h = build();
    h.steps.set(3);
    await tick();
    h.steps.set(0);
    await tick(10);
    expect(h.at()).toBe(0);
    expect(h.backs).toEqual([]);
  });

  it('opened again before the step back was answered: the history ends where it should', async () => {
    const h = build();
    h.steps.set(2);
    await tick();
    h.steps.set(0);
    await tick();
    h.steps.set(1);
    await tick(20);
    expect(h.at()).toBe(1);
    h.back();
    await tick(10);
    expect(h.backs).toEqual([0]);
  });

  it('one thing in another\'s place in the same task adds nothing', async () => {
    const h = build();
    h.steps.set(2);
    await tick();
    h.steps.set(1);
    h.steps.set(2);
    await tick(20);
    expect(h.at()).toBe(2);
    expect(h.backs).toEqual([]);
  });

  it('disposed: its entries and its listener are gone', async () => {
    const h = build();
    h.steps.set(2);
    await tick();
    h.steps.dispose();
    await tick(10);
    expect(h.at()).toBe(0);
    expect(h.listeners()).toBe(0);
  });
});
