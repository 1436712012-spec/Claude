// 光线历：把太阳高度角切成「蓝调 / 黄金 / 白天 / 夜晚」时段，并为每张机位卡算出今天合适的拍摄时间窗。
// 时段划分采用摄影中通行的定义（以几何高度角计）：
//   蓝调时刻 -6° ~ -4°，黄金时刻 -4° ~ 6°，6° 以上为白天，-6° 以下为夜晚。
import { angleDiff } from './angles.ts';
import type { LatLng } from './geo.ts';
import { SUNRISE_ELEVATION, findCrossings, sunPosition } from './sun.ts';

export type WindowKind = 'night' | 'blue-am' | 'golden-am' | 'day' | 'golden-pm' | 'blue-pm';
export type LightIntent = 'front' | 'side' | 'back' | 'silhouette' | 'any';
export type LightRelation = 'front' | 'side' | 'back' | 'none';

export const WINDOW_LABEL: Record<WindowKind, string> = {
  night: '夜晚',
  'blue-am': '清晨蓝调',
  'golden-am': '清晨黄金时刻',
  day: '白天',
  'golden-pm': '傍晚黄金时刻',
  'blue-pm': '傍晚蓝调',
};

export const INTENT_LABEL: Record<LightIntent, string> = {
  front: '顺光',
  side: '侧光',
  back: '逆光',
  silhouette: '逆光剪影',
  any: '不限光线',
};

export interface Segment {
  kind: WindowKind;
  startMs: number;
  endMs: number;
}

export interface DayLight {
  dayStartMs: number;
  dayEndMs: number;
  segments: Segment[];
  sunriseMs: number | null;
  sunsetMs: number | null;
}

/** 本地日历日 (y, m, d) 在时区 tzOffsetMin（东八区为 480）下的 0 点，返回 UTC 毫秒 */
export function localMidnightMs(y: number, m: number, d: number, tzOffsetMin: number): number {
  return Date.UTC(y, m - 1, d) - tzOffsetMin * 60000;
}

/** 给定 UTC 毫秒，返回该时刻在 tzOffsetMin 时区下的日历日 */
export function localDateOf(ms: number, tzOffsetMin: number): { y: number; m: number; d: number } {
  const t = new Date(ms + tzOffsetMin * 60000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** 按时区格式化为 HH:MM */
export function formatClock(ms: number, tzOffsetMin: number): string {
  const t = new Date(ms + tzOffsetMin * 60000);
  return `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
}

function classify(at: LatLng, ms: number): WindowKind {
  const el = sunPosition(ms, at).elevation;
  if (el < -6) return 'night';
  if (el >= 6) return 'day';
  // 上午还是下午看高度角在升还是在降，比按 12 点划分更准（不受经度与时区偏差影响）
  const rising = sunPosition(ms + 60000, at).elevation > sunPosition(ms - 60000, at).elevation;
  if (el < -4) return rising ? 'blue-am' : 'blue-pm';
  return rising ? 'golden-am' : 'golden-pm';
}

export function dayLight(at: LatLng, date: { y: number; m: number; d: number }, tzOffsetMin: number): DayLight {
  const dayStartMs = localMidnightMs(date.y, date.m, date.d, tzOffsetMin);
  const dayEndMs = dayStartMs + 86400000;
  const cuts = [-6, -4, 6]
    .flatMap((th) => findCrossings(at, dayStartMs, dayEndMs, th).map((c) => c.ms))
    .sort((a, b) => a - b);
  const bounds = [dayStartMs, ...cuts, dayEndMs];
  const segments: Segment[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const [s, e] = [bounds[i], bounds[i + 1]];
    if (e - s < 1000) continue;
    const kind = classify(at, (s + e) / 2);
    const last = segments[segments.length - 1];
    if (last && last.kind === kind) last.endMs = e;
    else segments.push({ kind, startMs: s, endMs: e });
  }
  const rs = findCrossings(at, dayStartMs, dayEndMs, SUNRISE_ELEVATION);
  return {
    dayStartMs,
    dayEndMs,
    segments,
    sunriseMs: rs.find((c) => c.rising)?.ms ?? null,
    sunsetMs: rs.find((c) => !c.rising)?.ms ?? null,
  };
}

/**
 * 太阳与镜头的关系：太阳在镜头正前方附近是逆光，在身后是顺光。
 * 太阳低于 -4° 时已没有直射光，不再区分。
 */
export function lightRelation(sunAzimuth: number, sunElevation: number, cameraHeading: number): LightRelation {
  if (sunElevation < -4) return 'none';
  const rel = Math.abs(angleDiff(sunAzimuth, cameraHeading));
  if (rel <= 50) return 'back';
  if (rel >= 130) return 'front';
  return 'side';
}

export interface LightPlan {
  intent: LightIntent;
  windows: WindowKind[];
}

/** 某一时刻是否满足机位卡的光线要求 */
export function lightOk(plan: LightPlan, at: LatLng, ms: number, heading: number): boolean {
  const kind = classify(at, ms);
  if (!plan.windows.includes(kind)) return false;
  if (plan.intent === 'any') return true;
  const sun = sunPosition(ms, at);
  // 蓝调与夜晚没有直射光，光线方向不构成约束
  if (kind === 'blue-am' || kind === 'blue-pm' || kind === 'night') return true;
  const rel = lightRelation(sun.azimuth, sun.elevation, heading);
  if (plan.intent === 'silhouette') return rel === 'back' && sun.elevation > -2 && sun.elevation < 8;
  return rel === plan.intent;
}

export interface TimeWindow {
  startMs: number;
  endMs: number;
}

/** 计算一天内满足机位卡光线要求的时间窗（2 分钟分辨率） */
export function shootingWindows(plan: LightPlan, at: LatLng, heading: number, day: DayLight): TimeWindow[] {
  const step = 2 * 60000;
  const out: TimeWindow[] = [];
  let open: number | null = null;
  for (let t = day.dayStartMs; t <= day.dayEndMs; t += step) {
    const ok = t < day.dayEndMs && lightOk(plan, at, t, heading);
    if (ok && open === null) open = t;
    if (!ok && open !== null) {
      out.push({ startMs: open, endMs: t });
      open = null;
    }
  }
  return out;
}

/** 从多个时间窗中挑出「下一个」：正在进行的优先，其次是最近将要开始的 */
export function nextWindow(windows: TimeWindow[], nowMs: number): { window: TimeWindow; state: 'now' | 'later' } | null {
  const current = windows.find((w) => w.startMs <= nowMs && nowMs < w.endMs);
  if (current) return { window: current, state: 'now' };
  const later = windows.find((w) => w.startMs > nowMs);
  return later ? { window: later, state: 'later' } : null;
}
