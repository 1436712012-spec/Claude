/** The player: an origami crane with a flame inside. Real folded facets, lit through the paper. */
import * as THREE from 'three';
import { GLSL_COMMON } from './gfx';
import { OVER, SHARED_GLSL } from './sheets';

type T = [number[], number[], number[], number?];
export class Crane {
  root = new THREE.Mesh(); material: THREE.ShaderMaterial;
  pos = new THREE.Vector3(-2, -1, 0); private vel = new THREE.Vector3();
  roll = 0; pitch = 0; flap = 0; /** three-quarter view: the head turns to where the player aims */ yaw = -0.6; private side = -1; look = 0; private phase = 0;
  /** 0 spread … 1 folded around the flame */
  fold = 0; glow = 1; blink = 0; private mat = new THREE.Matrix4();
  constructor(shared: Record<string, THREE.IUniform>) {
    // y up, -z is the direction of flight; w = wing weight, sign = side
    const tris: T[] = [];
    for (const s of [-1, 1]) {
      const root0 = [0.05 * s, 0.10, -0.34], root1 = [0.05 * s, 0.10, 0.34], mid = [0.10 * s, 0.19, 0.0], elbow = [0.62 * s, 0.24, -0.10], tip = [1.30 * s, 0.20, 0.20], back = [0.55 * s, 0.13, 0.30];
      tris.push([root0, mid, elbow, s], [mid, root1, back, s], [mid, back, elbow, s], [elbow, back, tip, s]);
      // body, breast and back
      const keel = [0, -0.26, 0.02], nose = [0, 0.02, -0.46], stern = [0, 0.04, 0.46], hip = [0.17 * s, 0.10, 0];
      tris.push([nose, hip, keel], [hip, stern, keel], [nose, [0, 0.20, -0.05], hip], [hip, [0, 0.20, -0.05], stern]);
      // neck, head, tail
      const n0 = [0.055 * s, 0.10, -0.36], n1 = [0, 0.20, -0.30], n2 = [0, 0.66, -0.80]; tris.push([n0, n1, n2], [n0, n2, [0, 0.02, -0.46]]);
      tris.push([n2, [0.035 * s, 0.60, -0.80], [0, 0.55, -1.06]], [n2, [0, 0.55, -1.06], [0, 0.70, -0.86]]);
      const t0 = [0.075 * s, 0.10, 0.34], t1 = [0, 0.20, 0.26], t2 = [0, 0.62, 0.98]; tris.push([t0, t1, t2], [t0, t2, [0, 0.0, 0.46]]);
    }
    const pos: number[] = [], bary: number[] = [], wing: number[] = [], open: number[] = [];
    // an edge that belongs to a single facet is an outline: only those are softened
    const key = (a: number[], b: number[]) => [a, b].map((v) => v.map((q) => q.toFixed(3)).join()).sort().join('|'), uses = new Map<string, number>(); for (const [a, b, c] of tris) for (const e of [key(b, c), key(c, a), key(a, b)]) uses.set(e, (uses.get(e) ?? 0) + 1);
    for (const [a, b, c, w = 0] of tris) { const rim = [key(b, c), key(c, a), key(a, b)].map((e) => (uses.get(e) === 1 ? 1 : 0)); for (const [i, v] of [a, b, c].entries()) { pos.push(v[0], v[1], v[2]); bary.push(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0); wing.push(w * Math.min(1, Math.abs(v[0]) / 1.3)); open.push(...rim); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBary', new THREE.Float32BufferAttribute(bary, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1)); g.setAttribute('aOpen', new THREE.Float32BufferAttribute(open, 3));
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...OVER, depthWrite: true, depthTest: true, side: THREE.DoubleSide,
      uniforms: { ...shared, uFlap: { value: 0 }, uFold: { value: 0 }, uGlow: { value: 1 }, uBlink: { value: 0 }, uFlame: { value: new THREE.Vector3(1, 0.62, 0.26) }, uMoonDir: { value: new THREE.Vector3(-0.5, 0.6, -0.6).normalize() }, uAlpha: { value: 1 } },
      vertexShader: /* glsl */ `in vec3 aBary, aOpen; in float aWing; out vec3 vB, vL, vW; flat out vec3 vO; uniform float uFlap, uFold;
        void main(){ vec3 p = position; float w = abs(aWing), s = sign(aWing);
          float a = (uFlap * (.35 + .75 * w) + uFold * 1.25) * step(.001, w); float c = cos(a), n = sin(a); vec2 q = vec2(abs(p.x), p.y - .10); if (w > .001) { p.x = s * (q.x * c - q.y * n) * (1. - .25 * uFold); p.y = q.x * n + q.y * c + .10; p.z += uFold * w * .25; }
          vB = aBary; vO = aOpen; vL = p; vec4 W = modelMatrix * vec4(p, 1.); vW = W.xyz; gl_Position = projectionMatrix * viewMatrix * W; }`,
      fragmentShader: GLSL_COMMON + SHARED_GLSL + /* glsl */ `in vec3 vB, vL, vW; flat in vec3 vO; out vec4 outColor; uniform float uGlow, uBlink, uAlpha; uniform vec3 uFlame, uMoonDir;
        void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.z < 0.) n = -n;
          vec3 g = grain(vL.xz * .7 + vL.y * .3), g2 = grain(vL.zx * .23);
          float r2 = dot(vL - vec3(0., .02, 0.), vL - vec3(0., .02, 0.)); float inner = 1. / (1. + 9. * r2);
          vec3 paper = vec3(.96, .90, .80) * (.86 + .20 * g.g + .14 * g.r);
          float moon = max(0., dot(n, normalize(vec3(uMoonDir.xy, .55)))); float under = .5 - .5 * n.y;
          vec3 col = paper * (vec3(.085, .100, .165) + vec3(.40, .45, .62) * moon * moon * 1.15);
          col += paper * uFlame * uGlow * (1.15 * inner * inner + .52 * inner + .10) * (.50 + .75 * under + .25 * g2.b);
          for (int i=1;i<4;i++){ vec4 L = uLightPos[i]; if (L.w <= 0.) continue; vec3 v = L.xyz - vW; float q = dot(v, v); col += paper * uLightCol[i] * (.35 + .65 * max(0., dot(n, v) / sqrt(q + .01))) / (1. + q / (L.w * L.w)); }
          vec3 e = fwidth(vB); vec3 k = smoothstep(vec3(0), e * 1.3 + .012, vB); float crease = 1. - min(k.x, min(k.y, k.z)); col += paper * crease * (uFlame * (.20 + .7 * inner) * uGlow + vec3(.20, .22, .30));
          float crown = smoothstep(.13, .08, length(vL - vec3(0., .70, -.86))); col = mix(col, vec3(.75, .05, .03) * (.5 + 2. * moon), crown);
          float feather = smoothstep(.80, 1.02, abs(vL.x)) * .75; col = mix(col, col * vec3(.16, .15, .24), feather);
          col = mix(col, vec3(4., 3.4, 2.6), uBlink); vec3 rimd = mix(vec3(9.), vB / max(e, vec3(1e-5)), vO); outColor = vec4(col, uAlpha * clamp(min(rimd.x, min(rimd.y, rimd.z)), 0., 1.)); }` });
    this.root = new THREE.Mesh(g, this.material); this.root.frustumCulled = false; this.root.matrixAutoUpdate = false; this.root.renderOrder = 400;
  }
  /** steer towards (x, y); returns nothing, the pose follows the motion */
  update(dt: number, x: number, y: number, tau = 0.045) {
    const k = 1 - Math.exp(-dt / tau), ox = this.pos.x, oy = this.pos.y; this.pos.x += (x - ox) * k; this.pos.y += (y - oy) * k;
    if (dt > 0) { const e = 1 - Math.exp(-dt / 0.09); this.vel.x += ((this.pos.x - ox) / dt - this.vel.x) * e; this.vel.y += ((this.pos.y - oy) / dt - this.vel.y) * e; }
    const r = Math.max(-1, Math.min(1, this.vel.x * 0.075)), p = Math.max(-0.7, Math.min(0.7, this.vel.y * 0.05)), q = 1 - Math.exp(-dt / 0.10); this.roll += (-r * 0.85 - this.roll) * q; this.pitch += (p - this.pitch) * q;
    this.phase += dt * (5.2 + Math.min(9, Math.hypot(this.vel.x, this.vel.y) * 0.7) + Math.max(0, this.vel.y) * 0.5); this.flap = Math.sin(this.phase) * (0.42 - 0.2 * Math.min(1, Math.abs(r))) + 0.12;
    const dx = this.look - this.pos.x; if (Math.abs(dx) > 0.9) this.side = -Math.sign(dx); this.yaw += (this.side * (0.52 + Math.min(0.34, Math.abs(dx) * 0.06)) - this.yaw) * (1 - Math.exp(-dt / 0.22));
    this.blink = Math.max(0, this.blink - dt * 5);
  }
  apply(scale = 0.72, at: THREE.Vector3 = this.pos) {
    const E = new THREE.Euler(0.42 + this.pitch * 0.6, this.yaw - this.roll * 0.35, this.roll, 'ZYX'); this.mat.makeRotationFromEuler(E); this.mat.scale(new THREE.Vector3(scale, scale, scale)); this.mat.setPosition(at); this.root.matrix.copy(this.mat); this.root.matrixWorldNeedsUpdate = true;
    const u = this.material.uniforms; u.uFlap.value = this.flap; u.uFold.value = this.fold; u.uGlow.value = this.glow; u.uBlink.value = this.blink;
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.y); }
  get velocity(): [number, number] { return [this.vel.x, this.vel.y]; }
}
