// 角度工具：朝向是环形量，359° 与 1° 只差 2°，不能直接相减或取平均

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

/** 归一化到 [0, 360) */
export function norm360(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/** 从 from 转到 to 的最短有向角，范围 (-180, 180]；正值表示向右（顺时针）转 */
export function angleDiff(to: number, from: number): number {
  let d = norm360(to - from);
  if (d > 180) d -= 360;
  return d;
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * 环形量的指数平滑：在单位圆上对向量做平滑再取角度，
 * 避免 359° → 1° 跳变时普通平滑会扫过 180° 的问题
 */
export class CircularSmoother {
  private x = 0;
  private y = 0;
  private primed = false;
  private readonly alpha: number;

  constructor(alpha: number) {
    this.alpha = alpha;
  }

  push(deg: number): number {
    const cx = Math.cos(deg * DEG);
    const cy = Math.sin(deg * DEG);
    if (!this.primed) {
      this.x = cx;
      this.y = cy;
      this.primed = true;
    } else {
      this.x += this.alpha * (cx - this.x);
      this.y += this.alpha * (cy - this.y);
    }
    return norm360(Math.atan2(this.y, this.x) * RAD);
  }

  reset(): void {
    this.primed = false;
  }
}

/** 普通标量的指数平滑 */
export class Smoother {
  private v = 0;
  private primed = false;
  private readonly alpha: number;

  constructor(alpha: number) {
    this.alpha = alpha;
  }

  push(value: number): number {
    if (!this.primed) {
      this.v = value;
      this.primed = true;
    } else {
      this.v += this.alpha * (value - this.v);
    }
    return this.v;
  }

  reset(): void {
    this.primed = false;
  }
}

/** 八方位中文名，用于「向东北走 30 米」这类提示 */
export function compassName(bearing: number): string {
  const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return names[Math.round(norm360(bearing) / 45) % 8];
}
