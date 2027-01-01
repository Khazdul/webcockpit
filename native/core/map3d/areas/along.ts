// How far a place is from a line that a place's own paint draws: GLSL.

import type { Line } from './bree-ground';

export const f1 = (v: number): string => (Number.isInteger(v) ? `${v}.0` : `${+v.toFixed(4)}`);
/** How far p is from any piece of a line. */
export const along = (name: string, lines: readonly Line[]): string => {
  const parts = lines.flatMap((l) => l.slice(1).map((b, i) => [...l[i]!, ...b]));
  return `const vec4 ${name}_[${parts.length}] = vec4[${parts.length}](${parts.map((q) => `vec4(${q.map(f1).join(', ')})`).join(', ')});
float ${name}(vec2 p) {
  float d = 99.0;
  for (int i = 0; i < ${parts.length}; i++) {
    vec4 s = ${name}_[i];
    vec2 a = p - s.xy, b = s.zw - s.xy;
    d = min(d, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)));
  }
  return d;
}`;
};
