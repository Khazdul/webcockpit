// The board (track `board`): today's tiles, tilted and a little raised. A stub.
import { land } from './land/index';
import type { MakeStyle } from './style';
export const board: MakeStyle = (h) => land(h);
