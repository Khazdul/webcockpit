// What was found in `#weather test`: OK or Wrong and a comment for each
// effect, in a file for each system in the app's folder (`weather-test-windows.json`),
// for whoever mends them to read.

import { putFile } from '../disk';
import { EFFECTS, type Effect } from './effects';

export type Mark = 'ok' | 'wrong';
export interface Found {
  mark?: Mark;
  note?: string;
  /** For who reads the file: what it was called, when, and with which version of the app. */
  title: string;
  at: string;
  app: string;
}

export class Marks {
  private readonly all: Record<string, Found> = {};
  constructor(readonly system: string, private readonly app: string, text: string | null, private readonly save: (text: string) => void) {
    try {
      const v = JSON.parse(text ?? '{}') as { effects?: unknown };
      const had: unknown = v?.effects;
      if (typeof had !== 'object' || had === null) return;
      for (const [id, f] of Object.entries(had)) if (typeof f === 'object' && f !== null) this.all[id] = f as Found;
    } catch {
      // (Begun anew.)
    }
  }
  get(id: string): Readonly<Partial<Found>> {
    return Object.hasOwn(this.all, id) ? this.all[id]! : {};
  }
  set(e: Effect, to: { mark?: Mark | undefined; note?: string }): void {
    const { mark, note } = { ...this.get(e.id), ...to };
    if (!mark && !note) delete this.all[e.id];
    else this.all[e.id] = { ...(mark ? { mark } : {}), ...(note ? { note } : {}), title: `${e.group}: ${e.title}`, at: new Date().toISOString().slice(0, 16), app: this.app };
    this.save(`${JSON.stringify({ system: this.system, effects: this.all }, null, 2)}\n`);
  }
  count(of: readonly Effect[] = EFFECTS): { all: number; ok: number; wrong: number } {
    const n = (m: Mark): number => of.filter((e) => this.get(e.id).mark === m).length;
    return { all: of.length, ok: n('ok'), wrong: n('wrong') };
  }
  /** To paste in a message: what is wrong and what was said first, then the rest in short. */
  text(): string {
    const { all, ok, wrong } = this.count();
    const said = EFFECTS.filter((e) => this.get(e.id).mark === 'wrong' || this.get(e.id).note);
    const fine = EFFECTS.filter((e) => this.get(e.id).mark === 'ok' && !this.get(e.id).note);
    return [
      `Weather test, ${this.system}, app ${this.app}: ${ok} OK, ${wrong} wrong, ${all - ok - wrong} not marked`,
      ...said.map((e) => `- ${{ ok: 'OK', wrong: 'WRONG', '': 'NOTE' }[this.get(e.id).mark ?? '']} ${e.group}: ${e.title} (${e.id})${this.get(e.id).note ? `: ${this.get(e.id).note}` : ''}`),
      ...(fine.length ? [`OK: ${fine.map((e) => e.id).join(', ')}`] : []),
    ].join('\n');
  }
}

const fileOf = (system: string): string => `weather-test-${system.toLowerCase()}.json`;
export function openMarks(version: string): Marks {
  const system = host.system();
  return new Marks(system, version, host.read(fileOf(system)), (text) => void putFile(fileOf(system), text, true).catch((e: unknown) => console.info('weather test:', e)));
}
