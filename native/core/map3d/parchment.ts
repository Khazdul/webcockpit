// The parchment (track `parchment`): the drawn map. A stub.
import { land } from './land';
import type { MakeStyle } from './style';
export const parchment: MakeStyle = (h) => land(h);
