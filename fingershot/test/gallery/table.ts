import * as THREE from 'three';
import { Gfx } from '../../src/render/gfx';
import { SdfBaker } from '../../src/render/papercut/sdf';
import { buildScenery, PPU } from '../../src/render/papercut/scenes';
let gfx: Gfx | null = null;
/** white on dark, to judge the cutting itself */
export function flat(canvas: HTMLCanvasElement, stage: number, only: string) {
  gfx ??= new Gfx(canvas); gfx.renderer.setPixelRatio(1); gfx.renderer.setSize(1536, 768, false);
  const S = buildScenery(new SdfBaker(gfx), stage, PPU.high, only);
  const m = gfx.material(`uniform sampler2D t; void main(){ vec4 a = texture(t, vUv); float px = max(fwidth(a.r), 1e-3); float c = clamp(a.r/px+.5,0.,1.); vec3 paper = mix(vec3(.55,.1,.08), vec3(.95,.35,.22), a.a); paper = mix(paper, vec3(1.,.85,.5), a.b); paper = mix(paper, vec3(1.,.9,.4), a.g); outColor = vec4(mix(vec3(.96,.93,.86), paper, c), 1.); }`, { t: { value: S.designs[0].art } });
  gfx.pass(m, null); void THREE; return { url: canvas.toDataURL('image/png') };
}
/** the whole puppet atlas on a light table */
export async function atlasSheet(canvas: HTMLCanvasElement) {
  const { Atlas } = await import('../../src/render/sprites'); const { cutPuppets } = await import('../../src/render/papercut/puppets');
  gfx ??= new Gfx(canvas); gfx.renderer.setPixelRatio(1); gfx.renderer.setSize(2048, 2048, false);
  const A = new Atlas(2048); cutPuppets(A); A.build(new SdfBaker(gfx));
  const m = gfx.material(`uniform sampler2D t; void main(){ vec4 a = texture(t, vUv); float px = max(fwidth(a.r), 1e-3); float c = clamp(a.r/px+.5,0.,1.); vec3 paper = mix(vec3(.45,.05,.04), vec3(.92,.30,.18), a.a); paper = mix(paper, vec3(1.,.85,.5), a.b); paper = mix(paper, vec3(1.,.93,.55), a.g); outColor = vec4(mix(vec3(.96,.93,.86), paper, c), 1.); }`, { t: { value: A.texture } });
  gfx.pass(m, null); return { url: canvas.toDataURL('image/png'), used: A.used, parts: A.parts.size };
}
