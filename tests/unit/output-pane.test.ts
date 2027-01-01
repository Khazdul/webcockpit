// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { type Line, type StyleRun, rgb } from '../../src/core/types';
import { OutputPane, MAX_ROWS_PER_FRAME, clampSplitRows, renderLine } from '../../src/ui/output-pane';
import { PALETTE_256, colorToCss } from '../../src/ui/palette';
import { lines } from './text-helpers';
import { chart24Rows, chart256Rows } from '../fixtures/colour-chart';

function line(text: string, prompt = false, runs: StyleRun[] = []): Line {
  return { text, runs, tags: [], prompt, raw: text, ts: 0 };
}

function setup(scrollback = 100) {
  const bus = new Bus();
  // No script engine here: pass lines straight through the display events.
  bus.on('text.line', (l) => bus.emit('text.display', { line: l, source: l }));
  bus.on('text.partial', (l) => bus.emit('text.displayPartial', { line: l, source: l }));
  const root = document.createElement('div');
  document.body.appendChild(root);
  const frames: Array<() => void> = [];
  const focus = vi.fn();
  const clip = vi.fn(() => Promise.resolve());
  const pane = new OutputPane(bus, root, {
    scrollback,
    requestFrame: (cb) => frames.push(cb),
    onFocusInput: focus,
    writeClipboard: clip,
  });
  const runFrames = () => {
    while (frames.length) frames.shift()!();
  };
  const rows = () =>
    Array.from(pane.el.querySelectorAll('.wc-rows .wc-row')).map((r) => r.textContent);
  const partial = () => pane.el.querySelector('.wc-partial') as HTMLElement;
  return { bus, root, pane, frames, runFrames, rows, partial, focus, clip };
}

describe('OutputPane batching', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('coalesces many lines into one frame and one flush', () => {
    const t = setup();
    for (let i = 0; i < 50; i++) t.bus.emit('text.line', line('l' + i));
    expect(t.frames.length).toBe(1);
    expect(t.rows()).toEqual([]);
    t.runFrames();
    expect(t.pane.flushCount).toBe(1);
    expect(t.rows().length).toBe(50);
    expect(t.rows()[49]).toBe('l49');
  });

  it('reports the rows, runs and oldest receive time of each flush (ADR 0047)', () => {
    const t = setup();
    const run: StyleRun = { start: 0, end: 1, bold: true };
    t.bus.emit('text.line', { ...line('a', false, [run, run]), ts: 5_000 });
    t.bus.emit('text.line', { ...line('b', false, [run]), ts: 6_000 });
    t.pane.pushStyled([{ cls: 'x', segs: [{ text: 'c' }, { text: 'd' }] }]);
    t.runFrames();
    expect(t.pane.flushStats).toEqual({ rows: 3, runs: 5, receivedUs: 5_000 });
    t.pane.pushRows('blank', ['']);
    t.runFrames();
    expect(t.pane.flushStats).toEqual({ rows: 1, runs: 0, receivedUs: 0 });
  });

  it('caps the scrollback, removing from the top', () => {
    const t = setup(10);
    for (let i = 0; i < 7; i++) t.bus.emit('text.line', line('a' + i));
    t.runFrames();
    for (let i = 0; i < 7; i++) t.bus.emit('text.line', line('b' + i));
    t.runFrames();
    const r = t.rows();
    expect(r.length).toBe(10);
    expect(t.pane.rows).toBe(10);
    expect(r[0]).toBe('a4');
    expect(r[9]).toBe('b6');
  });

  it('groups rows into chunks and trims whole chunks from the top', () => {
    const t = setup(1000); // chunks of 10 rows
    for (let i = 0; i < 995; i++) t.bus.emit('text.line', line('c' + i));
    t.runFrames();
    expect(t.pane.el.querySelectorAll('.wc-rows > .wc-chunk')).toHaveLength(100);
    expect(t.pane.rows).toBe(995);
    for (let i = 995; i < 1013; i++) {
      t.bus.emit('text.line', line('c' + i));
      t.runFrames();
    }
    // 1013 rows would leave 1003 after dropping the first chunk: at least
    // `scrollback` rows are kept, fewer than scrollback + one chunk.
    const r = t.rows();
    expect(r.length).toBe(1003);
    expect(t.pane.rows).toBe(1003);
    expect(r[0]).toBe('c10');
    expect(r.at(-1)).toBe('c1012');
    for (const c of t.pane.el.querySelectorAll('.wc-chunk')) {
      expect(c.childElementCount).toBeLessThanOrEqual(10);
    }
  });

  it('drops queued lines that could never be seen', () => {
    const t = setup(10);
    for (let i = 0; i < 1000; i++) t.bus.emit('text.line', line('x' + i));
    t.runFrames();
    expect(t.pane.flushCount).toBe(1);
    expect(t.rows()).toEqual(Array.from({ length: 10 }, (_, i) => 'x' + (990 + i)));
  });

  it('spreads huge bursts over frames of at most MAX_ROWS_PER_FRAME rows', () => {
    const t = setup(20000);
    const n = MAX_ROWS_PER_FRAME * 2 + 5;
    for (let i = 0; i < n; i++) t.bus.emit('text.line', line('y' + i));
    t.frames.shift()!();
    expect(t.pane.rows).toBe(MAX_ROWS_PER_FRAME);
    t.runFrames();
    expect(t.pane.rows).toBe(n);
    expect(t.pane.flushCount).toBe(3);
  });

  it('renders sys messages with the [SYSTEM] prefix', () => {
    const t = setup();
    t.bus.emit('sys.message', { text: 'Connected.' });
    t.runFrames();
    const el = t.pane.el.querySelector('.wc-sys')!;
    expect(el.textContent).toBe('[SYSTEM] Connected.');
  });

  it('never interprets game text as HTML', () => {
    const t = setup();
    t.bus.emit('text.line', line('<b>hi</b> &amp;'));
    t.runFrames();
    expect(t.pane.el.querySelector('b')).toBeNull();
    expect(t.rows()[0]).toBe('<b>hi</b> &amp;');
  });
});

describe('OutputPane styling', () => {
  it('uses classes for 0-15, inline style for 256 and truecolor', () => {
    const t = setup();
    t.bus.emit(
      'text.line',
      line('abcdefgh', false, [
        { start: 0, end: 2, fg: 1, bold: true },
        { start: 2, end: 4, fg: 200 },
        { start: 4, end: 6, fg: rgb(1, 2, 3), bg: 12 },
      ]),
    );
    t.runFrames();
    const spans = t.pane.el.querySelectorAll('.wc-rows span');
    expect(spans.length).toBe(3);
    expect(spans[0]!.className).toBe('wc-f1 wc-bold');
    expect((spans[1] as HTMLElement).style.color).not.toBe('');
    expect(spans[2]!.className).toBe('wc-b12');
    expect(t.rows()[0]).toBe('abcdefgh');
  });

  it('handles inverse with default colours', () => {
    const t = setup();
    t.bus.emit('text.line', line('ab', false, [{ start: 0, end: 2, inverse: true }]));
    t.runFrames();
    expect(t.pane.el.querySelector('.wc-rows span')!.className).toBe('wc-inv wc-fd wc-bd');
  });

  it('marks bold default-foreground runs and inverse runs for the bold tokens (ADR 0060)', () => {
    const t = setup();
    t.bus.emit(
      'text.line',
      line('abcdef', false, [
        { start: 0, end: 2, bold: true },
        { start: 2, end: 4, bold: true, inverse: true, fg: 1 },
        { start: 4, end: 6, bold: true, fg: 3 },
      ]),
    );
    t.runFrames();
    const spans = t.pane.el.querySelectorAll('.wc-rows span');
    expect(spans[0]!.className).toBe('wc-fbd wc-bold');
    expect(spans[1]!.className).toBe('wc-inv wc-fd wc-b1 wc-bold');
    // The colour index is kept: brightening is CSS (--bold-3).
    expect(spans[2]!.className).toBe('wc-f3 wc-bold');
  });

  it('builds the xterm palette', () => {
    expect(PALETTE_256.length).toBe(256);
    expect(PALETTE_256[1]).toBe('#800000');
    expect(PALETTE_256[16]).toBe('#000000');
    expect(PALETTE_256[196]).toBe('#ff0000');
    expect(PALETTE_256[231]).toBe('#ffffff');
    expect(PALETTE_256[232]).toBe('#080808');
    expect(PALETTE_256[255]).toBe('#eeeeee');
    expect(colorToCss(rgb(0x12, 0x34, 0x56))).toBe('#123456');
  });
});

describe('Background rows', () => {
  // A colour chart row: every 2 cells another truecolor background, one fg.
  const chart = (n: number, fg?: number): Line => {
    const runs: StyleRun[] = [];
    for (let i = 0; i < n; i += 2) runs.push({ start: i, end: i + 2, bg: rgb(i, 0, 0), ...(fg !== undefined ? { fg } : {}) });
    return line('#'.repeat(n), false, runs);
  };
  const box = (row: HTMLElement): HTMLElement => {
    const b = row.querySelector('.wc-bgrow') as HTMLElement | null;
    expect(b, 'background row').not.toBeNull();
    return b!;
  };
  /** The gradient's stops as [colour, from %, to %]. */
  const stops = (b: HTMLElement): Array<[string, number, number]> => {
    const css = b.style.backgroundImage;
    const m = /^linear-gradient\(90deg,(.*)\)$/.exec(css);
    expect(m, css).not.toBeNull();
    return m![1]!.split(/,(?![^(]*\))/).map((s) => {
      const [c, a, z] = s.trim().split(/\s+(?![^(]*\))/);
      return [c!, parseFloat(a!), parseFloat(z!)];
    });
  };

  it('draws a line of background runs as one span with a gradient on the cell grid', () => {
    const row = renderLine(document, chart(20, rgb(255, 255, 255)), 80);
    const b = box(row);
    expect(row.children.length).toBe(1);
    expect(b.querySelector('span')).toBeNull();
    expect(row.textContent).toBe('#'.repeat(20));
    const s = stops(b);
    expect(s.length).toBe(10);
    s.forEach(([c, a, z], i) => {
      expect(c).toBe(colorToCss(rgb(i * 2, 0, 0)));
      expect(a).toBeCloseTo((i * 2 * 100) / 20, 3);
      expect(z).toBeCloseTo(((i * 2 + 2) * 100) / 20, 3);
    });
    expect(b.style.backgroundSize).toBe('calc(var(--cell-w) * 20) 100%');
    expect(b.style.color).not.toBe('');
  });

  it('keeps a span only where the foreground differs, and default text between runs', () => {
    const l = chart(20, rgb(255, 255, 255));
    l.runs[3] = { ...l.runs[3]!, fg: rgb(0, 0, 0) };
    l.runs[4] = { ...l.runs[4]!, fg: rgb(0, 0, 0) };
    // A gap without a run at the end: default colours, no background.
    l.text += '  ';
    const row = renderLine(document, l, 80);
    const b = box(row);
    const spans = b.querySelectorAll('span');
    expect(spans.length).toBe(2);
    expect(spans[0]!.textContent).toBe('####'); // merged across the background change
    expect(spans[1]!.className).toBe('wc-fdef');
    expect(spans[1]!.textContent).toBe('  ');
    expect(row.textContent).toBe(l.text);
    expect(stops(b).at(-1)).toEqual(['transparent', 90.9091, 100]);
  });

  it('uses theme colours for palette 0–15 and classes for the flags', () => {
    const runs: StyleRun[] = [0, 1, 2, 3, 4].map((i) => ({ start: i * 2, end: i * 2 + 2, bg: i + 1, fg: 7, bold: true }));
    const row = renderLine(document, line('abcdefghij', false, runs), 80);
    const b = box(row);
    expect(b.className).toBe('wc-bgrow wc-f7 wc-bold');
    const plain = renderLine(document, line('abcdefghij', false, runs.map(({ fg: _f, ...r }) => r)), 80);
    expect(box(plain).className).toBe('wc-bgrow wc-fbd wc-bold');
    expect(stops(b).map((s) => s[0])).toEqual(['var(--ansi-1)', 'var(--ansi-2)', 'var(--ansi-3)', 'var(--ansi-4)', 'var(--ansi-5)']);
  });

  it('falls back to spans when the line does not qualify', () => {
    const spans = (l: Line, cols = 80): number => renderLine(document, l, cols).querySelectorAll('span').length;
    expect(spans(chart(20), 10)).toBe(10); // wider than the pane
    expect(spans(chart(20), 0)).toBe(10); // pane width unknown
    expect(spans(chart(6))).toBe(3); // too few background runs
    const wide = chart(20);
    wide.text = '漢'.repeat(20);
    expect(spans(wide)).toBe(10);
    const inv = chart(20);
    inv.runs[2] = { ...inv.runs[2]!, inverse: true };
    expect(spans(inv)).toBe(10);
    const bold = chart(20);
    bold.runs[2] = { ...bold.runs[2]!, bold: true };
    expect(spans(bold)).toBe(10);
    // Foreground-only runs (a highlighted line) are not background rows.
    const fgOnly = line('abcdefghij', false, [0, 1, 2, 3, 4].map((i) => ({ start: i * 2, end: i * 2 + 2, fg: i + 1 })));
    expect(spans(fgOnly)).toBe(5);
  });

  it('turns every row of the 24-bit and 256-colour charts into a background row', () => {
    for (const rows of [chart24Rows(), chart256Rows()]) {
      const ls = lines(rows.join('\r\n') + '\r\n');
      expect(ls.length).toBe(rows.length);
      let elements = 0;
      for (const l of ls) {
        const row = renderLine(document, l, 95);
        // The 8-cell third line of a block has too few runs: spans as before.
        if (l.text.length > 8) box(row);
        expect(row.textContent).toBe(l.text);
        elements += row.querySelectorAll('*').length;
      }
      // About one element per row instead of one per 1–2 cells.
      expect(elements).toBeLessThan(ls.length * 4);
    }
  });

  it('uses spans in a pane without a width', () => {
    const t = setup();
    t.bus.emit('text.line', chart(20));
    t.runFrames();
    // No layout here (happy-dom): the width is unknown, so spans.
    expect(t.pane.el.querySelector('.wc-bgrow')).toBeNull();
  });
});

describe('OutputPane partial line', () => {
  it('shows the latest partial and removes it when a line supersedes it', () => {
    const t = setup();
    t.bus.emit('text.partial', line('By what'));
    t.bus.emit('text.partial', line('By what name?'));
    t.runFrames();
    expect(t.partial().hidden).toBe(false);
    expect(t.partial().textContent).toBe('By what name?');
    t.bus.emit('text.line', line('By what name?'));
    t.runFrames();
    expect(t.partial().hidden).toBe(true);
    expect(t.rows()).toEqual(['By what name?']);
  });

  it('clears on an empty partial', () => {
    const t = setup();
    t.bus.emit('text.partial', line('x'));
    t.runFrames();
    t.bus.emit('text.partial', line(''));
    t.runFrames();
    expect(t.partial().hidden).toBe(true);
  });

  it('carries an echo typed at a partial prompt onto the completed line', () => {
    const t = setup();
    t.bus.emit('text.partial', line('Name: '));
    t.bus.emit('cmd.sent', { text: 'Ole', ts: 0 });
    t.runFrames();
    expect(t.partial().textContent).toBe('Name: Ole');
    t.bus.emit('text.line', line('Name: '));
    t.runFrames();
    expect(t.rows()).toEqual(['Name: Ole']);
  });
});

describe('OutputPane command echo', () => {
  it('appends the command to the last prompt line', () => {
    const t = setup();
    t.bus.emit('text.line', line('oO>', true));
    t.runFrames();
    t.bus.emit('cmd.sent', { text: 'look', ts: 0 });
    t.runFrames();
    expect(t.rows()).toEqual(['oO> look']);
    expect(t.pane.el.querySelector('.wc-echo')!.textContent).toBe(' look');
  });

  it('appends to a prompt still queued in the same frame', () => {
    const t = setup();
    t.bus.emit('text.line', line('oO> ', true));
    t.bus.emit('cmd.sent', { text: 'n', ts: 0 });
    t.runFrames();
    expect(t.rows()).toEqual(['oO> n']);
  });

  it('puts a second command before the next prompt on its own line', () => {
    const t = setup();
    t.bus.emit('text.line', line('oO>', true));
    t.bus.emit('cmd.sent', { text: 'n', ts: 0 });
    t.bus.emit('cmd.sent', { text: 's', ts: 0 });
    t.runFrames();
    expect(t.rows()).toEqual(['oO> n', 's']);
  });

  it('renders on its own line after non-prompt output', () => {
    const t = setup();
    t.bus.emit('text.line', line('You are hungry.'));
    t.bus.emit('cmd.sent', { text: 'eat bread', ts: 0 });
    t.runFrames();
    expect(t.rows()).toEqual(['You are hungry.', 'eat bread']);
  });

  it('skips empty, secret, echo:false and replayed width commands', () => {
    const t = setup();
    t.bus.emit('text.line', line('oO>', true));
    t.bus.emit('cmd.sent', { text: 'change width all 500', ts: 0, replay: true });
    t.bus.emit('cmd.sent', { text: '', ts: 0, replay: true });
    t.bus.emit('cmd.sent', { text: '', ts: 0 });
    t.bus.emit('cmd.sent', { text: '', ts: 0, secret: true });
    t.bus.emit('cmd.sent', { text: 'change width all 500', ts: 0, echo: false } as never);
    t.runFrames();
    expect(t.rows()).toEqual(['oO>']);
  });
});

describe('OutputPane replayed commands (ADR 0018)', () => {
  it('echoes a replayed command as a live one', () => {
    const t = setup();
    t.bus.emit('text.line', line('oO>', true));
    t.bus.emit('cmd.sent', { text: 'kill orc', ts: 0, replay: true });
    t.bus.emit('text.line', line('You are hungry.'));
    t.bus.emit('cmd.sent', { text: 'eat bread', ts: 0, replay: true });
    t.runFrames();
    expect(t.rows()).toEqual(['oO> kill orc', 'You are hungry.', 'eat bread']);
  });
});

describe('OutputPane scrollback depth (ADR 0046)', () => {
  it('drops the oldest chunks at once when lowered, and keeps more when raised', () => {
    const t = setup(2000); // chunks of 20 rows
    for (let i = 0; i < 1990; i++) t.bus.emit('text.line', line('r' + i));
    t.runFrames();
    expect(t.pane.rows).toBe(1990);
    t.pane.setScrollback(500);
    // At least 500 rows, fewer than 500 + one chunk; the newest stay.
    expect(t.pane.rows).toBeGreaterThanOrEqual(500);
    expect(t.pane.rows).toBeLessThan(520);
    expect(t.rows().at(-1)).toBe('r1989');
    // New chunks take the size for the new depth (500 / 100 = 5 rows).
    for (let i = 0; i < 20; i++) t.bus.emit('text.line', line('s' + i));
    t.runFrames();
    expect(t.pane.el.querySelector('.wc-rows > .wc-chunk:last-child')!.childElementCount).toBe(5);
    expect(t.pane.rows).toBeLessThan(520);
    t.pane.setScrollback(5000);
    for (let i = 0; i < 1000; i++) t.bus.emit('text.line', line('u' + i));
    t.runFrames();
    expect(t.pane.rows).toBeGreaterThan(1000);
  });
});

describe('OutputPane chunk height estimates (ADR 0045)', () => {
  it('sets new and full chunks, and the open chunk while scrolled, an estimate in screen lines', () => {
    const bus = new Bus();
    bus.on('text.line', (l) => bus.emit('text.display', { line: l, source: l }));
    const root = document.createElement('div');
    document.body.appendChild(root);
    const frames: Array<() => void> = [];
    const pane = new OutputPane(bus, root, {
      scrollback: 1000, // chunks of 10 rows
      requestFrame: (cb) => frames.push(cb),
      cellSize: () => ({ w: 10, h: 17 }),
    });
    // 10 columns.
    Object.defineProperty(pane.scroller, 'clientWidth', { get: () => 100, configurable: true });
    Object.defineProperty(pane.scroller, 'clientHeight', { get: () => 170, configurable: true });
    // 12 rows: 10 in the first chunk (one of 25 characters: 3 lines), 2 in the second.
    for (let i = 0; i < 12; i++) bus.emit('text.line', line(i === 4 ? 'x'.repeat(25) : 'row ' + i));
    while (frames.length) frames.shift()!();
    const chunks = pane.el.querySelectorAll<HTMLElement>('.wc-rows > .wc-chunk');
    expect(chunks).toHaveLength(2);
    const est = (c: HTMLElement): string => c.style.getPropertyValue('contain-intrinsic-block-size');
    expect(est(chunks[0]!)).toBe('auto calc(var(--cell-h) * 12)');
    // A new chunk gets its estimate. Rows added to the open chunk at the
    // tail do not rewrite it (in Firefox each write re-lays out the chunk).
    expect(est(chunks[1]!)).toBe('auto calc(var(--cell-h) * 2)');
    bus.emit('text.line', line('y'.repeat(11)));
    while (frames.length) frames.shift()!();
    expect(est(chunks[1]!)).toBe('auto calc(var(--cell-h) * 2)');
    // Entering scroll mode writes it; rows added while scrolled add to it.
    let top = 0;
    Object.defineProperty(pane.scroller, 'scrollHeight', { get: () => 1000, configurable: true });
    Object.defineProperty(pane.scroller, 'scrollTop', {
      get: () => top,
      set: (v: number) => (top = v),
      configurable: true,
    });
    top = 100;
    pane.scroller.dispatchEvent(new Event('scroll'));
    expect(pane.isScrolled()).toBe(true);
    expect(est(chunks[1]!)).toBe('auto calc(var(--cell-h) * 4)');
    bus.emit('text.line', line('z'));
    while (frames.length) frames.shift()!();
    expect(est(chunks[1]!)).toBe('auto calc(var(--cell-h) * 5)');
    pane.dispose();
  });
});

describe('OutputPane scrolling and selection', () => {
  function fakeScroll(el: HTMLElement, heights: { scrollHeight: number; clientHeight: number }) {
    let top = 0;
    Object.defineProperty(el, 'scrollHeight', { get: () => heights.scrollHeight, configurable: true });
    Object.defineProperty(el, 'clientHeight', { get: () => heights.clientHeight, configurable: true });
    Object.defineProperty(el, 'scrollTop', {
      get: () => top,
      set: (v: number) => {
        top = Math.max(0, Math.min(v, heights.scrollHeight - heights.clientHeight));
      },
      configurable: true,
    });
  }

  it('enters scroll mode on pageUp, counts new lines, and leaves on pageDown', () => {
    const t = setup(1000);
    const h = { scrollHeight: 1800, clientHeight: 180 };
    fakeScroll(t.pane.scroller, h);
    t.pane.toTail();
    expect(t.pane.isScrolled()).toBe(false);
    t.pane.pageUp();
    expect(t.pane.isScrolled()).toBe(true);
    const bar = t.pane.el.querySelector('.wc-tail-bar') as HTMLElement;
    expect(bar.hidden).toBe(false);
    const topBefore = t.pane.scroller.scrollTop;
    t.bus.emit('text.line', line('new'));
    t.runFrames();
    expect(t.pane.scroller.scrollTop).toBe(topBefore);
    expect(bar.textContent).toContain('1 new line');
    t.pane.pageDown();
    t.pane.pageDown();
    expect(t.pane.isScrolled()).toBe(false);
    expect(bar.hidden).toBe(true);
  });

  it('pageDown at the tail does nothing; toTail leaves scroll mode', () => {
    const t = setup();
    const h = { scrollHeight: 1800, clientHeight: 180 };
    fakeScroll(t.pane.scroller, h);
    t.pane.toTail();
    t.pane.pageDown();
    expect(t.pane.isScrolled()).toBe(false);
    t.pane.pageUp();
    t.pane.pageUp();
    t.pane.toTail();
    expect(t.pane.isScrolled()).toBe(false);
    expect(t.pane.scroller.scrollTop).toBe(1620);
  });

  it('a plain click returns focus without touching scroll state', () => {
    const t = setup();
    const h = { scrollHeight: 1800, clientHeight: 180 };
    fakeScroll(t.pane.scroller, h);
    t.pane.toTail();
    t.pane.pageUp();
    t.pane.scroller.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(t.focus).toHaveBeenCalledTimes(1);
    expect(t.clip).not.toHaveBeenCalled();
    expect(t.pane.isScrolled()).toBe(true);
  });

  it('copies a selection on mouseup, then returns focus', () => {
    const t = setup();
    t.bus.emit('text.line', line('copy me'));
    t.runFrames();
    const row = t.pane.el.querySelector('.wc-rows .wc-row')!;
    const range = document.createRange();
    range.selectNodeContents(row);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    t.pane.scroller.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(t.clip).toHaveBeenCalledWith('copy me');
    expect(t.focus).toHaveBeenCalled();
    sel.removeAllRanges();
  });
});

describe('OutputPane split scrollback (ADR 0117)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  /**
   * A split pane 10 cells of 10 px high (the tail takes 3 rows at the
   * default share), with a scroller that reports fixed heights.
   */
  function setupSplit(share = 0.3) {
    const bus = new Bus();
    bus.on('text.line', (l) => bus.emit('text.display', { line: l, source: l }));
    bus.on('text.partial', (l) => bus.emit('text.displayPartial', { line: l, source: l }));
    const root = document.createElement('div');
    document.body.appendChild(root);
    const frames: Array<() => void> = [];
    const clip = vi.fn(() => Promise.resolve());
    const focus = vi.fn();
    const onShare = vi.fn();
    const sizes: Array<[number, number]> = [];
    const pane = new OutputPane(bus, root, {
      scrollback: 1000,
      requestFrame: (cb) => frames.push(cb),
      writeClipboard: clip,
      onFocusInput: focus,
      cellSize: () => ({ w: 10, h: 10 }),
      onResize: (c, r) => sizes.push([c, r]),
      split: { share, onShare },
    });
    const h = { scrollHeight: 1000, clientHeight: 100, paneHeight: 100 };
    let top = 0;
    const s = pane.scroller;
    Object.defineProperty(s, 'scrollHeight', { get: () => h.scrollHeight, configurable: true });
    Object.defineProperty(s, 'clientHeight', { get: () => h.clientHeight, configurable: true });
    Object.defineProperty(s, 'clientWidth', { get: () => 800, configurable: true });
    Object.defineProperty(s, 'scrollTop', {
      get: () => top,
      set: (v: number) => (top = Math.max(0, Math.min(v, h.scrollHeight - h.clientHeight))),
      configurable: true,
    });
    Object.defineProperty(pane.el, 'clientHeight', { get: () => h.paneHeight, configurable: true });
    const runFrames = () => {
      while (frames.length) frames.shift()!();
    };
    const bar = pane.el.querySelector('.wc-split-bar') as HTMLElement;
    const tail = pane.el.querySelector('.wc-split-tail') as HTMLElement;
    const tailRows = () => Array.from(tail.querySelectorAll('.wc-split-rows > .wc-row')).map((r) => r.textContent);
    const emit = (n: number, from = 0) => {
      for (let i = from; i < from + n; i++) bus.emit('text.line', line('row ' + i));
      runFrames();
    };
    return { bus, pane, h, bar, tail, tailRows, emit, runFrames, clip, focus, onShare, sizes };
  }

  it('is off without the option: the tail bar shows, as on touch devices and in the player', () => {
    const t = setup(1000);
    expect(t.pane.el.querySelector('.wc-split-bar')).toBeNull();
    expect(t.pane.el.querySelector('.wc-split-tail')).toBeNull();
    expect(t.pane.isSplit()).toBe(false);
  });

  it('keeps at least 2 rows in the tail and 2 above the divider', () => {
    expect(clampSplitRows(40, 12)).toBe(12);
    expect(clampSplitRows(40, 0)).toBe(2);
    expect(clampSplitRows(40, 1)).toBe(2);
    expect(clampSplitRows(40, 37)).toBe(37);
    expect(clampSplitRows(40, 39)).toBe(37);
    expect(clampSplitRows(0, 3)).toBe(0);
  });

  it('PgUp opens it: the divider, and clones of the newest rows below it', () => {
    const t = setupSplit();
    t.emit(20);
    t.pane.toTail();
    expect(t.bar.hidden).toBe(true);
    expect(t.tail.hidden).toBe(true);
    // Nothing of the split exists at the tail.
    expect(t.tailRows()).toEqual([]);
    t.pane.pageUp();
    expect(t.pane.isScrolled()).toBe(true);
    expect(t.pane.isSplit()).toBe(true);
    expect(t.bar.hidden).toBe(false);
    expect(t.tail.hidden).toBe(false);
    expect(t.tail.getAttribute('aria-hidden')).toBe('true');
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 3)');
    expect(t.tailRows()).toEqual(['row 17', 'row 18', 'row 19']);
    expect(t.bar.textContent).toMatch(/^━━ scrolled ━━ PgDn \/ Esc to return ━━━━/);
  });

  it('adds new rows to the tail one clone each, so a selection in it survives', () => {
    const t = setupSplit();
    t.emit(20);
    t.pane.toTail();
    t.pane.pageUp();
    const kept = t.tail.querySelectorAll('.wc-split-rows > .wc-row')[2]!;
    t.emit(1, 20);
    expect(t.tailRows()).toEqual(['row 18', 'row 19', 'row 20']);
    expect(kept.isConnected).toBe(true);
    expect(t.bar.textContent).toContain('━━ 1 new line ━━');
    // A burst larger than the tail clones only what shows.
    t.emit(50, 21);
    expect(t.tailRows()).toEqual(['row 68', 'row 69', 'row 70']);
    expect(t.bar.textContent).toContain('51 new lines');
    // The rows in the scroller are untouched.
    expect(t.pane.el.querySelectorAll('.wc-rows .wc-row')).toHaveLength(71);
  });

  it('clones the prompt row again when the echo is appended to it, and shows the partial', () => {
    const t = setupSplit();
    t.emit(5);
    t.pane.toTail();
    t.pane.pageUp();
    t.bus.emit('text.line', line('HP:Fine>', true));
    t.runFrames();
    expect(t.tailRows()).toEqual(['row 3', 'row 4', 'HP:Fine>']);
    t.bus.emit('cmd.sent', { text: 'look', ts: 0 });
    t.runFrames();
    expect(t.tailRows()).toEqual(['row 3', 'row 4', 'HP:Fine> look']);
    // Typed at a partial prompt: the echo attaches to the line completing it.
    t.bus.emit('text.partial', line('Name: '));
    t.runFrames();
    const partial = () => t.tail.querySelector(':scope > .wc-partial') as HTMLElement | null;
    expect(partial()?.textContent).toBe('Name: ');
    expect(partial()?.hidden).toBe(false);
    t.bus.emit('cmd.sent', { text: 'gandalf', ts: 0 });
    t.runFrames();
    expect(partial()?.textContent).toBe('Name: gandalf');
    t.bus.emit('text.line', line('Name: '));
    t.runFrames();
    expect(t.tailRows()).toEqual(['row 4', 'HP:Fine> look', 'Name: gandalf']);
    expect(partial()).toBeNull();
  });

  it('clones room notes inserted after a row in the tail (ADR 0077)', () => {
    const t = setupSplit();
    t.emit(5);
    const exits = line('Exits: north.');
    t.pane.watchAnchor(exits);
    t.bus.emit('text.line', exits);
    t.bus.emit('text.line', line('HP:Fine>', true));
    t.runFrames();
    t.pane.toTail();
    t.pane.pageUp();
    expect(t.tailRows()).toEqual(['row 4', 'Exits: north.', 'HP:Fine>']);
    expect(t.pane.insertAfter(exits, [{ cls: 'wc-note', segs: [{ text: 'Note: a trap' }] }])).toBe(true);
    expect(t.tailRows()).toEqual(['Exits: north.', 'Note: a trap', 'HP:Fine>']);
  });

  it('closes at the bottom and on toTail; NAWS rows come from the whole pane', () => {
    const t = setupSplit();
    t.emit(20);
    t.pane.remeasure();
    expect(t.sizes).toEqual([[80, 10]]);
    t.pane.toTail();
    t.pane.pageUp();
    // The scroller shrinks to the share above the divider; the size MUME sees does not.
    t.h.clientHeight = 60;
    t.pane.remeasure();
    expect(t.pane.measureCells()).toEqual({ cols: 80, rows: 10 });
    expect(t.sizes).toEqual([[80, 10]]);
    for (let i = 0; i < 30 && t.pane.isScrolled(); i++) t.pane.pageDown();
    expect(t.pane.isScrolled()).toBe(false);
    expect(t.pane.isSplit()).toBe(false);
    expect(t.bar.hidden).toBe(true);
    expect(t.tail.hidden).toBe(true);
    expect(t.tailRows()).toEqual([]);
    t.pane.pageUp();
    expect(t.pane.isSplit()).toBe(true);
    t.pane.toTail();
    expect(t.pane.isSplit()).toBe(false);
    expect(t.tail.hidden).toBe(true);
    expect(t.pane.scroller.scrollTop).toBe(940);
  });

  it('a PgUp with nothing above leaves no split open', () => {
    const t = setupSplit();
    t.emit(3);
    t.h.scrollHeight = 30;
    t.pane.pageUp();
    expect(t.pane.isScrolled()).toBe(false);
    expect(t.pane.isSplit()).toBe(false);
    expect(t.bar.hidden).toBe(true);
  });

  it('copies a selection in the tail on mouseup, then returns focus', () => {
    const t = setupSplit();
    t.emit(20);
    t.pane.toTail();
    t.pane.pageUp();
    const row = t.tail.querySelectorAll('.wc-split-rows > .wc-row')[1]!;
    const range = document.createRange();
    range.selectNodeContents(row);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    t.tail.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(t.clip).toHaveBeenCalledWith('row 18');
    expect(t.focus).toHaveBeenCalled();
    sel.removeAllRanges();
  });

  it('a drag on the divider snaps the tail to whole rows, clamps it, and reports the share at the end', () => {
    const t = setupSplit();
    t.emit(20);
    t.pane.toTail();
    t.pane.pageUp();
    // The pane at y 0–100, the divider below a 6-row scroller.
    const rect = (top: number, height: number) => ({ top, bottom: top + height, left: 0, right: 800, width: 800, height, x: 0, y: top, toJSON: () => ({}) });
    t.pane.el.getBoundingClientRect = () => rect(0, 100) as DOMRect;
    t.bar.getBoundingClientRect = () => rect(60, 10) as DOMRect;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    t.bar.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    const ptr = (type: string, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, clientY: y, button: 0 }) as PointerEvent;
      Object.defineProperty(e, 'pointerId', { value: 1 });
      return e;
    };
    t.bar.dispatchEvent(ptr('pointerdown', 65));
    expect(t.bar.classList.contains('wc-dragging')).toBe(true);
    // Up 2.7 rows: the tail takes 3 more.
    window.dispatchEvent(ptr('pointermove', 38));
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 6)');
    expect(t.tailRows()).toEqual(['row 14', 'row 15', 'row 16', 'row 17', 'row 18', 'row 19']);
    // Far up: 2 rows stay above the divider.
    window.dispatchEvent(ptr('pointermove', -50));
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 7)');
    // Far down: 2 rows stay in the tail.
    window.dispatchEvent(ptr('pointermove', 500));
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 2)');
    expect(t.tailRows()).toEqual(['row 18', 'row 19']);
    expect(t.onShare).not.toHaveBeenCalled();
    window.dispatchEvent(ptr('pointermove', 45));
    window.dispatchEvent(ptr('pointerup', 45));
    expect(t.bar.classList.contains('wc-dragging')).toBe(false);
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 5)');
    expect(t.onShare).toHaveBeenCalledWith(0.5);
    // Moves after the drag do nothing.
    window.dispatchEvent(ptr('pointermove', 10));
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 5)');
    expect(t.sizes.every(([, r]) => r === 10)).toBe(true);
  });

  it('follows a change of the pane height and of the share as a share', () => {
    const t = setupSplit();
    t.emit(20);
    t.pane.toTail();
    t.pane.pageUp();
    t.h.paneHeight = 200;
    t.pane.remeasure();
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 6)');
    t.pane.setSplitShare(0.5);
    expect(t.tail.style.height).toBe('calc(var(--cell-h) * 10)');
    expect(t.tailRows()).toHaveLength(10);
  });
});

describe('links (ADR 0187)', () => {
  const linked = (text: string, runs: StyleRun[], tags: Line['tags']): Line => ({ ...line(text, false, runs), tags });
  const link = (start: number, end: number, href: string) => ({ tag: 'link', start, end, attrs: { href } });

  it('a line without link tags builds the same DOM as before', () => {
    const runs: StyleRun[] = [{ start: 0, end: 4, fg: 3 }, { start: 6, end: 9, bold: true }];
    const plain = line('abcdefghijk', false, runs);
    const tagged = linked('abcdefghijk', runs, [{ tag: 'room', start: 0, end: 11 }, { tag: 'name', start: 0, end: 4 }]);
    expect(renderLine(document, tagged, 80).outerHTML).toBe(renderLine(document, plain, 80).outerHTML);
    expect(renderLine(document, plain, 80).outerHTML).toBe(
      '<div class="wc-row"><span class="wc-f3">abcd</span>ef<span class="wc-fbd wc-bold">ghi</span>jk</div>',
    );
  });

  it('wraps the link range in an anchor, split at run boundaries, text as text', () => {
    // "See <b>ht</b>tps://x.org now": the link crosses the end of a run.
    const text = 'See https://x.org now';
    const runs: StyleRun[] = [{ start: 0, end: 6, fg: 2 }, { start: 10, end: 17, fg: 3 }];
    const row = renderLine(document, linked(text, runs, [link(4, 17, 'https://x.org/?a=1&b=<2>')]), 80);
    expect(row.textContent).toBe(text);
    const a = row.querySelector('a')!;
    expect(a.getAttribute('href')).toBe('https://x.org/?a=1&b=%3C2%3E');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    expect(a.getAttribute('draggable')).toBe('false');
    expect(a.className).toBe('wc-link');
    expect(a.textContent).toBe('https://x.org');
    expect(Array.from(a.children).map((c) => [c.className, c.textContent])).toEqual([
      ['wc-f2', 'ht'],
      ['', 'tps:'],
      ['wc-f3', '//x.org'],
    ]);
    expect(row.innerHTML).toBe(
      '<span class="wc-f2">See </span><a class="wc-link" href="https://x.org/?a=1&amp;b=%3C2%3E" target="_blank" rel="noopener noreferrer" draggable="false">' +
        '<span class="wc-f2">ht</span><span>tps:</span><span class="wc-f3">//x.org</span></a> now',
    );
  });

  it('several links per line, each its own anchor; out-of-order and overlapping tags are tidied', () => {
    const text = 'a https://one.org b http://two.org c';
    const row = renderLine(
      document,
      linked(text, [], [link(20, 34, 'http://two.org'), link(2, 17, 'https://one.org'), link(5, 25, 'https://over.org')]),
      80,
    );
    const as = Array.from(row.querySelectorAll('a'));
    expect(as.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['https://one.org', 'https://one.org/'],
      ['http://two.org', 'http://two.org/'],
    ]);
    expect(row.textContent).toBe(text);
  });

  it('only http and https become links; the rest is plain text as before', () => {
    const text = 'click me';
    const plain = renderLine(document, line(text, false, [{ start: 0, end: 5, fg: 3 }]), 80).outerHTML;
    for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'vbscript:x', 'not a url', '', '//x.org']) {
      const row = renderLine(document, linked(text, [{ start: 0, end: 5, fg: 3 }], [link(0, 5, href)]), 80);
      expect(row.querySelector('a'), href).toBeNull();
      expect(row.outerHTML).toBe(plain);
    }
    const noAttr = renderLine(document, linked(text, [], [{ tag: 'link', start: 0, end: 5 }]), 80);
    expect(noAttr.querySelector('a')).toBeNull();
    // An empty or out-of-text range is ignored; one past the end is clamped.
    expect(renderLine(document, linked(text, [], [link(3, 3, 'https://x.org')]), 80).querySelector('a')).toBeNull();
    expect(renderLine(document, linked(text, [], [link(6, 99, 'https://x.org')]), 80).querySelector('a')!.textContent).toBe('me');
  });

  it('a link line never becomes a background row', () => {
    const text = 'abcdefgh';
    const runs: StyleRun[] = [0, 2, 4, 6].map((s, i) => ({ start: s, end: s + 2, bg: i + 1 }));
    expect(renderLine(document, line(text, false, runs), 80).querySelector('.wc-bgrow')).not.toBeNull();
    const row = renderLine(document, linked(text, runs, [link(2, 6, 'https://x.org')]), 80);
    expect(row.querySelector('.wc-bgrow')).toBeNull();
    expect(row.querySelector('a')!.textContent).toBe('cdef');
  });

  it('the split tail clone keeps the anchor', () => {
    const row = renderLine(document, linked('go https://x.org', [], [link(3, 16, 'https://x.org')]), 80);
    const c = row.cloneNode(true) as HTMLElement;
    expect(c.querySelector('a')!.outerHTML).toBe(row.querySelector('a')!.outerHTML);
  });

  it('a click on a link is let through, unless it ends a drag that selected text', () => {
    const t = setup();
    t.bus.emit('text.line', linked('go https://x.org', [], [link(3, 16, 'https://x.org')]));
    t.runFrames();
    const a = t.pane.el.querySelector('a.wc-link')!;
    document.getSelection()!.removeAllRanges();
    const click = () => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true });
      a.firstChild!.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const up = () => a.firstChild!.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(click()).toBe(false);
    up();
    expect(click()).toBe(false);
    // A drag selected the link's text: the mouseup copies it, the click opens nothing.
    document.getSelection()!.selectAllChildren(a);
    up();
    expect(t.clip).toHaveBeenCalledWith('https://x.org');
    document.getSelection()!.removeAllRanges();
    expect(click()).toBe(true);
    // Only that one click.
    expect(click()).toBe(false);
    // A left press lifts the href until the button comes up anywhere.
    a.firstChild!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    expect(a.hasAttribute('href')).toBe(false);
    window.dispatchEvent(new MouseEvent('mouseup'));
    expect(a.getAttribute('href')).toBe('https://x.org/');
    a.firstChild!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 1 }));
    expect(a.getAttribute('href')).toBe('https://x.org/');
  });
});
