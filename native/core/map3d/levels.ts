// How fine the Landscape is drawn: one row a level, and nothing of it anywhere else. A style reads `Frame.level` (the row)
// or `Frame.fine` (which: 0 Low .. 4 Extreme). `auto` is not a row: styled.ts has chosen one before a style is asked. Pure.

export const LEVEL_NAMES = ['low', 'medium', 'high', 'max', 'extreme'] as const;
export type LevelName = (typeof LEVEL_NAMES)[number];
/** What the player chooses. */
export type Quality = LevelName | 'auto';

export interface Level {
  /** Pictures a second of what moves by itself, at most (never more than the screen's own; half on the battery, when `auto` chose), and how much of the card's time they may take before it is 30 (beat.ts). */
  fps: number;
  share: number;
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
  // --- the woods (dusk/trees.ts, woods.ts): their owner adds columns here ---
}

export const LEVEL: Readonly<Record<LevelName, Readonly<Level>>> = {
  low: { fps: 30, share: 0.25, dots: 1.6e6, over: 1, coarse: 0.5, samples: 4, sheet: 1536, trees: 768, treesEvery: 2, taps: 4, far: 0.75 },
  medium: { fps: 60, share: 0.3, dots: 3e6, over: 1, coarse: 0.5, samples: 4, sheet: 2048, trees: 1024, treesEvery: 2, taps: 4, far: 1 },
  high: { fps: 60, share: 0.4, dots: 4.4e6, over: 1, coarse: 0.5, samples: 4, sheet: 2048, trees: 1536, treesEvery: 1, taps: 4, far: 1 },
  max: { fps: 60, share: 0.8, dots: 8.3e6, over: 1, coarse: 0.7, samples: 4, sheet: 4096, trees: 3072, treesEvery: 1, taps: 9, far: 1.5 },
  extreme: { fps: 1000, share: 1, dots: 34e6, over: 1.5, coarse: 1, samples: 8, sheet: 8192, trees: 6144, treesEvery: 1, taps: 16, far: 2.5 },
};
