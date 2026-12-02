/* ---------- 00 · math, randomness, WebGL helpers ---------- */
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  const u = Math.max(rng(), 1e-9), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}

/* Minimal WebGL2 toolkit: fullscreen triangle programs, float textures, MRT framebuffers. */
const VS_FULL = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));
  vUv = p;
  gl_Position = vec4(p*2.0-1.0, 0.0, 1.0);
}`;

class Prog {
  constructor(gl, fs, vs = VS_FULL, name = 'prog') {
    this.gl = gl;
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        const lines = src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n');
        console.error(name + ' shader error\n' + log + '\n' + lines);
        throw new Error(name + ': ' + log);
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
    this.p = p; this.loc = new Map(); this.unit = 0;
  }
  use() { this.gl.useProgram(this.p); this.unit = 0; return this; }
  l(n) { let v = this.loc.get(n); if (v === undefined) { v = this.gl.getUniformLocation(this.p, n); this.loc.set(n, v); } return v; }
  i(n, v) { this.gl.uniform1i(this.l(n), v); return this; }
  u(n, v) { this.gl.uniform1ui(this.l(n), v >>> 0); return this; }
  f(n, a, b, c, d) {
    const g = this.gl, L = this.l(n);
    if (b === undefined) g.uniform1f(L, a);
    else if (c === undefined) g.uniform2f(L, a, b);
    else if (d === undefined) g.uniform3f(L, a, b, c);
    else g.uniform4f(L, a, b, c, d);
    return this;
  }
  v4(n, arr) { this.gl.uniform4fv(this.l(n), arr); return this; }
  t(n, tex) {
    const g = this.gl, u = this.unit++;
    g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(this.l(n), u);
    return this;
  }
}

function makeTex(gl, w, h, { internal, format, type, filter = gl.NEAREST, data = null, wrap = gl.CLAMP_TO_EDGE }) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
function makeFBO(gl, texs) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete 0x' + st.toString(16));
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, n: texs.length };
}
