// 三维人体模板：模拟器里的虚拟游客、机位卡上的参考姿势（幽灵轮廓）都由它投影得到。
// 关键点编号与 MediaPipe Pose 的 33 点一致，这样模拟数据和真实检测结果走同一条分析链路。
// 局部坐标：r 指向人物自己的右手边，f 指向人物面朝的方向，z 向上；单位米，身高按 1.65 米。
import { DEG } from './angles.ts';
import type { CameraModel } from './camera.ts';
import { makeProjector } from './camera.ts';
import type { Landmark } from './pose.ts';
import type { Vec3 } from './vec.ts';
import { lerp3 } from './vec.ts';

export type PoseName = 'stand' | 'open-arms' | 'stride';

export const POSE_LABEL: Record<PoseName, string> = {
  stand: '自然站立',
  'open-arms': '张开双臂',
  stride: '迈步向前',
};

/** 33 个关键点 + 头顶（第 33 号，仅用于绘制与构图，不属于 MediaPipe 输出） */
export type Skeleton = Vec3[];
export const HEAD_TOP = 33;

/** 以「右侧坐标」写一侧，另一侧镜像，减少手写数字出错 */
function sym(right: Vec3): [Vec3, Vec3] {
  return [[-right[0], right[1], right[2]], right];
}

function build(parts: {
  shoulder: Vec3;
  elbowL: Vec3;
  elbowR: Vec3;
  wristL: Vec3;
  wristR: Vec3;
  hip: Vec3;
  kneeL: Vec3;
  kneeR: Vec3;
  ankleL: Vec3;
  ankleR: Vec3;
}): Skeleton {
  const pts: Vec3[] = new Array(34);
  pts[0] = [0, 0.1, 1.53]; // 鼻子
  // 眼睛：1-3 左眼（内、中、外），4-6 右眼
  pts[1] = [-0.02, 0.085, 1.56];
  pts[2] = [-0.035, 0.08, 1.56];
  pts[3] = [-0.05, 0.075, 1.56];
  pts[4] = [0.02, 0.085, 1.56];
  pts[5] = [0.035, 0.08, 1.56];
  pts[6] = [0.05, 0.075, 1.56];
  [pts[7], pts[8]] = sym([0.075, 0, 1.54]); // 耳
  [pts[9], pts[10]] = sym([0.025, 0.09, 1.49]); // 嘴角
  [pts[11], pts[12]] = sym(parts.shoulder);
  [pts[13], pts[14]] = [parts.elbowL, parts.elbowR];
  [pts[15], pts[16]] = [parts.wristL, parts.wristR];
  // 手部三点（小指、食指、拇指）放在手腕外侧一点
  const hand = (w: Vec3, side: number, k: number): Vec3 => {
    const dx = w[0] - (side < 0 ? -parts.shoulder[0] : parts.shoulder[0]);
    const dz = w[2] - parts.shoulder[2];
    const len = Math.hypot(dx, dz) || 1;
    return [w[0] + (dx / len) * 0.07 + side * 0.01 * k, w[1] + 0.01 * k, w[2] + (dz / len) * 0.07];
  };
  pts[17] = hand(parts.wristL, -1, 1);
  pts[18] = hand(parts.wristR, 1, 1);
  pts[19] = hand(parts.wristL, -1, -1);
  pts[20] = hand(parts.wristR, 1, -1);
  pts[21] = hand(parts.wristL, -1, -2);
  pts[22] = hand(parts.wristR, 1, -2);
  [pts[23], pts[24]] = sym(parts.hip);
  [pts[25], pts[26]] = [parts.kneeL, parts.kneeR];
  [pts[27], pts[28]] = [parts.ankleL, parts.ankleR];
  const heel = (a: Vec3): Vec3 => [a[0], a[1] - 0.05, Math.max(0.02, a[2] - 0.05)];
  const toe = (a: Vec3): Vec3 => [a[0] * 1.08, a[1] + 0.13, Math.max(0.01, a[2] - 0.07)];
  pts[29] = heel(parts.ankleL);
  pts[30] = heel(parts.ankleR);
  pts[31] = toe(parts.ankleL);
  pts[32] = toe(parts.ankleR);
  pts[HEAD_TOP] = [0, 0.02, 1.65];
  return pts;
}

export const POSES: Record<PoseName, Skeleton> = {
  stand: build({
    shoulder: [0.19, 0, 1.37],
    elbowL: [-0.23, -0.01, 1.08],
    elbowR: [0.23, -0.01, 1.08],
    wristL: [-0.25, 0.03, 0.83],
    wristR: [0.25, 0.03, 0.83],
    hip: [0.1, 0, 0.92],
    kneeL: [-0.11, 0.02, 0.5],
    kneeR: [0.11, 0.02, 0.5],
    ankleL: [-0.12, 0, 0.08],
    ankleR: [0.12, 0, 0.08],
  }),
  'open-arms': build({
    shoulder: [0.19, 0, 1.37],
    elbowL: [-0.47, 0, 1.4],
    elbowR: [0.47, 0, 1.4],
    wristL: [-0.74, 0.02, 1.44],
    wristR: [0.74, 0.02, 1.44],
    hip: [0.1, 0, 0.92],
    kneeL: [-0.17, 0.02, 0.5],
    kneeR: [0.17, 0.02, 0.5],
    ankleL: [-0.24, 0, 0.08],
    ankleR: [0.24, 0, 0.08],
  }),
  stride: build({
    shoulder: [0.19, 0, 1.37],
    elbowL: [-0.22, 0.12, 1.1],
    elbowR: [0.22, -0.12, 1.1],
    wristL: [-0.22, 0.26, 0.9],
    wristR: [0.23, -0.2, 0.86],
    hip: [0.1, 0, 0.92],
    kneeL: [-0.1, -0.12, 0.49],
    kneeR: [0.1, 0.24, 0.52],
    ankleL: [-0.1, -0.28, 0.12],
    ankleR: [0.1, 0.36, 0.08],
  }),
};

/** 两个姿势之间插值，模拟器里虚拟游客「慢慢摆好姿势」用 */
export function blendPose(a: Skeleton, b: Skeleton, t: number): Skeleton {
  return a.map((p, i) => lerp3(p, b[i], t));
}

export interface Placement {
  /** 人物脚下中心点的世界坐标（米，东、北） */
  e: number;
  n: number;
  /** 人物面朝的方位角 */
  facing: number;
  /** 身高缩放，1 = 1.65 米 */
  scale?: number;
}

/** 局部骨架 → 世界坐标 */
export function placeSkeleton(sk: Skeleton, at: Placement): Vec3[] {
  const s = at.scale ?? 1;
  const f = at.facing * DEG;
  // 面朝方向 f 的单位向量与人物右手方向（面朝方向顺时针 90°）
  const fwd = [Math.sin(f), Math.cos(f)];
  const right = [Math.cos(f), -Math.sin(f)];
  return sk.map(([r, fo, z]) => [
    at.e + (r * right[0] + fo * fwd[0]) * s,
    at.n + (r * right[1] + fo * fwd[1]) * s,
    z * s,
  ]);
}

/**
 * 把放置好的人物投影成 33 个画面关键点（与 MediaPipe 输出同格式）+ 头顶点。
 * 画面外的点照常给出坐标，visibility 调低，这和 MediaPipe 的行为一致。
 */
export function projectBody(world: Vec3[], cam: CameraModel): { landmarks: Landmark[]; headTop: Landmark } | null {
  const project = makeProjector(cam);
  const pts = world.map((p) => project(p));
  // 躯干在镜头后方才算「看不到这个人」；个别点（比如贴近镜头的脚）在镜头后方时只把该点标为不可见
  if ([11, 12, 23, 24].some((i) => pts[i] === null)) return null;
  const lm = pts.map((q, i) => {
    if (!q) {
      // 在镜头后方的点：给一个画面外的坐标（沿躯干方向外推），可见度为 0，与 MediaPipe 对画外点的处理一致
      const anchor = pts[i >= 23 ? 23 : 11]!;
      return { x: anchor.x, y: i >= 23 ? 1.6 : -0.6, z: 0, visibility: 0 };
    }
    const inside = q.x >= -0.01 && q.x <= 1.01 && q.y >= -0.01 && q.y <= 1.01;
    return { x: q.x, y: q.y, z: q.depth, visibility: inside ? 0.98 : 0.15 };
  });
  return { landmarks: lm.slice(0, 33), headTop: lm[HEAD_TOP]! };
}
