// The parchment (track `parchment`): the drawn map. A stub.
import { land } from './land/index';
import type { MakeStyle } from './style';
export const parchment: MakeStyle = (h) => land(h);
