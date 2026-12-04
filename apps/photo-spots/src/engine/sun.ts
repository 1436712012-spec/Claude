// 太阳位置：按 NOAA 太阳计算器（Solar Calculator）的公式实现。
// 用途：判断某个时刻某个朝向是顺光、侧光还是逆光，以及当天的日出、黄金时刻、蓝调时刻在几点。
// 精度：高度角与方位角误差约 0.01° 量级，日出日落时刻误差约 1 分钟，远小于拍照需要的精度。
import { DEG, RAD, norm360 } from './angles.ts';
import type { LatLng } from './geo.ts';

export interface SunPosition {
  /** 方位角，真北为 0°，顺时针 */
  azimuth: number;
  /** 几何高度角（未计大气折射），地平线为 0° */
  elevation: number;
  /** 视高度角（计入大气折射），接近人眼所见 */
  apparentElevation: number;
}

const julianCentury = (ms: number) => (ms / 86400000 + 2440587.5 - 2451545) / 36525;

/** 计算 UTC 毫秒时间戳 ms 时刻、位置 at 处的太阳位置 */
export function sunPosition(ms: number, at: LatLng): SunPosition {
  const jc = julianCentury(ms);
  const L0 = norm360(280.46646 + jc * (36000.76983 + jc * 0.0003032)); // 平黄经
  const M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc); // 平近点角
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc); // 地球轨道偏心率
  const C =
    Math.sin(M * DEG) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    Math.sin(2 * M * DEG) * (0.019993 - 0.000101 * jc) +
    Math.sin(3 * M * DEG) * 0.000289; // 中心差
  const omega = 125.04 - 1934.136 * jc;
  const appLong = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * DEG); // 视黄经
  const meanObliq = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliq = meanObliq + 0.00256 * Math.cos(omega * DEG); // 修正后的黄赤交角
  const decl = Math.asin(Math.sin(obliq * DEG) * Math.sin(appLong * DEG)); // 赤纬（弧度）

  const y = Math.tan((obliq / 2) * DEG) ** 2;
  const eqTime =
    4 *
    RAD *
    (y * Math.sin(2 * L0 * DEG) -
      2 * e * Math.sin(M * DEG) +
      4 * e * y * Math.sin(M * DEG) * Math.cos(2 * L0 * DEG) -
      0.5 * y * y * Math.sin(4 * L0 * DEG) -
      1.25 * e * e * Math.sin(2 * M * DEG)); // 均时差（分钟）

  const d = new Date(ms);
  const utcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 + d.getUTCMilliseconds() / 60000;
  const trueSolarTime = (((utcMinutes + eqTime + 4 * at.lng) % 1440) + 1440) % 1440;
  const hourAngle = trueSolarTime / 4 < 0 ? trueSolarTime / 4 + 180 : trueSolarTime / 4 - 180;

  const lat = at.lat * DEG;
  const cosZen = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle * DEG);
  const zenith = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  const elevation = 90 - zenith * RAD;

  // 方位角：从正北顺时针量。天顶附近分母趋于 0，此时方位没有意义，按正南处理
  const denom = Math.cos(lat) * Math.sin(zenith);
  let azimuth = 180;
  if (Math.abs(denom) > 1e-9) {
    const cosAz = Math.max(-1, Math.min(1, (Math.sin(lat) * Math.cos(zenith) - Math.sin(decl)) / denom));
    const a = Math.acos(cosAz) * RAD;
    azimuth = hourAngle > 0 ? norm360(a + 180) : norm360(540 - a);
  }

  return { azimuth, elevation, apparentElevation: elevation + refraction(elevation) };
}

/** NOAA 使用的大气折射近似（度） */
function refraction(elev: number): number {
  if (elev > 85) return 0;
  const te = Math.tan(elev * DEG);
  let arcSec: number;
  if (elev > 5) arcSec = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (elev > -0.575) arcSec = 1735 + elev * (-518.2 + elev * (103.4 + elev * (-12.79 + elev * 0.711)));
  else arcSec = -20.772 / te;
  return arcSec / 3600;
}

/**
 * 在 [startMs, endMs] 内寻找太阳几何高度角穿过 threshold 的时刻。
 * 先每 5 分钟采样定位区间，再二分到 1 秒；高度角在一天内是光滑函数，这样不会漏掉穿越点。
 */
export function findCrossings(
  at: LatLng,
  startMs: number,
  endMs: number,
  threshold: number,
): { ms: number; rising: boolean }[] {
  const step = 5 * 60000;
  const out: { ms: number; rising: boolean }[] = [];
  const f = (t: number) => sunPosition(t, at).elevation - threshold;
  let t0 = startMs;
  let v0 = f(t0);
  while (t0 < endMs) {
    const t1 = Math.min(t0 + step, endMs);
    const v1 = f(t1);
    if ((v0 < 0 && v1 >= 0) || (v0 >= 0 && v1 < 0)) {
      let lo = t0;
      let hi = t1;
      let vlo = v0;
      while (hi - lo > 1000) {
        const mid = (lo + hi) / 2;
        const vm = f(mid);
        if ((vlo < 0) === (vm < 0)) {
          lo = mid;
          vlo = vm;
        } else {
          hi = mid;
        }
      }
      out.push({ ms: Math.round((lo + hi) / 2), rising: v1 > v0 });
    }
    t0 = t1;
    v0 = v1;
  }
  return out;
}

/** 日出日落采用的几何高度角：太阳上缘与地平线相切（半径 0.267° + 标准折射 0.566°） */
export const SUNRISE_ELEVATION = -0.833;
