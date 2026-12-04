// 人物构图分析：从 33 个关键点算出人在画面中的位置、大小、头顶与脚底、是否被裁在关节处，以及姿势相似度。
// 坐标为归一化画面坐标（x 向右、y 向下，0~1），与 MediaPipe PoseLandmarker 的输出一致。
import { RAD } from './angles.ts';

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export const LM = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFoot: 31,
  rightFoot: 32,
} as const;

/** 画面骨架连线：绘制幽灵轮廓与实时骨架用 */
export const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
];

const VIS = 0.5;
const visible = (l: Landmark | undefined) => !!l && (l.visibility ?? 1) >= VIS;
const inFrame = (l: Landmark, m = 0) => l.x >= -m && l.x <= 1 + m && l.y >= -m && l.y <= 1 + m;
const mid = (a: Landmark, b: Landmark): Landmark => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export type CutJoint = 'knee' | 'ankle' | null;

export interface SubjectMetrics {
  /** 人物中线的横坐标（肩中点与髋中点的平均） */
  cx: number;
  /** 头顶（由鼻子与肩膀推算） */
  headTop: number;
  /** 脚底：可见时取脚跟/脚尖最低点，看不见时由腿长推算（可能超出 1，表示脚在画外） */
  feetBottom: number;
  /** 人物占画面高度的比例 */
  height: number;
  feetInFrame: boolean;
  headInFrame: boolean;
  /** 画面下边缘恰好切在膝盖或脚踝附近：摄影里最显腿短的裁切 */
  cutAt: CutJoint;
  /** 双肩连线的倾斜（度），向右下为正 */
  shoulderTilt: number;
}

/** 关键点不全（肩或髋看不到）时无法可靠分析，返回 null */
export function subjectMetrics(lm: Landmark[] | null | undefined, aspect: number): SubjectMetrics | null {
  if (!lm || lm.length < 33) return null;
  const ls = lm[LM.leftShoulder];
  const rs = lm[LM.rightShoulder];
  const lh = lm[LM.leftHip];
  const rh = lm[LM.rightHip];
  if (![ls, rs, lh, rh].every(visible)) return null;
  const sMid = mid(ls, rs);
  const hMid = mid(lh, rh);
  const nose = lm[LM.nose];
  // 头顶：鼻子到肩线距离的 0.75 倍再往上（按 1.65 米身高的人体比例）；鼻子不可见时按躯干长推算
  const torso = Math.abs(hMid.y - sMid.y);
  const headTop = visible(nose) ? nose.y - 0.75 * Math.abs(sMid.y - nose.y) : sMid.y - 0.62 * torso;

  // 脚底按左右两侧分别取最低点：一只脚伸到画外时，另一只脚还在画内，不能据此判断「脚都拍到了」。
  // 画外的点可见度低，但坐标是外推的（MediaPipe 同样如此），只要这条腿的膝盖或脚本身可见，就采用它的坐标
  const sides = [
    { knee: LM.leftKnee, pts: [LM.leftAnkle, LM.leftHeel, LM.leftFoot] },
    { knee: LM.rightKnee, pts: [LM.rightAnkle, LM.rightHeel, LM.rightFoot] },
  ];
  const sideBottoms = sides
    .filter((s) => visible(lm[s.knee]) || s.pts.some((i) => visible(lm[i]) && inFrame(lm[i], 0.005)))
    .map((s) => Math.max(...s.pts.map((i) => lm[i].y)));
  let feetBottom: number;
  if (sideBottoms.length) {
    feetBottom = Math.max(...sideBottoms) + 0.005;
  } else {
    // 脚在画外：沿大腿方向估算，小腿长约等于大腿长
    const knees = [lm[LM.leftKnee], lm[LM.rightKnee]].filter(visible);
    const kneeY = knees.length ? Math.max(...knees.map((k) => k.y)) : hMid.y + torso * 0.85;
    feetBottom = kneeY + (kneeY - hMid.y) * 1.02;
  }

  let cutAt: CutJoint = null;
  const nearEdge = (l: Landmark) => visible(l) && Math.abs(l.y - 1) < 0.035;
  if (nearEdge(lm[LM.leftKnee]) || nearEdge(lm[LM.rightKnee])) cutAt = 'knee';
  else if (nearEdge(lm[LM.leftAnkle]) || nearEdge(lm[LM.rightAnkle])) cutAt = 'ankle';

  // 倾斜要按真实像素比例算，否则竖画面里的角度会被压扁
  const shoulderTilt = Math.atan2(ls.y - rs.y, (ls.x - rs.x) * aspect) * RAD;

  return {
    cx: (sMid.x + hMid.x) / 2,
    headTop,
    feetBottom,
    height: feetBottom - headTop,
    feetInFrame: feetBottom <= 1.005,
    headInFrame: headTop >= 0,
    cutAt,
    shoulderTilt,
  };
}

/** 参与姿势比较的肢体：上臂、前臂、大腿、小腿 */
const LIMBS: [number, number][] = [
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28],
];
const MIRROR: Record<number, number> = {
  11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 23: 24, 24: 23, 25: 26, 26: 25, 27: 28, 28: 27,
};

function limbAngles(lm: Landmark[], aspect: number, mirror: boolean): (number | null)[] {
  return LIMBS.map(([a0, b0]) => {
    const [a, b] = mirror ? [MIRROR[a0], MIRROR[b0]] : [a0, b0];
    const p = lm[a];
    const q = lm[b];
    if (!visible(p) || !visible(q)) return null;
    const dx = (q.x - p.x) * aspect * (mirror ? -1 : 1);
    return Math.atan2(q.y - p.y, dx) * RAD;
  });
}

/**
 * 姿势相似度 0~1：逐段比较肢体方向，夹角 0° 记 1 分，60° 及以上记 0 分。
 * 只看方向不看位置和大小，位置和大小由构图分项单独评估。
 * 允许左右镜像：游客摆成镜像姿势同样好看，不应被判错。
 */
export function poseSimilarity(
  live: Landmark[],
  target: Landmark[],
  aspect: number,
): { score: number; mirrored: boolean; worstLimb: number | null } {
  const ref = limbAngles(target, aspect, false);
  let best = { score: 0, mirrored: false, worstLimb: null as number | null };
  for (const mirror of [false, true]) {
    const cur = limbAngles(live, aspect, mirror);
    let sum = 0;
    let n = 0;
    let worst = { i: -1, s: 2 };
    for (let i = 0; i < LIMBS.length; i++) {
      const a = cur[i];
      const b = ref[i];
      if (a === null || b === null) continue;
      let d = Math.abs(a - b) % 360;
      if (d > 180) d = 360 - d;
      const s = Math.max(0, 1 - d / 60);
      sum += s;
      n++;
      if (s < worst.s) worst = { i, s };
    }
    // 至少要比到一半的肢体，否则分数没有意义
    const score = n >= 4 ? sum / n : 0;
    if (score > best.score) best = { score, mirrored: mirror, worstLimb: worst.i >= 0 ? worst.i : null };
  }
  return best;
}

/** worstLimb 编号 → 面向用户的部位名 */
export function limbName(i: number): string {
  return ['左上臂', '左前臂', '右上臂', '右前臂', '左大腿', '左小腿', '右大腿', '右小腿'][i] ?? '姿势';
}

/** 把骨架整体平移缩放到目标头顶/脚底/中线位置：用于把参考姿势放到机位卡要求的位置 */
export function fitToBox(
  lm: Landmark[],
  headTop: number,
  box: { cx: number; top: number; bottom: number },
  aspect: number,
): Landmark[] {
  const m = subjectMetrics(lm, aspect);
  if (!m) return lm;
  const k = (box.bottom - box.top) / (m.feetBottom - headTop || 1e-6);
  return lm.map((l) => ({
    ...l,
    x: box.cx + (l.x - m.cx) * k,
    y: box.top + (l.y - headTop) * k,
  }));
}
