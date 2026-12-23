/**
 * Canvas → signed distance field, by jump flooding on the GPU.
 *
 * Offsets are stored relative to each texel, so half floats are exact where it matters (at the
 * edge), and anti-aliased coverage is used to seed with sub-pixel accuracy. The result keeps paper
 * edges razor sharp at any magnification and gives shadows, rims, contour engraving and burning
 * for free.
 *   R distance to the edge in world units, + inside the paper
 *   G glass   B line   A shade
 */
import * as THREE from 'three';
import { Gfx, target } from '../gfx';
import type { Art } from './art';

export class SdfBaker {
  private seed: THREE.ShaderMaterial; private jump: THREE.ShaderMaterial; private done: THREE.ShaderMaterial;
  private pool = new Map<string, [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]>();
  constructor(private gfx: Gfx) {
    this.seed = gfx.material(/* glsl */ `
      uniform sampler2D tMask; uniform vec2 px;
      float A(vec2 o){ return texture(tMask, vUv + o * px).r; }
      void main(){
        float a = A(vec2(0)), l = A(vec2(-1,0)), r = A(vec2(1,0)), d = A(vec2(0,-1)), u = A(vec2(0,1));
        float lo = min(a, min(min(l,r),min(d,u))), hi = max(a, max(max(l,r),max(d,u)));
        vec2 o = vec2(9e3);
        if (hi - lo > .35 && lo < .5 && hi > .5) {
          vec2 g = vec2(r - l + .5*(A(vec2(1,1))+A(vec2(1,-1))-A(vec2(-1,1))-A(vec2(-1,-1))), u - d + .5*(A(vec2(1,1))+A(vec2(-1,1))-A(vec2(1,-1))-A(vec2(-1,-1))));
          float n = length(g); o = n > 1e-3 ? g / n * clamp(.5 - a, -.7, .7) : vec2(0);
        }
        outColor = vec4(o, 0., 1.);
      }`, { tMask: { value: null }, px: { value: new THREE.Vector2() } });
    this.jump = gfx.material(/* glsl */ `
      uniform sampler2D tSeed; uniform vec2 px; uniform float stepPx;
      void main(){
        vec2 best = texture(tSeed, vUv).rg; float bd = dot(best, best);
        for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
          if (x==0 && y==0) continue;
          vec2 o = vec2(x,y) * stepPx; vec2 uv = vUv + o * px;
          if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) continue;
          vec2 c = texture(tSeed, uv).rg + o; float d = dot(c, c);
          if (d < bd) { bd = d; best = c; }
        }
        outColor = vec4(best, 0., 1.);
      }`, { tSeed: { value: null }, px: { value: new THREE.Vector2() }, stepPx: { value: 1 } });
    this.done = gfx.material(/* glsl */ `
      uniform sampler2D tSeed, tMask, tInk; uniform float unit, limit;
      void main(){
        float a = texture(tMask, vUv).r; float d = length(texture(tSeed, vUv).rg) * unit;
        outColor = vec4(clamp(a > .5 ? d : -d, -limit, limit), texture(tInk, vUv).rgb);
      }`, { tSeed: { value: null }, tMask: { value: null }, tInk: { value: null }, unit: { value: 1 }, limit: { value: 8 } });
  }

  bake(art: Art, wrap: THREE.Wrapping = THREE.MirroredRepeatWrapping): THREE.WebGLRenderTarget {
    const w = art.mask.canvas.width, h = art.mask.canvas.height, r = this.gfx.renderer;
    const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
    const mask = tex(art.mask.canvas), ink = tex(art.ink.canvas);
    const key = `${w}x${h}`;
    if (!this.pool.has(key)) this.pool.set(key, [0, 1].map(() => target(w, h, { format: THREE.RGBAFormat, nearest: true })) as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]);
    let [a, b] = this.pool.get(key)!;
    const px = new THREE.Vector2(1 / w, 1 / h);
    this.seed.uniforms.tMask.value = mask; this.seed.uniforms.px.value.copy(px);
    this.gfx.pass(this.seed, a);
    this.jump.uniforms.px.value.copy(px);
    // distances beyond a few world units are never used, so the first jumps can be short
    let step = 1; while (step * 2 <= Math.min(Math.max(w, h) / 2, 256)) step *= 2;
    for (; step >= 1; step = Math.floor(step / 2)) { this.jump.uniforms.tSeed.value = a.texture; this.jump.uniforms.stepPx.value = step; this.gfx.pass(this.jump, b); [a, b] = [b, a]; if (step === 1) break; }
    const out = target(w, h, { mips: true, wrap });
    out.texture.anisotropy = 4;
    const u = this.done.uniforms; u.tSeed.value = a.texture; u.tMask.value = mask; u.tInk.value = ink; u.unit.value = 1 / art.ppu; u.limit.value = 8;
    this.gfx.pass(this.done, out);
    r.setRenderTarget(null);
    mask.dispose(); ink.dispose();
    art.mask.canvas.width = art.ink.canvas.width = 0; // free the canvases immediately
    return out;
  }
  dispose() { for (const p of this.pool.values()) p.forEach((t) => t.dispose()); this.pool.clear(); }
}
