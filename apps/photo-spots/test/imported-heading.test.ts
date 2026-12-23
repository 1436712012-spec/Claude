// 导入的参考图没有朝向信息：手机罗盘再可信，也不能拿来和参考图「比方向」。
// 走取景页实际使用的流水线，覆盖安卓（绝对朝向，标为可信）与 iOS（相对朝向，不可信）两种手机。
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAD } from '../src/engine/angles.ts';
import type { AlignResult } from '../src/engine/align.ts';
import { focalY } from '../src/engine/camera.ts';
import { GuidePipeline, type StepOutput } from '../src/engine/pipeline.ts';
import { targetFromReference, type ReferenceAnalysis } from '../src/engine/reference.ts';
import { buildTarget } from '../src/engine/shot.ts';
import { GOLDEN_GATE } from '../src/data/spots.ts';

const aspect = 4 / 3;
const longFov = 67.3;
const f = focalY({ aspect, longFov });
/** 只有背景的参考图：不含人物，专注检查方向 */
const analysis = { orientation: 'landscape', horizon: { y: 0.5 }, pitch: 0, subject: null, pose: null, cameraHeight: null, phoneHeight: null } as unknown as ReferenceAnalysis;
const imported = targetFromReference(analysis, 1);

/** 参考图实际拍摄方向是罗盘 137°，手机从 heading 看过去时，正确的对齐结果 */
const SCENE = 137;
function alignAt(heading: number): AlignResult {
  return { dx: (Math.tan((SCENE - heading) / RAD) * f) / aspect, dy: 0, scale: 1, score: 0.85, confidence: 0.7 };
}

function run(pipe: GuidePipeline, trusted: boolean, heading: (i: number) => number, n: number, withAlign: boolean, from = 0): StepOutput {
  let out!: StepOutput;
  for (let i = from; i < from + n; i++) {
    const now = i * 170;
    const attitude = { heading: heading(i), pitch: 0, roll: 0 };
    out = pipe.step({ now, attitude, headingTrusted: trusted, aspect, longFov, pose: null, toStand: null, vision: withAlign ? { align: alignAt(attitude.heading), motion: null, capture: { at: now, attitude } } : null });
  }
  return out;
}

for (const [phone, trusted] of [['安卓（罗盘可信）', true], ['iOS（只有相对朝向）', false]] as const) {
  test(`导入的参考图，${phone}：还没对上轮廓时提示慢慢转动寻找，不按罗盘指方向`, () => {
    const out = run(new GuidePipeline(imported), trusted, () => 120, 20, false);
    assert.equal(out.fused.state, 'searching');
    assert.equal(out.assessment.aimError, null, '没有对上之前不知道该往哪转');
    assert.equal(out.instruction.key, 'aim-search', `实际指令「${out.instruction.text}」`);
  });

  test(`导入的参考图，${phone}：转动中对上轮廓后锁定，给出的转向以参考图为准`, () => {
    const pipe = new GuidePipeline(imported);
    // 从左侧 17° 处慢慢向右转到还差 8°
    const out = run(pipe, trusted, (i) => 120 + Math.min(9, i * 0.6), 24, true);
    assert.equal(out.fused.state, 'locked');
    assert.ok(Math.abs(out.assessment.aimError!.heading - 8) < 0.5, `还差 ${out.assessment.aimError!.heading.toFixed(1)}°，应为 8°`);
    assert.equal(out.instruction.key, 'turn-right');
  });
}

test('编辑精选机位有真实朝向：罗盘可信时照常直接指方向，不受影响', () => {
  const target = buildTarget(GOLDEN_GATE.cards[0].spec);
  const out = run(new GuidePipeline(target), true, () => target.heading - 30, 20, false);
  assert.equal(out.fused.state, 'sensor-only');
  assert.equal(Math.round(out.assessment.aimError!.heading), 30);
});

const still = { heading: 40, pitch: 0, roll: 0 };
/** 传感器或参考轮廓缺失时走一步，返回最终显示的指令 */
function settle(pipe: GuidePipeline, attitude: typeof still | null): StepOutput {
  let out!: StepOutput;
  for (let i = 0; i < 30; i++) out = pipe.step({ now: i * 170, attitude, headingTrusted: false, aspect, longFov, pose: null, toStand: null, vision: null });
  return out;
}

test('iPhone 在编辑精选机位的现场：没有轮廓可比，提示对准地标校准，而不是贴合并不存在的轮廓', () => {
  const target = { ...buildTarget(GOLDEN_GATE.cards[0].spec), aimCue: { kind: 'landmark' as const, name: GOLDEN_GATE.landmark.name } };
  const portrait = target.orientation === 'portrait';
  const pipe = new GuidePipeline(target);
  let out!: StepOutput;
  for (let i = 0; i < 30; i++) out = pipe.step({ now: i * 170, attitude: still, headingTrusted: false, aspect: portrait ? 3 / 4 : 4 / 3, longFov, pose: null, toStand: null, vision: null });
  assert.equal(out.instruction.key, 'aim-calibrate', out.instruction.text);
  assert.ok(out.instruction.text.includes(GOLDEN_GATE.landmark.name));
});

test('参考图轮廓太少、无从比对方向：其余到位后请用户自己确认，且绝不自动连拍', () => {
  const pipe = new GuidePipeline({ ...imported, aimCue: { kind: 'photo' } });
  const out = settle(pipe, still);
  assert.equal(out.instruction.key, 'aim-confirm', out.instruction.text);
  assert.equal(out.assessment.ready, false);
  assert.equal(Math.round(out.assessment.total * 100), 100, '无法判断的方向不扣分，否则永远到不了高分');
  // 手机歪着时先提示摆正，确认方向排在最后
  const tilted = settle(new GuidePipeline({ ...imported, aimCue: { kind: 'photo' } }), { ...still, roll: 12 });
  assert.equal(tilted.instruction.key, 'roll-ccw');
});

test('拒绝了方向权限：地标校准做不了，退为由用户确认方向', () => {
  const out = settle(new GuidePipeline({ ...imported, headingUnknown: undefined, aimCue: { kind: 'landmark', name: '大桥' } }), null);
  assert.equal(out.instruction.key, 'aim-confirm');
});

test('参考图没有地平线（城市街景）且是仰拍：俯仰也未知，不能拿占位的 0 否决对齐，照样能锁定', () => {
  const city = targetFromReference({ ...analysis, horizon: null, pitch: null }, 1);
  const pipe = new GuidePipeline(city);
  // 参考图实际仰角 14°；手机同样举着仰拍，从左侧慢慢转过来，画面上下已对齐（dy = 0）
  let out!: StepOutput;
  for (let i = 0; i < 24; i++) {
    const now = i * 170;
    const attitude = { heading: 120 + Math.min(9, i * 0.6), pitch: 14, roll: 0 };
    out = pipe.step({ now, attitude, headingTrusted: false, aspect, longFov, pose: null, toStand: null, vision: { align: alignAt(attitude.heading), motion: null, capture: { at: now, attitude } } });
  }
  assert.equal(out.fused.state, 'locked');
  assert.ok(Math.abs(out.assessment.aimError!.pitch) < 0.5, `上下已对齐，不应提示抬头或低头，实际差 ${out.assessment.aimError!.pitch.toFixed(1)}°`);
  // 就地练习没有背景可比：俯仰未知时不评判手机角度，而不是要求端平
  const practice = new GuidePipeline(city, { practice: true });
  const p = practice.step({ now: 0, attitude: { heading: 0, pitch: 14, roll: 0 }, headingTrusted: false, aspect, longFov, pose: null, toStand: null, vision: null });
  assert.equal(p.assessment.aimError, null);
});

test('参考图有地平线：俯仰已知，与重力测得的俯仰相差过大的对齐仍然被否决', () => {
  const pipe = new GuidePipeline(imported);
  for (let i = 0; i < 24; i++) {
    const now = i * 170;
    const attitude = { heading: 120 + Math.min(9, i * 0.6), pitch: 14, roll: 0 };
    const out = pipe.step({ now, attitude, headingTrusted: false, aspect, longFov, pose: null, toStand: null, vision: { align: alignAt(attitude.heading), motion: null, capture: { at: now, attitude } } });
    assert.notEqual(out.fused.state, 'locked');
  }
});

test('方向还没确定时不显示高分：手机端平也不是「已经对准」', () => {
  const searching = settle(new GuidePipeline(imported), still);
  assert.equal(searching.instruction.key, 'aim-search');
  assert.ok(searching.assessment.total < 0.5, `总分 ${Math.round(searching.assessment.total * 100)}`);
  // 就地练习不比对方向，不因此扣分
  const practice = settle(new GuidePipeline({ ...imported, pitchUnknown: true }, { practice: true }), still);
  assert.equal(Math.round(practice.assessment.total * 100), 100);
});
