// 引导引擎测试：单项指令的方向与数量、优先级、会话防抖与自动连拍，
// 以及闭环测试——让一个「只会照做、手会抖」的虚拟游客跟着指令走，验证三张演示机位卡都能收敛到自动连拍。
import test from 'node:test';
import assert from 'node:assert/strict';
import { angleDiff } from '../src/engine/angles.ts';
import { LENS_LONG_FOV, focalY, projectDirection } from '../src/engine/camera.ts';
import type { Assessment, Instruction, Observation, ShotTarget } from '../src/engine/guidance.ts';
import { GuidanceSession, PHONE_HEIGHT_M, assess } from '../src/engine/guidance.ts';
import type { VirtualWorld } from '../src/engine/shot.ts';
import { buildTarget, cameraForSpec, observeWorld } from '../src/engine/shot.ts';
import { initialWorld, stepWorld } from '../src/engine/autopilot.ts';
import { subjectMetrics } from '../src/engine/pose.ts';
import { BUND, SPOTS } from '../src/data/spots.ts';

const near = (a: number, b: number, tol: number, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 期望 ${b}±${tol}，实际 ${a}`);
const cards = BUND.cards;
/** 全部景点的机位卡：新增景点时自动纳入构图与闭环检查 */
const allCards = SPOTS.flatMap((s) => s.cards);
const skyline = cards.find((c) => c.id === 'skyline')!;
const longLegs = cards.find((c) => c.id === 'long-legs')!;
const sunrise = cards.find((c) => c.id === 'sunrise')!;

/** 与目标完全一致的虚拟现场 */
function perfectWorld(target: ShotTarget, specCard = skyline): VirtualWorld {
  const s = specCard.spec.subject!;
  return {
    camera: cameraForSpec(specCard.spec),
    compassBias: 0,
    subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 },
    anchorHeading: target.heading,
  };
}
const observe = (w: VirtualWorld, extra: Partial<Observation> = {}) => ({
  ...observeWorld(w, { sensors: true, headingTrusted: true }),
  ...extra,
});
const withCamera = (w: VirtualWorld, cam: Partial<VirtualWorld['camera']>): VirtualWorld => ({ ...w, camera: { ...w.camera, ...cam } });
const withSubject = (w: VirtualWorld, s: Partial<NonNullable<VirtualWorld['subject']>>): VirtualWorld => ({ ...w, subject: { ...w.subject!, ...s } });

test('机位卡：所有景点的目标人形都完整落在画面内（头顶留白、脚不被裁）', () => {
  for (const card of allCards) {
    const t = buildTarget(card.spec);
    assert.ok(t.subject, card.id);
    assert.ok(t.subject!.top > 0.04 && t.subject!.bottom < 0.97, `${card.id}: ${t.subject!.top} ~ ${t.subject!.bottom}`);
    assert.ok(t.subject!.cx > 0.15 && t.subject!.cx < 0.85, `${card.id}: cx=${t.subject!.cx}`);
  }
});

test('机位卡「大长腿」的说法成立：腿在画面中的占比明显超过真实比例，而齐胸平拍接近真实比例', () => {
  const legShare = (card: typeof skyline) => {
    const t = buildTarget(card.spec);
    const lm = t.subject!.pose!;
    const hipY = (lm[23].y + lm[24].y) / 2;
    return (t.subject!.bottom - hipY) / (t.subject!.bottom - t.subject!.top);
  };
  const real = 0.92 / 1.65; // 模板中髋高 / 身高
  const legs = legShare(longLegs);
  const flat = legShare(skyline);
  assert.ok(legs > real + 0.08, `大长腿机位腿占比 ${legs.toFixed(3)}，真实 ${real.toFixed(3)}`);
  near(flat, real, 0.05, '齐胸平拍腿占比');
});

test('完全对准时：各项达标、总分接近满分、指令为「别动」', () => {
  const t = buildTarget(skyline.spec);
  const a = assess(t, observe(perfectWorld(t)));
  assert.equal(a.ready, true, JSON.stringify(a.factors.filter((f) => !f.ok)));
  assert.ok(a.total > 0.97, String(a.total));
  assert.equal(a.instruction.key, 'hold');
  assert.equal(a.stage, 'ready');
  near(a.cameraHeight!, PHONE_HEIGHT_M.chest, 0.1, '由地平线推算的镜头高度');
});

test('横竖拿反时，第一条指令是把手机转过来', () => {
  const t = buildTarget(skyline.spec);
  const w = withCamera(perfectWorld(t), { aspect: 3 / 4, heading: t.heading + 30 });
  const a = assess(t, observe(w));
  assert.equal(a.instruction.key, 'orientation');
  assert.equal(a.instruction.text, '把手机横过来');
  assert.equal(a.ready, false);
});

test('没到机位时先引导走过去，方向与距离来自定位', () => {
  const t = buildTarget(skyline.spec);
  const a = assess(t, observe(perfectWorld(t), { toStand: { meters: 42, bearing: 47, accuracy: 8, radius: 15 } }));
  assert.equal(a.instruction.key, 'walk-东北');
  assert.match(a.instruction.text, /向东北走 42 米/);
  assert.equal(a.stage, 'arrive');
});

test('方向偏左 20°：提示向右转约 20°；偏下 12°：提示抬高（按罗盘与陀螺仪）', () => {
  const t = buildTarget(skyline.spec);
  const left = assess(t, observe(withCamera(perfectWorld(t), { heading: t.heading - 20 })));
  assert.equal(left.instruction.key, 'turn-right');
  near(left.instruction.action.amount, 20, 0.01);
  assert.equal(left.aimError!.source, 'sensor');
  const low = assess(t, observe(withCamera(perfectWorld(t), { pitch: t.pitch - 12 })));
  assert.equal(low.instruction.key, 'tilt-up');
  near(low.instruction.action.amount, 12, 0.01);
});

test('画面对齐优先于罗盘：参考内容偏右 10% 画面宽时提示向右转，角度按焦距换算', () => {
  const t = buildTarget(skyline.spec);
  // 罗盘读数偏了 40°（未校准），但画面对齐可信
  const w = { ...perfectWorld(t), compassBias: 40 };
  const a = assess(t, observe(w, { align: { dx: 0.1, dy: 0, scale: 1, score: 0.9, confidence: 0.8 } }));
  assert.equal(a.aimError!.source, 'align');
  const f = focalY({ aspect: 4 / 3, longFov: LENS_LONG_FOV[1] });
  near(a.aimError!.heading, (Math.atan((0.1 * 4) / 3 / f) * 180) / Math.PI, 1e-9);
  assert.equal(a.instruction.key, 'turn-right');
});

test('罗盘不可信且画面对不上时，不瞎指方向，而是让用户慢慢扫视', () => {
  const t = buildTarget(skyline.spec);
  const a = assess(t, { ...observeWorld(perfectWorld(t), { sensors: true, headingTrusted: false }) });
  assert.equal(a.instruction.key, 'aim-search');
  assert.equal(a.factors.find((f) => f.key === 'aim')!.available, false);
  assert.equal(a.ready, false);
});

test('手机顺时针歪了 6°：提示逆时针转回来', () => {
  const t = buildTarget(skyline.spec);
  const a = assess(t, observe(withCamera(perfectWorld(t), { roll: 6 })));
  assert.equal(a.instruction.key, 'roll-ccw');
  near(a.instruction.action.amount, -6, 1e-9);
});

test('人物偏左 0.5 米：提示让 TA 往右挪，并给出接近 0.5 米的距离', () => {
  const t = buildTarget(skyline.spec);
  const w = withSubject(perfectWorld(t), { offset: skyline.spec.subject!.offset - 0.5 });
  const a = assess(t, observe(w));
  assert.equal(a.instruction.key, 'subject-右');
  near(a.instruction.action.amount, 0.5, 0.12, '挪动距离');
  assert.match(a.instruction.text, /右手边挪约 50 厘米/);
});

test('人物远了 2 米：提示让 TA 往前走约 2 米', () => {
  const t = buildTarget(skyline.spec);
  const w = withSubject(perfectWorld(t), { distance: skyline.spec.subject!.distance + 2 });
  const a = assess(t, observe(w));
  assert.equal(a.instruction.key, 'subject-forward');
  near(a.instruction.action.amount, -2, 0.4, '前进距离');
});

test('蹲拍机位却站着拍：由地平线推算出镜头太高，提示放低到膝盖', () => {
  const t = buildTarget(longLegs.spec);
  const w = withCamera(perfectWorld(t, longLegs), { height: PHONE_HEIGHT_M.chest });
  const a = assess(t, observe(w));
  near(a.cameraHeight!, PHONE_HEIGHT_M.chest, 0.15, '推算镜头高度');
  // 镜头升高后人物位置、大小也会变，但都排在「手机高度」之前；只要求最终落到放低手机
  const order: string[] = [];
  let world = w;
  for (let i = 0; i < 400 && !order.includes('height-lower'); i++) {
    const r = assess(t, observe(world));
    if (order.at(-1) !== r.instruction.key) order.push(r.instruction.key);
    world = stepWorld(world, r.instruction.action, t, 0.1, { gain: 1, tremor: 0 });
  }
  assert.ok(order.includes('height-lower'), order.join(' → '));
});

test('姿势不对：要求张开双臂却自然站立，提示摆姿势并点出差异最大的是手臂', () => {
  const t = buildTarget(sunrise.spec);
  const w = withSubject(perfectWorld(t, sunrise), { from: 'stand', to: 'stand' });
  const a = assess(t, observe(w));
  assert.equal(a.instruction.key, 'pose');
  assert.equal(a.instruction.text, '姿势：张开双臂');
  assert.match(a.instruction.detail, /注意(左|右)(上臂|前臂)/);
});

test('人物远了又偏：先调远近再调左右，因为距离一变画面中的左右位置也会变', () => {
  const t = buildTarget(skyline.spec);
  const w = withSubject(perfectWorld(t), { distance: skyline.spec.subject!.distance + 2, offset: skyline.spec.subject!.offset - 0.6 });
  assert.equal(assess(t, observe(w)).instruction.key, 'subject-forward');
});

test('构图：一只脚伸出画面时判定为脚被裁，而不是只看画内那只脚', () => {
  const t = buildTarget(longLegs.spec);
  // 人再近 0.4 米：迈出的前脚出画
  const w = withSubject(perfectWorld(t, longLegs), { distance: longLegs.spec.subject!.distance - 0.4 });
  const m = subjectMetrics(observe(w).pose, 3 / 4)!;
  assert.equal(m.feetInFrame, false, `脚底 ${m.feetBottom}`);
});

test('人不在画面里：提示请 TA 走到虚线位置，此时不计算人物相关分项', () => {
  const t = buildTarget(skyline.spec);
  const a = assess(t, observe({ ...perfectWorld(t), subject: null }));
  assert.equal(a.instruction.key, 'find-subject');
  assert.equal(a.subject, null);
  assert.equal(a.cameraHeight, null);
});

test('没有任何传感器时（桌面浏览器），水平一项不参与评分，靠画面对齐照样能达标', () => {
  const t = buildTarget(skyline.spec);
  const obs: Observation = { ...observeWorld(perfectWorld(t), { sensors: false, headingTrusted: false }), align: { dx: 0, dy: 0, scale: 1, score: 0.95, confidence: 0.9 } };
  const a = assess(t, obs);
  assert.equal(a.factors.find((f) => f.key === 'level')!.available, false);
  assert.equal(a.ready, true);
  near(a.cameraHeight!, PHONE_HEIGHT_M.chest, 0.1, '用参考图地平线 + 对齐偏移推算镜头高度');
});

test('就地练习、没有传感器：不要求取景方向，也不提示去对参考轮廓；人物到位即可连拍', () => {
  const t = buildTarget(skyline.spec);
  // 背景与参考无关：完全没有对齐结果
  const obs: Observation = { ...observeWorld(perfectWorld(t), { sensors: false, headingTrusted: false }), align: null, practice: true };
  const a = assess(t, obs);
  const aim = a.factors.find((f) => f.key === 'aim')!;
  assert.equal(aim.available, false);
  assert.ok(!a.pending.some((i) => i.key === 'aim-search'), '练习时不应要求对参考轮廓');
  assert.equal(a.ready, true);
  // 同样的观测换成现场模式：必须对上参考，不能放行
  const site = assess(t, { ...obs, practice: false });
  assert.equal(site.ready, false);
  assert.equal(site.instruction.key, 'aim-search');
});

test('就地练习、有传感器：朝向偏多少都不管，俯仰仍要练到位', () => {
  const t = buildTarget(sunrise.spec);
  const w = perfectWorld(t, sunrise);
  // 朝向偏了 120°、罗盘也不可信：练习时都无所谓
  const turned = withCamera(w, { heading: w.camera.heading + 120 });
  const ok = assess(t, { ...observeWorld(turned, { sensors: true, headingTrusted: false }), practice: true });
  assert.equal(ok.factors.find((f) => f.key === 'aim')!.ok, true);
  assert.ok(!ok.pending.some((i) => i.factor === 'aim'));
  // 镜头压得太低 15°：要提示抬高
  const low = withCamera(turned, { pitch: w.camera.pitch - 15 });
  const a = assess(t, { ...observeWorld(low, { sensors: true, headingTrusted: false }), practice: true });
  assert.equal(a.factors.find((f) => f.key === 'aim')!.ok, false);
  assert.equal(a.instruction.key, 'tilt-up');
});

// —————— 会话 ——————

/** 构造一帧评估结果：key 为首选指令，also 为同时仍需执行的其他指令 */
const ins = (key: string, ready = false): Instruction =>
  ({ key, factor: ready ? 'ready' : 'aim', text: key, detail: '', speech: key, magnitude: 0, action: { kind: 'hold', amount: 0 } }) as Instruction;
const fake = (key: string, ready = false, also: string[] = []): Assessment =>
  ({
    factors: [], total: ready ? 0.95 : 0.5, stage: ready ? 'ready' : 'frame', ready, subject: null, horizonY: null, roll: null, cameraHeight: null, aimError: null,
    instruction: ins(key, ready),
    pending: ready ? [] : [key, ...also].map((k) => ins(k)),
  }) as Assessment;

test('会话防抖：两条都仍然有效的指令交替排第一时，新指令持续 350ms 才替换，提示不闪烁', () => {
  const s = new GuidanceSession();
  assert.equal(s.update(fake('turn-left', false, ['tilt-up']), 0).instruction.key, 'turn-left');
  for (let t = 50; t <= 1000; t += 50) {
    const a = (t / 50) % 2 ? fake('tilt-up', false, ['turn-left']) : fake('turn-left', false, ['tilt-up']);
    assert.equal(s.update(a, t).instruction.key, 'turn-left', `t=${t}`);
  }
  s.update(fake('tilt-up', false, ['turn-left']), 1050);
  assert.equal(s.update(fake('tilt-up', false, ['turn-left']), 1350).instruction.key, 'turn-left');
  assert.equal(s.update(fake('tilt-up', false, ['turn-left']), 1400).instruction.key, 'tilt-up');
});

test('会话：旧指令一旦不再需要（已对准，或转过头要反向）立即撤下，避免用户照着旧提示继续转', () => {
  const s = new GuidanceSession();
  s.update(fake('turn-left', false, ['tilt-up']), 0);
  assert.equal(s.update(fake('tilt-up'), 50).instruction.key, 'tilt-up', '左右已对准，立即换成下一条');
  assert.equal(s.update(fake('tilt-down'), 100).instruction.key, 'tilt-down', '抬过头了，立即反向');
});

test('会话：旧指令仍有效但被防抖保留时，显示的数值随实际偏差更新', () => {
  const s = new GuidanceSession();
  const withAmount = (key: string, amount: number) => ({ ...ins(key), action: { kind: 'turn' as const, amount } });
  s.update({ ...fake('turn-left'), instruction: withAmount('turn-left', -12), pending: [withAmount('turn-left', -12)] }, 0);
  const r = s.update({ ...fake('tilt-up'), pending: [ins('tilt-up'), withAmount('turn-left', -5)] }, 50);
  assert.equal(r.instruction.key, 'turn-left');
  assert.equal(r.instruction.action.amount, -5);
});

test('会话：达标保持 600ms 触发一次连拍，之后冷却 4 秒；中途失去达标会重新计时', () => {
  const s = new GuidanceSession();
  const bursts: number[] = [];
  const run = (from: number, to: number, ready: boolean) => {
    for (let t = from; t <= to; t += 50) if (s.update(fake(ready ? 'hold' : 'turn-left', ready), t).events.some((e) => e.type === 'burst')) bursts.push(t);
  };
  run(0, 400, true);
  run(450, 500, false); // 抖了一下：计时清零
  run(550, 1100, true);
  assert.deepEqual(bursts, [], '550ms 重新开始计时，1100ms 时还不到 600ms');
  run(1150, 5800, true);
  assert.deepEqual(bursts, [1150, 5750], '1150ms 首次连拍；冷却到 5150ms 后重新计时，再保持 600ms');
});

test('会话：达标后切到后台、过一阵回来，不能凭旧计时立刻连拍；打断后要重新保持 600ms', () => {
  const s = new GuidanceSession();
  const burstAt = (t: number) => s.update(fake('hold', true), t).events.some((e) => e.type === 'burst');
  assert.equal(burstAt(0), false, '开始保持');
  assert.equal(burstAt(300), false);
  // 页面切到后台 30 秒（这期间没有任何帧）；回来时先打断
  s.interrupt();
  assert.equal(s.holdProgress(30000), 0, '快门圈清零');
  assert.equal(burstAt(30000), false, '回来的第一帧不能连拍');
  assert.equal(burstAt(30400), false);
  assert.equal(burstAt(30650), true, '重新保持满 600ms 才连拍');
});

test('会话：语音不重复轰炸——同一指令 6 秒内只说一次，换指令至少间隔 2.2 秒', () => {
  const s = new GuidanceSession({ switchDelay: 0 });
  const spoken: [number, string][] = [];
  for (let t = 0; t <= 12000; t += 100) {
    const key = t < 3000 ? 'turn-left' : 'tilt-up';
    for (const e of s.update(fake(key), t).events) if (e.type === 'speak') spoken.push([t, e.text!]);
  }
  assert.deepEqual(spoken.map(([, x]) => x), ['turn-left', 'tilt-up', 'tilt-up']);
  assert.ok(spoken[1][0] >= 3000 && spoken[2][0] - spoken[1][0] >= 6000, JSON.stringify(spoken));
});

// —————— 闭环 ——————

function seeded(seed: number) {
  return () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
}

/** 让虚拟游客跟着指令走，返回首次连拍的时间与经历的指令序列 */
function runLoop(target: ShotTarget, world0: VirtualWorld, opts: { trusted: boolean; withAlign: boolean; seed: number; gain?: number }) {
  const session = new GuidanceSession();
  const random = seeded(opts.seed);
  let world = world0;
  const keys: string[] = [];
  for (let t = 0; t <= 90000; t += 100) {
    let obs = observeWorld(world, { sensors: true, headingTrusted: opts.trusted });
    if (opts.withAlign) {
      // 理想化的画面对齐：参考图中心对应的方向在实时画面中的位置
      const p = projectDirection(world.camera, target.heading, target.pitch);
      const visible = p && Math.abs(p.x - 0.5) < 0.5 && Math.abs(p.y - 0.5) < 0.5 && Math.abs(angleDiff(world.camera.roll, 0)) < 20;
      obs = { ...obs, align: visible ? { dx: p.x - 0.5, dy: p.y - 0.5, scale: 1, score: 0.9, confidence: 0.8 } : null };
    }
    const a = assess(target, obs);
    const { instruction, events } = session.update(a, t);
    if (keys.at(-1) !== instruction.key) keys.push(instruction.key);
    if (events.some((e) => e.type === 'burst')) return { t, keys, world, a };
    world = stepWorld(world, instruction.action, target, 0.1, { random, gain: opts.gain });
  }
  return { t: null, keys, world, a: null };
}

for (const card of allCards) {
  test(`闭环：机位卡「${card.title}」——从「横竖拿反、方向偏、手机歪、人未入画」出发，照指令操作能触发自动连拍`, () => {
    const target = buildTarget(card.spec);
    for (const seed of [1, 2, 3]) {
      const r = runLoop(target, initialWorld(target), { trusted: true, withAlign: false, seed });
      assert.ok(r.t !== null, `seed ${seed} 未收敛：${r.keys.join(' → ')}`);
      assert.ok(r.t! < 60000, `seed ${seed} 用时 ${r.t}ms`);
      assert.ok(r.keys.length < 30, `指令切换过多（可能来回摆动）：${r.keys.join(' → ')}`);
      assert.equal(r.keys[0], 'orientation');
      // 收敛时人物确实在目标位置
      const m = subjectMetrics(observeWorld(r.world, { sensors: true, headingTrusted: true }).pose, r.world.camera.aspect)!;
      near(m.cx, target.subject!.cx, target.tolerance.position + 0.02, 'cx');
    }
  });
}

test('闭环：罗盘偏了 35° 且不可信时，靠画面对齐同样能收敛，并且对准的是真实方向而非罗盘读数', () => {
  const target = buildTarget(skyline.spec);
  const world0 = { ...initialWorld(target), compassBias: 35 };
  const r = runLoop(target, world0, { trusted: false, withAlign: true, seed: 5 });
  assert.ok(r.t !== null, r.keys.join(' → '));
  near(angleDiff(r.world.camera.heading, target.heading), 0, target.tolerance.heading + 0.5, '真实朝向');
});

test('闭环：执行打折扣（每次只做到六成）的用户也能收敛，只是慢一些', () => {
  const target = buildTarget(longLegs.spec);
  const r = runLoop(target, initialWorld(target), { trusted: true, withAlign: false, seed: 9, gain: 0.6 });
  assert.ok(r.t !== null, r.keys.join(' → '));
});
