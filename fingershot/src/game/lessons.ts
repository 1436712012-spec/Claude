/** The evening school: what has to be hit, carried and pushed before the first watch begins. */
import * as Cr from '../render/creatures';
import type { Puppets } from '../render/sprites';
import { ease, Foe } from './foes';
import { Fx } from '../render/fx';
import { INKS } from './bullets';
import type { Co, Target, World } from './world';

/** a patient lantern; `armour` = beads of light a shot needs to break it */
export class Beacon extends Foe {
  leaving = false;
  constructor(w: World, x: number, y: number, private armour = 0, size = 1.9, solid = true) { super(w, 0); this.paint = Cr.paint(armour ? 0x2f6fd0 : 0xe8842a, 0xffe2a0, 2.0, this.seed); this.hp = 1; this.s = size; this.value = 0; this.score = 0; this.solid = solid; this.shield = armour > 0; this.place(x, y + 7, -30); this.co.start(this.life(y)); }
  private *life(y: number): Co { yield* this.glide({ sy: y, z: -17 }, 0.75, ease.out); }
  override move(dt: number) { this.sx += Math.sin(this.t * 1.7 + this.seed) * dt * 0.08; }
  override guard(_t: Target, beads: number) { return beads >= this.armour ? 1 : 0; }
  override damage() { return true; }
  take() { this.w.kill(this); this.w.boom(this.pos, 1.4, 0, this); }
  draw(P: Puppets, t: number) { Cr.lanternGhost(P, this.x, this.y, this.z, this.s, t, this.paint, 0); }
}

/** harmless weather for practising: soft flowers that keep coming */
export function* drizzle(w: World): Co { for (let n = 0; ; n++) { const c = w.crane, f: [number, number, number] = [w.range(-9, 9), 9, -62]; w.bullets.flower(f, c.x, c.y, 2.7, 6, { ink: n % 2 ? INKS.gold : INKS.ember, kind: Fx.Blossom, per: 6, inner: 0.35, swirl: n % 2 ? 1 : -1, fly: 2.7 }, n * 0.4); w.shotFrom(f, true); yield 1.7; } }
export function* curtainOfRice(w: World): Co { for (let n = 0; ; n++) { const c = w.crane; w.bullets.wall([0, 14, -62], 0, 5, 99, 0, 0.9, { ink: INKS.jade, kind: Fx.Rice, r: 0.26, fly: 2.8 }); void c; w.shotFrom([0, 9, -60], true); yield 2.4; } }

export interface Lesson { id: 'lamp' | 'shoot' | 'charge' | 'fist' | 'sword' | 'push'; head: string; hands: string; mouse: string; }
export const LESSONS: Lesson[] = [
  { id: 'lamp', head: '掌灯', hands: '左手张开，带着纸鹤飞进光圈', mouse: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 带着纸鹤飞进光圈' },
  { id: 'shoot', head: '弹指', hands: '指着灯笼，拇指一扣；扣住不放就连射', mouse: '点左键射灯笼，按住就连射' },
  { id: 'charge', head: '攒光', hands: '拇指翘着等一等，指尖会攒起光珠；攒到三颗再扣，能打穿蓝灯笼', mouse: '松开左键等一等，准星会攒起光珠；攒到三颗再点，能打穿蓝灯笼' },
  { id: 'fist', head: '收光，放光', hands: '弹幕来了：左手握拳，时间会慢下来；再张开，光就放出去', mouse: '弹幕来了：按住 <kbd>空格</kbd>，时间会慢下来；松开，光就放出去' },
  { id: 'sword', head: '剪水', hands: '食指和中指并拢是剑，横着扫过去，斩断弹幕', mouse: '按住右键是剑，横着扫过去，斩断弹幕' },
  { id: 'push', head: '推窗', hands: '纸鹤的光环满了。两只手掌一起推，把窗推开', mouse: '纸鹤的光环满了。按 <kbd>E</kbd>，把窗推开' },
];
