/** CSS's `cubic-bezier()`. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (u: number) => number {
  const at = (a: number, b: number, t: number): number => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return (u) => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    let [lo, hi, t] = [0, 1, u];
    for (let i = 0; i < 24; i++) {
      const x = at(x1, x2, t);
      if (Math.abs(x - u) < 1e-4) break;
      if (x < u) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return at(y1, y2, t);
  };
}
