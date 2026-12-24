// The looks in 3D by name (core/lab.ts `MapStyle`).
import { board } from './board';
import { land } from './land/index';
import { parchment } from './parchment/index';
import type { StyledHost } from './styled';

export const STYLES: StyledHost['styles'] = { land, board, parchment };
