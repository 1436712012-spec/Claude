// 视觉里程计的测试：缓慢平移时累计位移准确（跨多个关键帧不漂移），画面突变时报告跟丢并开始新的跟踪段。
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareLive, type GrayImage } from '../src/engine/align.ts';
import { VisualMotion } from '../src/engine/motion.ts';

const W = 96;
const H = 64;

/** 一幅比画面宽 2 倍的「全景」：随机亮块 + 几条竖线和斜线，模拟有纹理的风景 */
function panorama(seed: number): { w: number; h: number; data: Float32Array } {
  const w = W * 3;
  const h = H;
  const data = new Float32Array(w * h).fill(120);
  let s = seed;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  for (let k = 0; k < 70; k++) {
    const cx = rnd() * w;
    const cy = rnd() * h;
    const r = 2 + rnd() * 5;
    const v = rnd() > 0.5 ? 220 : 30;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) data[y * w + x] = v;
  }
  for (let k = 0; k < 12; k++) {
    const x0 = rnd() * w;
    const lean = (rnd() - 0.5) * 0.6;
    for (let y = 0; y < h; y++) {
      const x = Math.round(x0 + y * lean);
      if (x >= 0 && x < w) data[y * w + x] = 15;
    }
  }
  return { w, h, data };
}

/** 从全景中截取一帧：offset 为画面左缘在全景中的位置（以画面宽度为单位，可为小数） */
function frameAt(p: { w: number; h: number; data: Float32Array }, offset: number): GrayImage {
  const data = new Float32Array(W * H);
  const x0 = offset * W;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // 线性插值，模拟亚像素的平移
      const fx = x0 + x;
      const i = Math.floor(fx);
      const t = fx - i;
      const a = p.data[y * p.w + Math.min(p.w - 1, i)];
      const b = p.data[y * p.w + Math.min(p.w - 1, i + 1)];
      data[y * W + x] = a * (1 - t) + b * t;
    }
  }
  return { w: W, h: H, data };
}

const near = (a: number, b: number, tol: number, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 期望 ${b}±${tol}，实际 ${a}`);

test('视觉里程计：镜头缓慢右转 25% 画面宽（跨多个关键帧），累计位移误差小于 2 个像素', () => {
  const p = panorama(7);
  const vm = new VisualMotion();
  let last = null;
  // 每步移动 0.6 个像素，共 40 步 = 24 像素 = 0.25 画面宽；镜头右转时内容左移，dx 为负
  for (let k = 0; k <= 40; k++) {
    const g = frameAt(p, 0.5 + (k * 0.25) / 40);
    last = vm.update(g, prepareLive(g));
    assert.ok(last, `第 ${k} 帧不应跟丢`);
  }
  near(last!.dx, -0.25, 2 / W, '累计 dx');
  near(last!.dy, 0, 2 / H, '累计 dy');
  assert.equal(last!.epoch, 0);
});

test('视觉里程计：来回转动后回到起点，累计位移回到 0 附近（关键帧接力不累积漂移）', () => {
  const p = panorama(11);
  const vm = new VisualMotion();
  const path = [...Array(30).keys()].map((k) => 0.15 * Math.sin((k / 29) * Math.PI * 2));
  let last = null;
  for (const o of path) {
    const g = frameAt(p, 0.6 + o);
    last = vm.update(g, prepareLive(g));
  }
  assert.ok(last);
  near(last!.dx, -path[path.length - 1], 2 / W, '回到起点');
});

test('视觉里程计：画面突然换成另一处风景，报告跟丢并开始新的跟踪段', () => {
  const a = panorama(3);
  const b = panorama(99);
  const vm = new VisualMotion();
  const g0 = frameAt(a, 0.5);
  assert.deepEqual(vm.update(g0, prepareLive(g0)), { dx: 0, dy: 0, epoch: 0 });
  const g1 = frameAt(b, 1.2);
  assert.equal(vm.update(g1, prepareLive(g1)), null, '突变帧应报告跟丢');
  const g2 = frameAt(b, 1.2);
  const r = vm.update(g2, prepareLive(g2));
  assert.ok(r);
  assert.equal(r!.epoch, 1, '新的跟踪段');
  near(r!.dx, 0, 1e-9);
});

test('视觉里程计：没有边缘的纯色画面无法跟踪', () => {
  const vm = new VisualMotion();
  const flat = { w: W, h: H, data: new Float32Array(W * H).fill(128) };
  assert.equal(vm.update(flat, prepareLive(flat)), null);
});

test('视觉里程计：重置后开始新的跟踪段，位移从 0 起算且编号不同，融合不会把前后两段混在一起', () => {
  const p = panorama(5);
  const vm = new VisualMotion();
  let r = null;
  for (let k = 0; k <= 10; k++) {
    const g = frameAt(p, 0.5 + k * 0.01);
    r = vm.update(g, prepareLive(g));
  }
  assert.ok(r && r.dx < -0.05, '重置前已有累计位移');
  const before = r!.epoch;
  vm.reset();
  const g = frameAt(p, 0.9);
  const after = vm.update(g, prepareLive(g));
  assert.ok(after);
  assert.deepEqual({ dx: after!.dx, dy: after!.dy }, { dx: 0, dy: 0 });
  assert.notEqual(after!.epoch, before, '重置后必须是新的跟踪段');
});
