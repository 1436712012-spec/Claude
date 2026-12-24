// Layer 1, after school. A corridor at dusk; the pupils are only shadows. The way in: a television at the far end.
const vec3 SUN = normalize(vec3(-1., .25, -.30));
float winz(float z) { return mod(z, 3.) - 1.5; }
float tv(vec3 p) { p -= uC; float d = rbox(p - vec3(0, -.02, .24), vec3(.40, .32, .235), .05); d = max(d, -rbox(p - vec3(0, 0, -.02), vec3(uA.xy + .012, .05), .02)); d = min(d, rbox(p - vec3(0, -.02, .5), vec3(.27, .22, .14), .06));
  return min(d, min(cap(p, vec3(.02, .30, .3), vec3(.30, .78, .42), .006), cap(p, vec3(-.02, .30, .3), vec3(-.26, .70, .42), .006))); }
float gM; vec2 map(vec3 p) {
  float z = winz(p.z), wz = abs(z); vec2 r;
  float left = p.x + 1.5; float hole = box(vec3(p.x + 1.6, p.y - 1.72, z), vec3(.4, .70, 1.02)); left = max(left, -hole);
  float fr = max(abs(p.x + 1.58) - .025, min(min(abs(z), abs(wz - 1.0)) - .028, min(abs(p.y - 1.80) - .022, abs(abs(p.y - 1.72) - .69) - .03))); fr = max(fr, wz - 1.05);
  r = mo(vec2(left, 1), vec2(fr, 2)); r = mo(r, vec2(box(vec3(p.x + 1.46, p.y - 1.0, z), vec3(.10, .025, 1.10)), 9));
  float dz = mod(p.z + 1.4, 6.) - 3.; float right = 1.5 - p.x; right = max(right, -box(vec3(p.x - 1.55, p.y - 1.28, dz), vec3(.12, 1.29, .52))); r = mo(r, vec2(right, 1));
  float door = box(vec3(p.x - 1.63, p.y - 1.05, dz), vec3(.03, 1.05, .50)); door = max(door, -box(vec3(p.x - 1.60, p.y - 1.55, dz), vec3(.02, .26, .20))); r = mo(r, vec2(door, 3)); r = mo(r, vec2(length(vec3(p.x - 1.56, p.y - 1.0, dz - .40)) - .03, 5));
  r = mo(r, vec2(p.y, 4)); r = mo(r, vec2(2.95 - p.y, 6)); r = mo(r, vec2(box(vec3(p.x, p.y - 2.92, wz - 1.5), vec3(1.6, .16, .13)), 6));
  r = mo(r, vec2(box(vec3(p.x, p.y - 2.62, z), vec3(.05, .022, .62)), 7)); r = mo(r, vec2(box(vec3(p.x, p.y - 2.655, z), vec3(.09, .02, .64)), 8)); r = mo(r, vec2(max(length(vec2(p.x, wz - .5)) - .008, abs(p.y - 2.8) - .15), 8));
  r = mo(r, vec2(uC.z + 1.5 - p.z, 1));
  if (p.z > uC.z - 1.2) { r = mo(r, vec2(tv(p), 10)); vec3 q = p - vec3(uC.x, 0, uC.z + .30); q.x = abs(q.x); r = mo(r, vec2(rbox(q - vec3(0, uC.y - .385, 0), vec3(.50, .025, .32), .01), 11)); r = mo(r, vec2(box(vec3(q.x - .44, q.y - .33, abs(q.z) - .27), vec3(.025, .34, .025)), 11)); }
  vec3 q = p - vec3(1.12, 0, 8.6); if (q.x * q.x + q.z * q.z < 1.) { vec3 s = q; s.xz = abs(s.xz * mat2(.94, .34, -.34, .94)); r = mo(r, vec2(rbox(s - vec3(0, .43, 0), vec3(.16, .018, .16), .015), 12)); r = mo(r, vec2(box(s - vec3(.13 + .05 * (.43 - q.y), .215, .13 + .05 * (.43 - q.y)), vec3(.016, .215, .016)), 12)); }
  r = mo(r, vec2(rbox(p - vec3(0, 2.44, 11.2), vec3(.36, .150, .035), .01), 13)); r = mo(r, vec2(max(length(vec2(abs(p.x) - .28, p.z - 11.2)) - .008, abs(p.y - 2.72) - .16), 8));
  return r;
}
vec3 nor(vec3 p) { vec2 e = vec2(1, -1) * .0012; return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
// a pupil made of nothing but shadow: s is height, w the walking phase
float kid(vec2 p, float s, float w, float bag) { p /= s; float a = sin(w) * .5, b = -a; float d = length(p - vec2(.02, 1.10)) - .115; d = min(d, cap2(p, vec2(0, .92), vec2(-.03, .58), .095)); d = min(d, box2(p - vec2(-.15 * bag, .78), vec2(.075, .13)) - .03);
  d = min(d, cap2(p, vec2(-.03, .55), vec2(-.03 + a * .34, .28), .045)); d = min(d, cap2(p, vec2(-.03 + a * .34, .28), vec2(-.06 + a * .50 - .10 * max(0., -cos(w)), .02 + .1 * max(0., -cos(w))), .036));
  d = min(d, cap2(p, vec2(-.03, .55), vec2(-.03 + b * .34, .28), .045)); d = min(d, cap2(p, vec2(-.03 + b * .34, .28), vec2(-.06 + b * .50 - .10 * max(0., cos(w)), .02 + .1 * max(0., cos(w))), .036));
  d = min(d, cap2(p, vec2(0, .90), vec2(b * .30, .62), .032)); d = min(d, cap2(p, vec2(0, .90), vec2(a * .30, .62), .032)); return d * s; }
float shadowPeople(vec2 q) {                              // q: z, y on the plane where they walk; light passes where they are not
  float d = 1e3; for (int i = 0; i < 7; i++) { float f = float(i), v = 1.5 + .3 * h1(f + 3.), z = mod(4.5 + f * 2.9 + T * v, 21.) - 2.; d = min(d, kid(vec2(q.x - z, q.y), 1.0 + .16 * h1(f + 9.), T * v * 4.6 + f, 1.)); }
  float z = mod(9.3 + T * .55, 21.) - 1., st = T * 2.0; vec2 p = vec2(q.x - z, q.y); float a = sin(st) * .26;                                    // and one who is much too tall, holding a small one by the hand
  p /= 1. + .5 * uPoke; float g = length((p - vec2(.05, 2.18)) * vec2(1.15, 1.)) - .12; g = min(g, cap2(p, vec2(0, 1.98), vec2(-.03, 1.05), .085)); g = min(g, min(cap2(p, vec2(-.03, 1.05), vec2(a, .02), .045), cap2(p, vec2(-.03, 1.05), vec2(-a, .02), .045)));
  g = min(g, min(cap2(p, vec2(0, 1.9), vec2(.28, 1.25), .03), cap2(p, vec2(.28, 1.25), vec2(.52, .74), .026))); g = min(g, min(cap2(p, vec2(0, 1.9), vec2(-.20, 1.25), .03), cap2(p, vec2(-.20, 1.25), vec2(-.16, .45), .026))); g = min(g, kid(p - vec2(.70, 0), .92, st * 1.6, 0.));
  return min(d, g);
}
float sun(vec3 p, float soft) {                            // through the window openings, past whoever is walking there
  float k = (-1.5 - p.x) / SUN.x; if (k < 0.) return 0.; vec3 q = p + SUN * k; float z = winz(q.z), w = .012 + soft * k; float v = ss(w, -w, box2(vec2(abs(z) - .52, abs(q.y - 1.72 - .0) - .0), vec2(.46, .62))); v *= ss(-w, w, abs(q.y - 1.80) - .022); if (q.z < 0. || q.z > uC.z + 1.) v *= .0;
  float m = (-.35 - p.x) / SUN.x; if (m > 0.) { vec3 s = p + SUN * m; float ws = .01 + .022 * m; v *= mix(1., ss(-ws, ws, shadowPeople(s.zy)), .97); } return v; }
vec3 sky(vec3 d) { float h = d.y; vec3 c = mix(vec3(1.9, .86, .36), vec3(1.05, .72, .74), ss(-.05, .35, h)); c = mix(c, vec3(.42, .50, .72), ss(.25, .9, h)); c += vec3(3., 1.5, .5) * pow(sat(dot(d, SUN)), 24.); return c * (1. - .35 * ss(.45, .62, fb2(d.zy * vec2(5, 11) / max(.2, -d.x)))); }
float tube(float z) { float k = floor(z / 3.); return (1. - sat(uPoke * 1.6) * step(.25, h1(floor(T * 5.) + 5.))) * k == 2. ? .25 + .75 * step(.35, n2(vec2(T * 9., 3.))) * step(.2, h1(floor(T * 11.))) : k == 4. ? 0. : 1.; }
vec3 shade(vec3 p, vec3 n, float id, out float gloss) {
  vec3 a = vec3(.8); gloss = 0.; float z = winz(p.z);
  if (id == 1.) { float t = 1.18, g = n2(p.zy * vec2(2, .6) + p.x); a = mix(vec3(.80, .75, .62), vec3(.70, .66, .55), fb2(p.zy * 1.7 + p.x * 5.)); a *= 1. - .35 * ss(.62, .9, fb2(p.zy * vec2(3., .9) + 9.)) * ss(1.2, 2.9, p.y); float cr = abs(p.z - uC.z - 1.5) < .01 ? p.x : p.z;
    vec3 gr = vec3(.055, .245, .165) * (.85 + .3 * g); if (p.y < t) { a = gr; gloss = .28; a = mix(a, vec3(.42, .40, .34), ss(.70, .74, fb2(vec2(cr, p.y) * 4.3 + 40.)) * .8); } a = mix(a, vec3(.02, .07, .05), ss(.022, .012, abs(p.y - t))); a = mix(a, vec3(.12, .10, .09), ss(.10, .09, p.y));
    if (n.z < -.5) { vec2 u = vec2(p.x, p.y - 2.03) / vec2(2.1, .88); if (abs(u.x) < .5 && abs(u.y) < .5) { vec4 b = tex(u + .5, vec4(0, 0, 1, .42)); a = b.rgb * b.rgb * 1.25; gloss = .05; } }
    if (n.x < -.5) { float s = p.z + 1.4; float q = mod(s, 6.) - 3.; vec2 u = vec2((q + 3. * sign(-q)) , p.y - 1.86); if (abs(u.x) < 1.05 && abs(u.y) < .44) { vec4 b = tex(vec2(.5 - u.x / 2.1, .5 + u.y / .88), vec4(0, 0, 1, .42)); a = b.rgb * b.rgb; gloss = .06; } } }
  else if (id == 4.) { vec2 g = p.xz * 26.; vec2 c = floor(g); float k = h2(c); a = vec3(.36, .33, .29) * (.9 + .2 * n2(p.xz * 3.)); vec2 f = fract(g) - .5 - .5 * (h22(c) - .5); float sp = ss(.42 * h2(c + 7.), .0, length(f * vec2(1., 1.4)) - .08); a = mix(a, k < .3 ? vec3(.05, .045, .04) : k < .55 ? vec3(.58, .25, .16) : k < .75 ? vec3(.12, .20, .15) : vec3(.72, .68, .6), sp * .75);
    vec2 b = abs(fract(p.xz / vec2(1., 1.) + .5) - .5); a = mix(a, vec3(.52, .36, .12), ss(.007, .004, min(b.x, b.y))); gloss = .42; }
  else if (id == 6.) a = vec3(.74, .70, .62) * (1. - .4 * ss(.5, .85, fb2(p.xz * 1.3)));
  else if (id == 2.) { a = vec3(.10, .26, .19); gloss = .1; } else if (id == 9.) { a = vec3(.45, .43, .38); gloss = .2; } else if (id == 3.) { a = vec3(.17, .085, .045) * (.8 + .4 * n2(p.zy * vec2(40, 2))); gloss = .16; if (abs(p.x - 1.62) < .012) { a = vec3(.03, .04, .04); gloss = .5; } }
  else if (id == 5.) { a = vec3(.6, .45, .2); gloss = .4; } else if (id == 10.) { a = vec3(.035, .03, .032); gloss = .22; } else if (id == 11.) { a = vec3(.22, .11, .055) * (.7 + .5 * n2(p.xz * vec2(4, 50))); gloss = .15; } else if (id == 12.) { a = vec3(.62, .03, .035); gloss = .3; } else if (id == 13.) a = vec3(.05); else a = vec3(.7);
  float ao = 1.; { float s = .5, h = .06; ao = 0.; for (int i = 0; i < 4; i++) { ao += s * max(0., h - map(p + n * h).x) / h; h *= 2.1; s *= .62; } ao = exp(-1.5 * ao); }
  vec3 L = vec3(0); L += vec3(6.6, 3.2, 1.15) * sat(dot(n, SUN)) * sun(p + n * .004, .011) * (1. - .93 * sat(uPoke * 1.4));
  float w = ss(1.1, .0, abs(z)) ; float side = sat(.5 + .5 * n.x * -1.); L += vec3(.30, .23, .24) * (.55 + .45 * w) * (.35 + .65 * side) * exp(-.22 * (p.x + 1.5)) ;                       // the sky through the windows
  L += vec3(.42, .20, .07) * (.4 + .6 * sat(.5 + .5 * n.y)) * ss(3.2, .2, abs(p.y - .9)) * (.6 + .4 * n.x * -1. * .5) ;                                               // light thrown back by the lit wall
  vec3 lp = vec3(0, 2.58, floor(p.z / 3.) * 3. + 1.5); vec3 v = lp - p; float r2 = dot(v, v); v = vec3(0, 2.4, 11.) - p; L += vec3(.05, .9, .35) * .35 * (.3 + .7 * sat(dot(n, normalize(v)))) / (.4 + dot(v, v)); v = lp - p; L += vec3(.62, .86, .74) * tube(p.z) * (.18 + .82 * sat(dot(n, v) / sqrt(r2))) / (1. + r2 * 1.1) * .55;
  v = uC - vec3(0, 0, .35) - p; r2 = dot(v, v); vec3 tvc = vec3(.32, 1.05, 1.15) * (.85 + .15 * sin(T * 31.) * sin(T * 17.)); L += tvc * 1.5 * sat(dot(n, v) / sqrt(r2) * .8 + .2) / (.10 + r2) * sat((uC.z - p.z) * 1.5 + .25);
  vec3 c = a * L * ao; if (id == 7.) c = vec3(1.7, 2.3, 2.0) * tube(p.z); if (id == 13. && n.z < -.5) { vec3 e = tex(vec2(p.x / .70, (p.y - 2.44) / .28) + .5, vec4(0, .76, .25, .10)).rgb; c = e * e * 1.7; } return c; }
float march(vec3 ro, vec3 rd, float t, float tm, int n, out float id) { id = 0.; for (int i = 0; i < n; i++) { vec2 h = map(ro + rd * t); if (h.x < .0006 * (1. + t)) { id = h.y; return t; } t += h.x; if (t > tm) return tm; } id = map(ro + rd * t).y; return t; }
vec3 scene(vec3 ro, vec3 rd) {
  float t0 = ro.z < 0. ? -ro.z / rd.z : 0., tm = 60., tp = (uC.z - ro.z) / rd.z; vec2 h = (ro + rd * tp - uC).xy; bool win = box2(h, uA.xy - .04) < .04; if (win) tm = tp;
  if (win && uD < .45) return next();
  float id, t = march(ro, rd, t0, tm, 110, id); vec3 p = ro + rd * t, c;
  if (win && t >= tp - .002) { float far = ss(.5, 2.2, uD); vec2 q = h / uA.xy; float bow = dot(q, q); vec3 nx = next(-q * bow * .004 * far); float line = 1. - .20 * far * (.5 + .5 * sin(h.y * 1500.)) * ss(9., 3., uD); c = nx * line * (1. - .25 * bow * far) + far * vec3(.05, .10, .12) * ss(.12, .0, abs(q.y - fract(T * .23) * 2.6 + 1.3)); c += far * vec3(.55, .30, .15) * .22 * ss(.35, .0, length((q - vec2(-.55, .55)) * vec2(1., 1.6))); }
  else if (p.x < -1.56 && id != 2. && id != 9. && abs(winz(p.z)) < 1.02) c = sky(rd);
  else { vec3 n = nor(p); float gl; if (id == 4.) n = normalize(n + .010 * (vec3(n2(p.xz * 7.), 0, n2(p.xz * 7. + 9.)) - .5)); c = shade(p, n, id, gl);
    if (gl > .02) { float fr = gl * (.10 + .90 * pow(1. - sat(dot(n, -rd)), 4.)); if (fr > .012) { vec3 r = reflect(rd, n); r = normalize(r + (id == 4. ? .012 : .035) * (h13(h2(gl_FragCoord.xy + fract(T) * 91.) * 777.) - .5)); float i2, t2 = march(p + n * .004, r, .0, 14., 52, i2); vec3 q = p + r * t2, cr; float g2; if (t2 >= 14.) cr = vec3(.3, .22, .16); else if (q.x < -1.56 && i2 != 2.) cr = sky(r); else if (length((q - uC).xy / uA.xy) < 1.1 && abs(q.z - uC.z) < .06) cr = vec3(.22, .62, .66); else { cr = shade(q, nor(q), i2, g2); } c = mix(c, cr, fr) ; } } }
  float s = 0., e = min(t, 26.); const int M = 14; for (int i = 0; i < M; i++) { float k = (float(i) + dith()) / float(M); vec3 q = ro + rd * mix(t0, e, k); s += (1. - .9 * sat(uPoke * 1.4)) * sun(q, .010) * (.55 + .9 * n3(q * 1.7 + vec3(0, T * .07, T * .1))); } c += vec3(1., .52, .22) * s / float(M) * (e - t0) * .060 * (.45 + 1.6 * pow(sat(dot(rd, SUN) * .5 + .5), 3.));
  c = mix(c, vec3(.46, .30, .20), 1. - exp(-.011 * (t - t0) * (win && t >= tp - .002 ? ss(.5, 4., uD) : 1.)));
  return c; }
