// What is kept of a map from one start to the next (core/map3d/kept.ts).
import { readFileSync } from 'node:fs';
import { deserialize, serialize } from 'node:v8';
import { expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { type Shelf, kept } from '../core/map3d/kept';
import { Grown, type GrownKept } from '../core/map3d/land/grow';
import { type Slow, whole } from '../core/map3d/slow';
import { type World, heightAt, worldSlowly } from '../core/map3d/world';

const shelfOf = (files: Map<string, Uint8Array>): Shelf => ({
  get: (n) => (files.has(n) ? deserialize(files.get(n)!) : undefined),
  put: (n, v) => void files.set(n, serialize(v)),
  drop: () => files.clear(),
});

it('makes a thing once, and again when any of it is gone', () => {
  const files = new Map<string, Uint8Array>();
  let made = 0;
  const make = function* (): Slow<{ n: number; none: null; list: Float32Array; at: Map<number, string> }> {
    made++;
    yield;
    return { n: 7, none: null, list: new Float32Array([1, 2]), at: new Map([[3, 'x']]) };
  };
  const get = (shelf: Shelf | null): unknown => whole(kept(shelf, 'thing', make));
  const first = get(shelfOf(files));
  expect(get(shelfOf(files))).toEqual(first);
  expect(made).toBe(1);
  files.delete('thing.list');
  expect(get(shelfOf(files))).toEqual(first);
  expect(made).toBe(2);
  expect(get(shelfOf(files))).toEqual(first);
  expect(made).toBe(2);
  // One that throws as it is read, one that is something else.
  for (const [name, bad] of [['thing.list', new Uint8Array([1, 2, 3])], ['thing', new Uint8Array(0)], ['thing', serialize({ large: 7 })]] as const) {
    files.set(name, bad);
    const before = made;
    expect(get(shelfOf(files))).toEqual(first);
    expect(get(shelfOf(files))).toEqual(first);
    expect(made).toBe(before + 1);
  }
  made = 2;
  expect(get(null)).toEqual(first);
  expect(made).toBe(3);
});

it('gives the same world and the same land back', async () => {
  const bytes = new Uint8Array(readFileSync('public/map/arda.mm2'));
  const files = new Map<string, Uint8Array>();
  const [map, again] = [await readMm2(bytes), await readMm2(bytes)];
  const [a, b]: World[] = [whole(worldSlowly(map, shelfOf(files))), whole(worldSlowly(again, shelfOf(files)))] as [World, World];
  expect(b.map).toBe(again);
  for (const k of ['room', 'kind', 'dist', 'corner', 'inside', 'earth', 'island', 'islands', 'floor', 'side', 'links', 'atlas', 'x0', 'w', 'top'] as const) expect(b[k], k).toEqual(a[k]);
  expect(heightAt(b, 12.3, -45.6)).toBe(heightAt(a, 12.3, -45.6));
  const g = new Grown(a);
  whole(g.grow());
  const h = new Grown(b, deserialize(serialize(g.kept())) as GrownKept);
  expect(h.houses).toBe(g.houses);
  const facts = (x: Grown) => Array.from({ length: map.roomCount }, (_, r) => [x.within(r), x.small(r), x.hole(r), x.over(r), x.home(r)]);
  expect(facts(h)).toEqual(facts(g));
}, 30000);
