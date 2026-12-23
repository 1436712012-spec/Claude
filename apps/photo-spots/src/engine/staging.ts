// 站位图的几何：把一张机位卡换算成按比例画的侧视图和俯视图（单位米，镜头正下方的地面为原点）。
// 「多近、多低、仰多少」用文字要读三遍，画成同一把尺子量出来的图一眼就懂；所以这里全部用真实数值，不做示意性的夸张。
import { DEG, angleDiff } from './angles.ts';
import { POSES } from './body.ts';
import { hfovDeg, vfovDeg } from './camera.ts';
import { PHONE_HEIGHT_M, SUBJECT_HEIGHT_M } from './guidance.ts';
import type { PhoneHeight } from './guidance.ts';
import type { ShotSpec } from './shot.ts';
import { cameraForSpec } from './shot.ts';

export type P = readonly [number, number];

/** 人体连线：按 MediaPipe 关键点编号，左右各画一遍 */
const LIMBS: [number, number][] = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [11, 12], [23, 24]];

export interface SideView {
  /** 手机的位置：[0, 离地高度] */
  phone: P;
  /** 视野上下边界与画面中线的仰角（度） */
  top: number;
  bottom: number;
  pitch: number;
  /** 拍照的人：头心、躯干与四肢的折线，手一定落在手机上 */
  photographer: { head: P; lines: P[][] };
  subject: { distance: number; head: P; lines: P[][] } | null;
  /** 画面在人物所站位置能容纳的高度范围：下沿低于 0 表示脚能完整入画 */
  frameAtSubject: { low: number; high: number } | null;
}

/** 拍照的人：由手机高度决定姿势。坐标以手机正下方为原点，人在手机后方（负方向） */
const PHOTOGRAPHER: Record<PhoneHeight, { head: P; lines: P[][] }> = {
  squat: { head: [-0.46, 0.98], lines: [[[-0.5, 0.84], [-0.62, 0.36]], [[-0.62, 0.36], [-0.2, 0.52], [-0.34, 0.06], [-0.2, 0.02]], [[-0.62, 0.36], [-0.34, 0.1], [-0.72, 0.06]], [[-0.5, 0.8], [-0.24, 0.58], [0, 0.5]]] },
  waist: { head: [-0.42, 1.53], lines: [[[-0.44, 1.38], [-0.46, 0.88]], [[-0.46, 0.88], [-0.38, 0.46], [-0.42, 0.02], [-0.28, 0.02]], [[-0.46, 0.88], [-0.52, 0.46], [-0.6, 0.02], [-0.46, 0.02]], [[-0.44, 1.32], [-0.34, 1.02], [0, 1.0]]] },
  chest: { head: [-0.42, 1.53], lines: [[[-0.44, 1.38], [-0.46, 0.88]], [[-0.46, 0.88], [-0.38, 0.46], [-0.42, 0.02], [-0.28, 0.02]], [[-0.46, 0.88], [-0.52, 0.46], [-0.6, 0.02], [-0.46, 0.02]], [[-0.44, 1.32], [-0.22, 1.12], [0, 1.3]]] },
  overhead: { head: [-0.32, 1.53], lines: [[[-0.36, 1.38], [-0.4, 0.88]], [[-0.4, 0.88], [-0.34, 0.46], [-0.38, 0.02], [-0.24, 0.02]], [[-0.4, 0.88], [-0.48, 0.46], [-0.56, 0.02], [-0.42, 0.02]], [[-0.36, 1.34], [-0.16, 1.58], [0, 1.85]]] },
};

export function sideView(spec: ShotSpec): SideView {
  const cam = cameraForSpec(spec);
  const half = vfovDeg(cam) / 2;
  const h = PHONE_HEIGHT_M[spec.phoneHeight];
  const view: SideView = { phone: [0, h], pitch: spec.pitch, top: spec.pitch + half, bottom: spec.pitch - half, photographer: PHOTOGRAPHER[spec.phoneHeight], subject: null, frameAtSubject: null };
  if (spec.subject) {
    const sk = POSES[spec.subject.pose];
    const D = spec.subject.distance;
    // 人物面朝镜头：身体前方（f）指向镜头，离镜头更近
    const at = (i: number): P => [D - sk[i][1], sk[i][2]];
    const mid = (a: number, b: number): P => [(at(a)[0] + at(b)[0]) / 2, (at(a)[1] + at(b)[1]) / 2];
    const lines: P[][] = LIMBS.map(([a, b]) => [at(a), at(b)]);
    lines.push([mid(11, 12), mid(23, 24)], [at(27), at(31)], [at(28), at(32)]);
    view.subject = { distance: D, head: [D, 1.54], lines };
    // 视线接近竖直时正切发散：夹在 ±85° 以内，超出部分对画图没有意义
    const y = (deg: number) => h + Math.tan(Math.max(-85, Math.min(85, deg)) * DEG) * D;
    view.frameAtSubject = { low: y(view.bottom), high: y(view.top) };
  }
  return view;
}

export interface PlanView {
  /** 水平视野半角（度） */
  half: number;
  /** 人物位置：[右, 前]（米），图的正上方就是镜头朝向 */
  subject: P | null;
  /** 正北、太阳、地标相对镜头朝向的角度（度，右为正） */
  north: number;
  sun: number;
  landmark: number;
  /** 太阳在地平线上方才画光线 */
  sunUp: boolean;
}

export function planView(spec: ShotSpec, sun: { azimuth: number; elevation: number }, landmarkBearing: number): PlanView {
  return {
    half: hfovDeg(cameraForSpec(spec)) / 2,
    subject: spec.subject ? [spec.subject.offset, spec.subject.distance] : null,
    north: angleDiff(0, spec.heading),
    sun: angleDiff(sun.azimuth, spec.heading),
    landmark: angleDiff(landmarkBearing, spec.heading),
    sunUp: sun.elevation > -1,
  };
}

/** 一步约 0.7 米：现场没有尺子，超过 2 米时步数比米数好用 */
export function paces(m: number): string {
  if (m < 2) return `${m.toFixed(1)} 米，伸手就能碰到`;
  return `${m.toFixed(m < 10 ? 1 : 0)} 米，约 ${Math.round(m / 0.7)} 步`;
}

export const HEAD_R = SUBJECT_HEIGHT_M * 0.07;
