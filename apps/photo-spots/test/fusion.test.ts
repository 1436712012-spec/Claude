// 取景方向融合的测试：正确的对齐在转动中保持一致、能锁定并校正罗盘；假匹配与随机结果不会被采信。
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAD, angleDiff } from '../src/engine/angles.ts';
import type { AlignResult } from '../src/engine/align.ts';
import { focalY, projectDirection } from '../src/engine/camera.ts';
import { AimFusion } from '../src/engine/fusion.ts';
import { GuidanceSession, assess } from '../src/engine/guidance.ts';
import { initialWorld, stepWorld } from '../src/engine/autopilot.ts';
import { buildTarget, observeWorld } from '../src/engine/shot.ts';
import { GOLDEN_GATE } from '../src/data/spots.ts';

const near = (a: number, b: number, tol: number, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 期望 ${b}±${tol}，实际 ${a}`);
const seeded = (s: number) => () => ((s = (s * 48271) % 2147483647) / 2147483647);

const aspect = 4 / 3;
const longFov = 67.3;
const f = focalY({ aspect, longFov });
const target = { heading: 140, pitch: 3 };

/** 真实朝向 trueHeading 时，正确的对齐结果应给出的 dx/dy */
function trueAlign(trueHeading: number, truePitch: number, confidence = 0.7): AlignResult {
  const eH = angleDiff(target.heading, trueHeading);
  const eP = target.pitch - truePitch;
  return { dx: (Math.tan(eH / RAD) * f) / aspect, dy: -Math.tan(eP / RAD) * f, scale: 1, score: 0.85, confidence };
}

test('转动中对齐结果一致：锁定，罗盘偏差 30° 被识别并校正，朝向随之可信', () => {
  const fu = new AimFusion();
  let out = null;
  for (let i = 0; i < 20; i++) {
    const trueHeading = 128 + i * 0.5; // 慢慢向右扫
    out = fu.update({
      now: i * 100,
      attitude: { heading: trueHeading + 30, pitch: 1, roll: 0 },
      headingTrusted: false,
      align: trueAlign(trueHeading, 1),
      aspect,
      longFov,
      target,
    });
  }
  assert.equal(out!.state, 'locked');
  near(out!.bias!, 30, 0.5, '偏差');
  near(out!.attitude!.heading, 128 + 19 * 0.5, 0.5, '校正后的朝向');
  assert.equal(out!.headingTrusted, true);
  // 锁定后风景被挡住（没有对齐结果），方向仍由陀螺仪给出
  const later = fu.update({ now: 5000, attitude: { heading: 170, pitch: 1, roll: 0 }, headingTrusted: false, align: null, aspect, longFov, target });
  near(later.attitude!.heading, 140, 0.5);
});

test('随机跳动的对齐结果（假匹配）不会被采信', () => {
  const fu = new AimFusion();
  const rnd = seeded(3);
  for (let i = 0; i < 40; i++) {
    const out = fu.update({
      now: i * 100,
      attitude: { heading: 100 + i * 0.3, pitch: 2, roll: 0 },
      headingTrusted: false,
      align: { dx: (rnd() - 0.5) * 0.5, dy: (rnd() - 0.5) * 0.1, scale: 1, score: 0.8, confidence: 0.6 },
      aspect,
      longFov,
      target,
    });
    assert.notEqual(out.state, 'locked', `第 ${i} 帧不应锁定`);
  }
});

test('错一格的假匹配：手机转动时它停在原处，与陀螺仪矛盾，不锁定', () => {
  const fu = new AimFusion();
  for (let i = 0; i < 30; i++) {
    // 对齐总是报告同一个偏移（卡在某栋楼上），而手机实际在转
    const out = fu.update({
      now: i * 100,
      attitude: { heading: 120 + i * 0.6, pitch: 3, roll: 0 },
      headingTrusted: false,
      align: { dx: 0.12, dy: 0, scale: 1, score: 0.8, confidence: 0.55 },
      aspect,
      longFov,
      target,
    });
    assert.notEqual(out.state, 'locked');
  }
});

test('手机静止且置信度一般时，不凭几帧就锁定；罗盘可信时照常用罗盘', () => {
  const fu = new AimFusion();
  let out = null;
  for (let i = 0; i < 12; i++) {
    out = fu.update({ now: i * 100, attitude: { heading: 133, pitch: 3, roll: 0 }, headingTrusted: true, align: trueAlign(133, 3, 0.5), aspect, longFov, target });
  }
  assert.equal(out!.state, 'sensor-only');
  assert.equal(out!.attitude!.heading, 133);
});

test('没有传感器时：连续一致的对齐取中位数放行，单帧跳变被拦下', () => {
  const fu = new AimFusion();
  const mk = (dx: number) => ({ dx, dy: 0.01, scale: 1, score: 0.85, confidence: 0.8 });
  let out = null;
  for (let i = 0; i < 4; i++) out = fu.update({ now: i * 100, attitude: null, headingTrusted: false, align: mk(0.1 + i * 0.002), aspect, longFov, target });
  assert.equal(out!.state, 'align-only');
  near(out!.align!.dx, 0.103, 0.003);
  const jump = fu.update({ now: 500, attitude: null, headingTrusted: false, align: mk(-0.2), aspect, longFov, target });
  assert.equal(jump.align, null, '突然跳到另一边的结果不放行');
});

test('闭环：罗盘偏 35° 不可信，经融合后照指令操作能收敛，最终对准的是真实方向', () => {
  const card = GOLDEN_GATE.cards[0];
  const t = buildTarget(card.spec);
  const fu = new AimFusion();
  const session = new GuidanceSession();
  const random = seeded(11);
  let world = { ...initialWorld(t), compassBias: 35 };
  let done = false;
  for (let ms = 0; ms <= 90000 && !done; ms += 100) {
    const obs = observeWorld(world, { sensors: true, headingTrusted: false });
    const p = projectDirection(world.camera, t.heading, t.pitch);
    const visible = p && Math.abs(p.x - 0.5) < 0.45 && Math.abs(p.y - 0.5) < 0.45 && Math.abs(world.camera.roll) < 20;
    const align = visible ? { dx: p.x - 0.5, dy: p.y - 0.5, scale: 1, score: 0.85, confidence: 0.7 } : null;
    const fused = fu.update({ now: ms, attitude: obs.attitude, headingTrusted: false, align, aspect: world.camera.aspect, longFov: world.camera.longFov, target: t });
    const a = assess(t, { ...obs, attitude: fused.attitude, headingTrusted: fused.headingTrusted, align: fused.align });
    const { instruction, events } = session.update(a, ms);
    if (events.some((e) => e.type === 'burst')) done = true;
    else world = stepWorld(world, instruction.action, t, 0.1, { random });
  }
  assert.ok(done, '应在 90 秒内触发连拍');
  assert.ok(fu.locked);
  near(angleDiff(world.camera.heading, t.heading), 0, t.tolerance.heading + 1, '真实朝向误差');
});
