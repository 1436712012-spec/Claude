// 人体检测客户端的测试：Worker 就绪后一帧在途、结果只取一次、重置后晚到的结果作废；
// Worker 初始化失败、出错、卡死或不可用时退回主线程检测器；主线程也失败时报告不可用。
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Landmark } from '../src/engine/pose.ts';
import { PoseClient, type PoseRequest, type PoseResponse, type PoseWorkerLike } from '../src/platform/pose-client.ts';

// Node 没有 createImageBitmap：用一个可关闭的替身，记下来源
const bitmaps: { src: unknown; closed: boolean }[] = [];
(globalThis as { createImageBitmap?: unknown }).createImageBitmap = async (src: unknown) => {
  const b = { src, closed: false, close() {
    b.closed = true;
  } };
  bitmaps.push(b);
  return b;
};

const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
};

const BODY: Landmark[] = Array.from({ length: 33 }, (_, i) => ({ x: i / 33, y: 0.5, z: 0, visibility: 0.9 }));

class FakePoseWorker implements PoseWorkerLike {
  onmessage: ((e: { data: PoseResponse }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  sent: { msg: PoseRequest; transfer: Transferable[] }[] = [];
  terminated = false;
  postMessage(msg: PoseRequest, transfer: Transferable[] = []): void {
    this.sent.push({ msg, transfer });
  }
  reply(r: PoseResponse): void {
    this.onmessage?.({ data: r });
  }
  lastFrame() {
    const f = [...this.sent].reverse().find((s) => s.msg.type === 'frame');
    return f as { msg: Extract<PoseRequest, { type: 'frame' }>; transfer: Transferable[] } | undefined;
  }
  terminate(): void {
    this.terminated = true;
  }
}

const canvas = { width: 480, height: 360 } as unknown as HTMLCanvasElement;

function setup(fallback?: () => Promise<{ delegate: 'GPU' | 'CPU'; detectVideo: () => Landmark[] | null }>) {
  let t = 0;
  const w = new FakePoseWorker();
  const states: string[] = [];
  const c = new PoseClient({ spawn: () => w, now: () => t, wasmUrl: 'http://x/wasm', modelUrl: 'http://x/model.task', fallback: fallback ?? (async () => ({ delegate: 'CPU', detectVideo: () => BODY })) });
  c.onState = (s) => states.push(`${s}:${c.where}`);
  return { c, w, states, advance: (ms: number) => (t += ms) };
}

test('人体检测：Worker 就绪前不接帧；就绪后截帧转移给 Worker，结果到达后只取一次', async () => {
  const { c, w, states } = setup();
  assert.deepEqual(w.sent[0].msg, { type: 'init', wasm: 'http://x/wasm', model: 'http://x/model.task' });
  assert.equal(c.submit(canvas, 10), false, '模型还在加载');
  w.reply({ type: 'ready', delegate: 'GPU' });
  assert.deepEqual(states, ['ready:worker']);
  assert.equal(c.delegate, 'GPU');
  assert.equal(c.submit(canvas, 100), true);
  assert.equal(c.busy, true, '正在截帧也算在途');
  assert.equal(c.submit(canvas, 110), false, '在途时跳过');
  await settle();
  const f = w.lastFrame()!;
  assert.equal(f.msg.ts, 100);
  assert.ok(f.transfer.includes(f.msg.bitmap), 'ImageBitmap 转移给 Worker，不复制');
  assert.equal(c.take(), null);
  w.reply({ type: 'result', id: f.msg.id, landmarks: BODY, ms: 42 });
  assert.deepEqual(c.take(), { landmarks: BODY, ms: 42 });
  assert.equal(c.take(), null);
  assert.equal(c.busy, false);
});

test('人体检测：画面中断后重置，之前截的帧结果晚到也作废', async () => {
  const { c, w } = setup();
  w.reply({ type: 'ready', delegate: 'GPU' });
  c.submit(canvas, 100);
  await settle();
  const f = w.lastFrame()!;
  c.reset();
  w.reply({ type: 'result', id: f.msg.id, landmarks: BODY, ms: 40 });
  assert.equal(c.take(), null, '重置前的结果不能用');
  assert.equal(c.busy, false, '作废的结果也释放在途名额');
  c.submit(canvas, 300);
  await settle();
  const g = w.lastFrame()!;
  w.reply({ type: 'result', id: g.msg.id, landmarks: null, ms: 38 });
  assert.deepEqual(c.take(), { landmarks: null, ms: 38 }, '重置之后的照常');
});

test('人体检测：Worker 里初始化失败（例如旧版 Safari 不支持 OffscreenCanvas 上的 WebGL），退回主线程', async () => {
  const { c, w, states } = setup();
  w.reply({ type: 'error', message: 'WebGL2 不可用' });
  await settle();
  assert.equal(w.terminated, true);
  assert.equal(c.where, 'inline');
  assert.match(c.fallbackReason!, /初始化失败：WebGL2 不可用/);
  assert.deepEqual(states, ['loading:inline', 'ready:inline']);
  assert.equal(c.submit(canvas, 50), true);
  assert.deepEqual(c.take()?.landmarks, BODY, '主线程同步检测，结果立即可取');
});

test('人体检测：Worker 超过 3 秒没有回应视为卡死，退回主线程；之后迟到的结果不混进来', async () => {
  const { c, w, advance } = setup();
  w.reply({ type: 'ready', delegate: 'GPU' });
  c.submit(canvas, 100);
  await settle();
  const f = w.lastFrame()!;
  advance(2000);
  assert.equal(c.busy, true);
  advance(1100);
  c.busy;
  await settle();
  assert.equal(c.where, 'inline');
  assert.equal(c.fallbackReason, 'Worker 超时无响应');
  w.reply({ type: 'result', id: f.msg.id, landmarks: BODY, ms: 9999 });
  assert.equal(c.take(), null);
});

test('人体检测：模型 30 秒内没有加载完，退回主线程', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { c } = setup();
  t.mock.timers.tick(29000);
  assert.equal(c.where, 'worker');
  t.mock.timers.tick(1500);
  t.mock.timers.reset();
  await settle();
  assert.equal(c.where, 'inline');
  assert.equal(c.fallbackReason, 'Worker 初始化超时');
  assert.equal(c.state, 'ready');
});

test('人体检测：没有 Worker 时直接用主线程；主线程也加载失败时报告不可用', async () => {
  const inline = new PoseClient({ spawn: () => null, fallback: async () => ({ delegate: 'CPU', detectVideo: () => BODY }) });
  await settle();
  assert.equal(inline.where, 'inline');
  assert.equal(inline.state, 'ready');
  const broken = new PoseClient({
    spawn: () => null,
    fallback: async () => {
      throw new Error('模型下载失败');
    },
  });
  await settle();
  assert.equal(broken.state, 'failed');
  assert.equal(broken.submit(canvas, 1), false);
});
