// The sky's layers in their order, the farthest first; over the panes in the
// same order. A pass that others read (`Draw.left`) stands before them.

import type { Pass } from '../pass';
import { Clouds } from './clouds';
import { Darkness, Heaven } from './heaven';
import { Body } from './body';
import { Fog } from './fog';
import { Rain } from './rain';
import { Rays } from './rays';
import { Rims } from './rims';
import { Snow } from './snow';
import { Storm } from './storm';

export const passes = (): Pass[] => [new Heaven(), new Clouds(), new Storm(), new Rays(), new Darkness(), new Fog(), new Rain(), new Snow(), new Rims(), new Body()];
