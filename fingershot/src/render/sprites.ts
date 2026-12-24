/**
 * Shadow puppets. Every creature is a handful of flat, jointed pieces of painted hide, cut from one
 * atlas of distance fields. Pieces are batched by depth so that they slip between the paper sheets.
 */
import * as THREE from 'three';
import { GLSL_COMMON } from './gfx';
import { OVER, SHARED_GLSL, Sheets, CAM_Z } from './sheets';
import { Art, rect } from './papercut/art';
import type { SdfBaker } from './papercut/sdf';

export interface Part { name: string; x0: number; y0: number; w: number; h: number; u0: number; v0: number; u1: number; v1: number; /** atlas units per local unit */ q: number; }
interface Order { name: string; x0: number; y0: number; w: number; h: number; px: number; draw: (a: Art) => void; }

export class Atlas {
  parts = new Map<string, Part>();
  texture!: THREE.Texture;
  private orders: Order[] = [];
  constructor(public size = 2048) {}
  /** a piece drawn in its own units with the joint at the origin; px = atlas pixels per unit */
  add(name: string, box: [number, number, number, number], px: number, draw: (a: Art) => void) { const m = 7 / px; this.orders.push({ name, x0: box[0] - m, y0: box[1] - m, w: box[2] - box[0] + 2 * m, h: box[3] - box[1] + 2 * m, px, draw }); }
  build(b: SdfBaker) {
    const S = this.size, U = 100, art = new Art(0, 0, S / U, S / U, U);
    // cut everything as large as the sheet allows
    const lay = (m: number, place?: (o: Order, x: number, y: number, w: number, h: number) => void) => {
      let x = 2, y = 2, row = 0;
      for (const o of [...this.orders].sort((p, q) => q.h * q.px - p.h * p.px)) {
        const w = Math.ceil(o.w * o.px * m), h = Math.ceil(o.h * o.px * m);
        if (x + w + 2 > S) { x = 2; y += row + 2; row = 0; }
        if (y + h + 2 > S) return 0;
        place?.(o, x, y, w, h); x += w + 2; row = Math.max(row, h);
      }
      return (y + row) / S;
    };
    let m = 2.2; while (m > 0.3 && !lay(m)) m -= 0.02;
    this.used = lay(m, (o, x, y, w, h) => {
      const px = o.px * m, q = px / U;
      art.save(); art.translate(x / U, y / U); art.clip(rect(0, 0, w / U, h / U)); art.scale(q); art.translate(-o.x0, -o.y0); o.draw(art); art.restore();
      this.parts.set(o.name, { name: o.name, x0: o.x0, y0: o.y0, w: w / px, h: h / px, u0: x / S, v0: y / S, u1: (x + w) / S, v1: (y + h) / S, q });
    });
    this.magnify = m;
    this.texture = b.bake(art, THREE.ClampToEdgeWrapping).texture;
    return this;
  }
  used = 0; magnify = 1;
  get(n: string) { const p = this.parts.get(n); if (!p) throw new Error('no such piece: ' + n); return p; }
}

/** 2-d affine transform: x' = a x + c y + e, y' = b x + d y + f */
export class Frame {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public e = 0, public f = 0) {}
  static at(x: number, y: number, rot = 0, sx = 1, sy = sx) { const c = Math.cos(rot), s = Math.sin(rot); return new Frame(c * sx, s * sx, -s * sy, c * sy, x, y); }
  to(x: number, y: number, rot = 0, sx = 1, sy = sx) { const c = Math.cos(rot), s = Math.sin(rot), { a, b, c: C, d, e, f } = this; const A = c * sx, B = s * sx, K = -s * sy, D = c * sy; return new Frame(a * A + C * B, b * A + d * B, a * K + C * D, b * K + d * D, a * x + C * y + e, b * x + d * y + f); }
  point(x: number, y: number): [number, number] { return [this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f]; }
}

export interface Paint {
  /** hide colour, linear rgb */
  r: number; g: number; b: number;
  /** film / gold colour */
  r2: number; g2: number; b2: number;
  /** how strongly the film glows */
  glow: number;
  alpha: number;
  /** 0 whole … 1 burnt away */
  burn: number;
  /** white-hot hit flash */
  flash: number;
  /** where the grain of the hide starts; below zero the piece is a shadow: black until it is cut open */
  seed: number;
}
const FLOATS = 17;

export class Puppets {
  /** most cuts one shadow can carry; the ones after that widen their neighbours */
  static readonly CUTS = 28;
  root = new THREE.Group();
  private data: Float32Array; private buffer: THREE.InterleavedBuffer; private meshes: THREE.Mesh[] = [];
  private groups: { z: number; order: number; from: number; n: number }[] = [];
  private staging: Float32Array; private count = 0; private cur: { z: number; order: number; from: number; n: number } | null = null;
  material: THREE.ShaderMaterial; top: THREE.Mesh;
  constructor(public atlas: Atlas, shared: Record<string, THREE.IUniform>, private sheets: Sheets, private max = 1400) {
    this.staging = new Float32Array(max * 4 * FLOATS); this.data = new Float32Array(max * 4 * FLOATS);
    this.buffer = new THREE.InterleavedBuffer(this.data, FLOATS); this.buffer.setUsage(THREE.DynamicDrawUsage);
    const index = new Uint16Array(max * 6); for (let i = 0; i < max; i++) index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
    const ib = new THREE.BufferAttribute(index, 1);
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...OVER, depthTest: true, side: THREE.DoubleSide,
      uniforms: { ...shared, tAtlas: { value: atlas.texture }, uRim: { value: new THREE.Vector3(1, 0.8, 0.5) }, uAir: { value: new THREE.Vector4(0, 0, 0, 0) }, uGloom: { value: 0 }, uCut: { value: Array.from({ length: Puppets.CUTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uCuts: { value: 0 }, uLit: { value: 0 } },
      vertexShader: /* glsl */ `in vec2 aUv; in vec4 aTint, aGold, aMore; out vec2 vUv; out vec4 vTint, vGold, vMore; out vec3 vWorld;
        void main(){ vUv = aUv; vTint = aTint; vGold = aGold; vMore = aMore; vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: GLSL_COMMON + SHARED_GLSL + /* glsl */ `
        in vec2 vUv; in vec4 vTint, vGold, vMore; in vec3 vWorld; out vec4 outColor;
        uniform sampler2D tAtlas; uniform vec3 uRim; uniform vec4 uAir, uCut[${Puppets.CUTS}]; uniform float uGloom, uLit; uniform int uCuts;
        void main(){
          vec4 art = texture(tAtlas, vUv); float unit = vMore.z, d = art.r * unit, burn = vMore.x, flash = vMore.y;
          vec3 g = grain(vUv * 3.1 + vMore.w), g2 = grain(vUv * 1.3 - vMore.w);
          float left = 9.;
          if (burn > 0.) { left = (g2.b * .75 + g.g * .25) * 1.15 - burn * 1.45 + .12; d = min(d, left * .9 * unit); }
          float px = max(fwidth(d), 1e-4), cover = clamp(d / px + .5, 0., 1.);
          float w = .055 * unit;
          float shade = .55 * exp(min(d, 0.) / (w * 1.5)) * (1. - smoothstep(.0, .5, burn));   // soft shadow on whatever is underneath
          if (cover < .004 && shade < .01) discard;
          // a shadow: black, until shots cut it. Around every cut its own carving opens and shows the colours of the hide
          float open = 1., core = 0.; if (vMore.w < 0.) { open = uLit; float n = (g2.r + g.r) * .5; for (int i=0;i<uCuts;i++){ vec4 c = uCut[i]; float q = distance(vWorld.xy, c.xy); open = max(open, smoothstep(c.z, c.z * .42, q * (.86 + .5 * n))); core = max(core, smoothstep(c.w, c.w * .55, q * (.7 + .9 * n))); } }
          // hide: light soaks through it, thicker towards the middle
          vec3 col = vTint.rgb * (.40 + .75 * art.a) * (.80 + .40 * g.g + .35 * g2.b);
          col += vTint.rgb * exp(-max(d, 0.) / (w * 1.3)) * .55;
          col = mix(col, vTint.rgb * .10 + vGold.rgb * .55, art.b * .85);
          col *= 1. - .82 * uGloom;
          vec3 lit = vec3(0); for (int i=0;i<4;i++){ vec4 L = uLightPos[i]; if (L.w <= 0.) continue; vec3 v = L.xyz - vWorld; float r2 = dot(v, v); lit += uLightCol[i] / (1. + r2 / (L.w * L.w)); }
          lit = lit / (1. + .55 * lit); col += lit * (vTint.rgb * .62 + .035);
          vec2 n = vec2(dFdx(d), dFdy(d)) / px; float edge = 1. - smoothstep(0., w * .5 + px, d);
          col += uRim * edge * (.10 + .55 * max(0., -n.y)) * (1. - .6 * uGloom); col *= mix(.018, 1., open);
          col = mix(col, vGold.rgb * vGold.a * (1.15 + .35 * g2.b), art.g * open); col = mix(col, vec3(4.6, 3.3, 1.9), core);
          col = mix(col, uAir.rgb, clamp(uAir.a * smoothstep(20., 110., ${CAM_Z}. - vWorld.z), 0., .8) * (1. - art.g * .7));
          col = mix(col, vec3(3.2, 2.6, 1.9), flash);
          if (burn > 0.) { float e = smoothstep(.16, 0., left); col = mix(col, vec3(.02,.01,.008), smoothstep(.34, .10, left)); col += vec3(6., 1.7, .3) * e * e + vec3(1.6,.35,.05) * smoothstep(.30, .05, left) * .5; }
          float a = max(cover, shade * (1. - cover)); col *= cover / max(a, 1e-4);
          outColor = vec4(col, a * vTint.a);
        }` });
    for (let i = 0; i < sheets.count + 2; i++) { const g = new THREE.BufferGeometry(); this.attach(g, ib); const m = new THREE.Mesh(g, this.material); m.frustumCulled = false; this.meshes.push(m); this.root.add(m); }
    // the last mesh carries everything that is drawn over the scene without a depth test
    this.top = this.meshes[this.meshes.length - 1]; const { uniforms } = this.material; const over = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...OVER, depthTest: false, side: THREE.DoubleSide, uniforms, vertexShader: this.material.vertexShader, fragmentShader: this.material.fragmentShader }); this.top.material = over; this.top.renderOrder = 900;
  }
  private attach(g: THREE.BufferGeometry, ib: THREE.BufferAttribute) {
    const b = this.buffer; g.setIndex(ib);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aUv', new THREE.InterleavedBufferAttribute(b, 2, 3)); g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(b, 4, 5)); g.setAttribute('aGold', new THREE.InterleavedBufferAttribute(b, 4, 9)); g.setAttribute('aMore', new THREE.InterleavedBufferAttribute(b, 4, 13));
  }

  /** the light that has been let into a shadow: x, y on its own plane, how far the carving is open, how large the hole is */
  cuts(list: ArrayLike<number>[], lit: number) { const u = this.material.uniforms, n = Math.min(list.length, Puppets.CUTS); for (let i = 0; i < n; i++) (u.uCut.value[i] as THREE.Vector4).set(list[i][0], list[i][1], list[i][2], list[i][3]); u.uCuts.value = n; u.uLit.value = lit; }
  begin() { this.count = 0; this.groups.length = 0; this.cur = null; }
  /** start a creature at depth z; z = null draws on top of everything */
  group(z: number | null) { this.cur = { z: z ?? 1e6, order: this.groups.length, from: this.count, n: 0 }; this.groups.push(this.cur); }
  /** lean tilts the piece in depth: dz per local x and y unit */
  piece(name: string | Part, f: Frame, p: Paint, lean: [number, number] = [0, 0], z = this.cur!.z >= 1e6 ? 0 : this.cur!.z) {
    if (this.count >= this.max || !this.cur) return;
    const t = typeof name === 'string' ? this.atlas.get(name) : name, D = this.staging; let o = this.count * 4 * FLOATS;
    const unit = Math.sqrt(Math.abs(f.a * f.d - f.b * f.c)) / t.q;
    for (let i = 0; i < 4; i++) {
      const u = i === 1 || i === 2 ? 1 : 0, v = i >= 2 ? 1 : 0, lx = t.x0 + u * t.w, ly = t.y0 + v * t.h;
      D[o++] = f.a * lx + f.c * ly + f.e; D[o++] = f.b * lx + f.d * ly + f.f; D[o++] = z + lean[0] * lx + lean[1] * ly;
      D[o++] = u ? t.u1 : t.u0; D[o++] = v ? t.v1 : t.v0;
      D[o++] = p.r; D[o++] = p.g; D[o++] = p.b; D[o++] = p.alpha; D[o++] = p.r2; D[o++] = p.g2; D[o++] = p.b2; D[o++] = p.glow; D[o++] = p.burn; D[o++] = p.flash; D[o++] = unit; D[o++] = p.seed;
    }
    this.count++; this.cur.n++;
  }
  /** after everything has been posed: sort by depth and deal the pieces out between the sheets */
  flush() {
    const gs = this.groups.sort((a, b) => a.z - b.z || a.order - b.order), S = this.sheets.sorted, stride = 4 * FLOATS;
    let at = 0, k = 0, start = 0;
    const close = (i: number) => { const m = this.meshes[i]; m.geometry.setDrawRange(start * 6, (at - start) * 6); m.visible = at > start; if (i < this.meshes.length - 1) m.renderOrder = i === 0 ? 5 : 10 + (i - 1) * 10 + 5; start = at; };
    for (const g of gs) {
      const want = g.z >= 1e6 ? this.meshes.length - 1 : S.reduce((n, s) => n + (s.z < g.z ? 1 : 0), 0);
      while (k < want) close(k++);
      this.data.set(this.staging.subarray(g.from * stride, (g.from + g.n) * stride), at * stride); at += g.n;
    }
    while (k < this.meshes.length) close(k++);
    this.buffer.clearUpdateRanges(); if (at) { this.buffer.addUpdateRange(0, at * stride); this.buffer.needsUpdate = true; }
  }
  get pieces() { return this.count; }
}
