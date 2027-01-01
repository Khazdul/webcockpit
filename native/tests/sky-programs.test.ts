// In which order a program of the weather's comes to be: what was kept from the start before, then built beside the sky's thread, then here.
import { afterEach, expect, it, vi } from 'vitest';
import { build } from '../core/sky2/gl';

afterEach(() => vi.unstubAllGlobals());

/** What the sky says to the app of one program. `has`: what the app offers; `took`: it had it kept. */
function said(has: readonly ('beside' | 'keeps')[], patient: boolean, took = false): string[] {
  const out: string[] = [], sources = new Set<string>();
  const seen = (what: string, vs: string, fs: string): void => void (out.push(what), sources.add(`${vs}\0${fs}`));
  let asked = 0;
  vi.stubGlobal('mapGl', {
    createProgram: () => 1, createShader: () => 2, shaderSource() {}, compileShader: () => out.push('compile'), attachShader() {}, deleteShader() {},
    linkProgram: () => out.push('link'), getShaderParameter: () => true, getProgramParameter: () => true,
    ...(has.includes('beside') && { build: (vs: string, fs: string) => (seen('beside', vs, fs), 1), built: () => (++asked < 3 ? null : ''), drop() {} }),
    ...(has.includes('keeps') && {
      kept: (_: number, vs: string, fs: string) => (seen('kept?', vs, fs), took), toKeep: () => out.push('to keep'),
      keep: (_: number, vs: string, fs: string) => seen('keep', vs, fs),
    }),
  });
  const work = build('x', 'void main() {}', undefined, patient);
  while (!work.next().done);
  // (Kept by its sources: by others nobody would find it again.)
  expect(sources.size).toBeLessThan(2);
  return out;
}

it('one that can wait is left to who builds beside, who looks among the kept ones first', () => {
  expect(said(['beside'], true)).toEqual(['beside']);
  expect(said(['beside', 'keeps'], true)).toEqual(['beside']);
});
it('one that is wanted at once is taken from the kept ones, or built here and kept', () => {
  expect(said(['beside', 'keeps'], false, true)).toEqual(['kept?']);
  expect(said(['beside', 'keeps'], false)).toEqual(['kept?', 'compile', 'compile', 'to keep', 'link', 'keep']);
});
it('where the driver keeps them itself nothing is asked for', () => {
  expect(said(['beside'], false)).toEqual(['compile', 'compile', 'link']);
  expect(said([], true)).toEqual(['compile', 'compile', 'link']);
});
