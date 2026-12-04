// 画面对齐的测试：用程序生成的「天际线」场景，构造平移、缩放、遮挡、明暗变化的实时画面，检验能否找回偏移量。
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GrayImage } from '../src/engine/align.ts';
import {
  alignEdges,
  distanceTransform,
  edgeMap,
  edgePoints,
  grayFromRGBA,
  prepareLive,
  resizeGray,
  sharpness,
} from '../src/engine/align.ts';

const W = 80;
const H = 106;

/** 参考场景（归一化坐标）：天空、江面、一排高低不同的楼、一座带球体的塔、两根灯柱 */
function scene(x: number, y: number): number {
  if (x < 0 || x > 1 || y < 0 || y > 1) return 120;
  const buildings: [number, number, number][] = [
    [0.05, 0.14, 0.42], [0.16, 0.22, 0.36], [0.25, 0.31, 0.45], [0.55, 0.62, 0.3], [0.64, 0.72, 0.4], [0.75, 0.86, 0.33],
  ];
  const towerX = 0.43;
  if (Math.abs(x - towerX) < 0.012 && y > 0.12 && y < 0.58) return 60;
  if (Math.hypot((x - towerX) * 0.75, y - 0.3) < 0.035) return 230;
  if (Math.hypot((x - towerX) * 0.75, y - 0.45) < 0.05) return 210;
  for (const [x0, x1, top] of buildings) if (x > x0 && x < x1 && y > top && y < 0.58) return 70 + ((x0 * 300) % 40);
  if (y >= 0.58 && y < 0.62) return 90; // 江堤
  if (y >= 0.62) return 40 + 20 * Math.sin(y * 60); // 江面
  if ((Math.abs(x - 0.2) < 0.008 || Math.abs(x - 0.8) < 0.008) && y > 0.66) return 200; // 灯柱
  return 170 + 60 * (1 - y); // 天空渐变
}

function render(dx: number, dy: number, s: number, opts: { gain?: number; bias?: number; noise?: number; occlude?: boolean } = {}): GrayImage {
  const data = new Float32Array(W * H);
  let seed = 11;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const qx = (i + 0.5) / W;
      const qy = (j + 0.5) / H;
      // 实时画面像素 q 对应参考场景中的 p：q = 0.5 + s(p-0.5) + d
      let v = scene(0.5 + (qx - 0.5 - dx) / s, 0.5 + (qy - 0.5 - dy) / s);
      if (opts.occlude && Math.hypot((qx - 0.3) * 1.3, qy - 0.7) < 0.2) v = 25; // 人物遮挡
      v = v * (opts.gain ?? 1) + (opts.bias ?? 0) + rnd() * (opts.noise ?? 0);
      data[j * W + i] = Math.max(0, Math.min(255, v));
    }
  }
  return { w: W, h: H, data };
}

const REF = edgePoints(edgeMap(render(0, 0, 1)), W, H);
const near = (a: number, b: number, tol: number, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 期望 ${b}±${tol}，实际 ${a}`);

test('距离变换：Chamfer 3-4 距离，水平 3 格为 3，对角 2 格约 2.67', () => {
  const w = 9;
  const e = new Uint8Array(w * w);
  e[4 * w + 4] = 1;
  const d = distanceTransform(e, w, w);
  near(d[4 * w + 4], 0, 1e-9);
  near(d[4 * w + 7], 3, 1e-6);
  near(d[6 * w + 6], 8 / 3, 1e-6);
});

test('边缘：屏蔽区内不产生边缘点；纯色画面没有边缘', () => {
  const img = render(0, 0, 1);
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) mask[y * W + x] = 1;
  const pts = edgePoints(edgeMap(img, { mask }), W, H);
  for (let i = 0; i < pts.length; i += 2) assert.ok(pts[i] >= 0.5, `x=${pts[i]}`);
  const flat = { w: W, h: H, data: new Float32Array(W * H).fill(128) };
  assert.equal(edgePoints(edgeMap(flat), W, H).length, 0);
  assert.ok(REF.length >= 200, `参考边缘点 ${REF.length / 2}`);
});

test('对齐：画面整体右移 8%、上移 5% 时能找回偏移（误差不到 1.5 像素）', () => {
  const r = alignEdges(REF, prepareLive(render(0.08, -0.05, 1)));
  near(r.dx, 0.08, 1.5 / W, 'dx');
  near(r.dy, -0.05, 1.5 / H, 'dy');
  near(r.scale, 1, 0.025, 'scale');
  assert.ok(r.score > 0.8 && r.confidence > 0.6, JSON.stringify(r));
});

test('对齐：同时有缩放（走近了 8%）也能找回', () => {
  const r = alignEdges(REF, prepareLive(render(-0.04, 0.03, 1.08)));
  near(r.scale, 1.08, 0.025, 'scale');
  near(r.dx, -0.04, 2 / W, 'dx');
  near(r.dy, 0.03, 2 / H, 'dy');
});

test('对齐：人物遮挡一部分场景、整体变暗且有噪声时仍然有效', () => {
  const r = alignEdges(REF, prepareLive(render(0.06, 0.02, 1, { occlude: true, gain: 0.6, bias: 30, noise: 12 })));
  near(r.dx, 0.06, 2 / W, 'dx');
  near(r.dy, 0.02, 2 / H, 'dy');
  assert.ok(r.confidence > 0.4, JSON.stringify(r));
});

test('对齐：完全不同的画面置信度很低，不会给出误导性的提示', () => {
  let seed = 3;
  const data = new Float32Array(W * H);
  // 随机斑块：有边缘，但和参考场景无关
  for (let k = 0; k < 40; k++) {
    seed = (seed * 48271) % 2147483647;
    const cx = (seed % 1000) / 1000;
    seed = (seed * 48271) % 2147483647;
    const cy = (seed % 1000) / 1000;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x / W - cx, y / H - cy) < 0.05) data[y * W + x] = 200;
  }
  const unrelated = alignEdges(REF, prepareLive({ w: W, h: H, data }));
  const related = alignEdges(REF, prepareLive(render(0.02, 0.01, 1)));
  assert.ok(unrelated.confidence < 0.35, `无关画面置信度 ${unrelated.confidence}`);
  assert.ok(related.confidence > unrelated.confidence + 0.3, `${related.confidence} vs ${unrelated.confidence}`);
});

/** 3×3 盒式模糊，重复 k 次 */
function blur(img: GrayImage, k: number): GrayImage {
  let cur = img;
  for (let t = 0; t < k; t++) {
    const out = new Float32Array(cur.data);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        let s = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += cur.data[(y + j) * W + x + i];
        out[y * W + x] = s / 9;
      }
    }
    cur = { w: W, h: H, data: out };
  }
  return cur;
}

test('清晰度：模糊后的画面方差拉普拉斯明显变小', () => {
  const sharp = render(0, 0, 1);
  const blurred = blur(sharp, 2);
  assert.ok(sharpness(sharp) > sharpness(blurred) * 3, `${sharpness(sharp)} vs ${sharpness(blurred)}`);
});

test('灰度换算与缩小：RGBA 转亮度，区域平均保持整体亮度', () => {
  const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
  const g = grayFromRGBA(rgba, 2, 2);
  near(g.data[0], 76.245, 1e-3);
  near(g.data[3], 255, 1e-3);
  const small = resizeGray(g, 1, 1);
  near(small.data[0], (g.data[0] + g.data[1] + g.data[2] + g.data[3]) / 4, 1e-3);
});
