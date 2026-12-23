/** Light and bullets: instanced billboards, beams, and motes that live entirely on the graphics card. */
import * as THREE from 'three';
import { GLSL_COMMON } from './gfx';
import { SHARED_GLSL } from './sheets';

/** premultiplied: alpha 0 adds light, alpha 1 covers */
const PRE: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

export const enum Fx { Glow = 0, Flare = 1, Ring = 2, Cross = 3, Marker = 4, Flame = 5, Shield = 6, Arc = 7, Blossom = 10, Ink = 11, Rice = 12, Blade = 13, Bubble = 14, Cracker = 15, Crescent = 16 }
const N = 12;

export class Billboards {
  root = new THREE.Group(); private data: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); n = 0;
  constructor(shared: Record<string, THREE.IUniform>, order: number, private max = 3000, ghost = true) {
    this.data = new Float32Array(max * N); this.buf = new THREE.InstancedInterleavedBuffer(this.data, N); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = this.geo, b = this.buf; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iSize', new THREE.InterleavedBufferAttribute(b, 3, 4)); g.setAttribute('iCol', new THREE.InterleavedBufferAttribute(b, 4, 7)); g.setAttribute('iPar', new THREE.InterleavedBufferAttribute(b, 1, 11));
    const make = (extra: Partial<THREE.ShaderMaterialParameters>, dim: number) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...PRE, ...extra, uniforms: { ...shared, uDim: { value: dim } },
      vertexShader: /* glsl */ `in vec4 iPos, iCol; in vec3 iSize; in float iPar; out vec2 q; out vec4 vC; flat out float kind, par; out float vZ;
        void main(){ q = position.xy * 1.35; float c = cos(iSize.z), s = sin(iSize.z); vec2 o = q * iSize.xy; o = vec2(o.x * c - o.y * s, o.x * s + o.y * c); vC = iCol; kind = iPos.w; par = iPar; vZ = iPos.z; gl_Position = projectionMatrix * viewMatrix * vec4(iPos.xy + o, iPos.z, 1.); }`,
      fragmentShader: GLSL_COMMON + SHARED_GLSL + /* glsl */ `in vec2 q; in vec4 vC; flat in float kind, par; in float vZ; out vec4 o; uniform float uDim;
        float aa(float d){ float w = max(fwidth(d), 1e-4); return clamp(.5 - d / w, 0., 1.); }
        void main(){
          float r = length(q), a = atan(q.y, q.x); vec3 c = vC.rgb; float A = vC.a; vec4 res = vec4(0); int k = int(kind + .5);
          if (k == 0) { float g0 = exp(-r * r * 3.6) * smoothstep(1.35, .8, r); res.rgb = c * g0; res.a = par * g0; } // par: how much it darkens what is behind
          else if (k == 1) { float s = 0.; for (int i=0;i<3;i++){ vec2 p = rot(float(i) * 1.0472) * q; s += exp(-abs(p.y) * 34.) * exp(-p.x * p.x * (i == 0 ? 2.6 : 6.)); } res.rgb = c * (s * .8 + exp(-r * r * 26.) * 2.) * smoothstep(1.35, .7, r); }
          else if (k == 2) res.rgb = c * (exp(-pow((r - .9) / max(par, .005), 2.)) + .18 * exp(-pow((r - .9) / (max(par, .005) * 5.), 2.)));
          else if (k == 3) { // crosshair: a six-chambered paper flower; par = hammer + charge * 2
            float charge = floor(par * .5), ham = par - charge * 2.; float e = fwidth(r) * 1.2; float ring = smoothstep(e, 0., abs(r - (.60 + .16 * ham)) - .012);
            float gate = step(.5, fract((a / 6.28318) * 6. + .25)); float cross_ = smoothstep(e, 0., min(abs(q.x), abs(q.y)) - .010) * step(.80 + .16 * ham, r) * step(r, 1.12 + .16 * ham); float dotc = smoothstep(.055 + e, .055, r);
            float beads = 0.; for (int i=0;i<6;i++){ float b = 1.5708 - float(i) * 1.0472; vec2 p = q - vec2(cos(b), sin(b)) * (.60 + .16 * ham); float on = step(float(i) + .5, charge); float d = length(p); beads += (on * (smoothstep(.095 + e, .095, d) * 1.6 + .5 * exp(-d * d * 90.)) + (1. - on) * smoothstep(e, 0., abs(d - .055) - .010) * .7); }
            float v = ring * (.35 + .65 * gate) * .8 + cross_ + dotc * 1.3 + beads; float dark = clamp(exp(-pow((r - .68) / .16, 2.)) * .42 + exp(-r * r * 60.) * .3, 0., 1.); res = vec4(c * v, clamp(dark + v * .5, 0., .85) * A); }
          else if (k == 4) { // where a bullet will cross the plane: a closing ring, par 0 far … 1 now
            float R = mix(1.15, .42, par); float e = fwidth(r); float ring = smoothstep(e * 1.5, 0., abs(r - R) - .02); float d = abs(q.x) + abs(q.y); float dia = smoothstep(e * 1.5, 0., abs(d - .34) - .025) + .5 * smoothstep(e, 0., d - .10); res.rgb = c * (ring * .9 + dia) * par * par * A; res.a = .30 * par * smoothstep(.8, .3, r) * A; }
          else if (k == 5) { vec2 p = q; float n = vnoise(vec2(p.x * 2.4 + par, p.y * 1.8 - uTime * 4.2 + par)) - .5; p.x += n * .34 * smoothstep(-.7, 1., p.y); float w = .52 * sqrt(max(0., (p.y + .95) * .55)) * smoothstep(1.15, -.45, p.y); float d = abs(p.x) - w; float body = smoothstep(.10, -.16, d) * step(-.95, p.y); float core = smoothstep(.02, -.22, d + .10 + .2 * max(0., p.y)); res.rgb = (c * body * 1.5 + vec3(1., .92, .72) * core * 2.6) + c * .35 * exp(-r * r * 2.4); res.a = 0.; }
          else if (k == 7) { float e = fwidth(r) * 1.3; float u = fract(.25 - a / 6.28318); float on = smoothstep(par + .006, par - .006, u); float ring = smoothstep(e, 0., abs(r - .92) - .008), thin = smoothstep(e, 0., abs(r - .92) - .001) * step(.35, fract(a * 11.459)); float head = exp(-pow(length(q - .92 * vec2(sin(par * 6.28318), cos(par * 6.28318))) / .07, 2.)) * step(.01, par); res.rgb = c * (ring * on * 1.2 + thin * .28 + head * 1.6); res.a = ring * .35 * on; }
          else if (k == 6) { float e = fwidth(r); float hexa = smoothstep(.86, 1., abs(sin(a * 8. + uTime)) ) * .25; float rim = exp(-pow((r - .95) / .05, 2.)); res.rgb = c * (rim * 1.4 + hexa * smoothstep(1., .5, r) * step(r, .95) + .10 * smoothstep(.2, .95, r) * step(r, .95)) * A; }
          else { // bullets
            float d, core = 0., fill = 1.; vec3 body = c;
            if (k == 10) { float w = pow(abs(cos(a * 2.5 + uTime * 1.7 + par)), .55); d = r - (.60 + .30 * w); core = smoothstep(.62, .10, r); body = c * (.85 + .4 * w); float st = smoothstep(.05, .0, abs(fract(a * .7958 + (uTime * 1.7 + par) * .3183 + .5) - .5) * r - .012) * step(r, .75); body += vec3(1., .85, .5) * st * .8; }
            else if (k == 11) { d = r - .84; float sw = .5 + .5 * sin(a * 3. - r * 9. + uTime * 5. + par); body = mix(vec3(.012, .004, .016), c * .45, smoothstep(.45, .84, r) * (.4 + .6 * sw)); core = -1.; }
            else if (k == 12) { vec2 p = vec2(q.x, q.y * 2.1); d = length(p) - .84; core = smoothstep(.62, .05, length(p)); }
            else if (k == 13) { vec2 p = abs(q); d = (p.x * .55 + p.y * 1.5) - .52; core = smoothstep(-.16, -.44, d); body = c * (q.y > 0. ? 1.15 : .62); }
            else if (k == 14) { d = r - .86; float rim = smoothstep(.55, .86, r); fill = .30 + .70 * rim; body = c * (.35 + 1.3 * rim); core = smoothstep(.17, .08, length(q - vec2(-.32, .36))) * 1.1; }
            else if (k == 15) { vec2 p = q; d = max(abs(p.x) - .80, abs(p.y) - .34); d = max(d, length(max(abs(p) - vec2(.68, .22), 0.)) - .12); float bands = step(.62, abs(p.x)); body = mix(c, vec3(1., .72, .25), bands) * (1.1 - .9 * abs(p.y)); core = 0.; }
            else { vec2 p = q; float o1 = length(p) - .84, o2 = length(p - vec2(.42, .0)) - .68; d = max(o1, -o2); core = smoothstep(-.04, -.20, d); }
            float cov = aa(d), rim = smoothstep(-.20, -.02, d); vec3 col = body * (.72 + .85 * rim);
            if (core > 0.) col = mix(col, vec3(1.9, 1.75, 1.45), core); if (core < 0.) { float hot = smoothstep(-.10, -.02, d); col += c * hot * 2.2; }
            float halo = exp(-max(d, 0.) * 7.); float dark = (1. - cov) * halo * .72 * smoothstep(1.35, 1.0, r);           // a black skirt keeps bullets readable on bright paper
            res.rgb = col * cov * fill + c * halo * (1. - cov) * .30 * smoothstep(1.35, .9, r); res.a = max(cov * fill, dark); res *= A;
          }
          o = res * uDim; if (max(max(o.r, o.g), max(o.b, o.a)) < .002) discard;
        }` });
    const m = new THREE.Mesh(g, make({}, 1)); m.frustumCulled = false; m.renderOrder = order; this.root.add(m);
    if (ghost) { const h = new THREE.Mesh(g, make({ depthFunc: THREE.GreaterDepth }, 0.38)); h.frustumCulled = false; h.renderOrder = order - 1; this.root.add(h); }
    else (m.material as THREE.ShaderMaterial).depthTest = false;
  }
  begin() { this.n = 0; }
  put(kind: number, x: number, y: number, z: number, w: number, h: number, rot: number, r: number, g: number, b: number, a = 1, par = 0) {
    if (this.n >= this.max) return; const D = this.data; let o = this.n++ * N;
    D[o++] = x; D[o++] = y; D[o++] = z; D[o++] = kind; D[o++] = w; D[o++] = h; D[o++] = rot; D[o++] = r; D[o++] = g; D[o++] = b; D[o++] = a; D[o] = par;
  }
  flush() { this.geo.instanceCount = this.n; this.buf.clearUpdateRanges(); if (this.n) { this.buf.addUpdateRange(0, this.n * N); this.buf.needsUpdate = true; } this.root.visible = this.n > 0; }
}

/** ribbons of light between two points in space */
export class Beams {
  mesh: THREE.Mesh; private data: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); n = 0;
  constructor(private max = 220) {
    this.data = new Float32Array(max * 12); this.buf = new THREE.InstancedInterleavedBuffer(this.data, 12); this.buf.setUsage(THREE.DynamicDrawUsage); const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...PRE, uniforms: {},
      vertexShader: /* glsl */ `in vec4 iA, iB, iC; out vec2 q; out vec4 c; void main(){ mat4 M = projectionMatrix * viewMatrix; vec4 a = M * vec4(iA.xyz, 1.), b = M * vec4(iB.xyz, 1.); vec2 asp = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.); vec2 d = (b.xy / b.w - a.xy / a.w) * asp; float l = length(d); d = l > 1e-5 ? d / l : vec2(1, 0); vec2 n = vec2(-d.y, d.x) / asp;
        vec4 p = mix(a, b, position.x); float w = mix(iA.w, iB.w, position.x) * projectionMatrix[1][1]; p.xy += n * position.y * w; q = position.xy; c = iC; gl_Position = p; }`,
      fragmentShader: /* glsl */ `precision highp float; in vec2 q; in vec4 c; out vec4 o; void main(){ float y = abs(q.y); float core = exp(-y * y * 60.), glow = exp(-y * y * 5.) * (1. - y); float head = smoothstep(c.a - .55, c.a, q.x) * smoothstep(c.a + .02, c.a, q.x); float ends = smoothstep(0., .04, q.x); o = vec4(c.rgb * (core * 2.2 + glow * .35) * (.25 + .75 * head) * ends, 0.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 640;
  }
  begin() { this.n = 0; }
  /** head: how far the bright front has travelled, 0..1 (above 1 the whole ribbon fades evenly) */
  put(a: ArrayLike<number>, b: ArrayLike<number>, wa: number, wb: number, r: number, g: number, bl: number, head = 1) { if (this.n >= this.max) return; this.data.set([a[0], a[1], a[2], wa, b[0], b[1], b[2], wb, r, g, bl, head], this.n++ * 12); }
  flush() { this.geo.instanceCount = this.n; this.buf.clearUpdateRanges(); if (this.n) { this.buf.addUpdateRange(0, this.n * 12); this.buf.needsUpdate = true; } this.mesh.visible = this.n > 0; }
}

/** motes of light, sparks and paper scraps; a ring buffer that is written once per particle */
export const enum Mote { Home = 0, Spark = 1, Scrap = 2, Drift = 3 }
export class Motes {
  mesh: THREE.Mesh; private data: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private head = 0; private dirty: [number, number][] = []; home = new THREE.Vector3(); private uniforms: Record<string, THREE.IUniform>;
  constructor(shared: Record<string, THREE.IUniform>, private max = 6000) {
    this.data = new Float32Array(max * 16).fill(0); for (let i = 0; i < max; i++) this.data[i * 16 + 6] = -100; this.buf = new THREE.InstancedInterleavedBuffer(this.data, 16); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = max;
    ['iP', 'iV', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.uniforms = { ...shared, uHome: { value: this.home } };
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...PRE, uniforms: this.uniforms,
      // iP: x y z size | iV: vx vy (vz packed below) … see spawn()
      vertexShader: GLSL_COMMON + SHARED_GLSL + /* glsl */ `in vec4 iP, iV, iC, iD; out vec2 q; out vec4 c; flat out float kind; out float sh; uniform vec3 uHome;
        void main(){ float birth = iV.z, life = iV.w, t = uTime - birth, k = t / life; kind = iC.w; c = vec4(iC.rgb, 1.); q = position.xy; sh = 1.; if (k < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float seed = iD.x, vz = iD.y; vec3 v = vec3(iV.xy, vz), p = iP.xyz; float s = iP.w; vec2 o = position.xy;
          if (kind < .5) { float drag = (1. - exp(-t * 2.6)) / 2.6; p += v * drag; p.xy += vec2(sin(t * 3. + seed * 40.), cos(t * 2.3 + seed * 70.)) * .22 * k; float h = smoothstep(.28, 1., k); h *= h; p = mix(p, uHome, h); s *= (1. - .55 * h) * smoothstep(0., .06, k); c.rgb *= .8 + 1.6 * h; o *= s; }
          else if (kind < 1.5) { float drag = (1. - exp(-t * 1.8)) / 1.8; vec3 v1 = v * exp(-t * 1.8); p += v * drag; p.y -= 2.4 * t * t; v1.y -= 4.8 * t; vec2 d = v1.xy; float l = length(d); d = l > .01 ? d / l : vec2(1, 0); o = (d * o.x * (1. + l * .28) + vec2(-d.y, d.x) * o.y * .7) * s * (1. - k); c.rgb *= 1. - k * k; }
          else if (kind < 2.5) { float drag = (1. - exp(-t * 2.2)) / 2.2; p += v * drag; p.y -= .8 * t * t * .9; p.x += sin(t * 2.7 + seed * 30.) * .35 * k; float a = t * (3. + 6. * seed) + seed * 9., b = t * (4. + 5. * fract(seed * 7.)); o = rot(seed * 6. + t * 2.) * (o * vec2(1., .7)); o.x *= cos(b); o.y *= cos(a); sh = .55 + .45 * abs(cos(a) * cos(b)); o *= s; c.a = 1. - smoothstep(.75, 1., k); }
          else { p += v * t; p.xy += vec2(sin(t * .7 + seed * 40.), cos(t * .53 + seed * 70.)) * .8; o *= s * sin(k * PI); c.rgb *= .6 + .4 * sin(t * 5. + seed * 50.); }
          gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(o, 0.), 1.); }`,
      fragmentShader: /* glsl */ `precision highp float; in vec2 q; in vec4 c; flat in float kind; in float sh; out vec4 o; void main(){ if (kind > 1.5 && kind < 2.5) { float d = max(abs(q.x + q.y * .25) - .8, abs(q.y - q.x * .2) - .7); if (d > 0.) discard; o = vec4(c.rgb * sh, 1.) * c.a; } else { float r = dot(q, q); o = vec4(c.rgb * (exp(-r * 5.) + 2.5 * exp(-r * 40.)) * smoothstep(1., .5, r), 0.); } if (max(o.r, max(o.g, max(o.b, o.a))) < .002) discard; }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 620;
  }
  spawn(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, now: number, r: number, g: number, b: number) {
    const i = this.head; this.head = (this.head + 1) % this.max; this.data.set([x, y, z, size, vx, vy, now, life, r, g, b, kind, Math.random(), vz, 0, 0], i * 16);
    const l = this.dirty[this.dirty.length - 1]; if (l && l[0] + l[1] === i) l[1]++; else this.dirty.push([i, 1]);
  }
  burst(kind: number, n: number, x: number, y: number, z: number, speed: number, size: number, life: number, now: number, r: number, g: number, b: number, spread = 0) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = speed * (0.25 + 0.75 * Math.sqrt(Math.random())), e = (Math.random() - 0.5) * 2, c = 0.75 + Math.random() * 0.5; this.spawn(kind, x + Math.cos(a) * spread * Math.random(), y + Math.sin(a) * spread * Math.random(), z, Math.cos(a) * v, Math.sin(a) * v, e * v * 0.6, size * (0.6 + 0.8 * Math.random()), life * (0.75 + 0.5 * Math.random()), now, r * c, g * c, b * c); } }
  flush() { if (!this.dirty.length) return; this.buf.clearUpdateRanges(); for (const [a, n] of this.dirty) this.buf.addUpdateRange(a * 16, n * 16); this.buf.needsUpdate = true; this.dirty.length = 0; }
}
