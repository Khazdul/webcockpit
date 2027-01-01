/** A CSS colour (`#rgb`, `#rrggbb`, `rgb()`, `rgba()`, `transparent`) as 0..1: red, green, blue, alpha. */
export function parseColor(s: string): [number, number, number, number] {
  const t = s.trim();
  if (t === 'transparent') return [0, 0, 0, 0];
  if (t[0] === '#') {
    const h = t.length === 4 ? [...t.slice(1)].map((c) => c + c).join('') : t.slice(1);
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const m = /^rgba?\(([^)]*)\)$/.exec(t);
  if (!m) throw new Error(`a colour: ${s}`);
  const [r, g, b, a = 1] = m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number) as [number, number, number, number?];
  return [r / 255, g / 255, b / 255, a];
}

/** `s` with its alpha times `k`. */
export function faded(s: string, k: number): string {
  const [r, g, b, a] = parseColor(s);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${+(a * k).toFixed(4)})`;
}
