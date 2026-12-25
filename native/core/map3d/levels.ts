// How fine the Landscape is drawn: one row a level, and nothing of it anywhere else. A style reads `Frame.level` (the row)
// or `Frame.fine` (which: 0 Low .. 4 Extreme). `auto` is not a row: styled.ts has chosen one before a style is asked. Pure.

export const LEVEL_NAMES = ['low', 'medium', 'high', 'max', 'extreme'] as const;
export type LevelName = (typeof LEVEL_NAMES)[number];
/** What the player chooses. */
export type Quality = LevelName | 'auto';

export interface Level {
  /** Pictures a second of what moves by itself, on mains; the screen's own rate is always the most there is. On the battery half, when `auto` chose. */
  fps: number;
  /** So many dots at most are drawn in 3D, and how many each way to one of the screen's (over 1: more than are seen, put together after). */
  dots: number;
  over: number;
  /** The fewest dots each way, of those, while the view moves (pace.ts). */
  coarse: number;
  /** Samples a dot, for the edges. */
  samples: number;
  /** Dots each way of the shadow sheet of what stands still, and of the trees' own; the trees' is drawn every so many pictures. */
  sheet: number;
  trees: number;
  treesEvery: number;
  /** Looks into a sheet for each dot (soft edges). */
  taps: 4 | 9 | 16;
  /** What is small is seen from so many times as far as usual (rank.ts STEPS). */
  far: number;
  // --- the woods (land/dusk/trees.ts, sprays.ts, grass.ts) ---
  /** From so many CSS px a room trees get loose leaves, and have all of them at the other. */
  leafy: number;
  leaves: number;
  /** So much of a crown's leaves there are at the most. */
  cards: number;
  /** What the leaves are: 0 tufts, 1 sprays of single leaves, more and smaller, on branches; 2 many times as many. */
  crowns: 0 | 1 | 2;
  /** Tufts of grass and flowers on a room's ground, and from so many CSS px on; leaves that fall in a wood's room at a time. */
  grass: number;
  grassy: number;
  falling: number;
}

export const LEVEL: Readonly<Record<LevelName, Readonly<Level>>> = {
  low: { fps: 30, dots: 1.6e6, over: 1, coarse: 0.5, samples: 4, sheet: 1536, trees: 768, treesEvery: 2, taps: 4, far: 0.75, leafy: 100, leaves: 125, cards: 0.6, crowns: 0, grass: 0, grassy: 0, falling: 0 },
  medium: { fps: 30, dots: 3e6, over: 1, coarse: 0.5, samples: 4, sheet: 2048, trees: 1024, treesEvery: 2, taps: 4, far: 1, leafy: 80, leaves: 102, cards: 0.85, crowns: 0, grass: 0, grassy: 0, falling: 0 },
  high: { fps: 30, dots: 4.4e6, over: 1, coarse: 0.5, samples: 4, sheet: 2048, trees: 1536, treesEvery: 1, taps: 4, far: 1, leafy: 70, leaves: 90, cards: 1, crowns: 0, grass: 0, grassy: 0, falling: 0 },
  max: { fps: 60, dots: 8.3e6, over: 1, coarse: 0.7, samples: 4, sheet: 4096, trees: 3072, treesEvery: 1, taps: 9, far: 1.5, leafy: 44, leaves: 68, cards: 1, crowns: 1, grass: 110, grassy: 56, falling: 1 },
  extreme: { fps: 1000, dots: 34e6, over: 1.5, coarse: 1, samples: 8, sheet: 8192, trees: 6144, treesEvery: 1, taps: 16, far: 2.5, leafy: 22, leaves: 80, cards: 1, crowns: 2, grass: 420, grassy: 30, falling: 3 },
};
