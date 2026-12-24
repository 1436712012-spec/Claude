/** The programme of the night: who comes when. Every watch builds up, breathes, and ends with its guardian. */
import { Carousel, Carp, Crow, Dolls, Foe, Jelly, LanternGhost, Moth, Umbrella, path, type Path } from './foes';
import { Dog, Kite, Kun, Nian, type Boss } from './bosses';
import { Homeward, SHADES } from './shades';
import { INKS } from './bullets';
import { Fx } from '../render/fx';
import type { Co, World } from './world';

export interface StageCard { watch: string; name: string; line: string; en: string; }
export const STAGES: StageCard[] = [
  { watch: '一更', name: '松山', line: '松风吹灯，灯不肯灭', en: 'First Watch · Pine Mountain' },
  { watch: '二更', name: '深水', line: '鱼龙潜跃，水上有光', en: 'Second Watch · Deep Water' },
  { watch: '三更', name: '灯市', line: '一夜鱼龙舞，灯火正阑珊', en: 'Third Watch · Lantern Street' },
  { watch: '四更', name: '天阙', line: '月在宫墙上，犬在月边', en: 'Fourth Watch · Heaven Gate' },
  { watch: '五更', name: '破晓', line: '夜只是一张纸', en: 'Fifth Watch · Daybreak' },
];

function* clear(w: World, most = 9, left = 0): Co { let t = 0; while (w.alive > left && t < most) { t += 0.1; yield 0.1; } }
function* flock(w: World, n: number, route: (i: number) => Path, T: number, gap: number, o: ConstructorParameters<typeof Crow>[3] = {}, tone = 0): Co { for (let i = 0; i < n; i++) { w.spawn(new Crow(w, route(i), T, o, tone)); yield gap; } }
const sweep = (d: number, y0: number, y1: number, near = -13): Path => path([-d * 3, y0 + 4, -105], [-d * 7.2, y0 + 1.0, -52], [-d * 3.4, y0, -29], [d * 2.6, y1, -21], [d * 7.8, y1 + 1.4, near], [d * 13, y1 + 3.5, near + 5]);
const loop = (d: number, y: number): Path => path([d * 9, y + 5, -95], [d * 5.6, y + 1.2, -42], [d * 1.4, y - 1.0, -28], [-d * 3.4, y - 0.4, -24], [-d * 4.4, y + 1.9, -22], [-d * 0.6, y + 2.5, -22], [d * 4, y + 0.8, -17], [d * 12, y - 0.6, -10]);
const dive = (x: number): Path => path([x * 0.4, 7, -110], [x * 0.7, 3.6, -55], [x, 1.4, -30], [x * 0.8, 0.2, -21], [x * 1.4, 1.8, -14], [x * 2.6, 6.5, -8]);
/** what the night itself weaves behind its creatures: figures that come from the horizon and have to be threaded */
function* loom(w: World): Co {
  const from = (): [number, number, number] => [w.range(-14, 14), w.range(6, 14), -78], c = w.crane, near = (q: number): [number, number] => [c.x * 0.8 + w.range(-q, q), c.y * 0.8 + w.range(-q, q) * 0.6]; yield 7;
  for (let n = 0; ; n++) {
    const f = from(), [x, y] = near(0.7), s = n % 2 ? 1 : -1;
    if (w.stage === 0) { if (n % 3 === 2) w.bullets.windmill(f, x, y, 4, 7, 0.8, 4.2, s * 1.1, { ink: INKS.gold, kind: Fx.Rice, r: 0.25, swirl: s * 1.4, fly: 3.3 }, n); else w.bullets.flower(f, x, y, 3.0, 5, { ink: INKS.ember, per: 5, inner: 0.5, swirl: s * 1.6, fly: 3.4 }, n * 0.5); }
    else if (w.stage === 1) { if (n % 3 === 1) w.bullets.wall([0, -30, -78], -3.6, 4, Math.max(-5, Math.min(5, c.x + s * w.range(1.6, 3))), 3.1, 0.85, { ink: INKS.jade, kind: Fx.Rice, r: 0.25, fly: 3.5 }); else { w.bullets.ring(f, x, y, 2.9, 20, { ink: INKS.sky, kind: Fx.Bubble, r: 0.34, swirl: s, fly: 3.2 }); w.bullets.ring(f, x, y, 1.3, 9, { ink: INKS.sky, kind: Fx.Bubble, r: 0.28, swirl: -s, fly: 3.5 }); } }
    else if (w.stage === 2) { if (n % 2) w.bullets.flower(f, x, y, 3.4, 8, { ink: INKS.jade, per: 4, inner: 0.45, swirl: s, fly: 3.2 }, n); else w.bullets.lattice([0, 16, -78], x + w.range(-0.7, 0.7), y + w.range(-0.5, 0.5), 10.2, 6.6, 4, 3, 0.62, { ink: INKS.gold, kind: Fx.Blossom, r: 0.22, fly: 3.7 }); }
    else { if (n % 3 === 0) w.bullets.windmill(f, x, y, 7, 7, 0.9, 5.0, s * 0.9, { ink: INKS.moon, kind: Fx.Crescent, r: 0.27, swirl: s * 1.2, fly: 3.2 }, n); else if (n % 3 === 1) w.bullets.lattice([0, 18, -78], x, y, 9.6, 6.4, 4, 3, 0.58, { ink: INKS.gold, kind: Fx.Blossom, r: 0.22, fly: 3.4 }); else { w.bullets.flower(f, x, y, 3.6, 6, { ink: INKS.rose, per: 6, inner: 0.38, swirl: s * 1.4, fly: 3.1 }, n); w.bullets.add(f, x, y, 0, 0, { ink: INKS.violet, kind: Fx.Ink, soft: false, r: 0.42, fly: 3.1 }); } }
    w.shotFrom(f, true); yield Math.max(2.9, [5.6, 4.6, 4.2, 3.6][w.stage] - n * 0.12);
  }
}
/** wait for the guardian to fall */
function* fight(w: World, b: Boss): Co { w.loom.stop(); w.spawn(b); while (!b.dying) yield 0.1; yield 2.6; }

function* pines(w: World): Co {
  w.loom.start(loom(w)); yield 1.2; yield* flock(w, 3, (i) => sweep(1, 1.6 + i * 0.4, 1.9), 7.5, 0.55); yield 3.6;
  yield* flock(w, 5, (i) => sweep(-1, 0.8 + i * 0.35, 2.2), 7, 0.45, { fire: [0.46] }); yield 3.2;
  for (const [x, y] of [[-3.2, 1.6], [-0.4, 2.2], [2.5, 1.5]] as const) { w.spawn(new LanternGhost(w, [x, y, -24])); yield 0.35; } yield 2.6; yield* flock(w, 3, () => loop(1, 1.0), 8, 0.5, { fire: [0.5] }); yield* clear(w, 5); yield 0.6;
  for (let i = 0; i < 5; i++) { w.spawn(new Moth(w, [-5 + i * 2.5, 2.4 - Math.abs(i - 2) * 0.5], 0.5 + i * 0.55)); yield 0.12; } yield* clear(w, 7); yield 0.7;
  yield* flock(w, 4, (i) => sweep(1, 2.4 - i * 0.3, 0.6), 6.4, 0.4, { fire: [0.42] }); yield* flock(w, 4, (i) => sweep(-1, 0.4 + i * 0.4, 2.4), 6.4, 0.4, { fire: [0.42] }); yield 3.4;
  w.spawn(new Crow(w, path([0, 9, -110], [0, 2.4, -45], [-1.6, 1.9, -28], [1.8, 2.1, -27], [-1.2, 1.7, -27], [0, 2.3, -28], [0, 9, -40]), 12, { big: true, fire: [0.30, 0.42, 0.54, 0.66, 0.78] }, 1)); yield 3; yield* flock(w, 4, (i) => dive(i % 2 ? 3.4 : -3.4), 5.6, 1.1, { fire: [0.5] }); yield* clear(w, 7); yield 0.8;
  for (let i = 0; i < 5; i++) { w.spawn(new LanternGhost(w, [-5 + i * 2.5, 1.2 + Math.sin(i * 1.3) * 0.8, -25], 6)); yield 0.2; } yield 2.4; for (let i = 0; i < 3; i++) w.spawn(new Moth(w, [-4 + i * 4, 3], 0.4 + i * 0.8)); yield* clear(w, 8); yield 0.8;
  yield* flock(w, 8, (i) => (i % 2 ? loop(1, 1.2) : loop(-1, 0.8)), 7.4, 0.36, { fire: [0.4, 0.62] }); yield 2.6; for (const d of [-1, 1]) w.spawn(new Crow(w, path([d * 7, 8, -100], [d * 4.6, 2.4, -42], [d * 3.6, 1.6, -28], [d * 4.2, 2.1, -27], [d * 3.4, 1.4, -27], [d * 9, 7, -40]), 9.5, { big: true, fire: [0.38, 0.52, 0.66], shape: { swirl: d * 1.6 } }, 1)); yield* clear(w, 10); yield 1.4;
  yield* fight(w, new Kite(w));
}
function* water(w: World): Co {
  w.loom.start(loom(w)); yield 1.0; w.spawn(new Carp(w, 1, 1.4, -23, 8)); yield 1.5; w.spawn(new Carp(w, -1, 0.4, -20, 8, 1)); yield 4.4;
  w.spawn(new Jelly(w, [0, 1.3, -23], 4)); yield 4; for (let i = 0; i < 3; i++) { w.spawn(new Carp(w, i % 2 ? -1 : 1, -0.6 + i * 1.1, -19 - i * 2, 7, i % 2)); yield 0.9; } yield* clear(w, 7); yield 0.6;
  for (let i = 0; i < 5; i++) { w.spawn(new Carp(w, i % 2 ? -1 : 1, -3.6, -18, 4.6, i % 2, 6.2)); yield 0.75; } yield* clear(w, 6); yield 0.6;
  w.spawn(new Jelly(w, [-3.8, 1.5, -24], 5)); yield 0.9; w.spawn(new Jelly(w, [3.8, 0.9, -24], 5)); yield 5; for (let i = 0; i < 4; i++) w.spawn(new Moth(w, [-4.5 + i * 3, 3.2], 0.4 + i * 0.6, 2)); yield* clear(w, 8); yield 0.8;
  for (let i = 0; i < 4; i++) { w.spawn(new LanternGhost(w, [-4.2 + i * 2.8, 1.0 + (i % 2) * 1.1, -25], 6.5, 1)); yield 0.25; } yield 1.6; for (let i = 0; i < 3; i++) { w.spawn(new Carp(w, 1, 2.6 - i * 1.5, -20, 6.4)); yield 0.6; } yield* clear(w, 7); yield 0.6;
  w.spawn(new Jelly(w, [0, 1.9, -26], 6)); w.spawn(new Jelly(w, [-5, 0.4, -22], 5)); w.spawn(new Jelly(w, [5, 0.4, -22], 5)); yield 5; for (let i = 0; i < 6; i++) { w.spawn(new Carp(w, i % 2 ? -1 : 1, 2.8 - i * 0.7, -21, 6.6, i % 2)); yield 0.55; } yield* clear(w, 10); yield 1.6;
  yield* fight(w, new Kun(w));
}
function* street(w: World): Co {
  w.loom.start(loom(w)); yield 1.0; for (let i = 0; i < 4; i++) { w.spawn(new LanternGhost(w, [-4.5 + i * 3, 1.8 - (i % 2) * 0.9, -24], 6, 2)); yield 0.3; } yield* clear(w, 7); yield 0.5;
  w.spawn(new Dolls(w, 5, -0.6, 7.5)); yield 3.4; w.spawn(new Dolls(w, 5, 0.8, 7.5, 1, 1.2)); yield* clear(w, 8); yield 0.5;
  w.spawn(new Umbrella(w, [0, 1.3, -23], 0, 2)); yield* clear(w, 11); yield 0.4;
  w.spawn(new Carousel(w, 5, [0, 1.2, -25])); yield* clear(w, 15); yield 0.7;
  w.spawn(new Umbrella(w, [-3.8, 1.6, -24], 1, 2)); yield 1.2; w.spawn(new Umbrella(w, [3.8, 1.0, -24], 0, 2)); yield 4; for (let i = 0; i < 4; i++) w.spawn(new Moth(w, [-3 + i * 2, 3.4], 0.4 + i * 0.7, 2)); yield* clear(w, 10); yield 0.5;
  for (let i = 0; i < 3; i++) { w.spawn(new Dolls(w, 7, [0.6, -1.4, 0.2][i], 7, i % 2, [0, 1.6, -1.6][i])); yield 2.3; } yield 1; for (let i = 0; i < 3; i++) w.spawn(new LanternGhost(w, [-4 + i * 4, 2.2, -25], 5, 2)); yield* clear(w, 9); yield 0.6;
  w.spawn(new Carousel(w, 6, [0, 1.4, -26], 1, -1)); yield 3; yield* flock(w, 5, (i) => sweep(i % 2 ? 1 : -1, 2.4, 0.6), 6.4, 0.7, { fire: [0.45] }, 2); yield* clear(w, 13); yield 1.4;
  yield* fight(w, new Nian(w));
}
function* heaven(w: World): Co {
  w.loom.start(loom(w)); yield 1.0; yield* flock(w, 9, (i) => (i % 3 === 0 ? sweep(1, 2.4, 0.4) : i % 3 === 1 ? sweep(-1, 0.6, 2.4) : loop(1, 1)), 6.2, 0.3, { fire: [0.42, 0.6] }); yield 3;
  w.spawn(new Carousel(w, 7, [0, 1.4, -26], 0)); yield* clear(w, 12); yield 0.4;
  for (const d of [-1, 1]) w.spawn(new Umbrella(w, [d * 4, 1.5, -24], 1, 2)); w.spawn(new Jelly(w, [0, 2.0, -26], 4)); yield* clear(w, 12); yield 0.4;
  w.spawn(new Crow(w, path([0, 9, -110], [0, 2.2, -40], [-3, 1.6, -28], [3, 2.0, -27], [-2, 1.4, -27], [0, 9, -40]), 11, { big: true, fire: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8], shape: { ink: INKS.moon, kind: Fx.Crescent, spin: 1.5 } }, 2)); w.spawn(new Dolls(w, 7, -0.4, 7, 0)); yield 3; w.spawn(new Dolls(w, 7, 1.0, 7, 1, -1.4)); yield* clear(w, 10); yield 0.4;
  for (let i = 0; i < 6; i++) { w.spawn(new LanternGhost(w, [-5.4 + i * 2.15, 1.6 + Math.sin(i * 2) * 0.9, -25], 5.5, 1)); yield 0.16; } for (let i = 0; i < 5; i++) w.spawn(new Moth(w, [-4 + i * 2, 3.4], 0.8 + i * 0.5)); yield* clear(w, 9); yield 0.4;
  w.spawn(new Carousel(w, 6, [-2.6, 1.6, -28], 1, 1, 12)); w.spawn(new Carousel(w, 6, [2.6, 0.6, -27], 0, -1, 12)); yield* clear(w, 14); yield 1.4;
  yield* fight(w, new Dog(w));
}
/** the last watch has no guardian. The night plays its four old ones as shadows, and every hole in them lets the morning in */
function* dawn(w: World): Co {
  yield 1.8; w.sky = { need: SHADES.length, got: 0, open: false }; w.tell({ type: 'warn', text: 'night' });
  for (let n = 0; n < SHADES.length; n++) {
    const s = w.spawn(new SHADES[n](w)); w.shade = s; if (n) w.tell({ type: 'warn', text: 'shade' + n }); let t = 0;
    w.loom.start((function* (): Co { yield 3.6; for (let i = 0; ; i++) { yield* flock(w, 3, (j) => (i % 2 ? loop(j % 2 ? 1 : -1, -0.4) : sweep(j % 2 ? 1 : -1, 0.2, -1.2)), 6.4, 0.42, {}, (n + i) % 3); yield 7; } })());
    while (!s.done) { t += 0.1; if (t > 18) s.tire(0.9); w.sky.got = n + s.got / s.need; yield 0.1; }
    w.loom.stop(); w.sky.got = n + 1; w.shade = null; if (w.lives < w.maxLives) { w.lives++; w.tell({ type: 'life' }); } yield 1.9;
  }
  w.bullets.clear(); for (const f of w.foes) if (!f.dying) w.kill(f); w.energy = 1; w.sky.open = true; w.noFire = true; w.tell({ type: 'warn', text: 'push' }); const was = w.stats.windows; let t = 0; while (w.stats.windows === was && t < 14) { t += 0.05; w.energy = 1; yield 0.05; } if (w.stats.windows === was) w.window(); w.sky = null;
  // it was only a play: the guardians go home as well
  yield 2.4; w.tell({ type: 'warn', text: 'home' }); for (let n = 0; n < SHADES.length; n++) { w.spawn(new Homeward(w, n)); w.tell({ type: 'home', n }); yield 1.15; } yield Homeward.TIME - 0.6; w.noFire = false;
}
export const PROGRAMME: ((w: World) => Co)[] = [pines, water, street, heaven, dawn];
/** straight to the guardian, for tests and for a retry after the lamp went out */
export const GUARDIAN: ((w: World) => Co)[] = [(w) => fight(w, new Kite(w)), (w) => fight(w, new Kun(w)), (w) => fight(w, new Nian(w)), (w) => fight(w, new Dog(w)), dawn];
export type { Foe };
