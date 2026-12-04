// 现场记录与离线回放的测试。核心性质：按取景页的调用顺序跑一段「现场」并记录，
// 回放时逐步得到完全相同的指令、融合状态与分数——包括 Worker 异步晚到、中途切后台、Worker 崩溃退回主线程。
// 另外验证：记录缺了事件或被改动时，回放能指出第一处分歧。
import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeMap, edgePoints, type GrayImage } from '../src/engine/align.ts';
import { GuidePipeline, type StepInput } from '../src/engine/pipeline.ts';
import { replayTrace, instructionTimeline } from '../src/engine/replay.ts';
import { TraceFormatError, TraceWriter, parseTrace, type StepShown, type TraceHeader } from '../src/engine/trace.ts';
import { VisionCore, quantizeGray, type VisionRequest, type VisionResult } from '../src/engine/vision.ts';
import { buildTarget } from '../src/engine/shot.ts';
import { GOLDEN_GATE } from '../src/data/spots.ts';
import { VisionClient, type WorkerLike } from '../src/platform/vision.ts';

const W = 96;
const H = 64;

function panorama(seed: number) {
  const w = W * 3;
  const data = new Float32Array(w * H).fill(120);
  let s = seed;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  for (let k = 0; k < 70; k++) {
    const cx = rnd() * w;
    const cy = rnd() * H;
    const r = 2 + rnd() * 5;
    const v = rnd() > 0.5 ? 220 : 30;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) data[y * w + x] = v;
  }
  for (let k = 0; k < 12; k++) {
    const x0 = rnd() * w;
    const lean = (rnd() - 0.5) * 0.6;
    for (let y = 0; y < H; y++) {
      const x = Math.round(x0 + y * lean);
      if (x >= 0 && x < w) data[y * w + x] = 15;
    }
  }
  return { w, data };
}

const PANO = panorama(21);
function frameAt(offset: number): GrayImage {
  const data = new Float32Array(W * H);
  const x0 = offset * W;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const fx = x0 + x;
      const i = Math.floor(fx);
      const t = fx - i;
      data[y * W + x] = PANO.data[y * PANO.w + i] * (1 - t) + PANO.data[y * PANO.w + i + 1] * t;
    }
  return { w: W, h: H, data };
}

const TARGET = buildTarget(GOLDEN_GATE.cards[0].spec);
const REF = edgePoints(edgeMap(quantizeGray(frameAt(1))), W, H);

/** 异步的 Worker：消息按先后排队，发出 latency 毫秒后才处理并回传，与真实 Worker 一样先进先出 */
class LaggyWorker implements WorkerLike {
  onmessage: ((e: { data: VisionResult }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  private q: { msg: VisionRequest; at: number }[] = [];
  private core = new VisionCore(() => 0);
  private clock: () => number;
  private latency: number;
  constructor(clock: () => number, latency: number) {
    this.clock = clock;
    this.latency = latency;
  }
  postMessage(msg: VisionRequest): void {
    // 结构化克隆：Worker 拿到的是副本
    const copy = msg.type === 'frame' ? { ...msg, gray: { ...msg.gray, data: msg.gray.data.slice() } } : msg;
    this.q.push({ msg: copy, at: this.clock() });
  }
  deliverDue(now: number): void {
    while (this.q.length && this.q[0].at + this.latency <= now) {
      const r = this.core.handle(this.q.shift()!.msg);
      if (r) this.onmessage?.({ data: r });
    }
  }
  terminate(): void {
    this.q = [];
  }
}

const HEADER: TraceHeader = { version: 1, createdAt: '2026-12-04T20:00:00Z', title: '测试', cardId: 'test', mode: 'site', practice: false, target: TARGET, refEdges: Array.from(REF), userAgent: 'node' };

const shownOf = (out: ReturnType<GuidePipeline['step']>): StepShown => ({
  ins: out.instruction.key,
  text: out.instruction.text,
  fusion: out.fused.state,
  score: Math.round(out.assessment.total * 100),
  burst: out.events.some((e) => e.type === 'burst'),
});

/** 按取景页 step() 的顺序跑一段现场并记录：取结果 → 取帧（先记录再提交）→ 流水线一步 → 记录这一步 */
function liveSession() {
  let clock = 0;
  const worker = new LaggyWorker(() => clock, 60);
  const vision = new VisionClient(() => worker, () => clock);
  vision.setRef(REF);
  const pipeline = new GuidePipeline(TARGET);
  const writer = new TraceWriter(HEADER, 0);
  vision.onFallback = () => writer.control(clock, 'vision-fallback');
  const live: StepShown[] = [];
  let lastSubmit = -Infinity;
  for (let now = 0; now <= 6000; now += 33) {
    clock = now;
    worker.deliverDue(now);
    if (now === 2013) {
      // 切到后台又回来：与取景页 discontinuity() 相同的顺序
      writer.control(now, 'discontinuity');
      pipeline.discontinuity();
      writer.control(now, 'vision-reset');
      vision.reset();
    }
    if (now === 4521) worker.onerror!(new Error('崩溃'));
    const r = vision.take();
    if (now - lastSubmit > 160 && !vision.busy) {
      // 镜头从偏右 12% 慢慢转到正对，再停住
      const offset = 1 + Math.max(0, 0.12 - (0.12 * now) / 3500);
      const gray = quantizeGray(frameAt(offset));
      writer.frame(now, null, true, gray);
      if (vision.submit(gray, { at: now, attitude: null }, true)) lastSubmit = now;
    }
    const input: StepInput = { now, attitude: null, headingTrusted: false, aspect: W / H, longFov: 67.3, pose: null, toStand: null, vision: r };
    const out = pipeline.step(input);
    const shown = shownOf(out);
    writer.step(input, shown, !!r?.lost);
    live.push(shown);
  }
  return { bytes: writer.finish(), live, writer };
}

test('现场记录：写入再读出，头、帧、每一步的输入原样还原（关键点只在变化时写入）', () => {
  const pose = [{ x: 0.5, y: 0.4, z: -0.1, visibility: 0.98 }];
  const w = new TraceWriter(HEADER, 0);
  const base = { attitude: { heading: 101.123456789, pitch: -3.5, roll: 0.25 }, headingTrusted: true, aspect: 0.75, longFov: 67.3, toStand: null, vision: null };
  w.frame(10, base.attitude, false, { w: 3, h: 2, data: [0, 1, 2, 253, 254, 255] });
  w.step({ now: 10, pose, ...base }, { ins: 'a', text: 'A', fusion: 'locked', score: 80, burst: false });
  w.step({ now: 43, pose, ...base }, { ins: 'a', text: 'A', fusion: 'locked', score: 81, burst: false });
  w.step({ now: 76, pose: null, ...base }, { ins: 'b', text: 'B', fusion: 'locked', score: 82, burst: true });
  w.control(80, 'discontinuity');
  const bytes = w.finish();
  const t = parseTrace(bytes);
  assert.deepEqual(t.header, HEADER);
  assert.equal(t.records.length, 5);
  const [f, s1, s2, s3, c] = t.records;
  assert.ok(f.kind === 'frame' && f.w === 3 && f.h === 2);
  assert.deepEqual(Array.from(f.data), [0, 1, 2, 253, 254, 255]);
  assert.deepEqual(f.attitude, base.attitude, '浮点数原样往返');
  assert.ok(s1.kind === 'step' && s2.kind === 'step' && s3.kind === 'step');
  assert.deepEqual(s1.input.pose, pose);
  assert.deepEqual(s2.input.pose, pose, '没变化的关键点从上一步继承');
  assert.equal(s3.input.pose, null);
  assert.equal(s3.shown.burst, true);
  assert.deepEqual(c, { kind: 'control', t: 80, type: 'discontinuity' });
  // 对照：同一个关键点对象连续两步只写一次；换成新对象（检测器出了新结果）才再写
  const same = new TraceWriter(HEADER, 0);
  same.step({ now: 10, pose, ...base }, s1.shown);
  same.step({ now: 43, pose, ...base }, s2.shown);
  const fresh = new TraceWriter(HEADER, 0);
  fresh.step({ now: 10, pose, ...base }, s1.shown);
  fresh.step({ now: 43, pose: pose.map((p) => ({ ...p })), ...base }, s2.shown);
  assert.equal(fresh.size - same.size, JSON.stringify({ pose }).length - 2 + 1, '差出的正好是一份关键点');
});

test('现场记录：不是记录文件或被截断时给出明确错误', () => {
  assert.throws(() => parseTrace(new TextEncoder().encode('hello world')), TraceFormatError);
  const bytes = liveSession().bytes;
  assert.throws(() => parseTrace(bytes.subarray(0, bytes.length - 7)), /截断/);
});

test('离线回放：与现场逐步一致——Worker 晚到、中途切后台、Worker 崩溃退回主线程都能复现', () => {
  const { bytes, live, writer } = liveSession();
  const trace = parseTrace(bytes);
  const r = replayTrace(trace);
  assert.equal(r.steps, live.length);
  assert.equal(r.frames, writer.frames);
  assert.equal(r.divergence, null, r.divergence ? JSON.stringify(r.divergence) : '');
  assert.equal(r.visionDelta, 0, '视觉计算可复现');
  assert.deepEqual(r.replayed.map(({ t: _t, ...s }) => s), live);
  // 这段现场本身要有内容：转动中锁定，中断后丢失，再次锁定
  const tl = instructionTimeline(r.replayed);
  assert.ok(r.lockedAt !== null && r.lockedAt < 2, `首次锁定 ${r.lockedAt}s`);
  const states = tl.map((s) => s.fusion);
  assert.ok(states.includes('align-only') && states.lastIndexOf('none') > states.indexOf('align-only'), `中断后应重新寻找：${states.join(',')}`);
  assert.ok(trace.records.some((x) => x.kind === 'control' && x.type === 'vision-fallback'), '记录里有退回主线程的事件');
  assert.ok(trace.records.some((x) => x.kind === 'step' && x.vision?.lost), '记录里有跟丢通知');
});

test('离线回放：记录漏了「画面中断」事件时，回放在那之后出现分歧，并指出第一处', () => {
  const { bytes } = liveSession();
  const trace = parseTrace(bytes);
  trace.records = trace.records.filter((x) => !(x.kind === 'control' && x.type === 'discontinuity'));
  const r = replayTrace(trace);
  assert.ok(r.divergence, '应发现分歧');
  assert.ok(r.divergence!.t >= 2.013, `分歧不应早于中断时刻，实际 ${r.divergence!.t}s`);
});

test('离线回放：现场屏幕上的某一步与重算不同（例如改了阈值），报告那一步与字段', () => {
  const { bytes } = liveSession();
  const trace = parseTrace(bytes);
  const steps = trace.records.filter((x) => x.kind === 'step');
  const k = 57;
  const s = steps[k];
  assert.ok(s.kind === 'step');
  s.shown = { ...s.shown, text: s.shown.text + '（改）' };
  const r = replayTrace(trace);
  assert.equal(r.divergence?.index, k);
  assert.equal(r.divergence?.field, 'text');
});
