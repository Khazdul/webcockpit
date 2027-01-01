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
  /** Samples a dot, for the edges. */
  samples: 2 | 4;
  /** The fewest dots each way, of those, while the view moves (pace.ts). */
  coarse: number;
  /** Dots each way of each of the two shadow sheets (land/sun.ts). */
  sheet: number;
  /** Looks into a sheet for each dot (soft edges). */
  taps: 4 | 9 | 16;
  /** What is small is seen from so many times as far as usual (rank.ts STEPS). */
  far: number;
  // --- the woods (land/dusk/trees.ts, sprays.ts, grass.ts) ---
  /** So many of the trees there are: the others are a little larger for it. */
  woods: number;
  /** From so many CSS px a room trees get loose leaves, and have all of them at the other. */
  leafy: number;
  leaves: number;
  /** So many of a crown's tufts, each so much larger for it. */
  cards: number;
  /** What the leaves are: 0 tufts, 1 sprays of single leaves, more and smaller, on branches; 2 many times as many. */
  crowns: 0 | 1 | 2;
  /** Tufts of grass and flowers on a room's ground, and from so many CSS px on; leaves that fall in a wood's room at a time. */
  grass: number;
  grassy: number;
  falling: number;
  /** Places with fireflies, or moths round a lamp, in the picture at once; whether fireflies throw a little light on the ground (else they are fewer at each place, too). */
  flies: number;
  pools: boolean;
  // --- what one plays by is the same on every level (labels, lines, arrows): only how it is made ---
  /** The caves one is not in, seen from under the sky: cut open with walls that stand, or their plan flat on the rock. */
  caves: 'open' | 'flat';
}

/** The woods' part of each row. */
const WOODS = {
  low: { woods: 0.75, leafy: 104, leaves: 124, cards: 0.45, crowns: 0, grass: 0, grassy: 0, falling: 0, flies: 6, pools: false },
  medium: { woods: 1, leafy: 94, leaves: 114, cards: 0.55, crowns: 0, grass: 0, grassy: 0, falling: 0, flies: 11, pools: true },
  high: { woods: 1, leafy: 71, leaves: 87, cards: 0.68, crowns: 0, grass: 0, grassy: 0, falling: 0, flies: 14, pools: true },
  max: { woods: 1, leafy: 40, leaves: 72, cards: 1, crowns: 1, grass: 220, grassy: 56, falling: 1, flies: 18, pools: true },
  extreme: { woods: 1, leafy: 22, leaves: 80, cards: 1, crowns: 2, grass: 700, grassy: 30, falling: 3, flies: 22, pools: true },
} as const;

export const LEVEL: Readonly<Record<LevelName, Readonly<Level>>> = {
  low: { fps: 30, share: 0.3, dots: 1.6e6, over: 0.8, samples: 2, coarse: 0.5, sheet: 1536, taps: 4, far: 0.7, caves: 'flat', ...WOODS.low },
  medium: { fps: 60, share: 0.45, dots: 3e6, over: 1, samples: 4, coarse: 0.5, sheet: 2048, taps: 4, far: 0.85, caves: 'open', ...WOODS.medium },
  high: { fps: 60, share: 0.75, dots: 4.4e6, over: 1, samples: 4, coarse: 0.5, sheet: 3072, taps: 4, far: 1, caves: 'open', ...WOODS.high },
  max: { fps: 60, share: 0.85, dots: 8.3e6, over: 1, samples: 4, coarse: 0.7, sheet: 4096, taps: 9, far: 1.5, caves: 'open', ...WOODS.max },
  extreme: { fps: 1000, share: 1, dots: 19e6, over: 1.5, samples: 4, coarse: 1, sheet: 6144, taps: 16, far: 2.5, caves: 'open', ...WOODS.extreme },
};

export const titled = (q: Quality): string => q[0]!.toUpperCase() + q.slice(1);
export const fineOf = (n: LevelName): number => LEVEL_NAMES.indexOf(n);
export const levelAt = (fine: number): Readonly<Level> => LEVEL[LEVEL_NAMES[fine]!];
export const QUALITIES: readonly Quality[] = ['auto', ...LEVEL_NAMES];

/** Where `auto` begins, and the highest it goes by itself: never to Extreme. */
export const AUTO: LevelName = 'high';
const HIGHEST = fineOf('max');
/** A picture takes so long, ms: it no longer comes 30 times a second (then a lower level after `PATIENCE` ms); so long: soon. */
const HEAVY = 29;
const FAR_TOO_HEAVY = 70;
const PATIENCE = 6000;
/** Max costs some twice as much as High (tests/auto.test.ts). A card that takes so little for a million dots of High bears it on a whole screen as well, ms. */
const EASY = 1.1;
/** So long the pictures of a level that was chosen by hand must take before the player is told, ms. */
export const SLOW = 55;

/** Chooses for `auto`, by what the card takes for a whole picture. Once it has gone down it goes back to `AUTO` only after a long quiet time (another program may have had the card), and after a second time not at all: a look that comes and goes is worse than either. */
export class Auto {
  private since = Infinity;
  private quick = Infinity;
  private falls = 0;
  constructor(public fine = fineOf(AUTO)) {}
  /** Another map or another size: what was counted is not of this. */
  anew(): void {
    this.since = this.quick = Infinity;
  }
  /** `ms`: what pictures take now; `dots`: of how many. True: another level. */
  look(now: number, ms: number, dots: number): boolean {
    if (ms > HEAVY && this.fine > 0) {
      this.since = Math.min(this.since, now);
      if (now - this.since > (ms > FAR_TOO_HEAVY ? 2000 : PATIENCE)) return this.go(-1);
    } else this.since = Infinity;
    const back = this.fine < fineOf(AUTO);
    if (back ? this.falls < 2 && ms < 0.4 * HEAVY : !this.falls && this.fine < HIGHEST && dots > 3e5 && ms / (dots / 1e6) < EASY) {
      this.quick = Math.min(this.quick, now);
      if (now - this.quick > (back ? 10 : 1) * PATIENCE) return this.go(1);
    } else this.quick = Infinity;
    return false;
  }
  private go(d: 1 | -1): true {
    this.fine += d;
    if (d < 0) this.falls++;
    this.anew();
    return true;
  }
}
