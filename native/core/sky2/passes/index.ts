// The sky's layers in their order, the farthest first; over the panes in the
// same order. A pass that others read (`Draw.left`) stands before them.

import type { Pass } from '../pass';
import { birdProgram } from '../life/birdgl';
import { Cave } from './cave';
import { Life } from '../life/life';
import { Aurora } from './aurora';
import { Birds } from './birds';
import { Clouds } from './clouds';
import { Body } from './body';
import { Drift } from './drift';
import { Fog } from './fog';
import { Glass } from './glass';
import { Ground } from './ground';
import { Darkness, Heaven } from './heaven';
import { House } from './house';
import { Meteors } from './meteors';
import { Night } from './night';
import { Perch } from './perch';
import { Rain } from './rain';
import { Rays } from './rays';
import { Rims } from './rims';
import { Small } from './small';
import { Snow } from './snow';
import { Storm } from './storm';
import { Wonders } from './wonders';

export const passes = (): Pass[] => {
  const rays = new Rays();
  const life = new Life((s) => rays.event(s, 'glimpse'));
  const bird = birdProgram();
  return [
    life, new Heaven(), new Aurora(life), new Meteors(life), new Wonders(life, bird), new Clouds(), new Storm(), rays, new Ground(), new Birds(life, bird),
    // (The spell first: rain and snow glow in its light.)
    // (Rain and fog that are still on their way out stay outside a cave's mouth.)
    new Darkness('out'), new Fog(), new Rain(), new Snow(), new Cave(), new House(), new Darkness('in'), new Drift(life), new Night(life), new Glass(life), new Rims(), new Perch(life, bird), new Small(life, bird), new Body(),
  ];
};
