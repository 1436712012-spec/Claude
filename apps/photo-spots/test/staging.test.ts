// 站位图几何与光线班次：图必须和引导引擎用同一套数值，班次必须把最该先赶的排在前面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPOTS, findCard } from '../src/data/spots.ts';
import { buildTarget } from '../src/engine/shot.ts';
import { planView, sideView } from '../src/engine/staging.ts';
import { countdown, departureStatus, departures } from '../src/ui/lightinfo.ts';

const at = (s: string) => Date.parse(s);

test('侧视图里脚能否入画，与引导引擎算出的目标框一致', () => {
  for (const spot of SPOTS)
    for (const card of spot.cards) {
      const v = sideView(card.spec);
      const t = buildTarget(card.spec).subject!;
      assert.equal(v.frameAtSubject!.low <= 0.05, t.bottom <= 1.02, `${card.id}：下沿 ${v.frameAtSubject!.low.toFixed(2)} 米，目标框底 ${t.bottom.toFixed(2)}`);
      assert.ok(v.frameAtSubject!.high > 1.65, `${card.id}：头顶应在画面内`);
    }
});

test('拍照的人的手落在手机上', () => {
  for (const spot of SPOTS)
    for (const card of spot.cards) {
      const v = sideView(card.spec);
      const hand = v.photographer.lines.at(-1)!.at(-1)!;
      assert.ok(Math.hypot(hand[0] - v.phone[0], hand[1] - v.phone[1]) < 0.02, `${card.id} ${card.spec.phoneHeight}`);
    }
});

test('俯视图以镜头朝向为正上方：人物偏左为负，太阳在身后接近 ±180°', () => {
  const { spot, card } = findCard('manhattan-morning')!;
  const v = planView(card.spec, { azimuth: card.spec.heading + 175, elevation: 3 }, card.spec.heading - 6);
  assert.ok(v.subject![0] < 0 && v.subject![1] === card.spec.subject!.distance);
  assert.ok(Math.abs(v.sun) > 170);
  assert.ok(Math.abs(v.landmark + 6) < 1e-9);
  assert.ok(spot.id);
});

test('班次按多久以后能拍排序；同时可拍时快结束的在前', () => {
  const list = departures(SPOTS, at('2026-12-04T15:40:00-05:00'));
  assert.equal(list.length, SPOTS.reduce((n, s) => n + s.cards.length, 0));
  for (let i = 1; i < list.length; i++) assert.ok(list[i].waitMs >= list[i - 1].waitMs);
  // 旧金山此刻是中午 12:40，桥塔竖构图白天就能拍，应排第一；纽约的大长腿 6 分钟后开拍
  assert.equal(list[0].card.id, 'tower-portrait');
  assert.equal(departureStatus(list[0]).tone, 'now');
  assert.equal(list[1].card.id, 'bridge-legs');
  assert.deepEqual(departureStatus(list[1]), { text: '6 分钟后', tone: 'soon' });
});

test('班次状态：隔天说明天，跨季说天数，全年没有时不编时间', () => {
  const list = departures(SPOTS, at('2026-12-04T15:40:00-05:00'));
  const of = (id: string) => departureStatus(list.find((d) => d.card.id === id)!);
  assert.equal(of('manhattan-morning').text, '明天');
  assert.equal(of('sunset-silhouette').tone, 'far');
  assert.match(of('sunset-silhouette').text, /^\d+ 天后$/);
  assert.deepEqual(departureStatus({ next: null, waitMs: Infinity, leftMs: 0 }), { text: '一年内没有', tone: 'far' });
});

test('倒计时超过两天只说天数', () => {
  assert.equal(countdown(42 * 60000), '42 分钟');
  assert.equal(countdown(47 * 3600000), '47 小时');
  assert.equal(countdown(1849 * 3600000 + 56 * 60000), '77 天');
});
