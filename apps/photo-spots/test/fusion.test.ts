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

/**
 * 真实管线的时序：融合每 33ms 调用一次，对齐每 160ms 取一帧、在 Worker 里算 90ms 才返回。
 * 手机以 20°/s 匀速转动，罗盘偏 30°。paired=true 时按约定只在结果到达的那一帧传入对齐、并附上采集时刻的姿态；
 * paired=false 是旧做法：每帧都把最近一次的对齐结果与「当前」姿态配对。
 */
function runPipeline(paired: boolean) {
  const fu = new AimFusion();
  const rate = 20; // °/s
  const headingAt = (ms: number) => 125 + (rate * ms) / 1000;
  const attitudeAt = (ms: number) => ({ heading: headingAt(ms) + 30, pitch: 1, roll: 0 });
  const LATENCY = 90;
  let pending: { at: number; align: AlignResult } | null = null;
  let latest: AlignResult | null = null;
  let nextGrab = 0;
  let out = null;
  for (let now = 0; now <= 1800; now += 33) {
    if (now >= nextGrab && !pending) {
      pending = { at: now, align: trueAlign(headingAt(now), 1) };
      nextGrab = now + 160;
    }
    let fresh: { at: number; align: AlignResult } | null = null;
    if (pending && now >= pending.at + LATENCY) {
      fresh = pending;
      latest = pending.align;
      pending = null;
    }
    out = paired
      ? fu.update({ now, attitude: attitudeAt(now), headingTrusted: false, align: fresh?.align ?? null, alignCapture: fresh ? { at: fresh.at, attitude: attitudeAt(fresh.at) } : undefined, aspect, longFov, target })
      : fu.update({ now, attitude: attitudeAt(now), headingTrusted: false, align: latest, aspect, longFov, target });
  }
  return out!;
}

test('对齐结果晚到（Worker 计算耗时）时按采集时刻的姿态配对：转动中锁定，偏差准确', () => {
  const out = runPipeline(true);
  assert.equal(out.state, 'locked');
  near(out.bias!, 30, 0.5, '偏差');
  // 对照：同一时序下把旧结果与当前姿态配对，转动造成的时差会被当成罗盘偏差（20°/s × 0.09~0.25s），锁不上或锁偏
  const naive = runPipeline(false);
  assert.ok(naive.state !== 'locked' || Math.abs(naive.bias! - 30) > 1.5, `对照组不应准确锁定，实际 ${naive.state} ${naive.bias}`);
});

test('同一个对齐结果只计入一次：调用方每帧重复传入最近一次结果，也不能凑够样本数', () => {
  const fu = new AimFusion();
  let out = null;
  // 两次真正的对齐，每次结果在随后 5 帧里被重复传入（同一个对象）
  let latest: AlignResult | null = null;
  for (let i = 0; i < 10; i++) {
    const h = 128 + Math.floor(i / 5) * 4;
    if (i % 5 === 0) latest = trueAlign(h, 1, 0.9);
    out = fu.update({ now: i * 33, attitude: { heading: h + 30, pitch: 1, roll: 0 }, headingTrusted: false, align: latest, aspect, longFov, target });
  }
  assert.notEqual(out!.state, 'locked', '两次独立对齐不足以锁定');
});

// —— 没有传感器：用画面自身的位移代替陀螺仪 ——
// 约定：镜头右转时画面内容左移，motion.dx 变小；正确的对齐结果与内容同步移动，align.dx − motion.dx 不变。
const alignAt = (dx: number, dy = 0.01, confidence = 0.6): AlignResult => ({ dx, dy, scale: 1, score: 0.82, confidence });
const motionAt = (dx: number, epoch = 0) => ({ dx, dy: 0, epoch });
const noAttitude = { attitude: null, headingTrusted: false, aspect, longFov, target };

test('没有传感器、画面静止时，单凭对齐不放行：标定表明单帧置信度分不清对准与否', () => {
  const fu = new AimFusion();
  let out = null;
  for (let i = 0; i < 30; i++) out = fu.update({ ...noAttitude, now: i * 160, align: alignAt(0.1, 0.01, 0.95), motion: motionAt(0) });
  assert.equal(out!.state, 'none');
  assert.equal(out!.align, null);
  // 没有画面位移信息（未计算或跟丢）同样不放行
  out = fu.update({ ...noAttitude, now: 5000, align: alignAt(0.1, 0.01, 0.95), motion: null });
  assert.equal(out.align, null);
});

test('没有传感器、转动中对齐与画面位移同步：锁定；之后对齐被挡住，方向仍随画面位移给出', () => {
  const fu = new AimFusion();
  const rnd = seeded(5);
  let out = null;
  let m = 0;
  for (let i = 0; i < 25; i++) {
    m = -0.12 * Math.min(1, i / 15);
    out = fu.update({ ...noAttitude, now: i * 160, align: alignAt(0.12 + m + (rnd() - 0.5) * 0.008), motion: motionAt(m) });
  }
  assert.equal(out!.state, 'align-only');
  assert.ok(fu.locked);
  near(out!.align!.dx, 0.12 + m, 0.01, '锁定后的 dx');
  // 人物走到镜头前：对齐失败，但画面位移仍在，方向继续可用
  out = fu.update({ ...noAttitude, now: 4200, align: null, motion: motionAt(-0.15) });
  near(out.align!.dx, -0.03, 0.01, '靠画面位移推算的 dx');
  // 单帧跳到另一边的对齐结果不会打断锁定（原测试的要求：单帧跳变被拦下）
  out = fu.update({ ...noAttitude, now: 4360, align: alignAt(-0.2), motion: motionAt(-0.15) });
  near(out.align!.dx, -0.03, 0.01, '跳变帧不影响输出');
  // 跟丢后进入新的跟踪段，之前的位移不可比，锁定作废
  out = fu.update({ ...noAttitude, now: 4520, align: alignAt(-0.03), motion: motionAt(0, 1) });
  assert.equal(out.align, null);
  assert.equal(fu.locked, false);
});

test('没有传感器：画面在动、对齐位置却停在原处的假匹配，不锁定', () => {
  const fu = new AimFusion();
  let out = null;
  for (let i = 0; i < 30; i++) {
    const m = -0.12 * Math.min(1, i / 15);
    out = fu.update({ ...noAttitude, now: i * 160, align: alignAt(0.05, 0.01, 0.9), motion: motionAt(m) });
  }
  assert.equal(out!.align, null);
  assert.equal(fu.locked, false);
});

test('没有传感器：随机跳动的对齐结果不锁定', () => {
  const fu = new AimFusion();
  const rnd = seeded(9);
  let out = null;
  for (let i = 0; i < 40; i++) {
    const m = -0.1 * Math.sin(i / 6);
    out = fu.update({ ...noAttitude, now: i * 160, align: alignAt((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.1, 0.7), motion: motionAt(m) });
  }
  assert.equal(out!.align, null);
});

test('没有传感器：锁定后对齐持续与锁定矛盾（锁错了或场景变了），放弃锁定重新寻找', () => {
  const fu = new AimFusion();
  let m = 0;
  for (let i = 0; i < 25; i++) {
    m = -0.12 * Math.min(1, i / 15);
    fu.update({ ...noAttitude, now: i * 160, align: alignAt(0.12 + m), motion: motionAt(m) });
  }
  assert.ok(fu.locked);
  for (let i = 25; i < 31; i++) fu.update({ ...noAttitude, now: i * 160, align: alignAt(0.12 + m + 0.2), motion: motionAt(m) });
  assert.equal(fu.locked, false);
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

/** 在 [from, to] 之间匀速转动；对齐结果始终指向 believed（一致但不一定正确），领先别处的幅度为 lead */
function pan(fu: AimFusion, from: number, to: number, believed: number, lead: number, t0: number) {
  let out = null;
  for (let i = 0; i < 20; i++) {
    const heading = from + ((to - from) * i) / 19;
    const align = { ...trueAlign(target.heading - (believed - heading), 0), lead };
    out = fu.update({ now: t0 + i * 160, attitude: { heading, pitch: 0, roll: 0 }, headingTrusted: false, align, aspect, longFov, target: { ...target, pitch: 0 } });
  }
  return out!;
}
/** believed：对齐结果认为目标所在的罗盘方向；锁定后隐含偏差 = believed − target.heading */
const believedBias = (believed: number) => angleDiff(believed, target.heading);

test('场景里相似的结构：与转动一致、但别处几乎一样贴合（不独特），不锁定', () => {
  assert.equal(pan(new AimFusion(), 100, 112, 118, 0.01, 0).state, 'searching');
  // 同样的动作，匹配足够独特就锁定
  assert.equal(pan(new AimFusion(), 100, 112, 118, 0.035, 0).state, 'locked');
});

test('先误锁在相似的结构上，之后转到真正的目标：匹配更独特，改判到正确的方向', () => {
  const fu = new AimFusion();
  const wrong = pan(fu, 95, 105, 110, 0.022, 0);
  assert.equal(wrong.state, 'locked');
  near(angleDiff(wrong.bias!, 0), believedBias(110), 1, '先锁在错误位置');
  const right = pan(fu, 145, 156, 160, 0.05, 6000);
  assert.equal(right.state, 'locked');
  near(angleDiff(right.bias!, 0), believedBias(160), 1, '改判后');
});

test('已经锁在正确的方向：之后扫过相似的结构，不会被带偏', () => {
  const fu = new AimFusion();
  pan(fu, 145, 156, 160, 0.05, 0);
  const later = pan(fu, 95, 105, 110, 0.03, 6000);
  near(angleDiff(later.bias!, 0), believedBias(160), 1, '保持原来的锁定');
});

test('没有传感器：与画面位移同步、但不独特的匹配不锁定', () => {
  const fu = new AimFusion();
  let out = null;
  for (let i = 0; i < 25; i++) {
    const m = -0.12 * Math.min(1, i / 15);
    out = fu.update({ ...noAttitude, now: i * 160, align: { ...alignAt(0.12 + m), lead: 0.01 }, motion: motionAt(m) });
  }
  assert.equal(out!.align, null);
});
