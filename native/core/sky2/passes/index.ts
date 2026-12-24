// The sky's layers in their order, the farthest first; over the panes in the
// same order. A pass that others read (`Draw.left`) stands before them.

import type { Pass } from '../pass';
import { Cave } from './cave';
import { Clouds } from './clouds';
import { Ground } from './ground';
import { Heaven } from './heaven';
import { House } from './house';
import { Rays } from './rays';
import { Rims } from './rims';

export const passes = (): Pass[] => [new Heaven(), new Clouds(), new Rays(), new Ground(), new Cave(), new House(), new Rims()];
