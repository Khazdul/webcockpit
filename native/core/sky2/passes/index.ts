// The sky's layers in their order, the farthest first; over the panes in the
// same order. A pass that others read (`Draw.left`) stands before them.

import type { Pass } from '../pass';
import { Cave } from './cave';
import { Clouds } from './clouds';
import { Body } from './body';
import { Fog } from './fog';
import { Ground } from './ground';
import { Darkness, Heaven } from './heaven';
import { House } from './house';
import { Rain } from './rain';
import { Rays } from './rays';
import { Rims } from './rims';
import { Snow } from './snow';
import { Storm } from './storm';

// (Rain and fog that are still on their way out stay outside a cave's mouth.)
export const passes = (): Pass[] =>
  [new Heaven(), new Clouds(), new Storm(), new Rays(), new Ground(), new Fog(), new Rain(), new Snow(), new Cave(), new House(), new Darkness(), new Rims(), new Body()];
