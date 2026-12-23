// 景点、机位卡与「今天的光线」之间的换算：当地时区的一天、机位的可拍时间窗、下一个合适的日子。
import type { DayLight, TimeWindow } from '../engine/light.ts';
import { dayLight, formatClock, lightOk, nextWindow } from '../engine/light.ts';
import { dateIn, tzOffsetForDate } from '../engine/tz.ts';
import type { ShotCard, Spot } from '../data/spots.ts';

export interface LocalDay {
  date: { y: number; m: number; d: number };
  offset: number;
  light: DayLight;
}

const dayCache = new Map<string, LocalDay>();

export function localDay(spot: Spot, ms: number): LocalDay {
  const date = dateIn(spot.timeZone, ms);
  const key = `${spot.id}:${date.y}-${date.m}-${date.d}`;
  let d = dayCache.get(key);
  if (!d) {
    const offset = tzOffsetForDate(spot.timeZone, date);
    d = { date, offset, light: dayLight(spot.center, date, offset) };
    dayCache.set(key, d);
  }
  return d;
}

/**
 * 一天之内满足机位卡光线要求的时间窗。只在相关的光线时段（如黄金时刻）里以 2 分钟步长检查，
 * 比逐分钟扫完整一天快一个数量级，翻找「下一个合适的日子」时才算得动。
 */
export function cardWindows(spot: Spot, card: ShotCard, day: LocalDay): TimeWindow[] {
  const out: TimeWindow[] = [];
  const plan = { intent: card.light.intent, windows: card.light.windows };
  for (const seg of day.light.segments) {
    if (!plan.windows.includes(seg.kind)) continue;
    let open: number | null = null;
    for (let t = seg.startMs; t <= seg.endMs; t += 120000) {
      const ok = t < seg.endMs && lightOk(plan, spot.center, t + 1000, card.spec.heading);
      if (ok && open === null) open = t;
      if (!ok && open !== null) {
        out.push({ startMs: open, endMs: t });
        open = null;
      }
    }
    if (open !== null) out.push({ startMs: open, endMs: seg.endMs });
  }
  return out;
}

export interface NextWindow {
  window: TimeWindow;
  state: 'now' | 'later';
  /** 距今天的天数：0 = 今天 */
  days: number;
  offset: number;
}

const nextCache = new Map<string, NextWindow | null>();

/** 今天起最近一个可拍时间窗；今天没有就往后翻，最多一年（季节性的机位，如只在夏季成立的日落剪影） */
export function nextGoodWindow(spot: Spot, card: ShotCard, nowMs: number): NextWindow | null {
  const today = localDay(spot, nowMs);
  const key = `${card.id}:${today.date.y}-${today.date.m}-${today.date.d}:${Math.floor(nowMs / 600000)}`;
  if (nextCache.has(key)) return nextCache.get(key)!;
  let result: NextWindow | null = null;
  const n = nextWindow(cardWindows(spot, card, today), nowMs);
  if (n) result = { ...n, days: 0, offset: today.offset };
  else {
    // 头两周逐天找，之后每 3 天抽查一次：季节变化很慢，3 天的误差可以接受
    for (let days = 1; days <= 370 && !result; days += days < 14 ? 1 : 3) {
      const d = localDay(spot, today.light.dayStartMs + days * 86400000 + 12 * 3600000);
      const w = cardWindows(spot, card, d)[0];
      if (w) result = { window: w, state: 'later', days, offset: d.offset };
    }
  }
  nextCache.set(key, result);
  return result;
}

export function windowText(spot: Spot, nw: NextWindow | null): string {
  if (!nw) return '一年内没有合适的光线';
  const range = `${formatClock(nw.window.startMs, nw.offset)}–${formatClock(nw.window.endMs, nw.offset)}`;
  if (nw.state === 'now') return `正当时 · ${range}`;
  if (nw.days === 0) return `今天 ${range}`;
  if (nw.days === 1) return `明天 ${range}`;
  const d = dateIn(spot.timeZone, nw.window.startMs);
  return `${d.m} 月 ${d.d} 日 ${range}`;
}

/** 当地时间 HH:MM */
export function localClock(spot: Spot, ms: number): string {
  return formatClock(ms, localDay(spot, ms).offset);
}

export function countdown(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} 分钟`;
  const h = Math.floor(min / 60);
  if (h >= 48) return `${Math.round(h / 24)} 天`;
  return min % 60 ? `${h} 小时 ${min % 60} 分` : `${h} 小时`;
}

// ———————————————— 光线班次 ————————————————

export interface Departure {
  spot: Spot;
  card: ShotCard;
  next: NextWindow | null;
  /** 离开拍还有多久；正在窗口里时为 0；一年内没有时为 Infinity */
  waitMs: number;
  /** 正在窗口里时，离结束还有多久 */
  leftMs: number;
}

/**
 * 光线班次：以某一时刻为准，所有机位按「多久以后能拍」排序。
 * 正在窗口里的排最前，其中快要结束的更靠前——最该先赶的是马上要错过的那一班。
 */
export function departures(spots: Spot[], atMs: number): Departure[] {
  return spots
    .flatMap((spot) => spot.cards.map((card) => ({ spot, card })))
    .map(({ spot, card }) => {
      const next = nextGoodWindow(spot, card, atMs);
      const now = next?.state === 'now';
      return { spot, card, next, waitMs: now ? 0 : next ? next.window.startMs - atMs : Infinity, leftMs: now ? next!.window.endMs - atMs : 0 };
    })
    .sort((a, b) => a.waitMs - b.waitMs || a.leftMs - b.leftMs);
}

/** 班次状态：文字与色调。色调沿用全站约定：薄荷绿 = 可以拍，金色 = 马上，其余为常色 */
export function departureStatus(d: Pick<Departure, 'next' | 'waitMs' | 'leftMs'>): { text: string; tone: 'now' | 'soon' | 'later' | 'far' } {
  if (!d.next) return { text: '一年内没有', tone: 'far' };
  if (d.waitMs === 0) return { text: `还剩 ${countdown(d.leftMs)}`, tone: 'now' };
  if (d.waitMs <= 3600000) return { text: `${countdown(d.waitMs)}后`, tone: 'soon' };
  if (d.next.days === 0) return { text: `${countdown(d.waitMs)}后`, tone: 'later' };
  if (d.next.days === 1) return { text: '明天', tone: 'later' };
  return { text: `${d.next.days} 天后`, tone: 'far' };
}
