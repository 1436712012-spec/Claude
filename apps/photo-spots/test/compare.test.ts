// 复盘对照台的标注：用虚拟世界摆出「照着机位卡拍对了」与几种典型的拍偏，
// 检查箭头方向、大小比例、地平线高低与读数说明都和实际偏差一致，容差内不画箭头、不出读数。
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CameraModel } from '../src/engine/camera.ts';
import { compareMarks, coverLoss, fitRect, splitFromPointer, toFrame } from '../src/engine/compare.ts';
import { assess } from '../src/engine/guidance.ts';
import { buildTarget, cameraForSpec, observeWorld } from '../src/engine/shot.ts';
import { BUND } from '../src/data/spots.ts';

const card = BUND.cards.find((c) => c.id === 'long-legs')!;
const target = buildTarget(card.spec);

function shoot(cam: Partial<CameraModel>, distanceScale = 1) {
  const s = card.spec.subject!;
  const world = {
    camera: { ...cameraForSpec(card.spec), ...cam },
    compassBias: 0,
    subject: { distance: s.distance * distanceScale, offset: s.offset, from: s.pose, to: s.pose, blend: 1 },
    anchorHeading: target.heading,
  };
  const obs = observeWorld(world, { sensors: true, headingTrusted: true });
  return { assessment: assess(target, obs), pose: obs.pose };
}

test('对照台：照着机位卡拍对了，参考与照片重合，不画箭头也没有读数', () => {
  const { assessment, pose } = shoot({});
  const m = compareMarks(target, assessment, pose);
  assert.equal(m.move, null);
  assert.deepEqual(m.notes, []);
  assert.ok(m.sizeRatio !== null && Math.abs(m.sizeRatio - 1) < 0.02, `大小比 ${m.sizeRatio}`);
  assert.ok(m.target.pose && m.shot.pose, '两套骨架都要画');
  assert.equal(m.target.span!.cx, target.subject!.cx);
  assert.equal(m.matched, true, '图例据此显示「和参考基本重合」');
  assert.equal(m.shot.horizonTilt === 0, true, '没有横滚，地平线是平的');
});

test('对照台：镜头往右偏了 12°，人物落在画面偏左，箭头指向右边并说明「更右」', () => {
  const { assessment, pose } = shoot({ heading: card.spec.heading + 12 });
  const m = compareMarks(target, assessment, pose);
  assert.ok(m.move, '超出位置容差要画箭头');
  assert.ok(m.move.to.x > m.move.from.x, '从照片位置指向参考位置');
  assert.ok(m.shot.span!.cx < m.target.span!.cx);
  assert.ok(m.notes.some((n) => /更右/.test(n)), m.notes.join('；'));
  assert.ok(m.notes.includes('镜头应向左转 12°'), `方向读数与转动方向一致：${m.notes.join('；')}`);
  assert.ok(m.notes.indexOf('镜头应向左转 12°') < m.notes.findIndex((n) => /更右/.test(n)), '先说转镜头，再说人物位置');
  assert.equal(m.matched, false);
});

test('对照台：人站得太近拍大了，读数给出大了多少；站远拍小了也一样', () => {
  const near = compareMarks(target, ...args(shoot({}, 0.7)));
  assert.ok(near.sizeRatio! > 1.3, `大小比 ${near.sizeRatio}`);
  assert.ok(near.notes.some((n) => /^人物大了 \d+%$/.test(n)), near.notes.join('；'));
  const far = compareMarks(target, ...args(shoot({}, 1.5)));
  assert.ok(far.sizeRatio! < 0.75, `大小比 ${far.sizeRatio}`);
  assert.ok(far.notes.some((n) => /^人物小了 \d+%$/.test(n)), far.notes.join('；'));
});

test('对照台：镜头上仰 10°，照片里的地平线比参考低，读数说「地平线低了」', () => {
  assert.notEqual(target.horizonY, null, '这个机位能看到地平线');
  const m = compareMarks(target, ...args(shoot({ pitch: card.spec.pitch + 10 })));
  assert.ok(m.horizonShift! > 0.05, `地平线差 ${m.horizonShift}`);
  assert.ok(m.notes.some((n) => /地平线低了/.test(n)), m.notes.join('；'));
  const down = compareMarks(target, ...args(shoot({ pitch: card.spec.pitch - 10 })));
  assert.ok(down.notes.some((n) => /地平线高了/.test(n)), down.notes.join('；'));
});

test('对照台：照片里没有检测到人，或机位不要求人物，只比地平线，不画人物箭头', () => {
  const { assessment } = shoot({ pitch: card.spec.pitch + 10 });
  const noBody = compareMarks(target, { ...assessment, subject: null }, null);
  assert.equal(noBody.move, null);
  assert.equal(noBody.sizeRatio, null);
  assert.equal(noBody.shot.span, null);
  assert.ok(noBody.target.span, '参考里的人物位置照样画出来，提醒这里该有人');
  assert.equal(noBody.notes[0], '照片里没有检测到完整的人物', '人物缺席是最先要说的');
  assert.ok(noBody.notes.some((n) => /地平线/.test(n)));
  // 看不到地平线的纯风景机位：俯仰偏差没有标注能体现，改成直接说角度
  const scenery = compareMarks({ ...target, subject: null, horizonY: null }, assessment, null);
  assert.equal(scenery.target.span, null);
  assert.equal(scenery.horizonShift, null);
  assert.deepEqual(scenery.notes, ['镜头应下压 10°']);
  assert.equal(scenery.matched, false, '没有可比的标注时不说「基本重合」');
});

test('对照台：横竖拍反时只提示横竖，不比大小、不画箭头，也不算「重合」', () => {
  const portrait = cameraForSpec(card.spec).aspect;
  assert.ok(portrait < 1, '这个机位是竖拍');
  const { assessment, pose } = shoot({ aspect: 1 / portrait });
  const m = compareMarks(target, assessment, pose);
  assert.equal(m.orientationMismatch, true);
  assert.deepEqual(m.notes, ['横竖拍反了：这个机位要竖着拍']);
  assert.equal(m.move, null);
  assert.equal(m.sizeRatio, null);
  assert.equal(m.horizonShift, null);
  assert.equal(m.matched, false);
  assert.ok(m.target.pose, '参考骨架仍然画在参考图自己的区域里');
});

test('对照台：手机歪了，照片里的地平线按相反方向倾斜；没有传感器时画平线', () => {
  const m = compareMarks(target, ...args(shoot({ roll: 6 })));
  assert.equal(m.shot.horizonTilt, -6);
  const { assessment } = shoot({});
  assert.equal(compareMarks(target, { ...assessment, roll: null }, null).shot.horizonTilt, 0);
});

test('对照台：参考图在画框里的显示区域——居中裁切时超出画框，完整显示时留出黑边', () => {
  // 3:4 竖拍参考放进 4:3 横拍画框
  const cover = fitRect(3 / 4, 4 / 3, 'cover');
  assert.deepEqual(cover, { x: 0, y: (1 - 16 / 9) / 2, w: 1, h: 16 / 9 });
  const contain = fitRect(3 / 4, 4 / 3, 'contain');
  assert.deepEqual(contain, { x: (1 - 9 / 16) / 2, y: 0, w: 9 / 16, h: 1 });
  // 宽参考放进窄画框
  assert.deepEqual(fitRect(16 / 9, 4 / 3, 'cover'), { x: (1 - 4 / 3) / 2, y: 0, w: 4 / 3, h: 1 });
  assert.deepEqual(fitRect(16 / 9, 4 / 3, 'contain'), { x: 0, y: (1 - 0.75) / 2, w: 1, h: 0.75 });
  assert.deepEqual(fitRect(0, 4 / 3, 'cover'), { x: 0, y: 0, w: 1, h: 1 }, '参考图还没加载完时按铺满处理');
  // 参考图正中心永远落在画框正中心；参考图左上角在完整显示时落在黑边内侧
  assert.deepEqual(toFrame({ x: 0.5, y: 0.5 }, contain), { x: 0.5, y: 0.5 });
  assert.deepEqual(toFrame({ x: 0, y: 0 }, contain), { x: (1 - 9 / 16) / 2, y: 0 });
});

test('对照台：参考图与照片比例不同时算出裁掉的比例；分割线位置夹在两端余量之内', () => {
  assert.equal(coverLoss(3 / 4, 3 / 4), 0);
  assert.ok(Math.abs(coverLoss(9 / 16, 3 / 4) - 0.25) < 1e-9, '竖屏截图对照 3:4 照片，裁掉四分之一');
  assert.equal(coverLoss(0, 1), 0, '尺寸未知时不报');
  assert.equal(splitFromPointer(150, 100, 200), 0.25);
  assert.equal(splitFromPointer(50, 100, 200), 0.02, '拖出左边界');
  assert.equal(splitFromPointer(400, 100, 200), 0.98, '拖出右边界');
  assert.equal(splitFromPointer(10, 0, 0), 0.5, '尺寸还没算出来时居中');
});

function args(r: ReturnType<typeof shoot>): [ReturnType<typeof shoot>['assessment'], ReturnType<typeof shoot>['pose']] {
  return [r.assessment, r.pose];
}

test('引导放行的俯仰偏差，复盘不再挑错；超出放行范围才说', async () => {
  const { SPOTS } = await import('../src/data/spots.ts');
  for (const spot of SPOTS)
    for (const card of spot.cards) {
      const t = buildTarget(card.spec);
      const at = (off: number) => {
        const camera = { ...cameraForSpec(card.spec), pitch: card.spec.pitch + off };
        const s = card.spec.subject!;
        const obs = observeWorld({ camera, compassBias: 0, anchorHeading: card.spec.heading, subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 } }, { sensors: true, headingTrusted: true });
        const a = assess(t, obs);
        const m = compareMarks(t, a, null);
        return { ok: a.factors.find((f) => f.key === 'aim')!.ok, move: m.move, notes: m.notes.filter((n) => n.startsWith('地平线')) };
      };
      for (const off of [-2.9, 2.9]) {
        const r = at(off);
        assert.equal(r.ok, true, `${card.id} 偏 ${off}°，引导应放行`);
        assert.deepEqual(r.notes, [], `${card.id} 偏 ${off}°`);
        assert.equal(r.move, null, `${card.id} 偏 ${off}°，不该画挪动箭头`);
      }
      // 差到引导也不放行的程度，复盘必须指出来（超广角下同样的角度在画面里移动更小，给足余量）
      assert.equal(at(10).notes.length, 1, `${card.id} 偏 10°`);
    }
});
