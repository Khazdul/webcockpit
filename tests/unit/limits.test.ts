// Issue 3 of Khazdul/webcockpit (reported by Raine, rainearii): a zip's size, Lua patterns with repeated classes, and a
// line without an end (ADR 0226).

import { describe, expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import type { Line } from '../../src/core/types';
import { ZIP_MAX, readZip } from '../../src/import/zip';
import { LineAssembler, MAX_OPEN_LINE } from '../../src/text/assembler';
import { buildZip } from './import/helpers';

describe('a line that never ends', () => {
  const feed = (frames: number, piece: string) => {
    const bus = new Bus();
    const lines: Line[] = [];
    let partials = 0;
    let chars = 0;
    bus.on('text.line', (l) => lines.push(l));
    bus.on('text.partial', (l) => {
      partials++;
      chars += l.text.length;
      // As a pane does: the text is read.
      l.text.charCodeAt(l.text.length - 1);
      l.raw.charCodeAt(l.raw.length - 1);
    });
    const a = new LineAssembler(bus);
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) a.text(piece, i);
    return { ms: performance.now() - t0, lines, partials, chars };
  };
  it('is ended at MAX_OPEN_LINE and goes on as a new one; no text is lost', () => {
    const r = feed(4000, 'x'.repeat(80));
    expect(r.lines.length).toBe(Math.floor((4000 * 80) / (MAX_OPEN_LINE + 64)));
    for (const l of r.lines) expect(l.text.length).toBeLessThanOrEqual(MAX_OPEN_LINE + 80);
    // What is sent out again and again grows with the frames, not with their square.
    expect(r.chars).toBeLessThan(4000 * MAX_OPEN_LINE);
  });

  it('keeps its colour and its open tag over the break', () => {
    const bus = new Bus();
    const lines: Line[] = [];
    bus.on('text.line', (l) => lines.push(l));
    const a = new LineAssembler(bus);
    a.text('<room>\x1b[31m' + 'x'.repeat(MAX_OPEN_LINE), 1);
    a.text('yy', 2);
    a.text('zz\r\n', 3);
    expect(lines.map((l) => l.text.length)).toEqual([MAX_OPEN_LINE + 2, 2]);
    expect(lines[1]!.runs).toEqual([{ start: 0, end: 2, fg: 1 }]);
    expect(lines[1]!.tags).toMatchObject([{ tag: 'room', start: 0, end: 2 }]);
  });

  it('a long line that comes whole, or a prompt, is not touched', () => {
    const bus = new Bus();
    const lines: Line[] = [];
    bus.on('text.line', (l) => lines.push(l));
    const a = new LineAssembler(bus);
    a.text('x'.repeat(100_000) + '\r\n', 1);
    for (let i = 0; i < 100; i++) a.text('y'.repeat(100), 2);
    a.ga(3);
    expect(lines.map((l) => [l.text.length, l.prompt])).toEqual([[100_000, false], [10_000, true]]);
  });
});

describe('a zip\'s size', () => {
  const MB = 1024 * 1024;
  it('has a limit for all that is unpacked together', async () => {
    for (const deflate of [true, false]) {
      const zip = await buildZip(Array.from({ length: 4 }, (_, i) => ({ name: `${i}.xml`, text: '\0'.repeat(20_000), deflate })));
      await expect(readZip(zip, undefined, 60_000)).rejects.toThrow('it is too large unpacked');
      expect(await readZip(zip, undefined, 80_000)).toHaveLength(4);
    }
    expect(ZIP_MAX).toBe(64 * MB);
  });

  it('counts only what is wanted: a package with large sounds is imported', async () => {
    const zip = await buildZip([
      { name: 'horn.wav', text: 'x'.repeat(2 * MB), deflate: true },
      { name: 'a.xml', text: '<a/>', deflate: true },
    ]);
    const got = await readZip(zip, (n) => n.endsWith('.xml'), MB);
    expect(got.map((e) => e.name)).toEqual(['a.xml']);
  });
});
