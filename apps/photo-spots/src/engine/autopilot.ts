// 虚拟游客：照着引导指令操作手机和指挥同伴。
// 用途有二：模拟器里的「自动演示」，以及闭环测试——如果一个只会照做、手还会抖的人能被指令带到「可以拍」，
// 说明指令的方向、数量、优先级是自洽的，不会出现「左右来回」「永远差一点」这类死循环。
import { clamp } from './angles.ts';
import { LENS_LONG_FOV, focalY } from './camera.ts';
import type { Action } from './guidance.ts';
import { PHONE_HEIGHT_M } from './guidance.ts';
import type { ShotTarget } from './guidance.ts';
import type { VirtualWorld } from './shot.ts';
import { aspectOf } from './shot.ts';

export interface AutopilotOptions {
  /** 执行准确度：1 = 说多少做多少；0.8 = 每次只做到八成（真实用户常见） */
  gain?: number;
  /** 手抖幅度（度） */
  tremor?: number;
  /** 随机数，测试中传入固定种子保证可复现 */
  random?: () => number;
}

const RATE = {
  turn: 35, // 度/秒
  tilt: 25,
  roll: 30,
  height: 0.6, // 米/秒
  walk: 0.7,
  pose: 0.9, // 姿势过渡 /秒
};

/** 按动作推进一个时间步，返回新的世界状态（不修改入参） */
export function stepWorld(world: VirtualWorld, action: Action, target: ShotTarget, dt: number, opts: AutopilotOptions = {}): VirtualWorld {
  const gain = opts.gain ?? 0.85;
  const rnd = opts.random ?? Math.random;
  const tremor = opts.tremor ?? 0.15;
  const jitter = () => (rnd() - 0.5) * 2 * tremor;
  const cam = { ...world.camera };
  let subject = world.subject ? { ...world.subject } : null;
  // 朝某个量移动，单步不超过速率限制
  const approach = (amount: number, rate: number) => Math.sign(amount) * Math.min(Math.abs(amount * gain), rate * dt);

  switch (action.kind) {
    case 'orientation':
      cam.aspect = aspectOf(target.orientation);
      break;
    case 'turn':
      // amount 为 0 表示「慢慢扫一圈找轮廓」
      cam.heading += action.amount === 0 ? RATE.turn * 0.4 * dt : approach(action.amount, RATE.turn);
      break;
    case 'tilt':
      cam.pitch = clamp(cam.pitch + approach(action.amount, RATE.tilt), -80, 80);
      break;
    case 'roll':
      cam.roll += approach(action.amount, RATE.roll);
      break;
    case 'height':
      cam.height = clamp(cam.height + approach(action.amount, RATE.height), 0.3, 2.1);
      break;
    case 'find-subject':
      if (!subject) {
        // 同伴从画面一侧走进来，站在大致的位置（不精确，后续由「挪一步」「走近」修正）
        subject = { distance: 4.5, offset: -1.2, from: 'stand', to: 'stand', blend: 1 };
      } else if (target.subject) {
        // 人在场但没被识别（走出了画面）：朝屏幕上虚线人形对应的大致位置走过去
        const f = focalY(cam);
        const goalD = (f * 1.65) / Math.max(0.05, target.subject.bottom - target.subject.top);
        const goalO = ((target.subject.cx - 0.5) * cam.aspect * goalD) / f;
        subject.distance += approach(goalD - subject.distance, RATE.walk);
        subject.offset += approach(goalO - subject.offset, RATE.walk);
      }
      break;
    case 'move-subject':
      if (subject) subject.offset += approach(action.amount, RATE.walk);
      break;
    case 'subject-distance':
      if (subject) subject.distance = Math.max(1, subject.distance + approach(action.amount, RATE.walk));
      break;
    case 'pose':
      if (subject && action.pose) {
        if (subject.to !== action.pose) subject = { ...subject, from: subject.to, to: action.pose, blend: 0 };
        subject.blend = Math.min(1, subject.blend + RATE.pose * dt);
      }
      break;
    case 'walk':
    case 'hold':
      break;
  }
  // 手抖：每步都有，指令为「稳住」时也一样
  cam.heading += jitter() * dt * 4;
  cam.pitch += jitter() * dt * 4;
  cam.roll += jitter() * dt * 4;
  return { ...world, camera: cam, subject };
}

/** 一个典型的「刚到现场」状态：横竖拿反、方向偏、手机歪、举得太高、人还没进画面 */
export function initialWorld(target: ShotTarget, overrides: Partial<VirtualWorld['camera']> = {}): VirtualWorld {
  const wrongOrientation = target.orientation === 'portrait' ? 'landscape' : 'portrait';
  return {
    camera: {
      heading: target.heading - 38,
      pitch: target.pitch - 12,
      roll: 7,
      height: PHONE_HEIGHT_M.chest + 0.2,
      aspect: aspectOf(wrongOrientation),
      longFov: LENS_LONG_FOV[target.lens],
      ...overrides,
    },
    compassBias: 0,
    subject: null,
    anchorHeading: target.heading,
  };
}
