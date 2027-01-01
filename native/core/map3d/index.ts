// The looks in 3D by name (core/lab.ts `MapStyle`).
import { moria } from './areas/moria-look';
import { board } from './board';
import { land } from './land/index';
import { parchment } from './parchment/index';
import type { MakeStyle } from './style';
import type { StyledHost } from './styled';

/** Places that the Landscape draws in a look of their own, by `Place.id`; the others are land like the rest. */
const PLACES: Readonly<Record<string, MakeStyle>> = { moria };

export const STYLES: StyledHost['styles'] = { land: (h) => (PLACES[h.place ?? ''] ?? land)(h), board, parchment };
