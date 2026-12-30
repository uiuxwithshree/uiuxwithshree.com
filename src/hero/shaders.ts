/** Shared by every pass: wind, bending, light. Positions `q` are pixels of the original 1244 x 848 picture. */
const COMMON = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uView;       // CSS px
uniform vec3 uPlate;      // plate left, plate top (CSS px), CSS px per picture px
uniform float uTime;
uniform sampler2D uWind;  // how far the grass leans, left to right
uniform float uAmp;       // tip travel, picture px
uniform vec4 uPush;       // pointer x, y (picture px), push x, push y
uniform vec3 uSun, uAmbient, uMistColor, uPage;
uniform float uSat, uLow, uRim, uMist, uDew, uNight, uSunX, uFade;

const float TOP = 488.;
vec2 toView(vec2 q) { return uPlate.xy + (q - vec2(0., TOP)) * uPlate.z; }
vec2 toPicture(vec2 p) { return (p - uPlate.xy) / uPlate.z + vec2(0., TOP); }

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }

float windAt(vec2 q, float depth) {
  float x = q.x + (1. - depth) * 90. + (noise(q * vec2(.03, .05)) - .5) * 60.;   // gust fronts are ragged, not ruled
  return texture(uWind, vec2((x + 100.) / 1444., .5)).r;
}
vec2 bendBy(vec2 q, float wind, float bend, float depth) {
  float k = pow(bend, 1.5) * mix(.32, 1., depth);
  vec2 away = q - uPush.xy;
  vec2 push = uPush.zw * exp(-dot(away, away) / 5200.);
  float d = wind * uAmp * k;
  return vec2(d, abs(d) * .16) + push * k;
}

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toScreen(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }

// Relight a daytime colour. 'local' is the average brightness nearby, so a pixel above it is a lit tip.
vec3 relight(vec3 srgb, vec3 local, vec2 p, float depth) {
  vec3 c = toLinear(srgb), m = toLinear(local);
  vec3 W = vec3(.2126, .7152, .0722);
  float l = dot(c, W), lm = dot(m, W);
  float tip = clamp((l - lm) / (lm + .05) * .5 + .5, 0., 1.);
  float side = exp(-abs(p.x - uSunX) / (uView.x * .75));
  float streak = noise(vec2(p.x * .012 + depth * 9. * sign(p.x - uSunX), depth * 26.));   // long shadows across the hill
  float raking = mix(.22, 1.35, smoothstep(.3, .85, tip)) * mix(.62, 1.15, side) * mix(.72, 1.12, streak);
  float key = mix(1., raking, uLow);
  vec3 light = uAmbient * .42 + uSun * .58 * key;
  c = mix(vec3(l), c, uSat);
  c = mix(c, vec3(l) * vec3(.62, 1.02, 1.16), uNight * .55);
  vec3 lit = c * light;
  lit += uSun * uRim * smoothstep(.62, 1., tip) * (.25 + .75 * side) * (.05 + l) * .85;
  lit *= mix(1., .62, uNight);
  float haze = uMist * exp(-depth * 4.2) * (.55 + .6 * fbm(vec2(p.x * .004 - uTime * .012, depth * 5.)));
  return mix(lit, uMistColor, clamp(haze, 0., .85));
}

// Leaning grass turns its pale side up, so a gust shows as a band of light crossing the hill.
float sheen(float wind, float t) { return 1. + clamp(wind - .42, -.3, .7) * .26 * t; }

// The field thins into the page: blades go last, gaps first.
vec3 dissolve(vec3 screen, vec2 p, float grain) {
  float t = clamp((p.y - uFade) / (uView.y - uFade), 0., 1.);
  float lean = p.x + (uView.y - p.y) * (noise(vec2(p.x * .03, 2.)) - .5) * .5;
  float ragged = (noise(vec2(lean * .30, p.y * .018)) - .5) * .34 + (noise(vec2(p.x * .011, 5.)) - .5) * .10 + (.42 - grain) * .5;
  float k = smoothstep(0., .92, clamp(t + ragged * 4. * t * (1. - t) * .62, 0., 1.));
  return mix(screen, uPage, k);
}
`;

export const FULL_VERT = /* glsl */ `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }`;

export const SCENE_FRAG = COMMON + /* glsl */ `
uniform float uScale, uHorizon, uCloud, uSunAlt, uStill;
uniform vec2 uSunPos, uMoonPos;
uniform vec3 uSky[4];
uniform vec3 uCloudLit, uCloudShade;
uniform sampler2D uPlateTex, uDepth, uClouds;
uniform vec4 uCloudBox[7];   // x, y, w, h in CSS px
uniform vec4 uCloudSlot[7];  // atlas u, v, w, h
uniform vec4 uTextBox;       // x0, y0, x1, y1
uniform float uTextLight;
out vec4 color;

vec3 skyAt(float y) {
  float t = clamp(y / uHorizon, 0., 1.);
  vec3 a = mix(uSky[0], uSky[1], smoothstep(0., .38, t));
  a = mix(a, uSky[2], smoothstep(.34, .76, t));
  return mix(a, uSky[3], smoothstep(.74, 1.02, t));
}

vec3 sky(vec2 p) {
  vec3 c = skyAt(p.y);
  float unit = min(uView.x, 1440.) / 1440. * .4 + .6;

  if (uNight > .2) {
    vec2 g = p / 19., id = floor(g);
    float r = hash(id + 3.1);
    float field = smoothstep(.40, .74, fbm(p * .0044 + 4.));          // stars gather in places
    vec2 at = vec2(hash(id + 7.7), hash(id + 1.3)) * .8 + .1;
    float d = length(fract(g) - at) * 19.;
    float size = mix(.45, 1.25, pow(hash(id + 9.), 6.));
    float tw = .78 + .22 * sin(uTime * (1. + r * 2.) + r * 40.);
    float star = step(.93 - .42 * field, r) * smoothstep(size + .6, size - .3, d) * (.16 + .7 * hash(id + 5.) * (.35 + .65 * field)) * tw;
    c += vec3(.86, .92, 1.) * star * uNight * uNight * smoothstep(.98, .3, p.y / uHorizon);

    vec2 m = p - uMoonPos; float R = 25. * unit, dm = length(m);
    float disc = smoothstep(R + .8, R - .8, dm);
    float seas = fbm(m / R * 1.7 + 11.) * .32;
    float gib = smoothstep(-.2, .5, (m.x * .8 - m.y * .25) / R + .92);
    c += vec3(.45, .58, .82) * (exp(-dm / (R * 2.6)) * .16 + exp(-dm / (R * 9.)) * .07) * uNight;
    c = mix(c, vec3(.93, .92, .84) * (1. - seas) * mix(.12, 1., gib), disc * uNight);
  }

  // Sun: a small disc in a wide, soft glow. It stays white by day and warms near the ground.
  vec2 s = p - uSunPos; float ds = length(s);
  float up = smoothstep(-7., 1., uSunAlt), R = mix(34., 27., smoothstep(0., 30., uSunAlt)) * unit;
  vec3 warm = mix(uSun * vec3(1., .84, .62), vec3(1.), smoothstep(2., 26., uSunAlt));
  float a = atan(s.y, s.x);
  float rays = pow(.5 + .5 * sin(a * 7. + 1.), 9.) + .6 * pow(.5 + .5 * sin(a * 11. + 2.6), 14.);
  float glow = exp(-ds * ds / (R * R * 2.6)) * .85 + exp(-ds / (R * 2.2)) * .55 + exp(-ds / (R * 7.)) * .28;
  glow += rays * exp(-ds / (R * 3.4)) * .28 * smoothstep(8., 30., uSunAlt);
  c = mix(c, warm, clamp(glow * up, 0., 1.));
  c += warm * exp(-abs(p.y - uHorizon) / 90.) * exp(-abs(s.x) / (uView.x * .3)) * .22 * uLow * up;
  c = mix(c, mix(warm, vec3(1.), .85), smoothstep(R * 1.12, R * .62, ds) * smoothstep(-1.2, .2, uSunAlt));

  float near = smoothstep(-90., 30., min(min(p.x - uTextBox.x, uTextBox.z - p.x), min(p.y - uTextBox.y, uTextBox.w - p.y)));
  float keep = 1. - .74 * uTextLight * max(near, smoothstep(170., 100., p.y));   // clouds thin out behind light text
  vec2 dir = normalize(uSunPos - p + 1e-3);
  if (uNight > .5) dir = normalize(uMoonPos - p + 1e-3);
  for (int i = 0; i < 7; i++) {
    vec2 uv = (p - uCloudBox[i].xy) / uCloudBox[i].zw;
    if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) continue;
    vec2 w = (vec2(fbm(p * .016 + float(i) * 9. + uTime * .010), fbm(p * .016 + 40. + float(i) * 5.)) - .5) * .035;
    vec2 q = clamp(uv + w, .004, .996);
    float d = texture(uClouds, uCloudSlot[i].xy + q * uCloudSlot[i].zw).r;
    if (d < .004) continue;
    float toward = texture(uClouds, uCloudSlot[i].xy + clamp(q + dir * vec2(.035, .055), .004, .996) * uCloudSlot[i].zw).r;
    float lit = clamp(.66 + (d - toward) * 1.25 + d * .22 - (1. - uLow) * (uv.y - .5) * .28 + uLow * (uv.y - .5) * .5, 0., 1.);
    vec3 cc = mix(uCloudShade, uCloudLit, lit);
    cc += warm * exp(-ds / (R * 6.)) * .35 * up;
    c = mix(c, cc, smoothstep(0., .85, d) * uCloud * keep * .96);
  }
  return c;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, 0.) / uScale; p.y = uView.y - gl_FragCoord.y / uScale;
  vec2 q = toPicture(p);
  vec4 tex = vec4(0.); vec2 uv = vec2(0.); float depth = 0., wind = 0.;
  if (q.y > TOP) {
    // The ground itself never moves: blades and flowers are separate things standing on it.
    uv = (q - vec2(0., TOP)) / vec2(1244., 360.);
    depth = texture(uDepth, min(uv, vec2(1., .999))).r;
    wind = windAt(q, depth);
    if (uv.y > .997) uv.y = 1.994 - uv.y;                       // more grass under the fade, mirrored
    tex = texture(uPlateTex, clamp(uv, vec2(.001, .0), vec2(.999, .998)));
    if (uv.y < 0.) tex.a = 0.;
  }
  vec3 c = vec3(0.);
  float dither = (hash(gl_FragCoord.xy + 1.7) - .5) / 255.;
  if (tex.a < .996) c = toScreen(sky(p));
  if (tex.a > .004) {
    vec3 local = textureLod(uPlateTex, uv, 4.2).rgb;
    vec3 g = relight(tex.rgb, local, p, depth) * sheen(wind, .5);
    if (uDew > .01 && depth > .16) {
      vec2 cell = floor(q / 9.), at = vec2(hash(cell), hash(cell + 4.)) * 7. + 1.;
      float r = hash(cell + 8.);
      float tw = pow(.5 + .5 * sin(uTime * (.7 + r) + r * 60.), 8.);
      float spark = smoothstep(1.15, .1, length(q - cell * 9. - at)) * step(.86, r) * (.25 + .75 * tw);
      g += vec3(1., .95, .82) * spark * uDew * smoothstep(.12, .5, dot(tex.rgb, vec3(.33))) * 1.1;
    }
    c = mix(c, toScreen(g), tex.a);
  }
  if (p.y > uFade) c = dissolve(c, p, dot(tex.rgb, vec3(.33)));
  color = vec4(c + dither, 1.);
}`;

/** Blades of grass: thin strips of the same picture, rooted where they grow, that lean further than the field behind them. */
export const BLADE_VERT = COMMON + /* glsl */ `
layout(location = 0) in vec4 aRoot;   // x, y, length, width
layout(location = 1) in vec2 aSeed;   // lean, random
uniform sampler2D uDepth;
out vec2 vUv; out vec2 vEdge; out float vDepth; out float vSheen; out vec2 vP;
void main() {
  float t = float(gl_VertexID >> 1) / 6., s = float(gl_VertexID & 1) * 2. - 1.;
  vec2 rest = aRoot.xy + vec2(aSeed.x * aRoot.z * t * t, -aRoot.z * t);
  rest.x += s * aRoot.w * (1. - .72 * t * t);
  vDepth = texture(uDepth, vec2(aRoot.x / 1244., min((aRoot.y - TOP) / 360., .999))).r;
  float wind = windAt(aRoot.xy, vDepth);
  vSheen = sheen(wind, t);
  wind += sin(uTime * (7. + aSeed.y * 5.) + aSeed.y * 50.) * .055 * abs(wind) * t;
  vec2 d = bendBy(aRoot.xy, wind * (.8 + .55 * aSeed.y), t, vDepth);
  vec2 p = toView(rest + d);
  vUv = (rest - vec2(0., TOP)) / vec2(1244., 360.); vEdge = vec2(s, t); vP = p;
  gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.);
}`;

export const BLADE_FRAG = COMMON + /* glsl */ `
uniform sampler2D uPlateTex;
in vec2 vUv; in vec2 vEdge; in float vDepth; in float vSheen; in vec2 vP;
out vec4 color;
void main() {
  vec4 tex = texture(uPlateTex, vUv);
  float a = smoothstep(1., .35, abs(vEdge.x)) * smoothstep(1., .72, vEdge.y) * smoothstep(0., .22, vEdge.y) * tex.a;
  if (a < .01) discard;
  vec3 c = toScreen(relight(tex.rgb, textureLod(uPlateTex, vUv, 4.2).rgb, vP, vDepth) * vSheen);
  color = vec4(dissolve(c, vP, dot(tex.rgb, vec3(.33))), a);
}`;

/** Flowers: a stem ribbon and a head cut from the picture, posed on the CPU. */
export const BLOOM_VERT = COMMON + /* glsl */ `
layout(location = 0) in vec4 aPos;    // picture x, y; head: atlas u, v; stem: side, height
layout(location = 1) in vec2 aKind;   // 0 stem / 1 head, depth
layout(location = 2) in vec4 aTone;   // stem colour, half width
out vec2 vUv; out vec2 vKind; out vec4 vTone; out vec2 vP;
void main() { vUv = aPos.zw; vKind = aKind; vTone = aTone; vP = toView(aPos.xy); gl_Position = vec4(vP.x / uView.x * 2. - 1., 1. - vP.y / uView.y * 2., 0., 1.); }`;

export const BLOOM_FRAG = COMMON + /* glsl */ `
uniform sampler2D uFlowers;
in vec2 vUv; in vec2 vKind; in vec4 vTone; in vec2 vP;
out vec4 color;
void main() {
  vec4 head = texture(uFlowers, vUv);
  vec3 near = textureLod(uFlowers, vUv, 4.2).rgb;
  float edge = fwidth(vUv.x);
  if (vKind.x < .5) {
    float s = vUv.x, round = sqrt(max(0., 1. - s * s));                       // a round stem, lit from the upper left
    float fibre = noise(vec2(s * 3., vUv.y * 40.)) * .12;
    near = vTone.rgb;
    head = vec4(vTone.rgb * (.62 + .5 * round - .26 * s + fibre) * mix(.72, 1.05, smoothstep(0., .5, vUv.y)), 0.);
    head.a = smoothstep(1., 1. - max(edge * 1.5, .25), abs(s)) * smoothstep(0., .14, vUv.y);
  }
  if (head.a < .01) discard;
  vec3 c = toScreen(relight(head.rgb, near, vP, vKind.y));
  color = vec4(dissolve(c, vP, dot(head.rgb, vec3(.33))), head.a);
}`;

/** Butterflies: far wing, body, near wing, already projected on the CPU. */
export const FLY_VERT = COMMON + /* glsl */ `
layout(location = 0) in vec4 aPos;    // CSS x, y, u, v
layout(location = 1) in vec3 aKind;   // 0 wing / 1 body, shade, depth
out vec2 vUv; out vec3 vKind; out vec2 vP;
void main() { vUv = aPos.zw; vKind = aKind; vP = aPos.xy; gl_Position = vec4(aPos.x / uView.x * 2. - 1., 1. - aPos.y / uView.y * 2., 0., 1.); }`;

export const FLY_FRAG = COMMON + /* glsl */ `
uniform sampler2D uWing;
in vec2 vUv; in vec3 vKind; in vec2 vP;
out vec4 color;
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
void main() {
  vec4 c;
  if (vKind.x < .5) {
    c = texture(uWing, vUv);
  } else {
    vec2 p = (vUv - .5) * vec2(64., 32.);                       // head towards -x
    float px = fwidth(p.x);
    float body = length((p - vec2(3., 1.)) / vec2(13., 2.5)) - 1.;
    float thorax = length((p - vec2(-6., 0.)) / vec2(6., 3.5)) - 1.;
    float head = length(p - vec2(-12.5, -.6)) - 2.3;
    float feel = min(seg(p, vec2(-13., -2.), vec2(-27., -9.)), seg(p, vec2(-13.5, -1.2), vec2(-29., -4.)));
    float knob = min(length(p - vec2(-27., -9.)), length(p - vec2(-29., -4.))) - 1.0;
    float solid = max(max(smoothstep(.16, -.05, body), smoothstep(.2, -.05, thorax)), smoothstep(px, -px, head));
    float thin = max(smoothstep(px * 1.2, 0., feel - .22) * .75, smoothstep(px, -px, knob));
    c = vec4(mix(vec3(.24, .17, .09), vec3(.52, .44, .20), smoothstep(-10., 12., p.x + p.y * 2.)), max(solid, thin));
  }
  if (c.a < .01) discard;
  vec3 col = toLinear(c.rgb);
  float l = dot(col, vec3(.2126, .7152, .0722));
  col = mix(vec3(l), col, uSat);
  col *= (uAmbient * .42 + uSun * .58 * mix(1., 1.1, uLow)) * vKind.y * mix(1., .6, uNight);
  color = vec4(toScreen(col), c.a);
}`;

export const SPARK_VERT = COMMON + /* glsl */ `
layout(location = 0) in vec3 aSpark;  // CSS x, y, brightness
uniform float uScale;
out float vB;
void main() { vB = aSpark.z; gl_Position = vec4(aSpark.x / uView.x * 2. - 1., 1. - aSpark.y / uView.y * 2., 0., 1.); gl_PointSize = 34. * uScale; }`;

export const SPARK_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vB; out vec4 color;
void main() { float d = length(gl_PointCoord - .5) * 2.; float a = (exp(-d * d * 60.) + exp(-d * 5.5) * .26) * smoothstep(1., .6, d) * vB; color = vec4(vec3(.86, .95, .42) * a, a); }`;
