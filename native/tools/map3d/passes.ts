// Where a picture's time goes: every run of draws with the same program, to the same place, is timed by the card itself
// (`passes` in a shot of page.ts). The sum is a little more than the picture alone: the runs do not overlap as they else do.
import { Program } from '../../core/map3d/gl';

interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
export interface Pass { name: string; ms: number; calls: number; things: number; triangles: number }

/** `tries`: ways to draw it that take turns, picture by picture (`globalThis.TRY` says which): what else the card does then falls on all of them. */
export async function passesOf(gl: WebGL2RenderingContext, pictures: number, tries: readonly string[], draw: (i: number) => void): Promise<Record<string, Pass[]> | string> {
  const all = await passes(gl, pictures * tries.length, (i) => { (globalThis as { TRY?: string }).TRY = tries[i % tries.length]!; draw(Math.floor(i / tries.length)); }, tries);
  if (typeof all === 'string') return all;
  const out: Record<string, Pass[]> = {};
  for (const t of tries) out[t] = all.filter((p) => p.name.startsWith(`${t}: `)).map((p) => ({ ...p, name: p.name.slice(t.length + 2) }));
  return out;
}

export async function passes(gl: WebGL2RenderingContext, pictures: number, draw: (i: number) => void, tries?: readonly string[]): Promise<Pass[] | string> {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null;
  if (!ext) return 'the card has no timers here';
  let [program, colours, stage, now] = ['', true, 'screen', ''];
  let query: WebGLQuery | null = null;
  const asked: [string, WebGLQuery][] = [];
  const by = new Map<string, Pass & { all: number[] }>();
  const end = (): void => {
    if (query) gl.endQuery(ext.TIME_ELAPSED_EXT);
    query = null;
    now = '';
  };
  const at = (what: string, things = 0, triangles = 0): void => {
    const name = `${tries ? `${(globalThis as { TRY?: string }).TRY}: ` : ''}${what}${stage === 'stage' ? '' : ` > ${stage}`}`;
    if (name !== now) {
      end();
      query = gl.createQuery()!;
      asked.push([name, query]);
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      now = name;
    }
    const p = by.get(name) ?? { name, ms: 0, calls: 0, things: 0, triangles: 0, all: [] };
    by.set(name, p);
    p.calls++;
    p.things += things;
    p.triangles += triangles;
  };
  const use = Program.prototype.use;
  Program.prototype.use = function (this: Program) {
    program = (this as unknown as { name: string }).name;
    return use.call(this);
  };
  const own = gl as unknown as Record<string, unknown>;
  const kept: string[] = [];
  const wrap = (name: string, before: (...a: number[]) => void): void => {
    const was = (gl as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!.bind(gl);
    own[name] = (...a: unknown[]) => (before(...(a as number[])), was(...a));
    kept.push(name);
  };
  const drawn = (): string => program + (colours ? '' : ' (depth)');
  wrap('colorMask', (r) => (colours = !!r));
  // (Four samples a dot: that is the picture itself.)
  wrap('bindFramebuffer', (_, f) => { end(); stage = f ? 'other' : 'screen'; });
  wrap('viewport', (_x, _y, w) => { if (stage === 'other') stage = gl.getParameter(gl.SAMPLES) > 1 ? 'stage' : `${w}`; });
  wrap('clear', () => at('clear'));
  wrap('blitFramebuffer', () => { stage = 'screen'; at('put together'); });
  wrap('drawArrays', (_m, _f, n) => at(drawn(), 1, n! / 3));
  wrap('drawElements', (_m, n) => at(drawn(), 1, n! / 3));
  wrap('drawArraysInstanced', (_m, _f, n, k) => at(drawn(), k, (n! / 3) * k!));
  wrap('drawElementsInstanced', (_m, n, _t, _o, k) => at(drawn(), k, (n! / 3) * k!));
  const px = new Uint8Array(4);
  const sums: Map<string, number>[] = [];
  try {
    for (let i = 0; i < pictures; i++) {
      draw(i);
      end();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const sum = new Map<string, number>();
      const last = asked.at(-1);
      for (let k = 0; k < 200 && last && !gl.getQueryParameter(last[1], gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((f) => setTimeout(f, 2));
      for (const [name, q] of asked.splice(0)) {
        sum.set(name, (sum.get(name) ?? 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      }
      sums.push(sum);
    }
  } finally {
    Program.prototype.use = use;
    for (const k of kept) delete own[k];
  }
  // (The lower quarter: another program on the card only ever makes it longer.)
  const n = tries?.length ?? 1;
  const mid = (l: number[]): number => l.sort((a, b) => a - b)[l.length >> 2]!;
  return [...by.values()].map(({ all: _, ...p }) => ({ ...p, ms: +mid(sums.filter((_s, i) => !tries || p.name.startsWith(`${tries[i % tries.length]}: `)).map((s) => s.get(p.name) ?? 0)).toFixed(2), calls: Math.round((p.calls * n) / pictures), things: Math.round((p.things * n) / pictures), triangles: Math.round((p.triangles * n) / pictures) }))
    .sort((a, b) => b.ms - a.ms);
}
