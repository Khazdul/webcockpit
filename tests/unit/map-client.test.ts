// @vitest-environment happy-dom
// The map client's page side of the frames (ADR 0190): the pane's canvas
// gets a 2D context, every `frame` the worker posts is drawn on it in the
// message handler and closed, whatever happens (a draw that throws, a
// frame after dispose), and the frames never reach the pane's handler.
//
// The worker is a recorder (`spawnMapWorker` mocked) and the 2D context a
// list of calls: happy-dom draws nothing.
import { describe, expect, it, vi } from 'vitest';
import { MapClient } from '../../src/map/client';
import { MAP_PROTOCOL_VERSION, type WorkerToMain } from '../../src/map/protocol';

interface FakeWorker {
  sent: { m: unknown; transfer: unknown[] }[];
  terminated: boolean;
  emit(m: unknown): void;
}

const spawned = vi.hoisted(() => ({ workers: [] as unknown[] }));

vi.mock('../../src/map/spawn-worker', () => ({
  spawnMapWorker: async () => {
    const listeners: ((e: { data: unknown }) => void)[] = [];
    const w = {
      sent: [] as { m: unknown; transfer: unknown[] }[],
      terminated: false,
      postMessage: (m: unknown, transfer: unknown[]) => void w.sent.push({ m, transfer }),
      addEventListener: (type: string, fn: (e: { data: unknown }) => void) => void (type === 'message' && listeners.push(fn)),
      terminate: () => void (w.terminated = true),
      emit: (m: unknown) => {
        for (const fn of listeners) fn({ data: m });
      },
    };
    spawned.workers.push(w);
    return w;
  },
}));

function bitmap(width: number, height: number) {
  const b = { width, height, closed: 0, close: () => void b.closed++ };
  return b;
}

async function setup(o: { ctx?: boolean } = {}) {
  const canvas = document.createElement('canvas');
  const calls: unknown[][] = [];
  const ctx = {
    clearRect: (...a: unknown[]) => void calls.push(['clearRect', ...a]),
    drawImage: (...a: unknown[]) => void calls.push(['drawImage', ...a]),
  };
  const kinds: string[] = [];
  (canvas as unknown as { getContext: (k: string) => unknown }).getContext = (k) => {
    kinds.push(k);
    return o.ctx === false ? null : ctx;
  };
  const got: WorkerToMain[] = [];
  const before = spawned.workers.length;
  const client = await MapClient.create({
    canvas,
    width: 200,
    height: 100,
    dpr: 2,
    assets: { kind: 'base', url: '/map/' },
    onMessage: (m) => void got.push(m),
  });
  expect(spawned.workers).toHaveLength(before + 1);
  const worker = spawned.workers.at(-1) as FakeWorker;
  return { canvas, ctx, calls, kinds, got, client, worker };
}

describe('MapClient frames (ADR 0190)', () => {
  it('gives the canvas a 2D context and sends init without a canvas or a transfer', async () => {
    const h = await setup();
    expect(h.kinds).toEqual(['2d']);
    expect(h.worker.sent).toEqual([
      { m: { t: 'init', protocol: MAP_PROTOCOL_VERSION, width: 200, height: 100, dpr: 2, assets: { kind: 'base', url: '/map/' } }, transfer: [] },
    ]);
  });

  it('starts no worker where the canvas has no 2D context', async () => {
    const before = spawned.workers.length;
    await expect(setup({ ctx: false })).rejects.toThrow(/2D context/);
    expect(spawned.workers).toHaveLength(before);
  });

  it("draws a frame when it arrives, at the frame's size, and closes it", async () => {
    const h = await setup();
    const a = bitmap(400, 200);
    h.worker.emit({ t: 'frame', bitmap: a });
    // The canvas took the frame's size (which cleared it): one draw, no clearRect.
    expect([h.canvas.width, h.canvas.height]).toEqual([400, 200]);
    expect(h.calls).toEqual([['drawImage', a, 0, 0]]);
    expect(a.closed).toBe(1);
    // The same size again: the old frame is cleared first (a transparent map).
    const b = bitmap(400, 200);
    h.worker.emit({ t: 'frame', bitmap: b });
    expect(h.calls.slice(1)).toEqual([
      ['clearRect', 0, 0, 400, 200],
      ['drawImage', b, 0, 0],
    ]);
    expect(b.closed).toBe(1);
    // After a resize the canvas keeps its size until a frame of the new size comes.
    h.client.resize(300, 150, 1);
    expect([h.canvas.width, h.canvas.height]).toEqual([400, 200]);
    const c = bitmap(300, 150);
    h.worker.emit({ t: 'frame', bitmap: c });
    expect([h.canvas.width, h.canvas.height]).toEqual([300, 150]);
    expect(h.calls.at(-1)).toEqual(['drawImage', c, 0, 0]);
    expect(h.calls).toHaveLength(4);
    expect(c.closed).toBe(1);
    // The pane hears of none of them, and of everything else.
    h.worker.emit({ t: 'ready' });
    expect(h.got).toEqual([{ t: 'ready' }]);
  });

  it('closes a frame whose draw throws, and says it once', async () => {
    const h = await setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      h.ctx.drawImage = () => {
        throw new Error('lost');
      };
      const a = bitmap(10, 10);
      expect(() => h.worker.emit({ t: 'frame', bitmap: a })).not.toThrow();
      expect(a.closed).toBe(1);
      const b = bitmap(10, 10);
      h.worker.emit({ t: 'frame', bitmap: b });
      expect(b.closed).toBe(1);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain('map:');
      // the pane hears of neither frame
      expect(h.got).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });

  it('dispose ends the worker; a frame that still arrives is closed and not drawn', async () => {
    const h = await setup();
    h.client.dispose();
    expect(h.worker.terminated).toBe(true);
    const a = bitmap(400, 200);
    h.worker.emit({ t: 'frame', bitmap: a });
    h.worker.emit({ t: 'ready' });
    expect(a.closed).toBe(1);
    expect(h.calls).toEqual([]);
    expect(h.canvas.width).not.toBe(400);
    expect(h.got).toEqual([]);
  });

  it('asks for a new frame when the page canvas got its context back', async () => {
    const h = await setup();
    h.client.resize(300, 150, 1.5);
    h.canvas.dispatchEvent(new Event('contextrestored'));
    expect(h.worker.sent.at(-1)!.m).toEqual({ t: 'resize', width: 300, height: 150, dpr: 1.5 });
    expect(h.worker.sent).toHaveLength(3);
    h.client.dispose();
    h.canvas.dispatchEvent(new Event('contextrestored'));
    expect(h.worker.sent).toHaveLength(3);
  });
});
