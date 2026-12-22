// A profile's new text into the running game and the store: the web client's
// `App.commitProfile` and `applyProfile` (src/app/app.ts, ADR 0105).

import type { ProfileWriteBack } from '../../src/app/writeback';
import type { CommitOptions, CommitResult } from '../../src/profiles';
import { FakeScheduler, ScriptEngine } from '../../src/script/engine';
import type { Profiles } from './profiles';

const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** A warning without its line: the same one after an edit above it. */
const bare = (w: string): string => w.replace(/^line \d+: /, '');

export class Applier {
  private running: string[] = [];
  constructor(private readonly h: { profiles: Profiles; script: Pick<ScriptEngine, 'loadProfile'>; writeBack: ProfileWriteBack; sys(text: string): void }) {}

  /** The profile was loaded whole, with these warnings. */
  loaded(warnings: readonly string[]): void {
    this.running = warnings.map(bare);
  }

  async commit(name: string, build: (stored: string) => string, opts: CommitOptions): Promise<CommitResult> {
    const { profiles, script, writeBack } = this.h;
    let stored: string;
    try {
      let rec: Awaited<ReturnType<Profiles['get']>>;
      let tries = 0;
      // From the read to the queued save nothing waits: what was typed before
      // is in the text read, what comes after is written on top.
      do {
        await writeBack.flush();
        rec = await profiles.get(name);
      } while (writeBack.busy && ++tries < 50);
      if (!rec) return { ok: false, reason: `No profile "${name}".`, stage: 'read' };
      stored = rec.text;
    } catch (e) {
      return { ok: false, reason: `Could not read the profile: ${why(e)}`, stage: 'read' };
    }
    const text = build(stored);
    if (text === stored) return { ok: true, changed: false, warnings: [], added: [] };
    let warnings: string[] = [];
    const added: string[] = [];
    if (opts.live) {
      const r = script.loadProfile(text, { keepVars: true });
      if (!r.ok) return { ok: false, reason: r.reason, stage: 'apply' };
      writeBack.discard();
      if (writeBack.target === null) void writeBack.setTarget(name);
      warnings = r.warnings;
      const before = [...this.running];
      for (const w of warnings) {
        const at = before.indexOf(bare(w));
        if (at < 0) added.push(w);
        else before.splice(at, 1);
      }
      this.loaded(warnings);
      if (!opts.quiet) this.h.sys(`Profile ${name} applied${warnings.length ? ` with ${warnings.length} warnings` : ''}.`);
    }
    try {
      await writeBack.save(name, text);
    } catch (e) {
      return { ok: false, reason: opts.live ? `Applied, but saving failed: ${why(e)}` : `Save failed: ${why(e)}`, stage: 'save' };
    }
    return { ok: true, changed: true, warnings, added };
  }
}

/** What loading a text would warn of, tried in an engine of its own that sends and says nothing. */
export function lint(text: string): string[] {
  const e = new ScriptEngine({ send: () => {}, message: () => {}, client: () => {}, scheduler: new FakeScheduler() });
  const r = e.loadProfile(text);
  return r.ok ? r.warnings : [];
}
