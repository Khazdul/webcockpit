// The sky's layers in their order, the farthest first; over the panes in the
// same order. A pass that others read (`Draw.left`) stands before them.

import type { Pass } from '../pass';
import { Life } from '../life/life';
import { Aurora } from './aurora';
import { Birds } from './birds';
import { Clouds } from './clouds';
import { Drift } from './drift';
import { Glass } from './glass';
import { Heaven } from './heaven';
import { Meteors } from './meteors';
import { Night } from './night';
import { Perch } from './perch';
import { Rays } from './rays';
import { Rims } from './rims';
import { Wonders } from './wonders';

export const passes = (): Pass[] => {
  const rays = new Rays();
  const life = new Life((s) => rays.event(s, 'glimpse'));
  return [life, new Heaven(), new Aurora(life), new Meteors(life), new Wonders(life), new Clouds(), rays, new Birds(life), new Drift(life), new Night(life), new Glass(life), new Rims(), new Perch(life)];
};
