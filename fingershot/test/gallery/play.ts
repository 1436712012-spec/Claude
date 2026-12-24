/** A bot plays, we take pictures. window.play({stage, boss, at:[seconds…], w, h}) → data urls */
import { World, DIFFICULTIES } from '../../src/game/world';
import { View, type HandLook } from '../../src/game/view';
import { GUARDIAN, PROGRAMME } from '../../src/game/stages';
import { Bot, SKILLS } from '../play/bot';
(window as any).play = async (o: { stage?: number; boss?: boolean; at?: number[]; w?: number; h?: number; skill?: string; seed?: number; crop?: number[]; /** draw nothing before that many seconds ahead of each photograph */ lead?: number }) => {
  const canvas = document.querySelector('canvas')!, W = o.w ?? 1280, H = o.h ?? 720, stage = o.stage ?? 0, v = new View(canvas); v.box.resize(W, H, 1, 1); for (const _ of v.prepare(stage)) void _;
  const w = new World(); w.reset(DIFFICULTIES[1]); w.reseed(o.seed ?? 3); w.stage = stage; w.lives = 5; v.listen(w); w.run((o.boss ? GUARDIAN : PROGRAMME)[stage](w)); const b = new Bot(SKILLS[o.skill ?? 'average']); const out: string[] = [], info: string[] = []; let t = 0; const dt = 1 / 45;
  for (const at of o.at ?? [6]) {
    let c = b.c; const look: HandLook = { points: null, pose: 'gun', seen: 1 };
    while (t < at) { c = b.update(dt, w); if (w.lives < 2) w.lives = 5; w.step(dt, c); if (t > at - (o.lead ?? 1e9)) v.step(dt, w, c, look); t += dt; if (Math.round(t / dt) % 20 === 0) (v.box.sheets as any).flush(); }
    const t0 = performance.now(); v.render(w, c, look); let u = canvas.toDataURL('image/png'); if (o.crop) { const [x, y, cw, ch, k] = o.crop; const q = document.createElement('canvas'); q.width = cw * k; q.height = ch * k; q.getContext('2d')!.drawImage(canvas, x, y, cw, ch, 0, 0, cw * k, ch * k); u = q.toDataURL('image/png'); } out.push(u); info.push(`t=${t.toFixed(1)} foes=${w.foes.length} bullets=${w.bullets.list.length} energy=${w.energy.toFixed(2)} boss=${w.boss ? (w.boss.hp / w.boss.max).toFixed(2) : '-'} draw=${(performance.now() - t0).toFixed(0)}ms calls=${v.box.gfx.renderer.info.render.calls}`);
  }
  return { out, info };
};
(window as any).ready = true;
