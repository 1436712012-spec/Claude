import { rgba } from '../core/math.js';

/** The three chassis. Stats feed Tank directly; `bars` are the 1..5 ratings shown in the hangar. */
export const TANKS = {
  warden: {
    name: '守夜者', en: 'WARDEN', role: '科技型', cost: 0,
    hp: 150, speed: 340, accel: 1700, jump: 690, dbl: false, cannon: 1, cloudR: 1, aux: 1.14, skill: 'lance',
    desc: '守了这座小镇很多年的老防空车。车载电子系统让所有辅助武器冷却快 12%。',
    bars: { 装甲: 3, 速度: 3, 主炮: 3, 跳跃: 3 },
  },
  anvil: {
    name: '铁砧', en: 'ANVIL', role: '重炮型', cost: 200,
    hp: 210, speed: 272, accel: 1250, jump: 560, dbl: false, cannon: 1.3, cloudR: 1.2, aux: 1, skill: 'dome',
    desc: '双联重炮、厚装甲。主炮伤害 +30%、烟云范围 +20%；代价是慢、跳得低。',
    bars: { 装甲: 5, 速度: 2, 主炮: 5, 跳跃: 2 },
  },
  swift: {
    name: '雨燕', en: 'SWIFT', role: '机动型', cost: 200,
    hp: 115, speed: 470, accel: 2500, jump: 760, dbl: true, cannon: 0.9, cloudR: 1, aux: 1, skill: 'spin',
    desc: '轻量高速底盘，空中可以二段跳。装甲很薄，靠走位活下去。',
    bars: { 装甲: 2, 速度: 5, 主炮: 2, 跳跃: 5 },
  },
};
export const TANK_ORDER = ['warden', 'anvil', 'swift'];

export const SKILLS = {
  lance: { name: '烛龙', glyph: '烛', cd: 18, col: '#ffd27a', desc: '探照灯化为灼热光矛 5 秒：烧穿光锥里的敌机、炸弹与子弹，被照中的敌机受伤 +25%' },
  dome: { name: '天穹裂', glyph: '裂', cd: 20, col: '#ff9a4a', desc: '向准星射出一枚巨型炮弹，在空中裂成 7 团连环空爆，冲击波清空附近的炸弹与子弹' },
  spin: { name: '回旋', glyph: '旋', cd: 15, col: '#7af0ff', desc: '腾空回旋，子弹时间里向四周射出 18 枚追踪微型导弹，回旋中无敌' },
};

/** paint schemes: hull dark / mid / light / trim, then the two neon accents */
export const SKINS = {
  dusk: { name: '暮霓', cost: 0, hull: [0x171b2e, 0x2a3358, 0x4a5890, 0x111424], a1: 0x19f0ff, a2: 0xff2fb4 },
  crimson: { name: '赤霞', cost: 120, hull: [0x2a1216, 0x5a2228, 0x9a4a48, 0x1a0b0e], a1: 0xffb347, a2: 0xff3a3a },
  aurora: { name: '极光', cost: 150, hull: [0x0f2420, 0x1d4a44, 0x3a8a7c, 0x0a1714], a1: 0x35ff9a, a2: 0xa46bff },
  sakura: { name: '夜樱', cost: 160, hull: [0x26142a, 0x4a2852, 0x8a5a94, 0x170b1a], a1: 0xff8ad8, a2: 0xfff0fa },
  gold: { name: '鎏金', cost: 220, hull: [0x2a2012, 0x5c4624, 0xb88c48, 0x18110a], a1: 0xffd27a, a2: 0xffffff },
  ghost: { name: '幽影', cost: 260, hull: [0x0b0c11, 0x191b24, 0x353a4a, 0x06070a], a1: 0xe8f4ff, a2: 0x6ad0ff },
};
export const SKIN_ORDER = ['dusk', 'crimson', 'aurora', 'sakura', 'gold', 'ghost'];

/** weapons that can be bought as a run's free opening weapon (Lv1 before the first pick) */
export const STARTS = { missiles: 80, tesla: 100, rail: 120, gravity: 120, prism: 100, firework: 90, drones: 90, pulse: 80, ion: 150, barrage: 90 };
export const START_ORDER = Object.keys(STARTS);

const cache = {};
export function palette(id) {
  const s = SKINS[id] || SKINS.dusk;
  if (!cache[id]) cache[id] = { hullDark: rgba(s.hull[0]), hullMid: rgba(s.hull[1]), hullLight: rgba(s.hull[2]), hullTrim: rgba(s.hull[3]), a1: rgba(s.a1), a2: rgba(s.a2) };
  return cache[id];
}
