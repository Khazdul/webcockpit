// The balloon notices' entry (stage 69, ADR 0159): the lazy chunk the
// weather controller imports while Settings → Weather → Balloons is on (on
// the desktop only). It wires the run's kills, level ups, deaths and
// achievements (feed.ts) to the balloons (balloons.ts).
//
// The rating is the Statistics pane's: the kill's XP against the median of
// the chain's last 30 mob kills. The chain's earlier runs are read once
// from the store (again when a run starts); the live run's kills are read
// from memory on each kill (O(kills), a few hundred at most, once per kill).

import type { RunEvent } from '../../runs/events';
import type { WeatherRuns } from '../hook';
import { type Balloons, type BalloonsHost, startBalloons } from './balloons';
import { KillRater } from '../../runs/kill-rating';
import { noticeOf, raterFor } from './feed';

export type { Balloons };

export interface NoticesDeps extends BalloonsHost {
  runs?: WeatherRuns;
  /** The Balloons switch: off, only what is asked for by `show` flies (`#weather balloon`). Absent: on. */
  on?: () => boolean;
}

const isKill = (e: RunEvent): boolean => e.type === 'kill' || e.type === 'pkill';
const NO_RATER = new KillRater();

export function startNotices(d: NoticesDeps): Balloons {
  const balloons = startBalloons(d);
  const runs = d.runs;
  if (!runs) return balloons;
  let prior: RunEvent[] = [];
  let gone = false;
  let seed = 0;
  const reseed = (): void => {
    const n = ++seed;
    runs
      .chain()
      .then((all) => {
        if (gone || n !== seed) return;
        // The live run's events are the same objects in the chain: leave them out.
        const live = new Set(runs.live());
        prior = all.filter((e) => isKill(e) && !live.has(e));
      })
      .catch(() => {
        /* no store: the live run alone */
      });
  };
  reseed();
  const unsub = runs.subscribe((e) => {
    if (e.type === 'run_start') {
      prior = [];
      reseed();
      return;
    }
    if (d.on && !d.on()) return;
    // The rater only for a kill (it reads the chain's kills).
    const n = noticeOf(e, isKill(e) ? raterFor(prior, runs.live()) : NO_RATER);
    if (n) balloons.show(n);
  });
  return {
    show: (k, o) => balloons.show(k, o),
    idle: () => balloons.idle(),
    list: () => balloons.list(),
    flights: () => balloons.flights(),
    frameRate: () => balloons.frameRate(),
    destroy() {
      gone = true;
      unsub();
      balloons.destroy();
    },
  };
}
