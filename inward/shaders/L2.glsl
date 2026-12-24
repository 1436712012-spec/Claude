// Layer 2, the pool without a shore. White tiles, still turquoise water, round skylights. The creature: a rubber duck as big as a house that turns to look at you. The way in: its eye.
const vec3 SUN = normalize(vec3(.28, 1., .22));
const float FL = -1.5, CE = 7.2, G = 7.;
float turn() { return mix(1.18, .10, ss(17., 6.5, uD)) + .02 * sin(T * .7); }          // it notices you
vec3 toDuck(vec3 p) { p -= uC; float a = turn(); p.xz = rot(a) * p.xz; p.xy = rot(.02 * sin(T * .9)) * p.xy; float sq = .16 * uPoke * cos((1. - uPoke) * 15.); p.y = (p.y + 2.) * (1. + sq) - 2.; p.xz *= 1. - .5 * sq; return p - vec3(-1.02, 0, 1.50); }      // origin of the duck: middle of the head; its left eye sits exactly at uC when it faces us
const vec3 EYE = vec3(1.02, 0., -1.50);
vec2 duck(vec3 p) {
  if (length(p - vec3(0, -2.2, 2.2)) > 8.) return vec2(length(p - vec3(0, -2.2, 2.2)) - 7., 1); vec3 q = p; q.x = abs(q.x);
  float head = length(p - vec3(0, .10, .10)) - 1.92; vec3 b = p - vec3(0, -3.35, 2.6); float body = ell(b, vec3(2.75, 1.85, 3.35)); float tail = ell((b - vec3(0, 1.15, 3.0)) * mat3(1, 0, 0, 0, .8, -.6, 0, .6, .8), vec3(1.0, .55, 1.2)); body = smin(body, tail, .9); float d = smin(head, body, .55);
  vec3 w = q - vec3(2.45, -3.0, 2.9); w.yz = rot(-.22) * w.yz; float wing = ell(w, vec3(.55, 1.05, 1.75)); d = smin(d, wing, .18);
  vec3 k = p - vec3(0, -.52, -1.95); float lip = .10 * sin(clamp(k.x * 1.6, -1.5, 1.5)) * 0.; float up = ell(k - vec3(0, .10 + .22 * k.x * k.x + .10 * k.z * k.z, -.10), vec3(.86, .20, .80)), lo = ell(k - vec3(0, -.16 + .20 * k.x * k.x, .10), vec3(.66, .15, .58)); vec2 r = vec2(d, 1); r = mo(r, vec2(smin(up, lo, .04), 2));
  float e = length(p * vec3(-1, 1, 1) - EYE - vec3(-.08, 0, .16)) - .36; return mo(r, vec2(e, 3)); }
vec2 pool(vec3 p) {
  vec2 c = mod(p.xz + vec2(0., 1.), G) - G * .5; float col = box2(c, vec2(.52)) - .06; vec2 r = vec2(col, 0); float ring = length(p.xz - uC.xz - vec2(0., 2.)) - 9.; r.x = max(r.x, -ring);
  float ce = CE - p.y; vec2 s = mod(p.xz + vec2(G * .5, 1. + G * .5), G) - G * .5; float hole = length(s) - 1.55; ce = max(ce, -max(hole, p.y - CE - 1.6)); r = mo(r, vec2(ce, 0)); r = mo(r, vec2(max(abs(length(s) - 1.6) - .05, abs(p.y - CE) - .10), 0));
  float ar = CE - 1.15 - 0.; float b = max(min(abs(c.x), abs(c.y)) - .52, ar - p.y); r = mo(r, vec2(smin(b, col, .5), 0)); r = mo(r, vec2(p.y - FL, 0)); return r; }
vec2 rail(vec3 p) { vec3 q = p - vec3(-2.6, 0., 8.2); float e = abs(q.x) - .34; vec2 u = vec2(q.z, q.y); float a = length(vec2(e, u.x > 0. && u.y > .62 ? length(vec2(u.x - .0, 0)) - .0 : 0.)); float v = length(vec2(e, abs(u.x) - .28)) - .028; v = max(v, abs(q.y + .25) - 1.0); vec2 k = vec2(length(vec2(u.x, max(0., u.y - .75))) - .28, e); float t = max(length(k) - .028, .75 - q.y); float st = max(length(vec2(mod(q.y + .2, .32) - .16, u.x + .28)) - .025, max(abs(q.x) - .34, q.y - .1)); return vec2(min(min(v, t), st), 5); }
vec2 slide(vec3 p) { vec3 q = p - vec3(6.8, 0, 15.5); float a = atan(q.z, q.x), h = 5.4, y = q.y + a / 6.2831853 * h; y = mod(y + h * .5 , h) - h * .5; float d = length(vec2(length(q.xz) - 2.1, y) ) - .62; d = max(d, -(length(vec2(length(q.xz) - 2.1, y)) - .56)); d = max(d, y - .12); d = max(d, q.y - 6.6); float post = length(q.xz) - .20; return mo(vec2(d * .75, 4), vec2(post, 0)); }
vec2 map(vec3 p) { vec2 r = pool(p); r = mo(r, duck(toDuck(p))); r = mo(r, vec2(length(p - uC - vec3(0, 0, .20)) - .37, 3)); r = mo(r, rail(p)); r = mo(r, slide(p)); vec3 b = p - vec3(1.9 + .1 * sin(T * .3), .10 + .03 * sin(T), 7.4 + .2 * sin(T * .21)); if (dot(b, b) < 4.) { b.xz = rot(T * .08) * b.xz; b.xy = rot(.10 * sin(T * 1.1)) * b.xy; r = mo(r, vec2(tor(b, .52, .17), 6)); } return r; }
vec3 nor(vec3 p) { vec2 e = vec2(1, -1) * .002; return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
float march(vec3 ro, vec3 rd, float t, float tm, int n, out float id) { id = 0.; for (int i = 0; i < n; i++) { vec2 h = map(ro + rd * t); if (h.x < .0008 * (1. + t)) { id = h.y; return t; } t += h.x; if (t > tm) return tm; } id = map(ro + rd * t).y; return t; }
float caus(vec2 p) { float s = 0.; mat2 m = mat2(-.67, -.74, .74, -.67) * 1.0; vec2 q = p * .85; float a = 1.; for (int i = 0; i < 3; i++) { q = m * q + vec2(T * .23, -T * .17); vec2 w = q + .55 * sin(q.yx * 1.9 + T * .5 + float(i)); s += abs(sin(w.x) + sin(w.y)) * .5; } s /= 3.; return pow(sat(1. - s), 5.) * 5.5; }
float wave(vec2 p) { float r = length(p - uC.xz - vec2(0, 1.5)); return .010 * sin(p.x * 1.7 + T * .9) + .010 * sin(p.y * 2.1 - T * .7 + p.x) + .016 * n2(p * 1.6 + T * .35) + .010 * sin(r * 3.2 - T * 1.8) * exp(-.06 * r); }
vec3 wn(vec2 p, float t) { float e = .012 + .004 * t; float h = wave(p); return normalize(vec3(h - wave(p + vec2(e, 0)), e * 1.05, h - wave(p + vec2(0, e)))); }
float sunv(vec3 p) { float k = (CE - p.y) / SUN.y; vec2 q = p.xz + SUN.xz * k; vec2 s = mod(q + vec2(G * .5, 1. + G * .5), G) - G * .5; return ss(1.62, 1.44, length(s)); }
vec3 tiles(vec3 p, vec3 n, float k, out float gr) { vec3 a = abs(n); vec2 u = a.y > .5 ? p.xz : a.x > .5 ? p.zy : p.xy; u *= k; vec2 f = abs(fract(u) - .5), c = floor(u); float w = fwidth(u.x) + fwidth(u.y); gr = ss(.465 - w * .5, .485 + w * .3, max(f.x, f.y)) * ss(1.4, .25, w); float v = h2(c); return mix(vec3(.86, .90, .88) * (.93 + .10 * v), vec3(.50, .62, .60), gr * .8); }
vec3 shade(vec3 p, vec3 n, vec3 rd, float id) {
  vec3 a; float gl = 0., gr; float under = ss(.0, -.05, p.y);
  if (id == 0.) { a = tiles(p, n, under > .5 ? 3.3 : 5., gr); if (p.y > .02 && p.y < .42 && abs(n.y) < .5) a = mix(a, vec3(.05, .28, .50), .88 * step(h2(floor(vec2(p.x + p.z, p.y) * 5.)), .7)); a = mix(a, a * vec3(.72, .86, .84), ss(.8, .0, p.y)); gl = .3; }
  else if (id == 1.) { a = vec3(1.0, .60, .015); gl = .35; } else if (id == 2.) { a = vec3(1., .16, .015); gl = .3; } else if (id == 3.) { a = vec3(.004); gl = 1.; } else if (id == 4.) { a = vec3(.98, .30, .46); gl = .3; } else if (id == 5.) { a = vec3(.7); gl = .8; }
  else { vec3 b = p - vec3(1.9, 0, 7.4); a = mix(vec3(.95, .12, .10), vec3(.95, .93, .88), step(0., sin(atan(b.x, b.z) * 6.))); gl = .3; }
  float ao = 0., h = .14, s = .5; for (int i = 0; i < 4; i++) { ao += s * max(0., h - map(p + n * h).x) / h; h *= 2.; s *= .6; } ao = exp(-1.35 * ao);
  float nl = sat(dot(n, SUN)), sh = nl > 0. && under < .5 ? sunv(p + n * .02) : 0.; if (sh > .01 && id != 0.) { float t = .06, m = 1.; for (int i = 0; i < 16; i++) { float d = map(p + SUN * t).x; m = min(m, 9. * d / t); t += clamp(d, .08, .6); if (m < .01) break; } sh *= sat(m); }
  vec3 L = vec3(6.6, 5.7, 4.2) * nl * sh; L += mix(vec3(.10, .30, .33), vec3(.60, .72, .74), sat(.5 + .5 * n.y)) * (.55 + .30 * sat(-n.z) + .25 * n.x) * 1.10; L += vec3(.10, .52, .50) * sat(.6 - .6 * n.y) * ss(5., 0., p.y) * (.35 + .9 * caus(p.xz * .8 + p.y * .7 + n.xz * 2.) * ss(6., .5, p.y));
  if (under > .5) { L = vec3(.62, .86, .82) * (.75 + .45 * n.y) + vec3(1.4, 1.35, 1.1) * caus(p.xz) * sat(n.y * .8 + .3) * (.45 + 1.6 * sunv(p)); }
  if (id == 1.) L = mix(L, vec3(dot(L, vec3(.4, .4, .2))), .62);
  vec3 c = a * L * ao; if (id == 1. || id == 2. || id == 4.) { float f = pow(1. - sat(dot(n, -rd)), 3.); c += a * vec3(1., .75, .45) * .22 * f + a * a * .10; }                                             // light soaks into vinyl
  if (gl > .1) { vec3 r = reflect(rd, n); float f = .04 + .96 * pow(1. - sat(dot(n, -rd)), 5.); float win = ss(.80, .93, r.y) * .9 + .15 * ss(-.2, .6, r.y); c += gl * f * vec3(.75, .95, .95) * win * 1.4 + gl * vec3(1.6) * pow(sat(dot(r, SUN)), 60.) * (.3 + sh); if (id == 5.) c = mix(c, mix(vec3(.1, .45, .45), vec3(1.2), ss(-.3, .7, r.y + .2 * sin(r.x * 9.))), .7); }
  return c; }
vec3 haze(vec3 c, float t) { return mix(c, vec3(.62, .90, .88) * 1.05, 1. - exp(-.0060 * t - .00022 * t * t)); }
vec3 eyeglass(vec3 ro, vec3 rd, vec2 h, float t) {        // the black bead: night inside, a skylight mirrored on it, both clearing as you come close
  float far = ss(.6, 3.2, uD); vec2 q = h / uA.x; float r2 = dot(q, q); vec3 n = normalize(vec3(q * .85, -sqrt(max(0., 1. - .72 * r2)))); vec3 r = reflect(rd, n); vec3 c = next(-q * r2 * .010 * far) * mix(1., .55, far * r2); float g = ss(.36, .28, length((q - vec2(-.36, .40)) * vec2(1., 1.25))) + .45 * ss(.12, .07, length(q - vec2(.34, -.36)));
  float open = ss(5.6, 1.9, uD), rim = ss(.6, 1.5, uD); c *= open * open * mix(1., ss(1.02, .50, r2 / (.45 + .55 * open)), rim);
  c += far * vec3(1.5, 1.7, 1.65) * g * ss(.25, .7, far) + far * .12 * vec3(.5, .9, .9) * pow(r2, 2.); return c; }
vec3 scene(vec3 ro, vec3 rd) {
  float t0 = ro.z < 0. ? -ro.z / rd.z : 0., tm = 70., tp = (uC.z - ro.z) / rd.z; vec2 h = (ro + rd * tp - uC).xy; bool win = length(h) < uA.x && tp > 0.; if (win && uD < .7) return next();
  float id, t = march(ro, rd, t0, win ? tp : tm, 120, id); if (win && (t >= tp - .01 || (id == 3. && uD < 5.6 && length(ro + rd * t - uC) < .6) || length(h) < uA.x * ss(1.25, .72, uD))) return haze(eyeglass(ro, rd, h, tp), tp * .5 * ss(.5, 8., uD));
  float tw = rd.y < 0. ? -ro.y / rd.y : 1e5; vec3 c, p = ro + rd * t;
  if (tw < t && tw > t0) { vec3 w = ro + rd * tw, n = wn(w.xz, tw); float f = .025 + .975 * pow(1. - sat(dot(n, -rd)), 5.); vec3 r = reflect(rd, n); r.y = abs(r.y); float i2, t2 = march(w + vec3(0, .01, 0), r, .02, 40., 60, i2); vec3 q = w + r * t2, cr = t2 >= 40. ? vec3(.62, .90, .88) : haze(shade(q, nor(q), r, i2), t2); if (length(q - uC) < .5) cr = vec3(.01);
    vec3 g = refract(rd, n, .75); float i3, t3 = march(w - vec3(0, .01, 0), g, .02, 16., 40, i3); vec3 b = w + g * t3, cb = shade(b, nor(b), g, i3); vec3 ab = exp(-t3 * vec3(.62, .085, .10)); cb = cb * ab + vec3(.02, .60, .58) * (1. - exp(-t3 * .20)) * .85; c = mix(cb, cr, f); c += vec3(3.) * pow(sat(dot(r, SUN)), 300.) * sunv(w); c = haze(c, tw); }
  else c = t >= tm ? vec3(.65, .94, .92) : haze(p.y > CE + 1.2 ? vec3(2.2, 2.3, 2.2) : shade(p, nor(p), rd, id), t);
  float s = 0., e = min(min(t, tw), 34.); const int M = 10; for (int i = 0; i < M; i++) { vec3 q = ro + rd * mix(t0, e, (float(i) + dith()) / float(M)); s += sunv(q) * step(q.y, CE); } c += vec3(1., .97, .82) * s / float(M) * (e - t0) * .022; return c; }
