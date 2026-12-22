// The look: an old compact camera remembering a dream. Wide soft bloom, red halation, lifted blacks, a little colour drift at the edges, grain.
uniform sampler2D uA0, uB0; uniform vec2 R; uniform float T, uGrain; out vec4 o;
float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 x) { x = max(x, 0.); vec3 a = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return clamp(a, 0., 1.); }
void main() { vec2 u = gl_FragCoord.xy / R, c = u - .5; float r2 = dot(c, c); vec2 d = c * r2 * .010;
  vec3 s = vec3(texture(uA0, u - d).r, texture(uA0, u).g, texture(uA0, u + d).b), b = texture(uB0, u).rgb;
  s = mix(s, b, .18) + b * vec3(.10, .055, .045); s *= 1. - .85 * r2 * r2 * 2.; s *= .86; float l = dot(s, vec3(.3, .6, .1)); s = film(s * .92);
  s = mix(vec3(dot(s, vec3(.3, .59, .11))), s, 1.12); s = pow(max(s, 0.), vec3(1. / 2.2)); s = s * .965 + vec3(.022, .018, .030);
  float g = hh(gl_FragCoord.xy + fract(T * 7.13) * 517.) + hh(gl_FragCoord.xy * 1.31 + fract(T * 3.7) * 311.) - 1.; s += g * uGrain * (1.2 - .7 * l / (1. + l)); o = vec4(s, 1.); }
