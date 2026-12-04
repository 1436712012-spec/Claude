// 针孔相机：把世界中的点投影到画面上。模拟器渲染、参考姿势生成、地平线位置计算共用这一套。
// 坐标约定：世界为东-北-天（米），原点在机位脚下的地面；画面坐标归一化到 [0,1]，x 向右、y 向下。
import { DEG } from './angles.ts';
import type { Attitude } from './orientation.ts';
import { attitudeVectors } from './orientation.ts';
import type { Vec3 } from './vec.ts';
import { dot, sub } from './vec.ts';

export type Lens = 0.5 | 1 | 2 | 3;
export type FrameOrientation = 'portrait' | 'landscape';

/**
 * 各镜头长边方向的视场角（度）。按等效焦距 13/26/52/77mm、4:3 传感器（长边 34.6mm）计算的典型值，
 * 不同机型会有几度差异；对齐时以画面比对为准，这里只用于粗略换算。
 */
export const LENS_LONG_FOV: Record<Lens, number> = {
  0.5: 2 * Math.atan(17.3 / 13) * (180 / Math.PI),
  1: 2 * Math.atan(17.3 / 26) * (180 / Math.PI),
  2: 2 * Math.atan(17.3 / 52) * (180 / Math.PI),
  3: 2 * Math.atan(17.3 / 77) * (180 / Math.PI),
};

export interface CameraModel extends Attitude {
  /** 镜头离地高度（米） */
  height: number;
  /** 画面宽高比 w/h：竖拍 < 1，横拍 > 1 */
  aspect: number;
  /** 画面长边方向的视场角（度） */
  longFov: number;
  /** 机位在世界中的水平位置（米），默认原点 */
  e?: number;
  n?: number;
}

export interface Projected {
  x: number;
  y: number;
  /** 沿镜头方向的深度（米），越大越远 */
  depth: number;
}

/** 焦距（以画面高度为 1 的归一化单位） */
export function focalY(cam: Pick<CameraModel, 'aspect' | 'longFov'>): number {
  const longIsWidth = cam.aspect >= 1;
  const halfTan = Math.tan((cam.longFov / 2) * DEG);
  // 长边对应的归一化半长：宽为长边时是 aspect/2（以高为 1），否则是 1/2
  return (longIsWidth ? cam.aspect / 2 : 0.5) / halfTan;
}

export function hfovDeg(cam: Pick<CameraModel, 'aspect' | 'longFov'>): number {
  return (2 * Math.atan(cam.aspect / 2 / focalY(cam))) / DEG;
}

export function vfovDeg(cam: Pick<CameraModel, 'aspect' | 'longFov'>): number {
  return (2 * Math.atan(0.5 / focalY(cam))) / DEG;
}

/** 预先算好相机基向量，批量投影时避免重复三角运算 */
export function makeProjector(cam: CameraModel): (p: Vec3) => Projected | null {
  const v = attitudeVectors(cam);
  const origin: Vec3 = [cam.e ?? 0, cam.n ?? 0, cam.height];
  const f = focalY(cam);
  return (p: Vec3) => {
    const d = sub(p, origin);
    const z = dot(d, v.forward);
    if (z <= 0.05) return null;
    return {
      x: 0.5 + (dot(d, v.right) / z) * (f / cam.aspect),
      y: 0.5 - (dot(d, v.up) / z) * f,
      depth: z,
    };
  };
}

/** 方向（方位角、高度角）在画面中的位置；用于太阳、远处天际线等「无穷远」目标 */
export function projectDirection(cam: CameraModel, azimuth: number, elevation: number): Projected | null {
  const [ca, sa] = [Math.cos(azimuth * DEG), Math.sin(azimuth * DEG)];
  const [ce, se] = [Math.cos(elevation * DEG), Math.sin(elevation * DEG)];
  const far = 1e6;
  return makeProjector({ ...cam, height: 0, e: 0, n: 0 })([sa * ce * far, ca * ce * far, se * far]);
}

/**
 * 地平线在画面中的直线：返回画面左右两端的 y 值。
 * 地平线就是镜头高度所在的水平面在无穷远处的投影，所以它和「镜头离地多高」直接相关：
 * 站在同一地面上的人，地平线穿过他身体的位置就是镜头的高度。
 */
export function horizonLine(cam: CameraModel): { yLeft: number; yRight: number } | null {
  const half = hfovDeg(cam) / 2;
  const left = projectDirection(cam, cam.heading - half * 0.9, 0);
  const right = projectDirection(cam, cam.heading + half * 0.9, 0);
  if (!left || !right) return null;
  const slope = (right.y - left.y) / (right.x - left.x || 1e-9);
  return { yLeft: left.y + slope * (0 - left.x), yRight: left.y + slope * (1 - left.x) };
}

/** 画面中心列上地平线的 y（不考虑横滚时 = 0.5 + tan(pitch)·焦距） */
export function horizonYAtCenter(cam: Pick<CameraModel, 'pitch' | 'aspect' | 'longFov'>): number {
  return 0.5 + Math.tan(cam.pitch * DEG) * focalY(cam);
}
