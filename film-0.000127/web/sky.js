// The real sky above 35°N 105°E at 17:44 UTC on 18 December 2022: the last shot of the film, continued over the whole page.
// Stars: HYG database down to magnitude 7.6, some fourteen thousand of them. The Milky Way is the film's own, as a map in galactic coordinates.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const n = Math.hypot(...a); return a.map(x => x / n); };
const POLE = unit([.3287, .5736, .7503]), NORTH = unit([-.6466, .2039, .7351]), CENTRE = unit([-.1275, -.979, .1594]), EAST = cross(NORTH, CENTRE);
const PITCH = .895, LAT = .8;
const Z = unit([.10 * Math.sin(PITCH), Math.sin(PITCH), -Math.cos(PITCH)]), X = unit(cross(Z, [0, 1, 0])), Y = cross(X, Z);

const turn = (axis, a) => {                                   // rotation matrix about an axis, column-major for GLSL
  const c = Math.cos(a), s = Math.sin(a), [x, y, z] = axis, k = 1 - c;
  return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k];
};
function starColour(bv) {                                     // B-V to temperature to a gentle tint
  const T = 4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62)) / 100;
  const r = T <= 66 ? 1 : 1.29 * Math.pow(T - 60, -.1332), g = T <= 66 ? .39 * Math.log(T) - .632 : 1.13 * Math.pow(T - 60, -.0755), b = T >= 66 ? 1 : T <= 19 ? 0 : .543 * Math.log(T - 10) - 1.196;
  const l = .2126 * r + .7152 * g + .0722 * b; return [r, g, b].map(v => .3 + .7 * Math.max(0, v) / l);
}
const STARS = [`
attribute vec3 p, tint; attribute float mag, born;
uniform mat3 rot; uniform vec3 X, Y, Z; uniform vec2 res; uniform float foc, t, px;
varying vec3 c, veil; varying float s, disc, size;
void main() {
  vec3 d = rot * p; float z = dot(d, Z); gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.;
  if (z < .08) return;
  gl_Position = vec4(vec2(dot(d, X), dot(d, Y)) / z * foc / (res * .5), 0., 1.);
  float seed = fract(dot(p, vec3(91.7, 37.3, 61.1)) * 13.7), low = 1. - smoothstep(0., .8, d.y);
  float a = pow(10., -.4 * (mag - 2.2)) * exp(-.22 / max(.03, d.y + .02)) * 1.35;
  a = pow(a, .52) * (1. + (.10 + .30 * low) * sin(t * (2. + 5. * seed) + seed * 40.));
  float bright = clamp((4.6 - mag) / 6., 0., 1.), grow = born < 0. ? 1. : smoothstep(0., 1.4, t - born) * (1. + 2.2 * exp(-(t - born) * 1.3));
  s = px * (.56 + 1.05 * pow(bright, 1.3)); disc = mag < 2.9 ? px * (2.9 + 8.8 * pow(clamp((2.9 - mag) / 4.4, 0., 1.), .9)) : 0.;
  gl_PointSize = disc > 0. ? disc * 2.6 : s * 7.; size = gl_PointSize; c = tint * min(a * 1.25, 2.2) * grow; veil = tint * min(.13 * a, .27) * grow;
}`, `
precision mediump float; varying vec3 c, veil; varying float s, disc, size; uniform float fade;
void main() {
  float d = length(gl_PointCoord - .5) * size; vec3 v = c * exp(-d * d / (2. * s * s));
  if (disc > 0.) v += veil * (1.2 - .4 * d / disc) * (1. - smoothstep(disc * .70, disc * 1.24, d));      // the lens is slightly open: bright stars are small discs
  gl_FragColor = vec4(v * fade, 1.);
}`];
const BAND = [`attribute vec2 q; void main() { gl_Position = vec4(q, 0., 1.); }`, `
precision highp float; uniform vec2 res; uniform float foc, fade; uniform mat3 back; uniform vec3 X, Y, Z, N, C, E; uniform sampler2D map;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 s = gl_FragCoord.xy - res * .5; vec3 d = normalize(X * s.x + Y * s.y + Z * foc), e = back * d;
  float l = atan(dot(e, E), dot(e, C)), b = asin(clamp(dot(e, N), -1., 1.));
  vec3 m = texture2D(map, vec2(l / 6.2831853 + .5, .5 - b / ${(2 * LAT).toFixed(2)})).rgb; m = pow(m, vec3(2.2)) * (1. - smoothstep(.55, .80, abs(b)));
  m *= (.25 + .75 * smoothstep(0., .45, d.y)) * smoothstep(-.12, .05, d.y) * .115 * fade;
  m = max(vec3(0.), pow(m, vec3(1. / 2.2)) * vec3(1.10, 1.14, 1.30) - .045);
  gl_FragColor = vec4(m + (h(gl_FragCoord.xy) + h(gl_FragCoord.yx + 7.) - 1.) / 255., 1.);
}`];

export class Sky {
  constructor(canvas) {
    this.canvas = canvas; this.fade = 0; this.want = 0; this.speed = .9; this.run = false; this.extra = []; this.t0 = performance.now(); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gl = this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return;
    const make = ([v, f]) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); return p; };
    this.stars = make(STARS); this.band = make(BAND); this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); this.points = gl.createBuffer(); this.map = gl.createTexture();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; });
  }
  async load(base = '') {
    if (!this.gl) return;
    const [list, image] = await Promise.all([fetch(base + 'data/sky.json').then(r => r.json()), new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = base + 'img/milky.webp'; })]);
    const gl = this.gl; if (!gl) return; gl.bindTexture(gl.TEXTURE_2D, this.map); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const bytes = Uint8Array.from(atob(list.stars), c => c.charCodeAt(0)), view = new DataView(bytes.buffer); this.list = [];
    for (let i = 0; i < list.count; i++) { const o = i * 6, az = (view.getUint16(o, true) / 65535 - .5) * 2 * Math.PI, up = view.getUint16(o + 2, true) / 65535 * 2 - 1, r = Math.sqrt(1 - up * up); this.list.push([r * Math.cos(az), up, r * Math.sin(az), bytes[o + 4] / 25 - 1.6, -1, ...starColour(bytes[o + 5] / 100 - .4)]); }
    this.add(unit([0, 1, 2].map(i => X[i] * .66 + Y[i] * .69 + Z[i] * 1.75)), -.4, -1); this.ready = true; this.upload();   // the butterfly, where the film left it
  }
  add(dir, mag, born = this.now()) { this.extra.push([...dir, mag, born, .30, 1.05, .94]); if (this.ready) this.upload(); }
  now() { return (performance.now() - this.t0) / 1000; }
  upload() { const gl = this.gl; if (!gl) return; this.n = this.list.length + this.extra.length; gl.bindBuffer(gl.ARRAY_BUFFER, this.points); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...this.list, ...this.extra].flat()), gl.DYNAMIC_DRAW); }
  size() {
    const c = this.canvas, r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    const frame = Math.min(w, h * 1920 / 804) * 804 / 1920 / 2; this.foc = Math.max(1.75 * frame, .62 * h); this.r = r;     // the film's own lens where the frame fills the page
  }
  angle(t = this.now()) { return this.still ? -.12 : -.12 - .0011 * t; }
  toSky(x, y) {                                               // a point of the page (css pixels) to a direction among the stars
    const c = this.canvas, s = [x - c.clientWidth / 2, c.clientHeight / 2 - y], d = unit([0, 1, 2].map(i => X[i] * s[0] + Y[i] * s[1] + Z[i] * this.foc)), m = turn(POLE, -this.angle());
    return [0, 1, 2].map(i => m[i] * d[0] + m[3 + i] * d[1] + m[6 + i] * d[2]);
  }
  show(v, speed = .9) { this.want = v; this.speed = speed; if (!this.run) { this.run = true; this.last = performance.now(); requestAnimationFrame(() => this.draw()); } }
  draw() {
    const now = performance.now(), dt = Math.min(.1, (now - this.last) / 1000); this.last = now; if (!this.gl) this.fade = this.want; if (this.ready || !this.want) this.fade += Math.sign(this.want - this.fade) * Math.min(Math.abs(this.want - this.fade), dt * this.speed);
    const gl = this.gl; if (!gl) { this.run = false; return; }
    if (this.ready && !document.hidden) { this.size(); this.paint(this.fade * this.fade * (3 - 2 * this.fade)); }
    if (this.fade === 0 && this.want === 0) { this.run = false; return; }
    if (this.still && this.fade === this.want && !this.extra.some(e => e[4] > this.now() - 4)) { setTimeout(() => requestAnimationFrame(() => this.draw()), 500); return; }
    requestAnimationFrame(() => this.draw());
  }
  paint(F) {
      const gl = this.gl, c = this.canvas, t = this.now(), a = this.angle(t), U = (p, k) => gl.getUniformLocation(p, k); gl.viewport(0, 0, c.width, c.height); gl.disable(gl.BLEND);
      let p = this.band; gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); let q = gl.getAttribLocation(p, 'q'); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
      const cam = p => { gl.uniform3fv(U(p, 'X'), X); gl.uniform3fv(U(p, 'Y'), Y); gl.uniform3fv(U(p, 'Z'), Z); gl.uniform2f(U(p, 'res'), c.width, c.height); gl.uniform1f(U(p, 'foc'), this.foc * this.r); gl.uniform1f(U(p, 'fade'), F); };
      cam(p); gl.uniform3fv(U(p, 'N'), NORTH); gl.uniform3fv(U(p, 'C'), CENTRE); gl.uniform3fv(U(p, 'E'), EAST); gl.uniformMatrix3fv(U(p, 'back'), false, turn(POLE, -a)); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(q);
      p = this.stars; gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindBuffer(gl.ARRAY_BUFFER, this.points); cam(p); gl.uniformMatrix3fv(U(p, 'rot'), false, turn(POLE, a)); gl.uniform1f(U(p, 't'), t); gl.uniform1f(U(p, 'px'), this.r);
      const at = [['p', 3, 0], ['mag', 1, 12], ['born', 1, 16], ['tint', 3, 20]].map(([k, n, o]) => { const i = gl.getAttribLocation(p, k); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); return i; }); gl.drawArrays(gl.POINTS, 0, this.n); at.forEach(i => gl.disableVertexAttribArray(i));
  }
  snapshot(g, w, h) {                                          // the same sky, for the picture the viewer keeps
    if (!this.gl || !this.ready) return; const c = this.canvas; c.width = w; c.height = h; this.foc = .62 * h; this.r = 1.5; this.paint(1); g.drawImage(c, 0, 0); this.size(); this.paint(this.fade);
  }
}
