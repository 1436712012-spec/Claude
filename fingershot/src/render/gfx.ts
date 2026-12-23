/** Thin helpers over three.js: renderer, full-screen passes, half-float targets. */
import * as THREE from 'three';

export const GLSL_COMMON = /* glsl */ `
precision highp float;
precision highp int;
#define PI 3.14159265
float sat(float v){ return clamp(v, 0.0, 1.0); }
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;

export const FULL_VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;

export class Gfx {
  renderer: THREE.WebGLRenderer;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // tone mapping and encoding happen in our own composite pass
    this.renderer.toneMapping = THREE.NoToneMapping;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }
  pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }
  material(frag: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL_VERT, fragmentShader: GLSL_COMMON + 'in vec2 vUv;\nout vec4 outColor;\n' + frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra });
  }
}

export function target(w: number, h: number, o: { format?: THREE.PixelFormat; type?: THREE.TextureDataType; mips?: boolean; nearest?: boolean; depth?: boolean; samples?: number; wrap?: THREE.Wrapping } = {}) {
  const t = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h)), {
    format: o.format ?? THREE.RGBAFormat, type: o.type ?? THREE.HalfFloatType, depthBuffer: !!o.depth, stencilBuffer: false, samples: o.samples ?? 0,
    generateMipmaps: !!o.mips, minFilter: o.nearest ? THREE.NearestFilter : o.mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: o.nearest ? THREE.NearestFilter : THREE.LinearFilter, wrapS: o.wrap ?? THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
  });
  t.texture.colorSpace = THREE.NoColorSpace;
  return t;
}

export const hex = (h: number | string) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smoothstep = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export const damp = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
