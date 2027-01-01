// `#weather test`: every effect of the app is in it, each is played as it
// says, and what is marked is kept.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsStore } from '../../src/settings/store';
import { TRY_PLACES } from '../core/place-look';
import type { LifeAct } from '../core/sky2/demo';
import { LIFE } from '../core/sky2/plan';
import { Bar } from '../core/ui/bar';
import { Ui } from '../core/ui/ui';
import { WeatherTest } from '../core/ui/weather-test';
import { EFFECTS, GROUPS } from '../core/weather-test/effects';
import { Marks } from '../core/weather-test/marks';
import { type Stage, TestRun } from '../core/weather-test/run';

const wide = (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string): number => t.length * (size * 0.60205 + track);
Object.assign(globalThis, { host: { measure: wide, sheet: () => {}, unsheet: () => {} } });
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function stage(no: string | null = null) {
  const did: (string | LifeAct)[] = [];
  const s: Stage = { begin: () => no, clean: () => did.push('clean'), act: (a) => did.push(a), hold: (on) => did.push(on ? 'hold' : 'go'), end: () => did.push('end') };
  return { did, s };
}

it('has every living thing and every place, each effect once', () => {
  const acts = EFFECTS.flatMap((e) => e.acts.map(([, a]) => a));
  expect(Object.keys(LIFE).filter((w) => !acts.some((a) => ('life' in a && a.life === w) || ('emit' in a && a.emit === w)))).toEqual([]);
  expect(Object.keys(TRY_PLACES).filter((w) => !acts.some((a) => 'place' in a && a.place === w))).toEqual([]);
  expect(new Set(EFFECTS.map((e) => e.id)).size).toBe(EFFECTS.length);
  for (const e of EFFECTS) {
    expect(e.acts.map(([t]) => t), e.id).toEqual(e.acts.map(([t]) => t).sort((a, b) => a - b));
    expect(e.acts.at(-1)![0], e.id).toBeLessThan(e.dur);
    expect(e.acts[0]![1], e.id).toMatchObject({ instant: true });
  }
  expect(GROUPS.every((g) => EFFECTS.some((e) => e.group === g))).toBe(true);
});

it('plays an effect by its seconds, round after round, and waits while it is held', () => {
  const { did, s } = stage();
  const run = new TestRun(s);
  const bolt = EFFECTS.find((e) => e.id === 'bolt-night')!;
  run.show(bolt);
  expect(did).toMatchObject(['clean', { pin: { weather: '"' }, instant: true }]);
  vi.advanceTimersByTime(1000);
  run.hold(true);
  vi.advanceTimersByTime(60_000);
  expect(did.slice(2)).toEqual(['hold']);
  run.hold(false);
  vi.advanceTimersByTime(990);
  expect(did.slice(3)).toEqual(['go']);
  vi.advanceTimersByTime(20);
  expect(did.at(-1)).toEqual({ emit: 'strike' });
  vi.advanceTimersByTime(6000);
  expect(did.at(-1)).toMatchObject({ pin: { weather: '"' } });
  expect(did.at(-1)).not.toHaveProperty('instant');
  run.stop();
  const n = did.length;
  vi.advanceTimersByTime(60_000);
  expect(did).toHaveLength(n);
});

it('keeps the marks in the file, reads them again, and gives them as text', () => {
  let file = '';
  const marks = new Marks('Windows', '0.4.2', null, (t) => (file = t));
  const [a, b, c] = EFFECTS as [(typeof EFFECTS)[0], (typeof EFFECTS)[0], (typeof EFFECTS)[0]];
  marks.set(a, { mark: 'ok' });
  marks.set(b, { mark: 'wrong', note: 'jumps' });
  marks.set(c, { mark: 'ok' });
  marks.set(c, { mark: undefined });
  const again = new Marks('Windows', '0.4.3', file, () => {});
  expect(again.count()).toEqual({ all: EFFECTS.length, ok: 1, wrong: 1 });
  expect(again.get(b.id)).toMatchObject({ mark: 'wrong', note: 'jumps', app: '0.4.2' });
  expect(again.get(c.id)).toEqual({});
  expect(again.text()).toContain(`- WRONG ${b.group}: ${b.title} (${b.id}): jumps`);
  expect(new Marks('Linux', '1', '{ broken', () => {}).count().ok).toBe(0);
});

it('is worked by keys and mouse, and writes in its comment without obeying the letters', () => {
  const store = new SettingsStore({ win: null });
  const out: unknown[] = [];
  const ui = new Ui((w) => out.push(w));
  const bar = new Bar({ store, shown: () => false, clock: () => null, profile: () => '', capture: () => '', place: () => null, keep: () => {}, open: () => null, press: () => {}, reconnect: () => {} }, ui);
  ui.resize(1200, 760, 1);
  const { did, s } = stage();
  const marks = new Marks('Linux', '1', null, () => {});
  const p = new WeatherTest(ui, bar, store, s, marks);
  ui.push(p);
  const type = (t: string): void => [...t].forEach((c) => ui.key(c, c));
  const box = () => p.draw(ui.view).hots.find((h) => h.id === 'popup')!.rect;
  const [one, two] = EFFECTS as [(typeof EFFECTS)[0], (typeof EFFECTS)[0]];
  box();
  type('o');
  expect(marks.get(one.id).mark).toBe('ok');
  box();
  type('w');
  box();
  type('it moves or rows');
  expect(marks.get(two.id)).toMatchObject({ mark: 'wrong', note: 'it moves or rows' });
  ui.key('Escape', '');
  expect(ui.top).toBe(p);
  type(' ');
  expect(did.at(-1)).toBe('hold');
  // In each corner all of it is inside the window.
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const b = box();
    seen.add(`${b.x > 300} ${b.y > 200}`);
    expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1200 && b.y + b.h <= 760).toBe(true);
    type('m');
  }
  expect(seen.size).toBe(4);
  // (Beside it nothing closes it.)
  p.outside();
  expect(ui.top).toBe(p);
  ui.key('Escape', '');
  expect(ui.top).toBeUndefined();
  expect(did.at(-1)).toBe('end');
});
