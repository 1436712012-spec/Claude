// 地理计算：站位引导需要「离机位多远、往哪个方向走」
import { DEG, RAD, norm360 } from './angles.ts';

export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_R = 6371008.8; // 平均地球半径（米）

/** 两点间大圆距离（米），haversine 公式在短距离下数值稳定 */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * DEG;
  const dLng = (b.lng - a.lng) * DEG;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 从 a 看向 b 的初始方位角（真北为 0°，顺时针） */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const φ1 = a.lat * DEG;
  const φ2 = b.lat * DEG;
  const Δλ = (b.lng - a.lng) * DEG;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return norm360(Math.atan2(y, x) * RAD);
}

/** 从 a 出发沿方位角走 distance 米后的位置 */
export function destination(a: LatLng, bearing: number, distance: number): LatLng {
  const δ = distance / EARTH_R;
  const θ = bearing * DEG;
  const φ1 = a.lat * DEG;
  const λ1 = a.lng * DEG;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: φ2 * RAD, lng: ((λ2 * RAD + 540) % 360) - 180 };
}

/** 以 origin 为原点的局部东-北平面坐标（米），几百米范围内误差可以忽略 */
export function toLocalEN(origin: LatLng, p: LatLng): { e: number; n: number } {
  const d = distanceM(origin, p);
  const b = bearingDeg(origin, p) * DEG;
  return { e: d * Math.sin(b), n: d * Math.cos(b) };
}

/** 面向用户的距离文案 */
export function formatDistance(m: number): string {
  if (m < 1) return '不到 1 米';
  if (m < 1000) return `${Math.round(m)} 米`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} 公里`;
}
