import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { nameDescHash } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { type Read, type Told, packTold, tells } from '../core/map3d/told';
import { TOLD } from '../core/map3d/told-data';
import { burns } from '../core/map3d/land/crossing';

it('has an answer for every question that is asked (else: npx tsx scripts/map-public.ts)', () => {
  const asked = execFileSync('grep', ['-rhoE', "= tells\\('[a-z]+'", 'native/core'], { encoding: 'utf8' }).trim().split('\n').map((l) => l.split("'")[1]!);
  expect(new Set(asked).size).toBe(asked.length);
  expect(asked.sort()).toEqual(Object.keys(TOLD).sort());
});
it('reads the text of a room that has one, and the table for the others', async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  const lit = map.names.findIndex((n, r) => map.descs[r] === '' && !/camp|fire|torch/i.test(n) && burns(map, r) === 'fire');
  expect(lit).toBeGreaterThanOrEqual(0);
  const descs = map.descs.map((d, r) => (r === lit ? 'Nothing but sand.' : d));
  expect(burns({ ...map, descs }, lit)).not.toBe('fire');
  const ask: Read = (d) => (/reeds/.test(d) ? 3 : 0);
  const own: Told = { names: ['A Shore', 'A Shore'], descs: ['Tall reeds.', 'Sand.'] };
  expect([0, 1].map((r) => tells('of-the-test', ask)(own, r))).toEqual([3, 0]);
});
it('packs by the hash, sparse', () => {
  const h = (s: string): number => nameDescHash('A', s);
  const { rooms, told } = packTold(new Map([['a', new Map([[h('x'), 1], [h('y'), 40]])], ['b', new Map([[h('y'), 1]])]]));
  expect(rooms.split(' ')).toHaveLength(2);
  expect(told.a!.split(' ')).toHaveLength(2);
  expect(told.a).toContain('.14');
  expect(told.b).toMatch(/^[12]$/);
});
it.skipIf(!existsSync('maps/arda-full.mm2'))('the bundled map and the table are as the full map makes them', () => {
  expect(execFileSync('npx', ['tsx', 'scripts/map-public.ts', '--check'], { encoding: 'utf8' })).toContain('up to date');
}, 60_000);
