// 传感器姿态 → 后置镜头的朝向、俯仰、横滚。
// W3C DeviceOrientation 定义：设备坐标 x 指向屏幕右侧、y 指向屏幕顶部、z 垂直屏幕指向用户；
// 地球坐标为东-北-天；旋转矩阵 R = Rz(alpha)·Rx(beta)·Ry(gamma) 把设备坐标变换到地球坐标。
// 后置镜头朝向设备 -z，所以镜头方向就是 R 第三列取反。
// 用向量而不是直接读 alpha 作朝向，是因为手机竖着举起时（beta≈90°）欧拉角接近奇异，alpha 会大幅跳动。
import { DEG, RAD, norm360 } from './angles.ts';
import type { Vec3 } from './vec.ts';
import { dot, scale } from './vec.ts';

export interface DeviceAngles {
  alpha: number;
  beta: number;
  gamma: number;
}

export interface Attitude {
  /** 镜头水平朝向，0° 为北，顺时针 */
  heading: number;
  /** 镜头俯仰，上仰为正 */
  pitch: number;
  /** 画面横滚：手机顺时针转（从屏幕这面看）为正，此时画面中的地平线向逆时针歪 */
  roll: number;
}

/** 设备三轴在地球坐标中的方向 */
export function deviceAxes(a: DeviceAngles): { x: Vec3; y: Vec3; z: Vec3 } {
  const [ca, sa] = [Math.cos(a.alpha * DEG), Math.sin(a.alpha * DEG)];
  const [cb, sb] = [Math.cos(a.beta * DEG), Math.sin(a.beta * DEG)];
  const [cg, sg] = [Math.cos(a.gamma * DEG), Math.sin(a.gamma * DEG)];
  return {
    x: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
    y: [-sa * cb, ca * cb, sb],
    z: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg],
  };
}

/**
 * screenAngle 为 screen.orientation.angle：90 表示设备逆时针转成横屏（顶部朝左）。
 * 画面的「上」与「右」随屏幕旋转，镜头方向不变。
 */
function imageAxes(right: Vec3, up: Vec3, screenAngle: number): { right: Vec3; up: Vec3 } {
  const c = Math.cos(screenAngle * DEG);
  const s = Math.sin(screenAngle * DEG);
  return {
    up: [c * up[0] + s * right[0], c * up[1] + s * right[1], c * up[2] + s * right[2]],
    right: [c * right[0] - s * up[0], c * right[1] - s * up[1], c * right[2] - s * up[2]],
  };
}

export function attitudeFromVectors(forward: Vec3, right: Vec3, up: Vec3): Attitude {
  const pitch = Math.asin(Math.max(-1, Math.min(1, forward[2]))) * RAD;
  // 镜头接近垂直时水平朝向没有意义，改用画面「上」方向的水平投影，保证读数连续
  const h = Math.hypot(forward[0], forward[1]) > 0.05 ? forward : scale(up, Math.sign(forward[2]) || 1);
  const heading = norm360(Math.atan2(h[0], h[1]) * RAD);
  const roll = Math.atan2(-right[2], up[2]) * RAD;
  return { heading, pitch, roll };
}

export function attitudeFromDevice(a: DeviceAngles, screenAngle = 0): Attitude {
  const ax = deviceAxes(a);
  const img = imageAxes(ax.x, ax.y, screenAngle);
  return attitudeFromVectors(scale(ax.z, -1), img.right, img.up);
}

/** 镜头姿态对应的三个方向：前（镜头方向）、画面右、画面上 */
export function attitudeVectors(att: Attitude): { forward: Vec3; right: Vec3; up: Vec3 } {
  const [ch, sh] = [Math.cos(att.heading * DEG), Math.sin(att.heading * DEG)];
  const [cp, sp] = [Math.cos(att.pitch * DEG), Math.sin(att.pitch * DEG)];
  const [cr, sr] = [Math.cos(att.roll * DEG), Math.sin(att.roll * DEG)];
  const forward: Vec3 = [sh * cp, ch * cp, sp];
  const r0: Vec3 = [ch, -sh, 0];
  const u0: Vec3 = [-sh * sp, -ch * sp, cp];
  return {
    forward,
    right: [cr * r0[0] - sr * u0[0], cr * r0[1] - sr * u0[1], cr * r0[2] - sr * u0[2]],
    up: [sr * r0[0] + cr * u0[0], sr * r0[1] + cr * u0[1], sr * r0[2] + cr * u0[2]],
  };
}

/**
 * 反向换算：给定镜头姿态，求设备应报告的 alpha/beta/gamma。
 * 用于模拟器与端到端测试向浏览器注入传感器读数；分解方法取自 W3C 规范中「由旋转矩阵求欧拉角」的示例。
 */
export function deviceFromAttitude(att: Attitude, screenAngle = 0): DeviceAngles {
  const v = attitudeVectors(att);
  const c = Math.cos(screenAngle * DEG);
  const s = Math.sin(screenAngle * DEG);
  const x: Vec3 = [c * v.right[0] + s * v.up[0], c * v.right[1] + s * v.up[1], c * v.right[2] + s * v.up[2]];
  const y: Vec3 = [c * v.up[0] - s * v.right[0], c * v.up[1] - s * v.right[1], c * v.up[2] - s * v.right[2]];
  const z = scale(v.forward, -1);
  // R 的列是设备三轴；R[i][j] = 第 j 轴的第 i 个分量
  const R = (i: number, j: number) => [x, y, z][j][i];
  let alpha: number;
  let beta: number;
  let gamma: number;
  if (R(2, 2) > 0) {
    alpha = Math.atan2(-R(0, 1), R(1, 1));
    beta = Math.asin(R(2, 1));
    gamma = Math.atan2(-R(2, 0), R(2, 2));
  } else if (R(2, 2) < 0) {
    alpha = Math.atan2(R(0, 1), -R(1, 1));
    beta = -Math.asin(R(2, 1));
    beta += beta >= 0 ? -Math.PI : Math.PI;
    gamma = Math.atan2(R(2, 0), -R(2, 2));
  } else if (R(2, 0) > 0) {
    alpha = Math.atan2(-R(0, 1), R(1, 1));
    beta = Math.asin(R(2, 1));
    gamma = -Math.PI / 2;
  } else {
    alpha = Math.atan2(R(0, 1), -R(1, 1));
    beta = -Math.asin(R(2, 1));
    beta += beta >= 0 ? -Math.PI : Math.PI;
    gamma = -Math.PI / 2;
  }
  return { alpha: norm360(alpha * RAD), beta: beta * RAD, gamma: gamma * RAD };
}

/** 两个姿态之间镜头方向的夹角（度）。用 atan2(|a×b|, a·b) 而不是 acos(a·b)：小角度时 acos 会丢精度 */
export function forwardAngle(a: Attitude, b: Attitude): number {
  const u = attitudeVectors(a).forward;
  const v = attitudeVectors(b).forward;
  const cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  return Math.atan2(cross, dot(u, v)) * RAD;
}
