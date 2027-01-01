// The sky's layers in their order, the farthest first; over the panes in the
// same order. A pass that others read (`Draw.left`) stands before them.
//
// Each is of one switch (Settings, Weather) and in a file of its own; which
// belong to one effect: notes/lab/weather-night.md, "Who owns what".

import type { Pass } from '../pass';
import { Planner } from '../planner';
import type { Shows } from '../shows';
import { Aurora } from './aurora';
import { Birds } from './birds';
import { Body } from './body';
import { Clouds } from './clouds';
import { Darkness } from './darkness';
import { Drip } from './drip';
import { Dust } from './dust';
import { Fog } from './fog';
import { Ground } from './ground';
import { Heaven } from './heaven';
import { Icicles } from './icicles';
import { Meteors } from './meteors';
import { Rain } from './rain';
import { Rays } from './rays';
import { Rims } from './rims';
import { Snow } from './snow';
import { Star } from './star';
import { Storm } from './storm';
import { Web } from './web';

const ORDER: readonly (readonly [keyof Shows | 'body', (plan: Planner) => Pass])[] = [
  ['weather', () => new Heaven()],
  ['weather', (plan) => new Aurora(plan)],
  ['weather', (plan) => new Meteors(plan)],
  ['weather', (plan) => new Star(plan)],
  ['weather', () => new Clouds()],
  ['weather', () => new Storm()],
  ['weather', (plan) => new Rays(plan)],
  ['scenery', () => new Ground()],
  ['life', (plan) => new Birds(plan)],
  // (The spell first: rain and snow glow in its light.)
  ['weather', () => new Darkness()],
  ['weather', () => new Fog()],
  ['weather', () => new Rain()],
  ['weather', () => new Snow()],
  ['weather', (plan) => new Dust(plan)],
  ['life', (plan) => new Web(plan)],
  ['weather', (plan) => new Icicles(plan)],
  ['weather', (plan) => new Drip(plan)],
  ['weather', () => new Rims()],
  // (Last: it is there under a roof too, and what comes before it fades there.)
  ['body', () => new Body()],
];

/** The passes, each made when its switch is first on: a card compiles nothing that is never shown. */
export class Layers {
  private readonly plan = new Planner();
  private readonly made: (Pass | undefined)[] = [];
  of(shows: Shows): Pass[] {
    return [this.plan, ...ORDER.flatMap(([group, make], i) => (group === 'body' || shows[group] ? [(this.made[i] ??= make(this.plan))] : []))];
  }
}
