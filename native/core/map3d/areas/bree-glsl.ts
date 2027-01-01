// What lies on the ground of Bree, painted over the Landscape's own (land/dusk/paint.ts): fields in many colours with
// the roads between them.

import { along, f1 } from './along';
import { DITCH, DRY, EAST_ROAD, FIELDS, GREENWAY, HALF, LAID, THROUGH, TROD, WATERWAY, WEST_ROAD, WET, WHOLE } from './bree-ground';

export const PAINT = /* glsl */ `
${along('road', [WEST_ROAD, EAST_ROAD])}
${along('green', [GREENWAY])}
${along('ditch', [WATERWAY.map(({ x, y }) => [x, y] as const).concat([DITCH[DITCH.length - 1]!])])}
${along('dry', DRY)}
${along('trod', TROD)}
${along('through', [THROUGH])}
// The fields (bree-ground.ts fieldAt): which one, how far to its end and to its side.
vec4 fieldAt(vec2 p) {
  p -= vec2(${f1(FIELDS.x)}, ${f1(FIELDS.y)});
  vec2 q = vec2(${f1(Math.cos(FIELDS.turn))} * p.x + ${f1(Math.sin(FIELDS.turn))} * p.y, ${f1(Math.cos(FIELDS.turn))} * p.y - ${f1(Math.sin(FIELDS.turn))} * p.x);
  float v = q.y / ${f1(FIELDS.wide)} + 0.22 * sin(q.x * 0.31 + 2.0), j = floor(v);
  float u = q.x / ${f1(FIELDS.long)} + 0.16 * sin(q.y * 0.37 + 1.0) + mod(j, 2.0) * 0.46, i = floor(u);
  return vec4(i, j, (0.5 - abs(u - i - 0.5)) * ${f1(FIELDS.long)}, (0.5 - abs(v - j - 0.5)) * ${f1(FIELDS.wide)});
}
vec3 crop(float h, vec4 f, vec4 n) {
  vec3 grass = mix(vec3(0.066, 0.100, 0.030), vec3(0.112, 0.146, 0.048), n.y);
  float rows = 0.5 + 0.5 * sin(f.w * 15.0);
  if (h < 0.17) return mix(vec3(0.270, 0.215, 0.085), vec3(0.350, 0.290, 0.120), n.z) * (0.88 + 0.16 * rows); // barley
  if (h < 0.32) return mix(vec3(0.180, 0.185, 0.080), vec3(0.245, 0.235, 0.110), n.z) * (0.9 + 0.12 * rows); // oats
  if (h < 0.45) return mix(vec3(0.098, 0.074, 0.046), vec3(0.148, 0.114, 0.072), rows * 0.6 + n.w * 0.4); // ploughed
  if (h < 0.60) return mix(vec3(0.050, 0.090, 0.026), vec3(0.098, 0.140, 0.040), rows * 0.7 + n.z * 0.3); // beans and roots
  return h < 0.78 ? grass * vec3(1.35, 1.18, 0.95) : grass;
}
const float HALF[${HALF.length}] = float[${HALF.length}](${HALF.map(f1).join(', ')});
vec3 grassAt(vec4 n) { return mix(vec3(0.066, 0.102, 0.030), vec3(0.122, 0.148, 0.050), smoothstep(0.3, 0.7, n.y)) * (0.80 + 0.40 * n.z); }
// What a street is laid with.
vec3 laidAt(int k, vec4 n) {
  float a = n.z * 0.6 + n.w * 0.4;
  vec3 c = mix(vec3(0.158, 0.147, 0.121), vec3(0.200, 0.187, 0.155), a);
  if (k == ${LAID.GRAVEL}) c = mix(vec3(0.240, 0.226, 0.190), vec3(0.330, 0.313, 0.268), a);
  if (k == ${LAID.SLABS}) c = mix(vec3(0.116, 0.118, 0.115), vec3(0.150, 0.152, 0.148), a);
  if (k == ${LAID.SAWDUST}) c = mix(vec3(0.250, 0.170, 0.083), vec3(0.350, 0.250, 0.130), a);
  if (k == ${LAID.BRICK}) c = mix(vec3(0.158, 0.070, 0.044), vec3(0.215, 0.098, 0.062), a);
  if (k == ${LAID.CLAY}) c = mix(vec3(0.225, 0.108, 0.062), vec3(0.300, 0.152, 0.088), a);
  if (k == ${LAID.MUD}) c = mix(vec3(0.150, 0.112, 0.064), vec3(0.230, 0.178, 0.106), a);
  if (k == ${LAID.DIRT}) c = mix(vec3(0.215, 0.165, 0.102), vec3(0.300, 0.236, 0.150), a);
  if (k == ${LAID.COBBLES}) c = mix(vec3(0.140, 0.133, 0.120), vec3(0.176, 0.166, 0.148), a);
  return c;
}
// How far a place is into the street, from its verge (rooms; below 0: on the verge). s: the room's sides.
float wayAt(vec2 f, ivec2 at, ivec4 s, float wide) {
  vec2 q = f - 0.5;
  float d = max(abs(q.x), abs(q.y)) - wide;
  for (int i = 0; i < 4; i++) {
    if ((s[i] & 7) == 0) continue;
    vec2 to = i == 0 ? vec2(0.0, 1.0) : i == 1 ? vec2(0.0, -1.0) : i == 2 ? vec2(1.0, 0.0) : vec2(-1.0, 0.0);
    // (To a house goes a path.)
    float w = cellAt(at + ivec2(to)).b == 2 ? 0.16 : wide;
    if (dot(q, to) > 0.0) d = min(d, abs(dot(q, to.yx)) - w);
  }
  return -d;
}
// The same of one that is laid from wall to wall: only where it ends in the grass is it uneven.
float endAt(vec2 f, ivec2 at) {
  float d = 1.0;
  for (int i = 0; i < 4; i++) {
    vec2 to = i == 0 ? vec2(0.0, 1.0) : i == 1 ? vec2(0.0, -1.0) : i == 2 ? vec2(1.0, 0.0) : vec2(-1.0, 0.0);
    if (cellAt(at + ivec2(to)).b == 0) d = min(d, 0.455 - dot(f - 0.5, to));
  }
  return d;
}
void street(inout vec3 c, vec2 p, vec4 n) {
  // (One ground goes over into the next unevenly.)
  vec2 u = p - uGrid.xy + (vec2(n.w, n.z) - 0.5) * 0.10;
  ivec2 at = ivec2(floor(u));
  ivec4 k = cellAt(at);
  if (k.b != 1) at = ivec2(floor(p - uGrid.xy)), k = cellAt(at), u = clamp(u, vec2(at), vec2(at) + 0.999);
  int m = k.g >> 3;
  if (m == 0) return;
  int of = m & 15;
  vec3 grass = grassAt(n);
  if (of == ${LAID.LAWN}) { c = grass * 1.12; return; }
  float in_ = m >= ${WHOLE} ? endAt(u - vec2(at), at) + (n.z - 0.5) * 0.07 : wayAt(u - vec2(at), at, ivec4(texelFetch(uSides, at, 0) * 255.0 + 0.5), HALF[of]) + (n.z - 0.5) * 0.07;
  vec3 stone = laidAt(of, n) * (0.92 + 0.16 * n.y);
  // Ruts, with grass between them.
  if (of == ${LAID.MUD}) stone = mix(stone, grass, 0.7 * smoothstep(0.17, 0.24, in_) * smoothstep(0.35, 0.55, n.y * 0.5 + n.z * 0.5));
  if (of == ${LAID.SAWDUST}) stone = mix(stone, vec3(0.200, 0.120, 0.062), 0.45 * smoothstep(0.58, 0.72, n.w * 0.6 + n.y * 0.4));
  vec3 verge = mix(grass, vec3(0.120, 0.098, 0.056), 0.55 * smoothstep(0.45, 0.65, n.y * 0.5 + n.z * 0.5));
  c = mix(verge * mix(0.68, 1.0, smoothstep(0.0, 0.10, -in_)), stone * mix(0.86, 1.0, smoothstep(0.0, 0.08, in_)), smoothstep(-0.02, 0.035, in_));
  // The way through the town is known by its wheels: two ruts, the stones worn pale between them and beside.
  float t = through(p) + (n.z - 0.5) * 0.02;
  if (t < 0.4) c *= mix(vec3(1.0), mix(vec3(1.20, 1.16, 1.08), vec3(0.66, 0.60, 0.52), 1.0 - smoothstep(0.018, 0.080, abs(t - 0.145))), 1.0 - smoothstep(0.25, 0.36, t));
}
void own(inout vec3 c, inout vec3 bed, vec2 p, Land l, ivec4 cell, vec4 g, vec4 n) {
  int here = cellAt(ivec2(floor(p - uGrid.xy))).b;
  // Bree-hill from afar: a broad soft shadow at the foot of its banks, and lighter ground up on it.
  float above = texture(uGround, (p + vec2(0.0, 1.3) - uGrid.xy) / uGrid.zw).x - g.x;
  float tall = mix(1.0, 0.58, smoothstep(0.25, 1.05, above)) * (1.0 + 0.22 * smoothstep(1.5, 2.3, g.x));
  if (here == 1) { street(c, p, n); c *= tall; }
  if (here != 0) return;
  float far = farAt(p), fine = 0.78 + 0.44 * n.z;
  vec3 turf = mix(vec3(0.060, 0.092, 0.028), vec3(0.115, 0.140, 0.050), smoothstep(0.3, 0.7, n.y)) * fine;
  vec4 f = fieldAt(p);
  float edge = min(f.z, f.w) + (n.z - 0.5) * 0.10;
  float h = fract(sin(dot(f.xy, vec2(12.9898, 78.233))) * 43758.5453);
  // (Within the hedge there are gardens and grass, and no fields.)
  float out_ = 1.0 - smoothstep(0.15, 0.5, l.w[1]);
  vec3 o = mix(turf, crop(h, f, n), out_ * smoothstep(0.16, 0.30, edge) * smoothstep(0.9, 1.6, far + (n.y - 0.5) * 0.6));
  // Bree-hill's side: a bank, darker the steeper it is, with bare earth in it.
  float bank = (1.0 - out_) * smoothstep(0.48, 0.85, length(g.yz));
  o *= 1.0 + 0.55 * (1.0 - out_) * (1.0 - bank);
  o = mix(o, mix(vec3(0.046, 0.064, 0.020), vec3(0.135, 0.104, 0.060), smoothstep(0.48, 0.62, n.z * 0.55 + n.w * 0.45)), 0.78 * bank);
  // Under the hedgerows it is dark.
  o *= mix(1.0, mix(0.62, 1.0, smoothstep(0.02, 0.20, edge)), out_);
  // The wood's floor.
  o = mix(o, mix(vec3(0.034, 0.048, 0.020), vec3(0.086, 0.072, 0.036), smoothstep(0.4, 0.68, n.y * 0.6 + n.z * 0.4)), smoothstep(0.25, 0.65, l.w[2]));
  // The Greenway is hardly to be seen; the East Road is trodden, with grass along it.
  float gw = green(p) + (n.z - 0.5) * 0.14;
  o = mix(o, turf * vec3(1.35, 1.2, 1.05), 0.85 * smoothstep(0.50, 0.32, gw));
  o = mix(o, vec3(0.180, 0.145, 0.082) * fine, 0.5 * smoothstep(0.09, 0.02, abs(gw - 0.15)) * smoothstep(0.35, 0.6, n.y + 0.15));
  float rd = road(p) + (n.z - 0.5) * 0.10;
  o = mix(o, turf, smoothstep(0.62, 0.42, rd));
  o = mix(o, mix(vec3(0.215, 0.165, 0.100), vec3(0.330, 0.262, 0.168), n.z * 0.6 + n.w * 0.4), smoothstep(0.33, 0.21, rd));
  // The dike: the ponds' own water with an uneven edge, in a soft bank of darker grass; dry in the north, a dip with long grass.
  float di = p.y < -98.0 ? ditch(p) + (n.y - 0.5) * 0.16 + (n.z - 0.5) * 0.07 : 9.0;
  o = mix(o, turf * mix(vec3(0.52, 0.56, 0.50), vec3(1.0), smoothstep(${f1(WET)}, 0.62, di)), smoothstep(0.80, 0.50, di));
  poured = clamp(0.5 + (${f1(WET)} - di) / 0.18, 0.0, 1.0);
  bed = mix(bed, vec3(0.064, 0.080, 0.066) * (0.85 + 0.3 * n.y), poured * (1.0 - smoothstep(0.30, 0.46, l.w[6] + l.w[7])));
  float dr = dry(p) + (n.z - 0.5) * 0.08;
  o = mix(o, turf * vec3(0.62, 0.60, 0.55), 0.85 * smoothstep(0.26, 0.10, dr));
  // Where the way goes on and there is no room: trodden, and duller than a street.
  float tr = trod(p) + (n.z - 0.5) * 0.07;
  o = mix(o, mix(vec3(0.205, 0.168, 0.108), vec3(0.300, 0.250, 0.168), n.z * 0.6 + n.w * 0.4), 0.92 * smoothstep(0.25, 0.17, tr));
  o *= tall;
  c = mix(c, o, max(smoothstep(0.15, 0.5, far), smoothstep(0.25, 0.17, tr)));
}`;
