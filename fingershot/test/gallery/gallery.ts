/** Poses the lightbox for a photograph. window.gallery.shoot({...}) → data url */
import { Lightbox } from '../../src/render/lightbox';
import { buildScenery, PPU } from '../../src/render/papercut/scenes';

import { Atlas, Frame, Puppets } from '../../src/render/sprites';
import { cutPuppets } from '../../src/render/papercut/puppets';
import * as Cr from '../../src/render/creatures';
import { Crane } from '../../src/render/crane';
import { PuppetHand, SHAPES } from '../../src/render/hand';
import { Beams, Billboards, Fx, Motes } from '../../src/render/fx';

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
  /** everybody on stage */
  async parade(o: { stage?: number; w?: number; h?: number; t?: number; low?: boolean; close?: boolean }) {
    const W = o.w ?? 1280, H = o.h ?? 720; box ??= new Lightbox(canvas); box.resize(W, H, 1, 1);
    const S = buildScenery(box.baker, o.stage ?? 0, o.low === false ? PPU.high : PPU.low); let n = 0;
    box.sheets.next = () => { const d = S.designs[S.order[n++ % S.order.length] % S.designs.length]; return { art: d.art, x: 0, flip: n % 2 ? 1 : -1 }; };
    box.sheets.setPalette(S.palette, true); box.sheets.setMoonArt(S.moon); box.sheets.setSky(S.sky); box.sheets.deal();
    const A = new Atlas(2048); cutPuppets(A); A.build(box.baker);
    const P = new Puppets(A, box.sheets.shared, box.sheets), crane = new Crane(box.sheets.shared), hand = new PuppetHand(), bb = new Billboards(box.sheets.shared, 600), top = new Billboards(box.sheets.shared, 950, 300, false), beams = new Beams(), motes = new Motes(box.sheets.shared);
    box.scene.add(P.root, crane.root, bb.root, top.root, beams.mesh, motes.mesh);
    const t = o.t ?? 3.3; let u = 0; for (; u < t; u += 1 / 30) { box.update(1 / 30, u); crane.update(1 / 30, -2.6 + Math.sin(u) * 1.2, -1.6 + Math.sin(u * 1.4) * 0.5); }
    const p = (h: number, g = 0xffc05a, glow = 1.7) => Cr.paint(h, g, glow, 0.3), red = p(0xd8341c), k = o.close ? 0.6 : 1;
    P.begin();
    Cr.crow(P, -9 * k, 4 * k, -20 * k, 1.6, t, red); Cr.crow(P, -3.5, 5.6 * k, -28 * k, 1.6, t + 0.2, red, 0.2); Cr.moth(P, 4 * k, 5.6 * k, -20 * k, 1.5, t, p(0xe06a28)); Cr.lanternGhost(P, 9.5 * k, 4.6 * k, -20 * k, 1.5, t, p(0xc22a18, 0xff9a3c, 2.2));
    Cr.umbrella(P, -11 * k, -1 * k, -20 * k, 1.4, t, p(0xb8261c, 0xffcf7a, 1.2), 1, t); Cr.umbrella(P, -7 * k, -1 * k, -20 * k, 1.4, t, p(0xb8261c), 0, t); Cr.carp(P, 0.5, 1.2, -18 * k, 1.5, t, red, 1, 0.2); Cr.jelly(P, 5.4 * k, -0.4, -18 * k, 1.4, t, p(0xe24a5c, 0xffc0a0, 1.8), 0.3, 0.1);
    for (let i = 0; i < 3; i++) Cr.doll(P, 8.6 * k + i * 2.06 * 1.1, -2.4 * k, -20 * k, 1.1, Math.sin(t * 2 + i) * 0.08, p(0xd63a26)); Cr.rider(P, 1.2, -3.2 * k, -18 * k, 1.4, t, red, -1);
    for (let i = 0; i < 5; i++) Cr.flower(P, i, -5.4 + i * 1.5, -3.6, -2, 0.62, t * 0.3, p(0xf0b050, 0xffe0a0, 1.6));
    P.group(null); hand.set(SHAPES.gun); hand.update(1, 0.01); hand.draw(P, 5.3, -2.2, 25, 0.12, p(0xb4632a, 0xffd27a, 1.3), 0.6); const tip = hand.tip;
    P.flush(); crane.apply(); box.lights = [{ x: crane.pos.x, y: crane.pos.y, z: 0.6, r: 1.5, g: 0.78, b: 0.3, reach: 5 }, { x: tip[0], y: tip[1], z: 1, r: 1.6, g: 1.0, b: 0.5, reach: 4 }];
    bb.begin(); const cs = [[1, 0.42, 0.16], [0.95, 0.10, 0.16], [0.45, 0.85, 1], [1, 0.75, 0.3], [0.5, 1, 0.85], [1, 0.25, 0.12], [0.75, 0.6, 1]]; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { const c = cs[i]; bb.put(10 + i, -4.6 + i * 1.5, 2.9 - j * 0.8, -1 - j * 6, 0.36, 0.36, i === 2 || i === 3 ? 0.6 : 0, c[0], c[1], c[2], 1, i); }
    bb.put(Fx.Marker, -2.4, 0.2, 0, 0.5, 0.5, 0, 1, 0.4, 0.2, 1, 0.8); bb.put(Fx.Marker, -3.6, 0.4, 0, 0.5, 0.5, 0, 1, 0.4, 0.2, 1, 0.4); bb.put(Fx.Glow, crane.pos.x, crane.pos.y, 0.1, 0.8, 0.8, 0, 0.35, 0.17, 0.06); bb.put(Fx.Flame, crane.pos.x, crane.pos.y + 0.04, 0.12, 0.13, 0.17, 0, 1.2, 0.6, 0.2, 1, 3); bb.put(Fx.Flare, 3.4, 1.7, 0, 0.8, 0.8, 0, 1.4, 1, 0.6); bb.flush();
    top.begin(); top.put(Fx.Cross, 1.4, 1.3, 0, 0.5, 0.5, 0, 1.5, 1.2, 0.8, 1, 0.9 + 4 * 2); top.put(Fx.Glow, tip[0], tip[1], 0.2, 0.35, 0.35, 0, 1.8, 1.1, 0.5); top.flush();
    beams.begin(); beams.put([tip[0], tip[1], 0.3], [1.4 * 3.2, 1.3 * 3.2, -20], 0.10, 0.25, 2.2, 1.3, 0.6, 0.8); beams.flush();
    motes.home.copy(crane.pos); for (let i = 0; i < 3; i++) motes.burst(0, 40, 6, 3, -8, 5, 0.12, 1.6, t - 0.3 - i * 0.35, 2.2, 1.2, 0.4); motes.burst(2, 30, -5, 3, -8, 5, 0.16, 2, t - 0.35, 0.5, 0.05, 0.03); motes.burst(1, 24, 3.4, 1.7, 0, 6, 0.07, 0.6, t - 0.12, 3, 1.6, 0.5); motes.flush();
    void Frame; box.render(); if ((o as any).crop) { const [x, y, cw, ch, k] = (o as any).crop; const c = document.createElement('canvas'); c.width = cw * k; c.height = ch * k; c.getContext('2d')!.drawImage(canvas, x, y, cw, ch, 0, 0, cw * k, ch * k); return { url: c.toDataURL('image/png') }; } return { url: canvas.toDataURL('image/png'), pieces: P.pieces, used: A.used, magnify: A.magnify, calls: box.gfx.renderer.info.render.calls };
  },
  /** one sheet flat on the table */
  async table(o: { stage?: number; only: string }) { const { flat } = await import('./table'); return flat(canvas, o.stage ?? 0, o.only); },
  async atlas() { const { atlasSheet } = await import('./table'); return atlasSheet(canvas); },
};
w.ready = true;
