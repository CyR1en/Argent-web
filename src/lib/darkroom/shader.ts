import { CURVE_SAMPLES, LOG_E_MAX, LOG_E_MIN } from "../film";

export const MAX_PANES = 2;

export const VERTEX = `#version 300 es
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0); }
`;

/**
 * One pass draws everything: a photograph in state A, a circular lens through which it is in
 * state B, and up to MAX_PANES plain panes of glass for the controls over it. A state is a
 * photograph, a stock and how far it has been taken: 0 neutral RAW, 1 negative, 2 print.
 *
 * Lengths are CSS pixels with the origin at the canvas's top left. Colour is linear until the end.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform vec2 u_size;
uniform float u_dpr;
uniform sampler2D u_photoA;
uniform sampler2D u_photoB;
uniform sampler2D u_curves;
uniform sampler2D u_grain;
uniform sampler2D u_ink;
uniform ivec2 u_stateA;
uniform ivec2 u_stateB;
uniform vec4 u_lookA;
uniform vec4 u_lookB;
uniform vec3 u_filmA;
uniform vec3 u_filmB;
uniform vec2 u_photoSize;
uniform vec4 u_camera;
uniform float u_ev;
uniform float u_lamp;
uniform float u_mix;
uniform vec4 u_lens;
uniform vec4 u_flex;
uniform vec2 u_light;
uniform vec2 u_inkAlpha;
uniform vec3 u_scrim;
uniform int u_paneCount;
uniform vec4 u_pane[${MAX_PANES}];
uniform vec4 u_paneShape[${MAX_PANES}];
out vec4 fragColor;

const float IOR = 1.5;
const float DISPERSION = 0.013;
/** Frost under a control, as a mip level: words sit on this glass, so it scatters what is behind them. */
float frost = 0.0;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

/** Where a point of the canvas falls on the photograph: cover-fitted, about a focal point. */
vec2 photoAt(vec2 p) {
  float scale = max(u_size.x / u_photoSize.x, u_size.y / u_photoSize.y) * u_camera.z;
  vec2 shown = u_size / scale;
  return ((u_photoSize - shown) * u_camera.xy + p / scale) / u_photoSize;
}

/** The photograph as light: its highlights opened back out past the white a display stops at. */
vec3 scene(sampler2D photo, vec2 uv, float lod) {
  vec3 c = textureLod(photo, uv, lod).rgb;
  return c / (1.0 - 0.7 * max(c.r, max(c.g, c.b)));
}

vec3 curve(int row, vec3 logE) {
  vec3 at = clamp((logE - ${LOG_E_MIN.toFixed(1)}) / ${(LOG_E_MAX - LOG_E_MIN).toFixed(1)}, 0.0, 1.0) * ${(CURVE_SAMPLES - 1).toFixed(1)};
  ivec3 i = ivec3(min(at, ${(CURVE_SAMPLES - 2).toFixed(1)}));
  vec3 f = at - vec3(i);
  vec3 low = vec3(texelFetch(u_curves, ivec2(i.r, row), 0).r, texelFetch(u_curves, ivec2(i.g, row), 0).g, texelFetch(u_curves, ivec2(i.b, row), 0).b);
  vec3 high = vec3(texelFetch(u_curves, ivec2(i.r + 1, row), 0).r, texelFetch(u_curves, ivec2(i.g + 1, row), 0).g, texelFetch(u_curves, ivec2(i.b + 1, row), 0).b);
  return mix(low, high, f);
}

/** Light that crossed the emulsion, reflected off the film base and came back up red. */
vec3 halation(sampler2D photo, vec2 uv, float strength, float green) {
  vec3 sum = vec3(0.0);
  float spread = 0.03;
  for (int k = 0; k < 14; k++) {
    float r = sqrt((float(k) + 0.5) / 14.0);
    float a = float(k) * 2.39996323;
    vec2 o = vec2(cos(a), sin(a) * u_photoSize.x / u_photoSize.y) * r * spread;
    sum += max(scene(photo, uv + o, 4.5) - 0.55, 0.0) * (1.0 - 0.7 * r);
  }
  float bright = luma(sum / 14.0) * 1.2 + sum.r / 14.0 * 0.6;
  return bright * strength * vec3(3.4, 3.4 * green, 0.0);
}

/**
 * Takes the photograph's light to a state. Red, green and blue are read at points of their own,
 * which is all the glass's dispersion needs, so a pixel is developed once however it was bent.
 * soft is a mip level: the rim squeezes a wide view into a few pixels and has to be read coarser.
 */
vec3 develop(sampler2D photo, vec2 pr, vec2 p, vec2 pb, ivec2 state, vec4 look, vec3 film, float soft) {
  vec2 uv = photoAt(p);
  float lod = u_camera.w + soft + frost;
  vec3 light = scene(photo, uv, lod);
  if (soft > 0.01) {
    light.r = scene(photo, photoAt(pr), lod).r;
    light.b = scene(photo, photoAt(pb), lod).b;
  }
  light *= exp2(u_ev);

  if (state.y == 0) {
    vec3 flat_ = mix(vec3(luma(light)), light, 0.78);
    return min(flat_ / (1.0 + 0.55 * flat_) * 0.98 + 0.006, 1.0);
  }

  if (film.x > 0.05) light += halation(photo, uv, film.x, film.y) * exp2(u_ev);

  vec3 logE = log(max(light, 0.0004) / 0.18) / 2.302585;
  float grey = dot(logE, vec3(0.3, 0.5, 0.2));
  logE = grey + (logE - grey) * (state.y == 1 ? 0.62 : 0.84 * look.y);

  vec3 grain = texture(u_grain, p / 230.0).rgb - 0.5;
  vec3 density = curve(state.x, logE);
  density += mix(vec3(grain.g), grain, 0.45) * film.z * 0.38;

  // On the light table the negative is what its dyes let through, orange mask and all.
  if (state.y == 1) return pow(vec3(10.0), -density) * u_lamp;

  // Printed: dense film holds light back from the paper, so what was bright comes out bright.
  vec3 held = curve(state.x, vec3(0.0)) - density;
  vec3 tone = -0.7 + held * 3.2 * look.x;
  tone += vec3(-1.0, -0.12, 1.0) * look.z * 0.42 - log(look.w) * 1.6;
  vec3 paper = 2.35 / (1.0 + exp(-tone));
  return pow(vec3(10.0), -paper) * 1.03;
}

/** Words drawn into the scene, so the glass bends them with everything else. */
float inkAt(vec2 p) { return texture(u_ink, p / u_size).a; }

/** Shade over everything, for the controls along the top and the foot: glass over bright content needs it. */
float scrim(vec2 p) {
  float y = p.y / u_size.y;
  return (1.0 - u_scrim.x * smoothstep(0.26, 0.0, y)) * (1.0 - u_scrim.y * smoothstep(0.26, 0.74, y));
}

/** Shade under the opening's words, on the negative only: the lens lifts it with the rest. */
float dim(vec2 p) {
  vec2 q = p / u_size;
  float corner = length((q - vec2(0.5, 0.36)) * vec2(0.9, 1.25));
  return (1.0 - u_scrim.z * smoothstep(0.42, 0.98, q.y) * 0.9) * mix(1.0, 0.42, u_scrim.z * smoothstep(0.2, 0.95, corner));
}

/** How far a ray entering the glass at this slope lands from where it went in. */
vec2 bend(vec3 normal, float height, float gap, float ior) {
  vec3 inside = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / ior);
  vec2 shift = inside.xy / max(-inside.z, 0.05) * height;
  vec3 below = refract(inside, vec3(0.0, 0.0, 1.0), ior);
  if (dot(below, below) > 0.0) shift += below.xy / max(-below.z, 0.2) * gap;
  return shift;
}

/** The bevel at a depth inside the edge: how far round it, its surface normal and the glass under it. */
void bevelAt(float inset, float bevel, float depth, vec2 outward, out float t, out vec3 normal, out float height) {
  const float K = 2.6;
  t = clamp(1.0 - inset / bevel, 0.0, 1.0);
  float body = max(1.0 - pow(t, K), 1e-4);
  height = depth - bevel * (1.0 - pow(body, 1.0 / K)) * 0.8;
  float slope = min(pow(t, K - 1.0) * pow(body, 1.0 / K - 1.0), 6.0);
  normal = normalize(vec3(outward * slope, 1.0));
}

/** Light on the glass itself: the lit rim, the light gathered at the far side, and the sky. */
vec3 sheen(vec3 glass, float t, float inset, vec3 normal, vec2 outward, float amount) {
  float facing = dot(outward, u_light);
  glass *= 1.0 - 0.24 * amount * pow(t, 1.5) * smoothstep(-0.2, 1.0, facing);
  glass *= 1.0 + 1.25 * amount * pow(t, 1.4) * (1.0 - t) * smoothstep(0.0, 1.0, -facing);
  glass += pow(1.0 - normal.z, 3.0) * vec3(0.62, 0.68, 0.78) * 0.2 * amount * smoothstep(-0.5, 1.0, facing);
  vec3 halfway = normalize(vec3(u_light * 0.74, 0.67) + vec3(0.0, 0.0, 1.0));
  glass += vec3(1.0, 0.97, 0.92) * 0.42 * amount * pow(max(dot(normal, halfway), 0.0), 70.0) * step(0.001, t);
  float line = smoothstep(0.0, 0.8, inset) * (1.0 - smoothstep(1.0, 2.3, inset));
  float lit = 0.1 + 0.95 * pow(max(facing, 0.0), 1.8) + 0.5 * pow(max(-facing, 0.0), 3.0);
  return glass + vec3(1.0, 0.98, 0.95) * line * lit * amount;
}

float sdPane(vec2 p, vec4 box, float radius) {
  vec2 q = abs(p - box.xy) - box.zw + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

/** The whole scene at a point: state A, and the lens showing state B over it. */
vec3 world(vec2 p) {
  vec2 q = p - u_lens.xy;
  float along = dot(q, u_flex.xy);
  vec2 squashed = q + u_flex.xy * along * (1.0 / u_flex.z - 1.0);
  squashed += (q - u_flex.xy * along) * (u_flex.z - 1.0) * 0.8;
  float radius = u_lens.z;
  float d = length(squashed) - radius;
  float bevel = u_flex.w;
  float strength = u_lens.w;
  bool inside = d < 1.0;
  const vec3 PAPER = vec3(0.93, 0.925, 0.905);

  vec2 outward = vec2(0.0, -1.0);
  vec3 normal = vec3(0.0, 0.0, 1.0);
  float t = 0.0;
  float soft = 0.0;
  vec2 r = p;
  vec2 g = p;
  vec2 b = p;
  if (inside) {
    if (length(squashed) > 0.5) outward = normalize(squashed);
    float height;
    bevelAt(max(-d, 0.0), bevel, bevel * 0.95, outward, t, normal, height);
    float gap = 0.4 * bevel;
    vec2 base = p - q * 0.07 * strength * smoothstep(1.0, 0.0, t);
    g = base + bend(normal, height, gap, IOR) * strength;
    r = g;
    b = g;
    if (t > 0.02 && strength > 0.02) {
      r = base + bend(normal, height, gap, IOR - DISPERSION) * strength;
      b = base + bend(normal, height, gap, IOR + DISPERSION) * strength;
      soft = 3.6 * pow(t, 2.2) * strength;
    }
  }

  vec3 stateB = vec3(0.0);
  if (inside || u_mix > 0.001) stateB = develop(u_photoB, r, g, b, u_stateB, u_lookB, u_filmB, soft);

  vec3 color = stateB;
  if (d > -1.0) {
    if (u_mix < 0.999) {
      vec3 stateA = develop(u_photoA, p, p, p, u_stateA, u_lookA, u_filmA, 0.0);
      color = mix(stateA * dim(p), stateB, u_mix);
    }
    if (u_inkAlpha.x > 0.004) color = mix(color, PAPER, inkAt(p) * u_inkAlpha.x);
    if (strength > 0.0 && d < radius) {
      // A contact shade, and a longer one thrown away from the light.
      float contact = smoothstep(18.0, -4.0, d);
      float thrown = smoothstep(radius * 0.5, -radius * 0.25, length(squashed + u_light * radius * 0.16) - radius);
      color *= 1.0 - strength * (0.34 * contact * contact + 0.5 * pow(thrown, 1.5));
    }
  }
  if (inside) {
    vec3 glass = stateB;
    if (u_inkAlpha.y > 0.004) glass = mix(glass, PAPER, vec3(inkAt(r), inkAt(g), inkAt(b)) * u_inkAlpha.y);
    glass = sheen(glass, t, max(-d, 0.0), normal, outward, strength);
    color = mix(color, glass, smoothstep(0.7, -0.7, d));
  }
  return color * scrim(p);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_size.y * u_dpr - gl_FragCoord.y) / u_dpr;

  // A control's glass moves the point the scene is read at, then lights what came through.
  vec2 at = p;
  vec2 outward = vec2(0.0);
  vec3 normal = vec3(0.0, 0.0, 1.0);
  float t = 0.0;
  float inset = 0.0;
  float pane = 0.0;
  for (int i = 0; i < ${MAX_PANES}; i++) {
    if (i >= u_paneCount) break;
    vec4 box = u_pane[i];
    vec4 shape = u_paneShape[i];
    float d = sdPane(p, box, shape.x);
    if (d > 0.0 || shape.w < 0.01) continue;
    const vec2 E = vec2(0.75, 0.0);
    outward = normalize(vec2(
      sdPane(p + E.xy, box, shape.x) - sdPane(p - E.xy, box, shape.x),
      sdPane(p + E.yx, box, shape.x) - sdPane(p - E.yx, box, shape.x)) + 1e-5);
    float height;
    inset = -d;
    bevelAt(inset, shape.y, shape.z, outward, t, normal, height);
    pane = shape.w;
    at = box.xy + (p - box.xy) * mix(1.0, 0.86, pane * (1.0 - t));
    at += bend(normal, height, 0.5 * shape.z, IOR) * pane;
    break;
  }

  frost = 2.6 * pane;
  vec3 color = world(at);
  if (pane > 0.0) {
    // Lifts what is dark and holds back what is bright, so white words read over either.
    color = mix(color, color * 1.45 / (1.0 + 7.0 * luma(color)) + 0.018, pane);
    color = sheen(color, t, inset, normal, outward, pane);
  }

  color = encode(color);
  // A dither of one level keeps the dark gradients from banding.
  color += (texture(u_grain, gl_FragCoord.xy / 256.0).b - 0.5) / 160.0;
  fragColor = vec4(color, 1.0);
}
`;
