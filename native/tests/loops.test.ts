// The programs as Direct3D's compiler has them (core/map3d/loops.ts).
import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LabStore, fromBefore } from '../core/lab';
import { brief } from '../core/map3d/gl';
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

it('no shader writes to a place of an array by a number worked out: Direct3D cannot have that in a loop', () => {
  let seen = 0;
  for (const f of globSync('core/map3d/**/*.ts', { cwd: `${import.meta.dirname}/..` })) {
    for (const [, glsl] of readFileSync(`${import.meta.dirname}/../${f}`, 'utf8').matchAll(/\/\* glsl \*\/ `([^]*?[^\\])`;/g)) {
      seen++;
      expect(glsl!.match(/\w\[[a-z][^\]\n]*\] *[-+*/]?=(?!=)/g), f).toBeNull();
    }
  }
  expect(seen).toBeGreaterThan(20);
});

it('a compiler that gives up is quoted in a line', () => {
  expect(brief('C:\\fakepath(405,2-18): warning X3550: array\nC:\\fakepath(417,3-59): error X3511: forced to\n unroll loop ')).toBe('error X3511: forced to unroll loop');
  expect(brief('it took too long')).toBe('it took too long');
  expect(brief('error '.repeat(90))).toHaveLength(100);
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
