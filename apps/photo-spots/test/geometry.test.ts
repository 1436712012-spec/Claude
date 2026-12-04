// 传感器姿态、相机投影、人体模板与构图分析的测试。
// 核心物理结论「地平线穿过人物的位置 = 镜头高度」在这里用投影实测验证，引导与攻略分析都依赖它。
import test from 'node:test';
import assert from 'node:assert/strict';
import { angleDiff } from '../src/engine/angles.ts';
import type { Attitude } from '../src/engine/orientation.ts';
import {
  attitudeFromDevice,
  attitudeFromVectors,
  deviceAxes,
  deviceFromAttitude,
  forwardAngle,
} from '../src/engine/orientation.ts';
import type { CameraModel } from '../src/engine/camera.ts';
import {
  LENS_LONG_FOV,
  hfovDeg,
  horizonLine,
  horizonYAtCenter,
  makeProjector,
  projectDirection,
  vfovDeg,
} from '../src/engine/camera.ts';
import { HEAD_TOP, POSES, placeSkeleton, projectBody } from '../src/engine/body.ts';
import type { Landmark } from '../src/engine/pose.ts';
import { fitToBox, poseSimilarity, subjectMetrics } from '../src/engine/pose.ts';

const near = (actual: number, expected: number, tol: number, msg = '') =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} 期望 ${expected}±${tol}，实际 ${actual}`);
const nearVec = (a: readonly number[], b: readonly number[], tol: number, msg = '') =>
  a.forEach((v, i) => near(v, b[i], tol, `${msg}[${i}]`));

test('传感器：竖握手机面朝北，镜头朝北、水平、不歪', () => {
  const a = attitudeFromDevice({ alpha: 0, beta: 90, gamma: 0 });
  near(a.heading, 0, 1e-9);
  near(a.pitch, 0, 1e-9);
  near(a.roll, 0, 1e-9);
});

test('传感器：alpha 逆时针增加，alpha=90 时镜头朝西', () => {
  near(attitudeFromDevice({ alpha: 90, beta: 90, gamma: 0 }).heading, 270, 1e-9);
  near(attitudeFromDevice({ alpha: 270, beta: 90, gamma: 0 }).heading, 90, 1e-9);
});

test('传感器：平放时镜头朝下，向后仰过垂直 10° 时镜头上仰 10°', () => {
  near(attitudeFromDevice({ alpha: 30, beta: 0, gamma: 0 }).pitch, -90, 1e-9);
  const up = attitudeFromDevice({ alpha: 0, beta: 100, gamma: 0 });
  near(up.pitch, 10, 1e-9);
  near(up.heading, 0, 1e-9);
});

test('传感器：手机顺时针歪 10°（从屏幕看），横滚读数为 +10°', () => {
  const s = Math.sin((10 * Math.PI) / 180);
  const c = Math.cos((10 * Math.PI) / 180);
  // 面朝北竖握：设备 x 指东、y 指天、z 指向用户（南）；顶部向东倾 10°
  const att = attitudeFromVectors([0, 1, 0], [c, 0, -s], [s, 0, c]);
  near(att.roll, 10, 1e-9);
  near(att.heading, 0, 1e-9);
});

test('传感器：横屏（屏幕角度 90°）时，画面的「上」是设备的右侧', () => {
  // 横握、镜头朝北：设备顶部指向西，右侧指向天
  const dev = deviceFromAttitude({ heading: 0, pitch: 5, roll: 0 }, 90);
  const ax = deviceAxes(dev);
  const p = (5 * Math.PI) / 180;
  nearVec(ax.x, [0, -Math.sin(p), Math.cos(p)], 1e-9, '设备 x');
  nearVec(ax.y, [-1, 0, 0], 1e-9, '设备 y');
  const back = attitudeFromDevice(dev, 90);
  near(back.pitch, 5, 1e-9);
  near(back.roll, 0, 1e-9);
});

test('传感器：任意姿态 → alpha/beta/gamma → 姿态，往返一致（含横屏）', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const screen of [0, 90, 270]) {
    for (let i = 0; i < 200; i++) {
      const att: Attitude = { heading: rnd() * 360, pitch: rnd() * 160 - 80, roll: rnd() * 120 - 60 };
      const dev = deviceFromAttitude(att, screen);
      assert.ok(dev.beta >= -180 && dev.beta < 180 && dev.gamma >= -90 && dev.gamma < 90, JSON.stringify(dev));
      const back = attitudeFromDevice(dev, screen);
      near(forwardAngle(att, back), 0, 1e-6, '镜头方向');
      near(angleDiff(back.roll, att.roll), 0, 1e-6, '横滚');
    }
  }
});

const portrait = (over: Partial<CameraModel> = {}): CameraModel => ({
  heading: 0, pitch: 0, roll: 0, height: 1.3, aspect: 3 / 4, longFov: LENS_LONG_FOV[1], ...over,
});

test('相机：1x 镜头长边视场约 67°；竖拍时长边在竖直方向', () => {
  near(LENS_LONG_FOV[1], 67.3, 0.2);
  near(LENS_LONG_FOV[0.5], 106.1, 0.3);
  const p = portrait();
  near(vfovDeg(p), LENS_LONG_FOV[1], 1e-9);
  near(hfovDeg(p), 53.0, 0.2);
  const l = portrait({ aspect: 4 / 3 });
  near(hfovDeg(l), LENS_LONG_FOV[1], 1e-9);
});

test('相机：正前方的点投在画面中心，高出镜头的点在中心上方', () => {
  const cam = portrait();
  const project = makeProjector(cam);
  const c = project([0, 10, 1.3])!;
  near(c.x, 0.5, 1e-9);
  near(c.y, 0.5, 1e-9);
  const above = project([0, 10, 2.3])!;
  assert.ok(above.y < 0.5);
  const east = project([1, 10, 1.3])!;
  assert.ok(east.x > 0.5, '镜头朝北时，东边的点在画面右侧');
  assert.equal(project([0, -5, 1.3]), null, '身后的点不可见');
});

test('相机：抬头时地平线下移；顺时针歪手机时地平线向逆时针歪（右端偏高）', () => {
  near(horizonYAtCenter(portrait()), 0.5, 1e-9);
  assert.ok(horizonYAtCenter(portrait({ pitch: 10 })) > 0.6);
  const level = horizonLine(portrait())!;
  near(level.yLeft, 0.5, 1e-9);
  near(level.yRight, 0.5, 1e-9);
  const tilted = horizonLine(portrait({ roll: 10 }))!;
  assert.ok(tilted.yRight < tilted.yLeft, JSON.stringify(tilted));
  // 太阳等远处目标：正前方 10° 高的方向在中心上方
  assert.ok(projectDirection(portrait(), 0, 10)!.y < 0.5);
});

/** 把一个人放在镜头正前方 d 米、面朝镜头 */
function personInFront(cam: CameraModel, d: number, pose: keyof typeof POSES = 'stand', dx = 0) {
  const h = (cam.heading * Math.PI) / 180;
  const e = Math.sin(h) * d + Math.cos(h) * dx;
  const n = Math.cos(h) * d - Math.sin(h) * dx;
  const world = placeSkeleton(POSES[pose], { e, n, facing: cam.heading + 180 });
  return { world, ...projectBody(world, cam)! };
}

test('构图：由关键点推算的头顶与脚底，和三维投影的真实位置相差不到 1.5% 画面高', () => {
  const cam = portrait();
  const { landmarks, headTop, world } = personInFront(cam, 4);
  const m = subjectMetrics(landmarks, cam.aspect)!;
  near(m.headTop, headTop.y, 0.015, '头顶');
  const ground = makeProjector(cam)([world[0][0], world[0][1], 0])!;
  near(m.feetBottom, ground.y, 0.015, '脚底');
  near(m.cx, 0.5, 0.01, '中线');
  assert.equal(m.feetInFrame, true);
  assert.equal(m.cutAt, null);
  near(m.shoulderTilt, 0, 0.5);
  assert.ok(world[HEAD_TOP][2] > 1.6);
});

test('物理规律：镜头水平时，地平线正好穿过人物身上与镜头等高的位置', () => {
  for (const height of [0.45, 0.9, 1.3, 1.75]) {
    const cam = portrait({ height });
    const { landmarks, headTop, world } = personInFront(cam, 5);
    const m = subjectMetrics(landmarks, cam.aspect)!;
    // 取头顶正下方的地面点，保证比较的是同一条竖直线段
    const [e, n] = world[HEAD_TOP];
    const groundY = makeProjector(cam)([e, n, 0])!.y;
    const fraction = (groundY - horizonYAtCenter(cam)) / (groundY - headTop.y);
    near(fraction * 1.65, height, 1e-6, `镜头高 ${height} 米`);
    // 用关键点推算的头顶/脚底同样成立，误差来自头顶估计
    near(((m.feetBottom - horizonYAtCenter(cam)) / m.height) * 1.65, height, 0.06, `关键点推算 ${height} 米`);
  }
});

test('物理规律：镜头上仰 10° 时该规律仍近似成立（透视使误差增大到约 10 厘米）', () => {
  const cam = portrait({ height: 0.5, pitch: 10, longFov: LENS_LONG_FOV[0.5] });
  const { landmarks } = personInFront(cam, 3);
  const m = subjectMetrics(landmarks, cam.aspect)!;
  near(((m.feetBottom - horizonYAtCenter(cam)) / m.height) * 1.65, 0.5, 0.12);
});

test('构图：脚在画外时按腿长估算脚底；画面下沿切在膝盖处会被识别', () => {
  const cam = portrait({ pitch: 12 });
  const { landmarks } = personInFront(cam, 2.2);
  const m = subjectMetrics(landmarks, cam.aspect)!;
  assert.equal(m.feetInFrame, false, `脚底 ${m.feetBottom}`);
  assert.ok(m.feetBottom > 1);
  // 平移画面让膝盖正好落在下沿
  const { landmarks: lm2 } = personInFront(portrait(), 4);
  const kneeY = lm2[25].y;
  const shifted = lm2.map((l) => ({ ...l, y: l.y + (0.995 - kneeY), visibility: l.y + (0.995 - kneeY) > 1.01 ? 0.1 : 0.98 }));
  assert.equal(subjectMetrics(shifted, cam.aspect)!.cutAt, 'knee');
});

test('构图：肩膀或髋部不可见时不做分析', () => {
  const { landmarks } = personInFront(portrait(), 4);
  const hidden = landmarks.map((l, i) => (i === 11 ? { ...l, visibility: 0.1 } : l));
  assert.equal(subjectMetrics(hidden, 0.75), null);
  assert.equal(subjectMetrics(null, 0.75), null);
});

test('姿势：同一姿势相似度为 1；站立与张开双臂差异明显', () => {
  const cam = portrait();
  const stand = personInFront(cam, 4, 'stand').landmarks;
  const open = personInFront(cam, 4, 'open-arms').landmarks;
  near(poseSimilarity(stand, stand, cam.aspect).score, 1, 1e-9);
  const diff = poseSimilarity(stand, open, cam.aspect);
  assert.ok(diff.score < 0.6, `站立 vs 张开双臂 ${diff.score}`);
  assert.ok(diff.worstLimb !== null && diff.worstLimb <= 3, '差异最大的应是手臂');
  // 距离不同（人物大小不同）不影响姿势相似度
  near(poseSimilarity(personInFront(cam, 7, 'stand').landmarks, stand, cam.aspect).score, 1, 0.03);
});

test('姿势：左右镜像的迈步姿势同样算对，并标记为镜像', () => {
  const cam = portrait();
  const stride = personInFront(cam, 4, 'stride').landmarks;
  const swap: Record<number, number> = {};
  for (let i = 1; i <= 32; i++) {
    if (i >= 11) swap[i] = i % 2 ? i + 1 : i - 1;
  }
  const mirrored: Landmark[] = stride.map((_, i) => {
    const src = stride[swap[i] ?? i];
    return { ...src, x: 1 - src.x };
  });
  const r = poseSimilarity(mirrored, stride, cam.aspect);
  assert.equal(r.mirrored, true);
  assert.ok(r.score > 0.97, String(r.score));
});

test('构图：参考骨架可以整体缩放平移到指定的头顶、脚底与中线位置', () => {
  const cam = portrait();
  const { landmarks, headTop } = personInFront(cam, 4);
  const fitted = fitToBox(landmarks, headTop.y, { cx: 0.33, top: 0.3, bottom: 0.92 }, cam.aspect);
  const m = subjectMetrics(fitted, cam.aspect)!;
  near(m.cx, 0.33, 0.005);
  near(m.feetBottom, 0.92, 0.005);
  near(m.headTop, 0.3, 0.02);
});

test('镜头换算：0.5x 机位换成 1x 时人物距离按视场比例放大，画面中的人物大小基本不变', async () => {
  const { adaptSpecForLens, buildTarget } = await import('../src/engine/shot.ts');
  const { BUND } = await import('../src/data/spots.ts');
  const spec = BUND.cards.find((c) => c.id === 'long-legs')!.spec;
  const a = adaptSpecForLens(spec, 1);
  assert.equal(a.lens, 1);
  assert.ok(a.subject!.distance > spec.subject!.distance * 1.8, String(a.subject!.distance));
  const t0 = buildTarget(spec).subject!;
  const t1 = buildTarget(a).subject!;
  const h0 = t0.bottom - t0.top;
  const h1 = t1.bottom - t1.top;
  assert.ok(Math.abs(h1 - h0) / h0 < 0.2, `大小 ${h0.toFixed(3)} → ${h1.toFixed(3)}`);
  assert.equal(adaptSpecForLens(spec, 0.5), spec, '同一镜头原样返回');
});
