// The account's sessions come to this machine by themselves: a disk has room
// for them, and Spotlights, Diary and Statistics tell only of what is here.
// (The web asks first: Fetch all.) One run at a time, the newest first, and
// none while a game is played. Nothing is written to the account.

import type { RunCloudRow } from '../../src/cloud/runs/types';
import { runCloudHook } from '../../src/runs/cloud-hook';

/** Failures of the run itself: the next one may well come. */
const ITS_OWN = ['missing', 'unreadable', 'newer', 'not_remote'];

let busy = false;
const fns = new Set<(came: number) => void>();
export const downloading = (): boolean => busy;
/** Called when a round begins (0) and when it ends, with how many runs came. */
export function onDownloads(fn: (came: number) => void): () => void {
  fns.add(fn);
  return () => void fns.delete(fn);
}
const say = (on: boolean, came: number): void => {
  busy = on;
  for (const fn of [...fns]) fn(came);
};

export class Downloads {
  /** Those that cannot be had: not asked for again before the next start. */
  private readonly not = new Set<string>();
  constructor(private readonly rows: () => Promise<Iterable<RunCloudRow>>, private readonly may: () => boolean) {}

  /** After each sync, and when a game is left. What stops it (offline, a game) is tried again then. */
  async run(): Promise<void> {
    if (busy || !this.may() || !runCloudHook()) return;
    busy = true;
    let came = 0;
    try {
      const todo = [...(await this.rows())].filter((r) => r.state === 'remote' && !this.not.has(r.runId)).sort((a, b) => (b.startedUs ?? 0) - (a.startedUs ?? 0));
      if (!todo.length) return void (busy = false);
      say(true, 0);
      for (const { runId } of todo) {
        const hook = runCloudHook();
        if (!hook || !this.may()) break;
        const r = await hook.fetch([runId]);
        if (r.ok) came++;
        else if (ITS_OWN.includes(r.why)) this.not.add(runId);
        else break;
      }
    } catch {
      /* the storage's fault: the next sync tries again */
    }
    say(false, came);
  }
}
