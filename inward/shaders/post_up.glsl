uniform sampler2D uA0, uB0; uniform vec2 R, uP; uniform float uK; out vec4 o;
void main() { vec2 u = gl_FragCoord.xy / R; vec3 s = texture(uA0, u).rgb * .25; for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2 * 2 - 1, i / 2 * 2 - 1); s += texture(uA0, u + d * uP).rgb * .0625 + texture(uA0, u + (i < 2 ? vec2(d.x, 0) : vec2(0, d.x)) * uP).rgb * .125; } o = vec4(texture(uB0, u).rgb + s * uK, 1.); }
