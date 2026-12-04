// 参考图分析（攻略截图 → 机位参数）与拍后复盘的测试。
// 关键的往返验证：用已知镜头高度「拍」一张合成参考图，再从图里把镜头高度推算回来。
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GrayImage } from '../src/engine/align.ts';
import { horizonYAtCenter } from '../src/engine/camera.ts';
import type { CameraModel } from '../src/engine/camera.ts';
import { LENS_LONG_FOV } from '../src/engine/camera.ts';
import { POSES, placeSkeleton, projectBody } from '../src/engine/body.ts';
import { assess } from '../src/engine/guidance.ts';
import type { Assessment } from '../src/engine/guidance.ts';
import { analyzeReference, detectHorizon, nearestPhoneHeight, targetFromReference } from '../src/engine/reference.ts';
import type { Capture } from '../src/engine/review.ts';
import { pickBest, reviewShot } from '../src/engine/review.ts';
import { buildTarget, cameraForSpec, observeWorld, subjectPlacement } from '../src/engine/shot.ts';
import { BUND } from '../src/data/spots.ts';

const near = (a: number, b: number, tol: number, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 期望 ${b}±${tol}，实际 ${a}`);

/** 合成「海边」参考图：天空、海面（带波纹）、倾斜的海天线，人物区域涂成深色 */
function seascape(w: number, h: number, horizonY: number, angleDeg: number, person?: { x0: number; x1: number; y0: number; y1: number }): GrayImage {
  const data = new Float32Array(w * h);
  const slope = Math.tan((angleDeg * Math.PI) / 180);
  let seed = 5;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const line = horizonY * h + (x - w / 2) * slope;
      let v = y < line ? 190 - (y / h) * 40 : 80 + 18 * Math.sin(y * 0.9 + x * 0.15) + rnd() * 30;
      if (person && x >= person.x0 * w && x <= person.x1 * w && y >= person.y0 * h && y <= person.y1 * h) v = 30;
      data[y * w + x] = v;
    }
  }
  return { w, h, data };
}

test('地平线：能找到倾斜 2° 的海天线，位置误差小于 1.5% 画面高', () => {
  const r = detectHorizon(seascape(160, 120, 0.58, 2))!;
  assert.ok(r, '应检测到地平线');
  near(r.y, 0.58, 0.015, 'y');
  near(r.angle, 2, 0.6, '角度');
  assert.ok(r.coverage > 0.8);
});

test('地平线：被人物挡住一段时仍能检测到（人物区域被屏蔽）', () => {
  const person = { x0: 0.4, x1: 0.55, y0: 0.2, y1: 0.95 };
  const img = seascape(160, 120, 0.62, -1, person);
  const mask = new Uint8Array(160 * 120);
  for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) if (x >= 0.38 * 160 && x <= 0.57 * 160 && y >= 0.18 * 120) mask[y * 160 + x] = 1;
  const r = detectHorizon(img, mask)!;
  near(r.y, 0.62, 0.015);
  near(r.angle, -1, 0.6);
});

test('地平线：人物张开双臂挡住六成画面宽度时，仍能靠两侧露出的海天线检测到', () => {
  // 真实照片里复现过的漏检：瑜伽「战士式」双臂展开，屏蔽区占了画面宽度的 59%
  const w = 160;
  const h = 120;
  const person = { x0: 0.22, x1: 0.78, y0: 0.35, y1: 0.95 };
  const img = seascape(w, h, 0.64, 0, person);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x >= 0.2 * w && x <= 0.8 * w && y >= 0.33 * h) mask[y * w + x] = 1;
  const r = detectHorizon(img, mask);
  assert.ok(r, '两侧露出的海天线足以确定地平线');
  near(r.y, 0.64, 0.015);
  near(r.angle, 0, 0.6);
});

test('地平线：另一侧被人物挡住、只在一侧露出的水平线，不会被当成地平线', () => {
  // 放宽「可见列数」之后的反例：线再密，横向跨度不够也不算横贯画面
  const w = 160;
  const h = 120;
  const data = new Float32Array(w * h).fill(200);
  for (let y = Math.round(0.5 * h); y < h; y++) for (let x = 0; x < 0.3 * w; x++) data[y * w + x] = 70;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = Math.floor(0.3 * w); x < w; x++) mask[y * w + x] = 1;
  assert.equal(detectHorizon({ w, h, data }, mask), null);
});

test('地平线：城市楼群只有零散的水平边，不会被误认为地平线', () => {
  const w = 160;
  const h = 120;
  const data = new Float32Array(w * h).fill(200);
  const tops = [0.3, 0.45, 0.25, 0.5, 0.35, 0.42, 0.28, 0.55];
  for (let b = 0; b < tops.length; b++) {
    for (let y = Math.round(tops[b] * h); y < h; y++) for (let x = b * 20 + 2; x < b * 20 + 18; x++) data[y * w + x] = 60 + b * 10;
  }
  assert.equal(detectHorizon({ w, h, data }), null);
});

test('往返：用 1.0 米高的镜头「拍」一张参考图，分析结果推算回约 1.0 米、归为「齐腰」', () => {
  for (const [height, pitch] of [[1.0, 3], [0.5, 8], [1.35, -2]] as const) {
    const cam: CameraModel = { heading: 0, pitch, roll: 0, height, aspect: 3 / 4, longFov: LENS_LONG_FOV[1] };
    const world = placeSkeleton(POSES.stand, subjectPlacement(0, 5, 0.6));
    const pose = projectBody(world, cam)!.landmarks;
    const w = 120;
    const h = 160;
    const xs = pose.map((l) => l.x);
    const ys = pose.map((l) => l.y);
    const img = seascape(w, h, horizonYAtCenter(cam), 0, {
      x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys) - 0.05, y1: Math.max(...ys),
    });
    const r = analyzeReference(img, pose, 1);
    assert.ok(r.horizon, `${height} 米：应检测到地平线`);
    near(r.pitch!, pitch, 1.2, `${height} 米：俯仰`);
    near(r.cameraHeight!, height, 0.15, `${height} 米：镜头高度`);
    assert.equal(r.orientation, 'portrait');
    assert.ok(r.sceneEdges.length > 40, '应提取到场景轮廓点');
  }
  assert.equal(nearestPhoneHeight(1.02), 'waist');
  assert.equal(nearestPhoneHeight(0.4), 'squat');
});

test('参考图草稿：照着分析结果站好、画面对齐后即判定为可以拍', () => {
  const cam: CameraModel = { heading: 0, pitch: 3, roll: 0, height: 1.0, aspect: 3 / 4, longFov: LENS_LONG_FOV[1] };
  const pose = projectBody(placeSkeleton(POSES['open-arms'], subjectPlacement(0, 6, -0.5)), cam)!.landmarks;
  const img = seascape(120, 160, horizonYAtCenter(cam), 0);
  const r = analyzeReference(img, pose, 1);
  const target = targetFromReference(r, 1);
  assert.equal(target.phoneHeight, 'waist');
  const a = assess(target, {
    attitude: { heading: 123, pitch: 3, roll: 0 }, headingTrusted: false, frameAspect: 3 / 4, longFov: LENS_LONG_FOV[1],
    pose, align: { dx: 0, dy: 0, scale: 1, score: 0.9, confidence: 0.8 }, toStand: null,
  });
  assert.equal(a.ready, true, JSON.stringify(a.factors.filter((f) => !f.ok)));
});

test('参考图：没有人物、没有地平线时给出说明，而不是编造参数', () => {
  const data = new Float32Array(120 * 90).fill(128);
  const r = analyzeReference({ w: 120, h: 90, data }, null);
  assert.equal(r.subject, null);
  assert.equal(r.cameraHeight, null);
  assert.equal(r.phoneHeight, null);
  assert.ok(r.notes.some((n) => n.includes('地平线')));
  assert.ok(r.notes.some((n) => n.includes('人物')));
});

// —————— 复盘 ——————

const card = BUND.cards.find((c) => c.id === 'long-legs')!;
const target = buildTarget(card.spec);
function captureWith(cam: Partial<CameraModel>, sharpness: number, light: Capture['light'] = 'back'): Capture {
  const s = card.spec.subject!;
  const world = {
    camera: { ...cameraForSpec(card.spec), ...cam },
    compassBias: 0,
    subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 },
    anchorHeading: target.heading,
  };
  const assessment: Assessment = assess(target, observeWorld(world, { sensors: true, headingTrusted: true }));
  return { at: 0, assessment, sharpness, light };
}

test('选片：总分相近时挑更清晰的；明显更好的构图胜过略清晰的', () => {
  const good = captureWith({}, 400);
  const blurry = captureWith({}, 120);
  assert.equal(pickBest([blurry, good]), 1);
  const tilted = captureWith({ roll: 8 }, 450);
  assert.equal(pickBest([tilted, good]), 1);
  assert.equal(pickBest([]), -1);
});

test('复盘：蹲拍机位站着拍，唯一建议是放低手机，并说明腿会更长', () => {
  const r = reviewShot([captureWith({ height: 1.3 }, 400)], { target, lightIntent: 'any', nextWindowText: null })!;
  assert.match(r.tip, /放低/);
  assert.match(r.tip, /腿/);
  assert.equal(r.items.find((i) => i.key === 'height')!.status, 'poor');
});

test('复盘：照片糊了时优先提示拿稳，而不是谈构图', () => {
  const r = reviewShot([captureWith({ height: 1.3 }, 20)], { target, lightIntent: 'any', nextWindowText: null })!;
  assert.match(r.tip, /糊/);
  assert.equal(r.items.find((i) => i.key === 'sharp')!.status, 'poor');
});

test('复盘：构图全部到位但光线不对时，建议换个时间来，并给出时间窗', () => {
  const r = reviewShot([captureWith({}, 400, 'side')], { target, lightIntent: 'front', nextWindowText: '今天 17:42–18:20' })!;
  assert.match(r.tip, /今天 17:42–18:20/);
  assert.equal(r.items.find((i) => i.key === 'light')!.status, 'fair');
  assert.ok(r.score >= 90, String(r.score));
});
