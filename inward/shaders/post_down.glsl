uniform sampler2D uA0; uniform vec2 R, uP; out vec4 o;     // uP: source pixel
void main() { vec2 u = gl_FragCoord.xy / R; vec3 s = texture(uA0, u).rgb * .25; for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2 * 2 - 1, i / 2 * 2 - 1); s += texture(uA0, u + d * uP).rgb * .125 + texture(uA0, u + (i < 2 ? vec2(d.x, 0) : vec2(0, d.x)) * uP * 2.).rgb * .0625; } o = vec4(s, 1.); }
