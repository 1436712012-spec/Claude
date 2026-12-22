// Shared by every layer. One source for the film (OpenGL 3.3) and the page (WebGL 2).
uniform vec2 R, uJit; uniform float T, uF, uD, uPoke; uniform vec3 uRo, uC, uA; uniform mat3 uCam; uniform sampler2D uNext, uTex; uniform vec4 uTouch;
// uD: distance to this layer's way in, in its own metres; uC, uA: centre and half size of that way in; uPoke: 0..1, the visitor is touching the creature
#ifdef WEB
uniform float uSeed; uniform mat3 uTint, uUntint;                                      // a room met again is not the same room
#else
const float uSeed = 0.;
#endif
out vec4 o;
#define PI 3.14159265359
#define sat(x) clamp(x, 0., 1.)
#define ss(a, b, x) smoothstep(a, b, x)
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float h1(float p) { p += uSeed; p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { p += uSeed; vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec2 h22(vec2 p) { p += uSeed; vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 h13(float p) { p += uSeed; vec3 q = fract(vec3(p) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0, 1);
  return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }
float fb2(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
float fb3(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n3(p); p = p * 2.03 + 7.7; a *= .5; } return s; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float rbox(vec3 p, vec3 b, float r) { return box(p, b - r) - r; }
float box2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float cap(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, d = b - a; return length(q - d * sat(dot(q, d) / dot(d, d))) - r; }
float cap(vec3 p, vec3 a, vec3 b, float r0, float r1) { vec3 q = p - a, d = b - a; float h = sat(dot(q, d) / dot(d, d)); return length(q - d * h) - mix(r0, r1, h); }
float cap2(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * sat(dot(q, d) / dot(d, d))) - r; }
float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }
float cyl(vec3 p, float r, float h) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float tor(vec3 p, float a, float b) { return length(vec2(length(p.xz) - a, p.y)) - b; }
vec2 mo(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec3 hue(float h) { return .5 + .5 * cos(6.2831853 * (h + vec3(0, .33, .67))); }
vec2 px() { return gl_FragCoord.xy / R; }
#ifdef WEB
vec3 next() { return uUntint * texture(uNext, px()).rgb; }
vec3 next(vec2 d) { return uUntint * texture(uNext, clamp(px() + d, .001, .999)).rgb; }
#else
vec3 next() { return texture(uNext, px()).rgb; }
vec3 next(vec2 d) { return texture(uNext, clamp(px() + d, .001, .999)).rgb; }
#endif
float dith() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJit * 61., vec2(.06711056, .00583715)))); }     // interleaved gradient noise
vec4 tex(vec2 uv, vec4 r) { return texture(uTex, vec2(r.x + uv.x * r.z, 1. - (r.y + (1. - uv.y) * r.w))); }            // r: x, y (from the top), w, h in the atlas
