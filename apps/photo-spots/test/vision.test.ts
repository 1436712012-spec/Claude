// 视觉计算客户端的测试：Worker 异步返回时，结果要与采集时刻配对、旧结果作废、忙时跳帧；
// Worker 出错、卡死或不可用时退回主线程，计算结果与 Worker 内一致。
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignEdges, edgeMap, edgePoints, prepareLive, type GrayImage } from '../src/engine/align.ts';
import { VisionCore, type VisionRequest, type VisionResult } from '../src/engine/vision.ts';
import { VisionClient, type WorkerLike } from '../src/platform/vision.ts';

const W = 96;
const H = 64;

/** 有几栋「楼」和一条地平线的画面，offset 为内容的水平平移（像素） */
function scene(offset: number): GrayImage {
  const data = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x - offset;
      let v = y < 40 ? 190 : 70;
      if (u > 15 && u < 25 && y > 14 && y < 40) v = 40;
      if (u > 48 && u < 54 && y > 6 && y < 40) v = 55;
      if (u > 70 && u < 82 && y > 22 && y < 40) v = 35;
      data[y * W + x] = v;
    }
  }
  return { w: W, h: H, data };
}

const REF = edgePoints(edgeMap(scene(0)), W, H);

/** 模拟 Worker：消息先排队，flush 时才在「另一个线程」里处理并回传，与真实的异步时序一致 */
class FakeWorker implements WorkerLike {
  onmessage: ((e: { data: VisionResult }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  terminated = false;
  queue: VisionRequest[] = [];
  transfers: Transferable[][] = [];
  private core = new VisionCore();
  postMessage(msg: VisionRequest, transfer: Transferable[] = []): void {
    this.queue.push(msg);
    this.transfers.push(transfer);
  }
  flush(): void {
    for (const m of this.queue.splice(0)) {
      const r = this.core.handle(m);
      if (r) this.onmessage?.({ data: r });
    }
  }
  terminate(): void {
    this.terminated = true;
  }
}

function setup() {
  let t = 1000;
  const fw = new FakeWorker();
  const client = new VisionClient(() => fw, () => t);
  return { fw, client, advance: (ms: number) => (t += ms), now: () => t };
}

test('视觉内核：对齐结果与直接调用 alignEdges 一致；不需要位移时不跑里程计；没有参考时不对齐', () => {
  const core = new VisionCore();
  const g = scene(6);
  assert.equal(core.handle({ type: 'ref', edges: REF }), null);
  const r = core.handle({ type: 'frame', seq: 1, gray: g, motion: false })!;
  assert.deepEqual(r.align, alignEdges(REF, prepareLive(g)));
  assert.equal(r.motion, null);
  assert.ok(r.ms >= 0);
  core.handle({ type: 'ref', edges: null });
  const r2 = core.handle({ type: 'frame', seq: 2, gray: g, motion: true })!;
  assert.equal(r2.align, null);
  assert.deepEqual(r2.motion, { dx: 0, dy: 0, epoch: 0 });
});

test('视觉客户端：结果异步到达后带回采集时刻与当时的姿态，只能取走一次；在途时拒绝新帧', () => {
  const { fw, client, advance } = setup();
  assert.equal(client.mode, 'worker');
  client.setRef(REF);
  const g = scene(5);
  const buffer = g.data.buffer;
  const capture = { at: 1000, attitude: { heading: 120, pitch: 2, roll: 0 } };
  assert.equal(client.submit(g, capture, true), true);
  assert.ok(fw.transfers.at(-1)!.includes(buffer), '灰度帧的内存应转移给 Worker，不复制');
  assert.equal(client.busy, true);
  assert.equal(client.submit(scene(6), { at: 1010, attitude: null }, true), false, '在途时应跳过新帧而不是排队');
  assert.equal(client.take(), null, '结果尚未返回');
  advance(80);
  fw.flush();
  const out = client.take();
  assert.ok(out);
  assert.deepEqual(out!.capture, capture);
  assert.ok(out!.align && out!.align.dx > 0.03, `内容右移 5 像素，实际 dx=${out!.align?.dx}`);
  assert.deepEqual(out!.motion, { dx: 0, dy: 0, epoch: 0 });
  assert.equal(client.take(), null, '同一结果只返回一次');
  assert.equal(client.busy, false);
});

test('视觉客户端：换参考或重置之前发出的帧，结果晚到也作废', () => {
  const { fw, client } = setup();
  client.setRef(REF);
  client.submit(scene(5), { at: 1000, attitude: null }, false);
  client.reset();
  fw.flush();
  assert.equal(client.take(), null, '重置前的结果应作废');
  assert.equal(client.busy, false, '作废的结果也要释放在途名额');
  client.submit(scene(5), { at: 1200, attitude: null }, false);
  fw.flush();
  assert.equal(client.take()?.capture.at, 1200);
});

test('视觉客户端：Worker 出错后退回主线程同步计算，先报一次跟丢，之后结果照常', () => {
  const { fw, client, now } = setup();
  client.setRef(REF);
  client.submit(scene(5), { at: now(), attitude: null }, true);
  fw.onerror!(new Error('boom'));
  assert.equal(fw.terminated, true);
  assert.equal(client.mode, 'inline');
  assert.equal(client.fallbackReason, 'Worker 出错');
  const lost = client.take();
  assert.ok(lost && lost.lost === true && lost.motion === null && lost.align === null, '退回时应报告跟丢，让融合清掉旧位移');
  assert.equal(client.busy, false);
  assert.equal(client.submit(scene(5), { at: now(), attitude: null }, true), true);
  const out = client.take();
  assert.ok(out && out.align, '主线程计算应立即给出结果，参考轮廓沿用');
  assert.deepEqual(out!.align, alignEdges(REF, prepareLive(scene(5))));
});

test('视觉客户端：Worker 超过 1.5 秒没有回应视为卡死，退回主线程', () => {
  const { fw, client, advance, now } = setup();
  client.setRef(REF);
  client.submit(scene(5), { at: now(), attitude: null }, false);
  advance(1000);
  assert.equal(client.busy, true, '1 秒内仍在等待');
  advance(600);
  assert.equal(client.busy, false);
  assert.equal(client.mode, 'inline');
  assert.equal(fw.terminated, true);
  assert.equal(client.fallbackReason, 'Worker 超时无响应');
  // 卡死的 Worker 之后又回了消息，也不能混进来
  fw.flush();
  client.take();
  assert.equal(client.take(), null);
});

test('视觉客户端：环境里没有 Worker 时直接在主线程计算', () => {
  const client = new VisionClient(() => null);
  assert.equal(client.mode, 'inline');
  client.take();
  client.setRef(REF);
  assert.equal(client.submit(scene(4), { at: 5, attitude: null }, false), true);
  assert.ok(client.take()?.align);
});
