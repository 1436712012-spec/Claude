// 时区：景点按 IANA 时区名记录（如 America/New_York），夏令时由 Intl 处理。
// 引擎内部的光线计算仍用「分钟偏移」，这里负责把某一天换算成当天实际生效的偏移。

/** 某一时刻在 timeZone 下的 UTC 偏移（分钟，东为正） */
export function tzOffsetMin(timeZone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/**
 * 当地日历日对应的偏移：取当地正午的偏移。夏令时在凌晨切换，正午总在切换之后，
 * 用它计算当天的日出日落时刻，最多只在切换当天的凌晨差一小时，不影响拍摄时间窗。
 */
export function tzOffsetForDate(timeZone: string, date: { y: number; m: number; d: number }): number {
  const noonUtc = Date.UTC(date.y, date.m - 1, date.d, 12);
  const first = tzOffsetMin(timeZone, noonUtc);
  return tzOffsetMin(timeZone, noonUtc - first * 60000);
}

/** 某一时刻在 timeZone 下的日历日 */
export function dateIn(timeZone: string, ms: number): { y: number; m: number; d: number } {
  const off = tzOffsetMin(timeZone, ms);
  const t = new Date(ms + off * 60000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
