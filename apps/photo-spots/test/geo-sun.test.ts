// 角度、地理、太阳位置与光线历的测试。
// 太阳的参照值有两类：一是解析可推的量（春分正午高度角、夏至日出方位角），二是公开的上海日出日落时刻。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CircularSmoother, angleDiff, compassName, norm360 } from '../src/engine/angles.ts';
import { bearingDeg, destination, distanceM, formatDistance, toLocalEN } from '../src/engine/geo.ts';
import { SUNRISE_ELEVATION, findCrossings, sunPosition } from '../src/engine/sun.ts';
import {
  dayLight,
  formatClock,
  lightOk,
  lightRelation,
  localDateOf,
  localMidnightMs,
  nextWindow,
  shootingWindows,
} from '../src/engine/light.ts';

const SHANGHAI = { lat: 31.2304, lng: 121.4737 };
const TZ = 480;
const near = (actual: number, expected: number, tol: number, msg?: string) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} 期望 ${expected}±${tol}，实际 ${actual}`);
const minutesOfDay = (ms: number) => {
  const [h, m] = formatClock(ms, TZ).split(':').map(Number);
  return h * 60 + m;
};

test('角度差走最短路径，跨越 0° 时不绕远', () => {
  assert.equal(angleDiff(1, 359), 2);
  assert.equal(angleDiff(359, 1), -2);
  assert.equal(angleDiff(180, 0), 180);
  assert.equal(angleDiff(90, 90), 0);
  assert.equal(norm360(-30), 330);
  assert.equal(norm360(720), 0);
  assert.equal(compassName(44), '东北');
  assert.equal(compassName(350), '北');
});

test('环形平滑：在 359° 与 1° 之间抖动时结果停在 0° 附近，而不是 180°', () => {
  const s = new CircularSmoother(0.5);
  let v = 0;
  for (let i = 0; i < 20; i++) v = s.push(i % 2 ? 1 : 359);
  assert.ok(Math.abs(angleDiff(v, 0)) < 1.5, `平滑结果 ${v}`);
});

test('地理：1 纬度约 111.2 公里；按方位与距离推算的终点能反算回来', () => {
  near(distanceM({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }), 111195, 5);
  near(bearingDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }), 90, 1e-9);
  for (const [b, d] of [
    [0, 50],
    [92, 930],
    [225, 12.5],
    [359, 3000],
  ]) {
    const p = destination(SHANGHAI, b, d);
    near(distanceM(SHANGHAI, p), d, d * 1e-6 + 1e-3, '距离');
    near(Math.abs(angleDiff(bearingDeg(SHANGHAI, p), b)), 0, 1e-3, '方位');
  }
  const en = toLocalEN(SHANGHAI, destination(SHANGHAI, 90, 100));
  near(en.e, 100, 0.01);
  near(en.n, 0, 0.01);
  assert.equal(formatDistance(35.4), '35 米');
  assert.equal(formatDistance(1530), '1.5 公里');
});

test('太阳：春分正午高度角约等于 90° 减纬度，方位正南', () => {
  // 视正午 = 12:00 - 4×(121.47-120) 分钟 - 均时差；3 月下旬均时差约 -7.5 分钟，故约 12:02（北京时间）
  const start = localMidnightMs(2026, 3, 20, TZ) + 11 * 3600000;
  let best = { ms: start, el: -90 };
  for (let t = start; t < start + 2 * 3600000; t += 60000) {
    const el = sunPosition(t, SHANGHAI).elevation;
    if (el > best.el) best = { ms: t, el };
  }
  near(best.el, 90 - SHANGHAI.lat, 0.6, '春分正午高度角');
  near(sunPosition(best.ms, SHANGHAI).azimuth, 180, 1, '正午方位角');
  near(minutesOfDay(best.ms), 12 * 60 + 2, 3, '视正午时刻');
});

test('太阳：夏至日出方位角约 61.6°（东偏北），冬至日出约 118°（东偏南）', () => {
  // 解析值：cos A = sin δ / cos φ，再考虑日出时太阳在 -0.833° 带来的约 1° 偏移
  const summer = findCrossings(SHANGHAI, localMidnightMs(2026, 6, 21, TZ), localMidnightMs(2026, 6, 22, TZ), SUNRISE_ELEVATION);
  const winter = findCrossings(SHANGHAI, localMidnightMs(2026, 12, 21, TZ), localMidnightMs(2026, 12, 22, TZ), SUNRISE_ELEVATION);
  near(sunPosition(summer[0].ms, SHANGHAI).azimuth, 61.6, 1.5, '夏至日出方位');
  near(sunPosition(winter[0].ms, SHANGHAI).azimuth, 118.0, 1.5, '冬至日出方位');
  assert.equal(summer[0].rising, true);
  assert.equal(summer[1].rising, false);
});

test('太阳：上海夏至日出 04:50、日落 19:01，冬至日出 06:51、日落 16:54（误差 4 分钟内）', () => {
  const summer = dayLight(SHANGHAI, { y: 2026, m: 6, d: 21 }, TZ);
  const winter = dayLight(SHANGHAI, { y: 2026, m: 12, d: 21 }, TZ);
  near(minutesOfDay(summer.sunriseMs!), 4 * 60 + 50, 4, '夏至日出');
  near(minutesOfDay(summer.sunsetMs!), 19 * 60 + 1, 4, '夏至日落');
  near(minutesOfDay(winter.sunriseMs!), 6 * 60 + 51, 4, '冬至日出');
  near(minutesOfDay(winter.sunsetMs!), 16 * 60 + 54, 4, '冬至日落');
});

test('大气折射：日出时（几何高度角 -0.833°）约 0.4°，高空几乎为 0', () => {
  // NOAA 在几何高度角低于 -0.575° 时取 -20.774″/tan(h)，在 -0.833° 处约为 1428″ ≈ 0.397°
  const day = dayLight(SHANGHAI, { y: 2026, m: 6, d: 21 }, TZ);
  const atRise = sunPosition(day.sunriseMs!, SHANGHAI);
  near(atRise.apparentElevation - atRise.elevation, 0.397, 0.01);
  const noon = sunPosition(localMidnightMs(2026, 6, 21, TZ) + 12 * 3600000, SHANGHAI);
  assert.ok(noon.apparentElevation - noon.elevation < 0.01);
});

test('光线历：一天的时段首尾相接，按夜晚→蓝调→黄金→白天→黄金→蓝调→夜晚排列', () => {
  const day = dayLight(SHANGHAI, { y: 2026, m: 6, d: 21 }, TZ);
  assert.deepEqual(
    day.segments.map((s) => s.kind),
    ['night', 'blue-am', 'golden-am', 'day', 'golden-pm', 'blue-pm', 'night'],
  );
  assert.equal(day.segments[0].startMs, day.dayStartMs);
  assert.equal(day.segments.at(-1)!.endMs, day.dayEndMs);
  for (let i = 1; i < day.segments.length; i++) assert.equal(day.segments[i].startMs, day.segments[i - 1].endMs);
  const golden = day.segments.find((s) => s.kind === 'golden-pm')!;
  const minutes = (golden.endMs - golden.startMs) / 60000;
  assert.ok(minutes > 30 && minutes < 90, `傍晚黄金时刻 ${minutes} 分钟`);
  // 日出落在清晨黄金时刻内（-0.833° 介于 -4° 与 6° 之间）
  const goldenAm = day.segments.find((s) => s.kind === 'golden-am')!;
  assert.ok(day.sunriseMs! > goldenAm.startMs && day.sunriseMs! < goldenAm.endMs);
});

test('光线关系：太阳在镜头前方是逆光，在身后是顺光，太阳落下后不再区分', () => {
  assert.equal(lightRelation(90, 10, 92), 'back');
  assert.equal(lightRelation(270, 10, 92), 'front');
  assert.equal(lightRelation(0, 10, 92), 'side');
  assert.equal(lightRelation(270, -5, 92), 'none');
});

test('拍摄时间窗：面朝东拍对岸，傍晚是顺光，清晨是逆光剪影', () => {
  const day = dayLight(SHANGHAI, { y: 2026, m: 6, d: 21 }, TZ);
  const heading = 92;
  const eveningFront = shootingWindows({ intent: 'front', windows: ['golden-pm'] }, SHANGHAI, heading, day);
  assert.equal(eveningFront.length, 1);
  assert.ok(minutesOfDay(eveningFront[0].startMs) > 17 * 60, formatClock(eveningFront[0].startMs, TZ));
  const morningFront = shootingWindows({ intent: 'front', windows: ['golden-am'] }, SHANGHAI, heading, day);
  assert.deepEqual(morningFront, [], '早上太阳在东边，面朝东不可能顺光');
  const silhouette = shootingWindows({ intent: 'silhouette', windows: ['golden-am'] }, SHANGHAI, heading, day);
  assert.equal(silhouette.length, 1);
  assert.ok(silhouette[0].startMs <= day.sunriseMs! + 5 * 60000 && silhouette[0].endMs > day.sunriseMs!);
  const blue = shootingWindows({ intent: 'any', windows: ['blue-pm'] }, SHANGHAI, heading, day);
  assert.equal(blue.length, 1);
  assert.ok(lightOk({ intent: 'any', windows: ['blue-pm'] }, SHANGHAI, blue[0].startMs + 60000, heading));
});

test('下一个时间窗：进行中的优先，其次最近的，都过去了返回 null', () => {
  const ws = [
    { startMs: 100, endMs: 200 },
    { startMs: 500, endMs: 600 },
  ];
  assert.deepEqual(nextWindow(ws, 150), { window: ws[0], state: 'now' });
  assert.deepEqual(nextWindow(ws, 300), { window: ws[1], state: 'later' });
  assert.equal(nextWindow(ws, 700), null);
});

test('本地日期换算：东八区 0 点对应前一天 16:00 UTC', () => {
  const ms = localMidnightMs(2026, 12, 4, TZ);
  assert.equal(new Date(ms).toISOString(), '2026-12-03T16:00:00.000Z');
  assert.deepEqual(localDateOf(ms + 1, TZ), { y: 2026, m: 12, d: 4 });
  assert.deepEqual(localDateOf(ms - 1, TZ), { y: 2026, m: 12, d: 3 });
  assert.equal(formatClock(ms + (17 * 60 + 5) * 60000, TZ), '17:05');
});
