// The ground of Rivendell where no room is, painted over the Landscape's own (land/dusk/paint.ts): moss and old leaves
// under the trees, pale limestone where it is steep, and up on the moor grass bleached by the wind with heather in it.

import { along, f1 } from './along';
import { MOOR, POOL, RILL, RILLS } from './rivendell-ground';

export const PAINT = /* glsl */ `
${along('rill', [RILL])}
void own(inout vec3 c, inout vec3 bed, vec2 p, Land l, ivec4 cell, vec4 g, vec4 n) {
  // Clear water over pale stones.
  float wet = l.w[6] + l.w[7];
  bed *= vec3(1.15, 1.30, 1.22);
  float far = farAt(p), steep = length(g.yz);
  // (A wood's floor where one walks: lighter than the wood round it.)
  if (cellAt(ivec2(floor(p - uGrid.xy))).b != 0) {
    // White stone where the Elves have laid their floors.
    if (cell.r == 2) c = mix(vec3(0.176, 0.174, 0.166), vec3(0.232, 0.228, 0.214), smoothstep(0.3, 0.7, n.y)) * (0.9 + 0.2 * n.z);
    if (cell.r == 4) c = c * 1.35 + vec3(0.012, 0.014, 0.004);
    // The gate's rooms lie in the valley's shade: pale trodden ground, seen there and by night too.
    if (cell.r == 11 && (p.y < -20.0 && p.x < 384.0 || p.x > 398.0)) c = mix(c, vec3(0.330, 0.300, 0.215) * (0.85 + 0.3 * n.z), 0.35) * 1.22;
    return;
  }
  float up = clamp(g.x / ${f1(MOOR)} + (n.x - 0.5) * 0.5, 0.0, 1.2), fine = 0.72 + 0.56 * n.z;
  // Low down: grass in the open, moss and last year's leaves among the oaks.
  // (Longer and deeper than the lawns one walks on, with drifts of flowers.)
  vec3 low = mix(vec3(0.112, 0.182, 0.050), vec3(0.222, 0.256, 0.082), smoothstep(0.3, 0.7, n.y));
  vec3 bloom = n.x > 0.52 ? vec3(0.62, 0.60, 0.50) : n.x > 0.46 ? vec3(0.56, 0.45, 0.12) : vec3(0.30, 0.27, 0.52);
  low = mix(low, bloom, 0.26 * smoothstep(0.55, 0.72, n.w) * smoothstep(0.50, 0.66, n.y * 0.55 + n.x * 0.45));
  vec3 wood = mix(vec3(0.052, 0.076, 0.030), vec3(0.122, 0.104, 0.052), smoothstep(0.42, 0.66, n.y * 0.6 + n.z * 0.4));
  vec3 needles = mix(vec3(0.050, 0.064, 0.038), vec3(0.096, 0.082, 0.056), smoothstep(0.35, 0.7, n.y));
  vec3 moor = mix(vec3(0.196, 0.186, 0.112), vec3(0.262, 0.238, 0.158), smoothstep(0.3, 0.7, n.y));
  moor = mix(moor, vec3(0.158, 0.112, 0.128), 0.7 * smoothstep(0.52, 0.68, n.x * 0.55 + n.y * 0.45));
  moor = mix(moor, vec3(0.110, 0.128, 0.066), 0.6 * smoothstep(0.55, 0.40, n.x * 0.7 + n.z * 0.3));
  vec3 o = mix(low, wood, smoothstep(0.02, 0.10, l.w[2] - 0.4));
  o = mix(o, needles, smoothstep(0.36, 0.60, up));
  o = mix(o, moor, smoothstep(0.74, 0.94, up)) * fine;
  // Limestone: pale, in beds that lie nearly level.
  float beds = noise(vec2(g.x * 6.5 + n.y * 1.6, n.x * 7.0));
  vec3 rock = mix(vec3(0.225, 0.220, 0.208), vec3(0.460, 0.444, 0.404), beds * 0.7 + n.w * 0.3) * (0.8 + 0.4 * n.z);
  rock = mix(rock, vec3(0.090, 0.104, 0.056), 0.45 * smoothstep(0.55, 0.72, n.y));
  // By the house it is white, with black flecks in it.
  float white = smoothstep(1.7, 0.9, far) * smoothstep(3.2, 2.7, g.x);
  rock = mix(rock, mix(vec3(0.300, 0.294, 0.272), vec3(0.440, 0.432, 0.402), beds * 0.5 + n.z * 0.5) * mix(1.0, 0.2, smoothstep(0.66, 0.74, n.w)), white);
  // Low on the sides it is broken out in a pale cliff.
  float brow = smoothstep(4.6, 2.8, far + (n.x - 0.5) * 3.0) * smoothstep(0.62, 0.42, up);
  rock = mix(rock, mix(vec3(0.470, 0.453, 0.398), vec3(0.740, 0.710, 0.636), smoothstep(0.25, 0.75, beds * 0.7 + n.w * 0.3)) * (0.85 + 0.3 * n.z), brow);
  o = mix(o, rock, smoothstep(1.0 - 0.30 * brow, 1.42 - 0.40 * brow, steep + (n.z - 0.5) * 0.7 + (beds - 0.5) * 0.35));
  // Along the water: pale gravel and wet stones.
  o = mix(o, mix(vec3(0.150, 0.148, 0.132), vec3(0.290, 0.280, 0.246), n.w * 0.6 + n.z * 0.4), 0.85 * smoothstep(0.16, 0.32, wet + (n.z - 0.5) * 0.12));
  // The rill: clear over pale stones, white where it is quick, with gravel and a deeper green along it.
  if (p.x > 382.0 && p.x < 400.0 && p.y > -13.0 && p.y < -7.0) {
    float ri = min(rill(p), length(p - vec2(${POOL.map(f1).join(', ')})) - 0.25) + (n.y - 0.5) * 0.10 + (n.z - 0.5) * 0.07;
    o *= mix(vec3(0.66, 0.78, 0.60), vec3(1.0), smoothstep(0.24, 0.62, ri));
    o = mix(o, mix(vec3(0.200, 0.190, 0.160), vec3(0.420, 0.400, 0.345), n.w * 0.6 + n.z * 0.4), 0.9 * smoothstep(${f1(RILLS + 0.13)}, ${f1(RILLS + 0.05)}, ri + (n.w - 0.5) * 0.10));
    poured = clamp(0.5 + (${f1(RILLS)} - ri) / 0.09, 0.0, 1.0);
    bed = mix(bed, mix(vec3(0.150, 0.190, 0.160), vec3(0.030, 0.090, 0.092), smoothstep(${f1(RILLS)}, -0.10, ri)) * (0.75 + 0.5 * n.w) + vec3(0.30, 0.34, 0.34) * smoothstep(0.56, 0.72, n.w * 0.5 + n.z * 0.5) * smoothstep(0.35, 0.8, steep), poured * (1.0 - smoothstep(0.30, 0.46, wet)));
  }
  // Under the great trees' crown it is dark and green.
  if (p.x < 376.2 && p.y > -12.2 && p.y < 2.2) o = mix(vec3(0.030, 0.050, 0.016) * fine, o, smoothstep(0.7, 1.3, far));
  c = mix(c, o, smoothstep(0.35, 0.8, far));
}`;
