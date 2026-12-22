// Many coarse frames settle into one fine one: every frame is sampled at a slightly different place, the memory of the last ones is carried along the fall, and whatever no longer fits is let go.
uniform sampler2D uCur, uHist; uniform vec2 R, uL, uJ; uniform vec4 uMap; uniform float uZoom, uKeep; out vec4 o;
vec3 enc(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 dec(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .012); }
void main() {
  vec2 u = gl_FragCoord.xy / R, p = u * uL - uJ; ivec2 i = ivec2(floor(p)), hi = ivec2(uL) - 1; vec2 f = p - vec2(i) - .5; vec3 c = vec3(0), m = c, q = c; float w = 0., near = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 e = vec2(x, y) - f; float g = exp(-2.4 * dot(e, e)); vec3 s = enc(texelFetch(uCur, clamp(i + ivec2(x, y), ivec2(0), hi), 0).rgb); c += s * g; w += g; m += s; q += s * s; near = max(near, g); }
  c /= w; m /= 9.; vec3 d = sqrt(max(q / 9. - m * m, 0.)) * 1.35 + .004; vec2 h = uMap.xy + (u - uMap.zw) * uZoom; vec3 a = clamp(enc(texture(uHist, h).rgb), m - d, m + d);
  float k = h.x < 0. || h.y < 0. || h.x > 1. || h.y > 1. ? 0. : uKeep; o = vec4(dec(mix(c, a, k * (1. - .16 * near))), 1.);
}
