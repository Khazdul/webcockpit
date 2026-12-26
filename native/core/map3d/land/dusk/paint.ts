// The ground's colours for the near view: bake.ts's own painting, with a
// town's stones and the houses' floors left to what is drawn on top.

import { GROUND_GLSL } from '../bake';
import { ROWS } from '../lay';
import { SOIL_GLSL } from '../soil';

export const DUSK_PAINT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
${GROUND_GLSL}
${SOIL_GLSL}
uniform highp sampler2D uGround;
out vec4 o;

float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

void main() {
  vec2 p = vP;
  Land l = landAt(p);
  vec4 g = texture(uGround, (p - uGrid.xy) / uGrid.zw);
  float steep = length(g.yz);
  float n1 = fbm(p * 0.35), n2 = fbm(p * 1.7 + 11.0), n3 = fbm(p * 6.0 + 3.0), n4 = noise(p * 26.0);

  // Grass, from fresh in the lows to dry on the heights, with flowers in some places.
  vec3 grass = mix(vec3(0.064, 0.104, 0.030), vec3(0.142, 0.158, 0.050), smoothstep(0.3, 0.72, n1 * 0.6 + n2 * 0.45));
  grass = mix(grass, vec3(0.200, 0.170, 0.080), 0.6 * smoothstep(0.55, 0.8, n2));
  grass *= 0.8 + 0.4 * n3;
  // Each land has its own: open ground most, a wood's floor and the hills with something left of what they are.
  Soil soil = soilAt(p);
  vec3 plain = grass;
  grass = soiled(grass, soil, p, n1, n2, n3, n4);
  vec3 brush = mix(vec3(0.115, 0.125, 0.045), vec3(0.195, 0.165, 0.07), n2) * (0.7 + 0.6 * n3);
  vec3 floor_ = mix(vec3(0.035, 0.055, 0.018), vec3(0.085, 0.07, 0.032), smoothstep(0.35, 0.7, n2)) * (0.7 + 0.6 * n3);
  vec3 heath = mix(vec3(0.165, 0.155, 0.055), vec3(0.235, 0.185, 0.095), n2) * (0.75 + 0.5 * n3);
  vec3 turn = grass / max(plain, vec3(0.02));
  brush = mix(brush, mix(grass, brush * turn, 0.5) * 0.92, 0.7);
  floor_ = mix(floor_, mix(grass * 0.5, floor_ * turn, 0.35), 0.7);
  heath = mix(heath, mix(grass, heath * turn, 0.4), 0.7);
  // Rock with layers that lean.
  float strata = noise(vec2(g.x * 7.0 + n2 * 3.0, n1 * 6.0));
  vec3 rock = mix(vec3(0.105, 0.102, 0.105), vec3(0.235, 0.215, 0.195), strata * 0.65 + n3 * 0.35);
  rock = mix(rock, vec3(0.17, 0.135, 0.1), 0.35 * smoothstep(0.5, 0.75, n1));
  // (Lichen and rust in it: grey is land without rooms, grey.ts.)
  // (Red rock has its own warmth and takes little more.)
  rock *= soil.rock * mix(mix(vec3(1.10, 1.0, 0.80), vec3(1.0, 1.02, 0.74), smoothstep(0.42, 0.62, n2)), vec3(1.0, 1.0, 1.06), 0.8 * smoothstep(1.15, 1.6, soil.rock.r / soil.rock.b));
  float bare = smoothstep(0.45, 1.0, steep + (n3 - 0.5) * 0.7);
  vec3 c = grass * l.w[0] + brush * l.w[1] + floor_ * l.w[2] + mix(heath, rock, bare * 0.8) * l.w[3];
  vec3 alp = mix(rock, heath * 0.85, 0.45 * (1.0 - bare) * smoothstep(0.35, 0.6, n2));
  // Snow lies high and where it is not too steep.
  float snow = smoothstep(3.9, 5.2, g.x + (n2 - 0.5) * 2.4) * smoothstep(1.5, 0.7, steep + (n3 - 0.5) * 0.5);
  // The rock breaks through it on the ridges and in layers where it is steep.
  float through = smoothstep(0.35, 0.85, steep + (strata - 0.5) * 0.9 + (n3 - 0.5) * 0.4);
  // (Stony ground there, not pasture: a mountain's own slopes are no dunes.)
  alp = mix(alp, rock * mix(0.8, 1.25, n4), 0.6 * smoothstep(0.35, 0.8, strata * 0.6 + n3 * 0.4));
  alp = mix(alp, vec3(0.62, 0.67, 0.74) * (0.9 + 0.2 * n3), snow * (1.0 - 0.8 * through));
  c += alp * l.w[4];
  c = mix(c, mix(rock, heath, 0.35 * n2) * 0.85, 0.9 * smoothstep(0.04, 0.3, l.rock + (n3 - 0.5) * 0.12));
  // A town's ground: its stones are laid near by (ground.ts); here their colour, and the earth trodden over them.
  vec3 paved = mix(vec3(0.150, 0.146, 0.142), vec3(0.235, 0.218, 0.190), n2 * 0.7 + n3 * 0.3);
  paved = mix(paved, vec3(0.175, 0.145, 0.098), 0.55 * smoothstep(0.52, 0.72, n1 * 0.4 + n2 * 0.6));
  c += paved * l.w[5];
  c = mix(c, rock * 0.9, 0.7 * smoothstep(0.9, 1.6, steep) * (1.0 - l.w[4]));

  // Tilled land: furrows, corn, and rows of what grows there; it ends before the room does where the next is another's.
  {
    vec2 at = p - uGrid.xy;
    ivec2 co = ivec2(floor(at));
    ivec4 here = cellAt(co);
    int lay = here.b == 1 && (here.r < 7 || here.r > 10) ? here.a >> 4 : 0, crop = lay & 7;
    if (crop > 1) {
      vec2 f = at - vec2(co);
      float rim = 1.0;
      for (int i = 0; i < 4; i++) {
        ivec4 q = cellAt(co + (i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0)));
        if (q.b == 1 && (q.a >> 4) == lay) continue;
        rim = min(rim, i == 0 ? 1.0 - f.y : i == 1 ? f.y : i == 2 ? 1.0 - f.x : f.x);
      }
      float in_ = smoothstep(0.05, 0.11, rim + (n3 - 0.5) * 0.06);
      // 1 on a row, 0 between two (lay.ts ROWS).
      float row = 0.5 - 0.5 * cos(6.2832 * ${ROWS}.0 * ((lay & 8) != 0 ? at.x : at.y) + (n2 - 0.5) * 0.9);
      vec3 earth = mix(vec3(0.072, 0.047, 0.027), vec3(0.160, 0.108, 0.062), n3 * 0.5 + n4 * 0.5);
      vec3 grown = crop == 2 ? mix(vec3(0.050, 0.033, 0.020), vec3(0.190, 0.130, 0.076), smoothstep(0.15, 0.9, row)) * (0.75 + 0.5 * n3)
        : crop == 3 ? mix(vec3(0.225, 0.165, 0.052), vec3(0.430, 0.325, 0.110), smoothstep(0.0, 0.7, row) * 0.6 + n3 * 0.4) * (0.85 + 0.3 * n4)
        : crop == 4 ? mix(earth, mix(vec3(0.036, 0.082, 0.020), vec3(0.092, 0.150, 0.034), n3 * 0.5 + n4 * 0.5), smoothstep(0.35, 0.62, row + (n3 - 0.5) * 0.4))
        : crop == 5 ? mix(earth * 1.25, vec3(0.052, 0.082, 0.024), smoothstep(0.5, 0.8, row + (n3 - 0.5) * 0.3))
        : c * mix(0.86, 1.14, smoothstep(0.3, 0.7, row));
      c = mix(c, grown, in_);
    }
  }

  // Roads and the paths between the rooms: from each room's own middle to its open sides.
  vec2 u = p - uGrid.xy + (vec2(noise(p * 3.1), noise(p * 3.1 + 5.0)) - 0.5) * 0.10;
  ivec2 ci = ivec2(floor(u));
  ivec4 k = cellAt(ci);
  float water = waterAt(l, p);
  if (k.b == 1) {
    vec2 f = u - vec2(ci);
    vec2 mid = vec2(0.5) + (hash2(vec2(ci)) - 0.5) * 0.22;
    ivec4 s = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5);
    float road = 9.0, path = 9.0;
    for (int i = 0; i < 4; i++) {
      int v = s[i];
      if ((v & 7) == 0) continue;
      ivec2 q = ci + (i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0));
      // The two rooms meet at the same place on the side.
      float j = 0.5 + (hash(vec2(min(ci, q)) + (i < 2 ? 17.0 : 53.0)) - 0.5) * 0.3;
      vec2 e = i == 0 ? vec2(j, 1.0) : i == 1 ? vec2(j, 0.0) : i == 2 ? vec2(1.0, j) : vec2(0.0, j);
      float dd = seg(f, mid, e);
      if ((v & 32) != 0) road = smin(road, dd, 0.16);
      else path = smin(path, dd, 0.1);
    }
    bvec4 way = notEqual(s & 7, ivec4(0));
    float tread = k.r == 2 || all(way) ? 0.0 : k.r == 3 ? 0.75 : 1.0;
    float pw = (1.0 - smoothstep(0.025, 0.085, path + (n3 - 0.5) * 0.05)) * 0.5 * tread * (1.0 - water);
    float under = dot(c, vec3(0.3, 0.6, 0.1));
    c = mix(c, vec3(0.225, 0.175, 0.105) * (0.75 + 0.5 * n3) * mix(1.0, 0.72, smoothstep(0.16, 0.24, under)), pw);
    // (A town's streets are paved from side to side: only a little worn there.)
    float street = k.r == 2 ? 0.16 : 1.0;
    float rd = street * (1.0 - smoothstep(0.14, 0.18, road + (n3 - 0.5) * 0.06));
    float ruts = smoothstep(0.010, 0.032, abs(road - 0.066 + (n3 - 0.5) * 0.014));
    vec3 dirt = mix(vec3(0.27, 0.20, 0.125), vec3(0.40, 0.315, 0.205), n3 * 0.6 + n4 * 0.4) * mix(0.82, 1.0, ruts) * mix(vec3(1.0), vec3(0.74, 0.70, 0.66), min(1.0, l.w[5] * 1.4)) * mix(vec3(1.0), soil.rock, 0.35);
    // On pale ground a road is paler still, on sand and snow it is trodden dark: it is to be seen in every land.
    float light = dot(c, vec3(0.3, 0.6, 0.1));
    dirt *= 1.0 + 0.50 * smoothstep(0.11, 0.18, light) * (1.0 - smoothstep(0.32, 0.38, light)) - 0.60 * smoothstep(0.34, 0.42, light);
    float verge = street * (1.0 - smoothstep(0.16, 0.30, road + (n3 - 0.5) * 0.1)) * 0.75;
    c = mix(c, mix(vec3(0.085, 0.075, 0.035), c * 0.34, smoothstep(0.11, 0.18, light)), verge * mix(1.0, 1.2, smoothstep(0.11, 0.18, light)) * (1.0 - water));
    c = mix(c, dirt, rd * (1.0 - water * 0.6));
  }
  if (k.b == 2) {
    // Under and round a house: trodden earth.
    c = mix(c, vec3(0.165, 0.130, 0.085) * (0.75 + 0.5 * n3), 0.55);
  } else if (k.b == 3) {
    c = (k.r == 13 ? vec3(0.27, 0.22, 0.17) : vec3(0.22, 0.215, 0.235)) * (0.55 + 0.9 * n3) * (0.8 + 0.4 * n4);
  }
  // A marsh: moss and sedge on black mud, wetter towards its pools.
  float marsh = smoothstep(0.25, 0.60, l.marsh);
  if (marsh > 0.0) {
    vec3 tuft = mix(vec3(0.046, 0.062, 0.016), vec3(0.118, 0.128, 0.030), smoothstep(0.35, 0.65, n2 * 0.4 + n3 * 0.6));
    tuft = mix(tuft, vec3(0.150, 0.118, 0.050), 0.6 * smoothstep(0.55, 0.70, n1 * 0.4 + n4 * 0.6));
    c = mix(c, mix(vec3(0.036, 0.028, 0.016) * (0.7 + 0.6 * n4), tuft, smoothstep(0.42, 0.56, n3 * 0.6 + n2 * 0.4)), marsh);
  }
  // Banks: wet sand and stones; the bed is what one sees through the water.
  float wet = l.w[6] + l.w[7];
  float bank = smoothstep(0.17, 0.33, wet + (n3 - 0.5) * 0.1) * (1.0 - water);
  c = mix(c, mix(vec3(0.17, 0.145, 0.1), vec3(0.26, 0.23, 0.18), n4), bank * 0.75 * (1.0 - marsh));
  float shoal = l.w[7] / max(wet, 1e-4);
  vec3 bed = mix(vec3(0.012, 0.036, 0.046), vec3(0.060, 0.085, 0.070), shoal);
  bed = mix(bed, vec3(0.085, 0.10, 0.075), 0.6 * (1.0 - smoothstep(0.36, 0.62, wet)));
  // (Peat colours a marsh's water.)
  bed = mix(bed, mix(vec3(0.024, 0.024, 0.012), vec3(0.066, 0.060, 0.024), n2), marsh);
  c = mix(c, bed * (0.85 + 0.3 * n3), water);
  o = vec4(sqrt(clamp(c, 0.0, 1.0)), water);
}`;

