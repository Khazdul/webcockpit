// The programs as Direct3D's compiler has them (core/map3d/loops.ts).
import { expect, it } from 'vitest';
import { LabStore, fromBefore } from '../core/lab';
import { loosened } from '../core/map3d/loops';

it('no loop has a number of turns that the compiler knows, and nothing else is changed', () => {
  const was = '#version 300 es\nprecision highp float;\nvoid main() {\n  for (int i = 0; i < 4; i++) for (int k = -1; k <= N * N; k++) a[i] = 1;\n  for (int i = 3; i >= 0; i--) b();\n  for (int i = 0; i < int(uHow.x); i++) c();\n}';
  const now = loosened(was);
  expect(now).toContain('for (int i = 0; i < (4) * uOne; i++) for (int k = -1; k <= (N * N) * uOne; k++) a[i] = 1;');
  expect(now.split('\n').slice(0, 3)).toEqual(['#version 300 es', 'uniform int uOne;', 'precision highp float;']);
  expect(now.split('\n').slice(5)).toEqual(was.split('\n').slice(4));
  const plain = '#version 300 es\nvoid main() {}';
  expect(loosened(plain)).toBe(plain);
});

it('tells only who had the app before that the map is new', () => {
  const folder = (files: Record<string, string>) => (f: string) => files[f] ?? null;
  expect(fromBefore(folder({}))).toBe(false);
  expect(fromBefore(folder({ 'settings.json': '{}' }))).toBe(true);
  expect(fromBefore(folder({ 'settings.json': '{}', 'lab.json': '{}' }))).toBe(false);
  let kept = '';
  new LabStore(null, (t) => (kept = t)).update({});
  expect(JSON.parse(kept).map.style).toBe('land');
});
