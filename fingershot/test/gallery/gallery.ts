/** Poses the lightbox for a photograph. window.gallery.shoot({...}) → data url */
import { Lightbox } from '../../src/render/lightbox';
import { buildScenery, PPU } from '../../src/render/papercut/scenes';

const w = window as any;
const canvas = document.querySelector('canvas')!;
let box: Lightbox | null = null;
w.gallery = {
  async scene(o: { stage?: number; only?: string; w?: number; h?: number; t?: number; holes?: number; low?: boolean; eye?: [number, number]; lamp?: [number, number] }) {
    const W = o.w ?? 1280, H = o.h ?? 720, t0 = performance.now();
    box ??= new Lightbox(canvas); box.resize(W, H, 1, 1);
    const S = buildScenery(box.baker, o.stage ?? 0, o.low ? PPU.low : PPU.high, o.only);
    const t1 = performance.now();
    let n = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    box.sheets.next = () => { const d = S.designs[S.order[n++ % S.order.length] % S.designs.length]; return { art: d.art, x: (rnd() - 0.5) * 2 * d.jitter, flip: rnd() < 0.5 ? -1 : 1 }; };
    box.sheets.setPalette(S.palette, true); box.sheets.setMoonArt(S.moon); box.sheets.setSky(S.sky); box.sheets.deal();
    if (o.eye) box.eye = { x: o.eye[0], y: o.eye[1] };
    const L = o.lamp ?? [-3, -1.5]; box.lights = [{ x: L[0], y: L[1], z: 0.6, r: 1.5, g: 0.78, b: 0.3, reach: 5 }];
    let t = 0; const T = o.t ?? 0.2;
    for (; t < T; t += 1 / 30) { box.update(1 / 30, t); if (o.holes && rnd() < o.holes / 30) box.sheets.shoot((rnd() - 0.5) * 15, rnd() * 7 - 3, 1); if (rnd() < 0.1) box.sheets['flush'](); }
    box.render(); const u = canvas.toDataURL('image/png');
    return { url: u, bake: t1 - t0, render: performance.now() - t1, calls: box.gfx.renderer.info.render.calls };
  },
  /** one sheet flat on the table */
  async table(o: { stage?: number; only: string }) { const { flat } = await import('./table'); return flat(canvas, o.stage ?? 0, o.only); },
};
w.ready = true;
