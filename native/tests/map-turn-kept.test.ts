// A turn by hand is saved a moment after it: what else changes in the lab meanwhile must not turn the map back.
import { expect, it, vi } from 'vitest';

const posted: { t: string }[] = [];
Object.assign(globalThis, { host: { measure: () => 5, post: (m: { t: string }) => posted.push(m), pack: (m: unknown) => m } });

it('keeps what the hand turned when Auto takes another level at that moment', async () => {
  vi.useFakeTimers();
  const { MapView, fromMap } = await import('../core/views/map');
  const { lab } = await import('../core/lab-now');
  const { defaultSettings } = await import('../../src/settings/types');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : any), apply: () => any });
  const env = new Proxy({ settings: { get: () => defaultSettings(), subscribe: () => {} }, changed: () => {}, finder: undefined, fog: undefined, now: () => 0, cell: () => ({ w: 8, h: 16, dpr: 1 }) }, { get: (t, k) => (k in t ? t[k as keyof typeof t] : any) });
  const v = new MapView(env as never);
  Object.defineProperty(v, 'idle', { get: () => false });
  for (let h = 1; h <= 40; h++) fromMap({ t: 'facing', heading: h, top: false, there: true, leans: false } as never), vi.advanceTimersByTime(16);
  posted.length = 0;
  fromMap({ t: 'auto', level: 'medium' } as never);
  expect(posted.filter((m) => m.t === 'view')).toEqual([]);
  vi.advanceTimersByTime(1000);
  expect(lab.get().map.view).toMatchObject({ heading: 40, top: false });
  // Settings turns it all the same.
  lab.update({ map: { view: { heading: 0, top: true } } });
  expect(posted.filter((m) => m.t === 'view')).toEqual([{ t: 'view', heading: 0, top: true }]);
  vi.useRealTimers();
});
