// The app among those online (src/cloud/beat.ts, ADR 0147): the web client's
// own heartbeat, `POST /api/beat` with its five fields and no cookie. The
// device id is a random one of this folder's (`wc.device`), the same through
// restarts and accounts, and tied to none. The five fields have no word for
// the app (`other`): the site knows it, and its version, by the name each of
// its requests gives (app/src/cloud.rs; the web's ADR 0216).
//
// Only with `--cloud`, never to the real service from a check
// (`may_beat` in app/src/cloud.rs), and only with the service's flag `stats`.

import type { BeatState } from '../../shared/cloud/api';
import { CLIENT_VERSION } from '../../src/core/build-info';
import { type BeatHandle, BEAT_MS, SHARED_KEY, startBeat } from '../../src/cloud/beat';
import { configAnswer } from '../../src/cloud/config';

/** After the start, which it must not slow. */
const START_MS = 2000;

export class Usage {
  private beat: BeatHandle | null = null;
  private visible = true;
  private readonly heard = new Set<() => void>();

  constructor(private readonly view: () => BeatState) {}

  start(): void {
    if (host.cloudBeats()) setTimeout(() => void this.ask(), START_MS);
  }

  /** The web asks once for each page; a page of the app is an evening, so without an answer it asks again. */
  private async ask(): Promise<void> {
    const config = await configAnswer();
    if (!config) return void setTimeout(() => void this.ask(), BEAT_MS);
    if (config.flags.stats !== true) return;
    const heard = this.heard;
    const { view } = this;
    const hidden = (): boolean => !this.visible;
    this.beat = startBeat({
      state: view,
      version: CLIENT_VERSION,
      type: 'desktop',
      browser: 'other',
      // (No other tabs here: what an earlier start noted must not stand for this one.)
      storage: { getItem: (k) => (k === SHARED_KEY ? null : localStorage.getItem(k)), setItem: (k, v) => void (k !== SHARED_KEY && localStorage.setItem(k, v)) },
      doc: {
        get visibilityState() {
          return hidden() ? 'hidden' : 'visible';
        },
        addEventListener: (_t, fn) => void heard.add(fn),
        removeEventListener: (_t, fn) => void heard.delete(fn),
      },
    });
  }

  /** The start page or the game came. */
  viewed(): void {
    this.beat?.stateChanged();
  }

  /** The start page can be seen, or not. */
  seen(on: boolean): void {
    if (on === this.visible) return;
    this.visible = on;
    for (const fn of this.heard) fn();
  }
}
