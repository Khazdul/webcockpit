// The fields nobody has mapped, in the lands that are tilled (the Shire, Buckland, Bree-land): parcels with hedges between them and an orchard here
// and there. What stands there is planted (grow.ts); each parcel's own colour is painted (dusk/paint.ts). One rule for both.

/** A parcel's sides, rooms; how its corners bend. */
const LONG = 5.2, WIDE = 3.7, BEND = 0.45;
const fract = (n: number): number => n - Math.floor(n);

export interface Parcel { /** Its number, 0..1. */ of: number; /** From here to the nearest hedge, rooms. */ hedge: number; along: number }
export function parcelAt(x: number, y: number): Parcel {
  const u = (0.88 * x + 0.47 * y + BEND * Math.sin(y * 0.61)) / LONG;
  const row = Math.floor(u);
  const v = (0.88 * y - 0.47 * x + BEND * Math.sin(x * 0.53)) / WIDE + 0.37 * row;
  const col = Math.floor(v);
  const [a, b] = [Math.abs(fract(u + 0.5) - 0.5) * LONG, Math.abs(fract(v + 0.5) - 0.5) * WIDE];
  return { of: fract(row * 0.7549 + col * 0.5698), hedge: Math.min(a, b), along: a < b ? v * WIDE : u * LONG };
}
/** Of a parcel (0..1): it is an orchard. */
export const orchard = (of: number): boolean => of > 0.80;

/** The same for the ground's paint: a parcel's number. */
export const PARCEL_GLSL = /* glsl */ `
float parcelAt(vec2 p) {
  float row = floor((0.88 * p.x + 0.47 * p.y + ${BEND} * sin(p.y * 0.61)) / ${LONG}), col = floor((0.88 * p.y - 0.47 * p.x + ${BEND} * sin(p.x * 0.53)) / ${WIDE} + 0.37 * row);
  return fract(row * 0.7549 + col * 0.5698);
}
`;
