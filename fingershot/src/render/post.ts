/** Bloom, light shafts, film. The alpha of the scene says how much of the light source each pixel sees. */
import * as THREE from 'three';
import { Gfx, target } from './gfx';

export class Post {
  scene!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private rays: THREE.WebGLRenderTarget[] = [];
  private bright: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private ray: THREE.ShaderMaterial; private film: THREE.ShaderMaterial;
  bloom = 0.85; shafts = 0.75; exposure = 1.0; vignette = 1; time = 0;
  /** 0..1 hit flash, slow-motion focus and fade to black */
  hurt = 0; focus = 0; fade = 0; flash = 0;
  source = new THREE.Vector2();
  tint = new THREE.Vector3(1, 1, 1);
  width = 0; height = 0;

  constructor(private gfx: Gfx) {
    const T = () => ({ value: null as THREE.Texture | null }), V = () => ({ value: new THREE.Vector2() });
    this.bright = gfx.material(/* glsl */ `uniform sampler2D tSrc; uniform vec2 px;
      void main(){ vec3 s = vec3(0); float w = 0.;
        for (int i=0;i<4;i++){ vec2 o = vec2(float(i%2)*2.-1., float(i/2)*2.-1.) * .5; vec3 c = min(texture(tSrc, vUv + o * px).rgb, vec3(24.)); float l = max(c.r, max(c.g, c.b)); float k = 1. / (1. + l); s += c * k; w += k; }
        s /= w; float l = max(s.r, max(s.g, s.b)); float knee = smoothstep(.75, 2.2, l); outColor = vec4(s * knee, 1.); }`, { tSrc: T(), px: V() });
    this.down = gfx.material(/* glsl */ `uniform sampler2D tSrc; uniform vec2 px;
      void main(){ vec3 s = texture(tSrc, vUv).rgb * .25;
        s += (texture(tSrc, vUv + px * vec2(1,1)).rgb + texture(tSrc, vUv + px * vec2(-1,1)).rgb + texture(tSrc, vUv + px * vec2(1,-1)).rgb + texture(tSrc, vUv - px).rgb) * .125;
        s += (texture(tSrc, vUv + px * vec2(2,0)).rgb + texture(tSrc, vUv - px * vec2(2,0)).rgb + texture(tSrc, vUv + px * vec2(0,2)).rgb + texture(tSrc, vUv - px * vec2(0,2)).rgb) * .0625;
        outColor = vec4(s, 1.); }`, { tSrc: T(), px: V() });
    this.up = gfx.material(/* glsl */ `uniform sampler2D tSrc, tAdd; uniform vec2 px; uniform float k;
      void main(){ vec3 s = vec3(0); for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) s += texture(tSrc, vUv + vec2(x,y) * px).rgb * float((2-abs(x))*(2-abs(y))); outColor = vec4(texture(tAdd, vUv).rgb + s / 16. * k, 1.); }`, { tSrc: T(), tAdd: T(), px: V(), k: { value: 0.9 } });
    this.ray = gfx.material(/* glsl */ `uniform sampler2D tSrc; uniform vec2 c; uniform float reach, first;
      void main(){ vec2 d = (c - vUv) * reach; float j = hash21(gl_FragCoord.xy) ; vec3 s = vec3(0); float w = 0.;
        for (int i=0;i<10;i++){ float t = (float(i) + j) / 10.; vec2 u = vUv + d * t; vec4 a = texture(tSrc, u); float k = 1. - .75 * t; vec3 x = first > .5 ? min(a.rgb, vec3(7.)) * a.a * smoothstep(1.0, 2.4, max(a.r, max(a.g, a.b))) : a.rgb; s += x * k; w += k; }
        outColor = vec4(s / w, 1.); }`, { tSrc: T(), c: V(), reach: { value: 0.5 }, first: { value: 1 } });
    this.film = gfx.material(/* glsl */ `
      uniform sampler2D tSrc, tBloom, tRays; uniform float uBloom, uRays, uExposure, uVig, uTime, uHurt, uFocus, uFade, uFlash, uAspect; uniform vec3 uTint; uniform vec2 uC;
      vec3 tone(vec3 x){ // filmic shoulder that keeps warm lights warm
        float l = max(x.r, max(x.g, x.b)); vec3 a = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14);
        float m = (l * (2.51 * l + .03)) / (l * (2.43 * l + .59) + .14); vec3 b = x / max(l, 1e-4) * m; return clamp(mix(a, b, .45), 0., 1.); }
      void main(){
        vec2 q = vUv - .5; vec2 u = vUv;
        float ca = uHurt * .006 + uFocus * .0012; vec3 c;
        if (ca > .0002) { vec2 o = q * ca * 2.; c = vec3(texture(tSrc, u + o).r, texture(tSrc, u).g, texture(tSrc, u - o).b); } else c = texture(tSrc, u).rgb;
        vec3 bl = texture(tBloom, u).rgb, ry = texture(tRays, u).rgb;
        c += bl * uBloom + ry * uRays;
        float r = length(q * vec2(uAspect, 1.) / max(1., uAspect * .8)); float v = 1. - smoothstep(.32, 1.05, r) * .82 * uVig;
        c *= v * uExposure * uTint;
        float g = dot(c, vec3(.3,.59,.11));
        c = mix(c, vec3(g) * vec3(.86,.94,1.12), uFocus * .38 * smoothstep(.12, .7, r));
        c = mix(c, vec3(g) * vec3(1.6,.32,.22) + vec3(.09,0,0) * smoothstep(.2,.8,r), uHurt * .75);
        c += vec3(1.,.86,.62) * uFlash;
        c = tone(c); c = pow(c, vec3(1./2.2));
        float n = hash21(gl_FragCoord.xy + fract(uTime * 7.13) * 91.7) - .5; c += n * .022;
        outColor = vec4(c * (1. - uFade), 1.); }`,
      { tSrc: T(), tBloom: T(), tRays: T(), uBloom: { value: 1 }, uRays: { value: 1 }, uExposure: { value: 1 }, uVig: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 }, uFocus: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uAspect: { value: 1.78 }, uTint: { value: this.tint }, uC: V() });
  }

  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    [this.scene, ...this.mips, ...this.ups, ...this.rays].forEach((t) => t?.dispose());
    this.scene = target(w, h, { depth: true });
    this.mips = []; this.ups = [];
    for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && b > 6; i++, a >>= 1, b >>= 1) { this.mips.push(target(a, b)); this.ups.push(target(a, b)); }
    this.rays = [0, 1].map(() => target(w >> 2, h >> 2));
  }

  finish(out: THREE.WebGLRenderTarget | null = null) {
    const g = this.gfx, set = (m: THREE.ShaderMaterial, o: Record<string, unknown>) => { for (const [k, v] of Object.entries(o)) { const u = m.uniforms[k]; if (Array.isArray(v)) u.value.set(v[0], v[1]); else u.value = v; } };
    const texel = (t: THREE.WebGLRenderTarget): [number, number] => [1 / t.width, 1 / t.height];
    set(this.bright, { tSrc: this.scene.texture, px: texel(this.scene) }); g.pass(this.bright, this.mips[0]);
    for (let i = 1; i < this.mips.length; i++) { set(this.down, { tSrc: this.mips[i - 1].texture, px: texel(this.mips[i - 1]) }); g.pass(this.down, this.mips[i]); }
    let low = this.mips[this.mips.length - 1];
    for (let i = this.mips.length - 2; i >= 0; i--) { set(this.up, { tSrc: low.texture, tAdd: this.mips[i].texture, px: texel(low), k: 0.92 }); g.pass(this.up, this.ups[i]); low = this.ups[i]; }
    const c: [number, number] = [this.source.x, this.source.y];
    set(this.ray, { tSrc: this.scene.texture, c, reach: 0.09, first: 1 }); g.pass(this.ray, this.rays[0]);
    set(this.ray, { tSrc: this.rays[0].texture, c, reach: 0.62, first: 0 }); g.pass(this.ray, this.rays[1]);
    set(this.ray, { tSrc: this.rays[1].texture, c, reach: 0.1, first: 0 }); g.pass(this.ray, this.rays[0]);
    set(this.film, { tSrc: this.scene.texture, tBloom: low.texture, tRays: this.rays[0].texture, uBloom: this.bloom * 0.16, uRays: this.shafts, uExposure: this.exposure, uVig: this.vignette, uTime: this.time, uHurt: this.hurt, uFocus: this.focus, uFade: this.fade, uFlash: this.flash, uAspect: this.width / this.height });
    g.pass(this.film, out);
  }
}
