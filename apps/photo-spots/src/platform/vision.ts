// 主线程这一侧的视觉计算客户端：把灰度帧交给 Worker，拿回对齐与画面位移。
// 几个约定，都是为了让「晚到的结果」仍然可以正确使用：
// - 同一时刻最多一帧在途。Worker 忙时直接跳过这一帧，不排队：排队只会让结果越来越旧。
// - 每帧记下采集时刻与当时的姿态，随结果一起返回。手机在转，结果晚到 100ms，就必须和 100ms 前的姿态配对。
// - 换参考或重置后，之前发出、之后才回来的结果作废。
// - Worker 不可用、出错或长时间不回应时，退回主线程同步计算（与 Worker 内是同一份代码），功能不丢，只是可能卡一些。
import type { AlignResult, GrayImage } from '../engine/align.ts';
import type { MotionReading } from '../engine/motion.ts';
import type { Attitude } from '../engine/orientation.ts';
import { VisionCore, type VisionRequest, type VisionResult } from '../engine/vision.ts';

/** Worker 的最小接口：便于测试时替换 */
export interface WorkerLike {
  postMessage(msg: VisionRequest, transfer?: Transferable[]): void;
  onmessage: ((e: { data: VisionResult }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  terminate(): void;
}

export interface Capture {
  /** 采集时刻（与融合使用同一个时钟，performance.now） */
  at: number;
  /** 采集那一刻的原始姿态（未经融合）；没有传感器时为 null */
  attitude: Attitude | null;
}

export interface VisionOutput {
  align: AlignResult | null;
  motion: MotionReading | null;
  capture: Capture;
  /** 计算耗时 */
  ms: number;
  /** 退回主线程时发出的「跟丢」通知，没有对应的帧 */
  lost?: boolean;
}

/** 在途超过这么久仍没有结果，视为 Worker 卡死 */
const WATCHDOG_MS = 1500;

export function spawnVisionWorker(): WorkerLike | null {
  if (typeof Worker === 'undefined') return null;
  try {
    // 这种写法 Vite 能识别并单独打包 Worker
    return new Worker(new URL('./vision-worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;
  } catch {
    return null;
  }
}

export class VisionClient {
  private worker: WorkerLike | null;
  private inline: VisionCore | null = null;
  private ref: Float32Array | null = null;
  private seq = 0;
  /** 小于它的结果属于重置之前，作废 */
  private validFrom = 0;
  private inflight: { seq: number; capture: Capture; sentAt: number } | null = null;
  private ready: VisionOutput | null = null;
  private readonly now: () => number;
  /** 退回主线程的原因，便于在页面上排查 */
  fallbackReason: string | null = null;
  /** 退回主线程的那一刻同步调用：现场记录要按原顺序记下「之后的帧换了一个计算内核」 */
  onFallback: (() => void) | null = null;

  constructor(spawn: () => WorkerLike | null = spawnVisionWorker, now: () => number = () => performance.now()) {
    this.now = now;
    this.worker = spawn();
    if (this.worker) this.attach(this.worker);
    else this.fallback('Worker 不可用');
  }

  get mode(): 'worker' | 'inline' {
    return this.worker ? 'worker' : 'inline';
  }

  /** 有一帧在途：调用方应跳过本次取帧 */
  get busy(): boolean {
    if (this.inflight && this.now() - this.inflight.sentAt > WATCHDOG_MS) this.fallback('Worker 超时无响应');
    return this.inflight !== null;
  }

  setRef(edges: Float32Array | null): void {
    this.ref = edges;
    this.invalidate();
    // 复制一份再发：参考轮廓页面上还要画，不能转移所有权
    const msg: VisionRequest = { type: 'ref', edges: edges ? edges.slice() : null };
    if (this.worker) this.worker.postMessage(msg);
    else this.inline!.handle(msg);
  }

  reset(): void {
    this.invalidate();
    const msg: VisionRequest = { type: 'reset' };
    if (this.worker) this.worker.postMessage(msg);
    else this.inline!.handle(msg);
  }

  /** 提交一帧；在途时返回 false。gray 的内存会转移给 Worker，调用后不要再使用 */
  submit(gray: GrayImage, capture: Capture, motion: boolean): boolean {
    if (this.busy) return false;
    const seq = ++this.seq;
    const msg: VisionRequest = { type: 'frame', seq, gray, motion };
    if (this.worker) {
      this.inflight = { seq, capture, sentAt: this.now() };
      this.worker.postMessage(msg, [gray.data.buffer]);
    } else {
      const r = this.inline!.handle(msg)!;
      this.ready = { align: r.align, motion: r.motion, capture, ms: r.ms };
    }
    return true;
  }

  /** 取走新到的结果；同一个结果只返回一次 */
  take(): VisionOutput | null {
    const r = this.ready;
    this.ready = null;
    return r;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.inflight = null;
  }

  private attach(w: WorkerLike): void {
    w.onmessage = (e) => {
      const r = e.data;
      const f = this.inflight;
      if (!f || r.seq !== f.seq) return;
      this.inflight = null;
      if (r.seq < this.validFrom) return;
      this.ready = { align: r.align, motion: r.motion, capture: f.capture, ms: r.ms };
    };
    w.onerror = () => this.fallback('Worker 出错');
  }

  private invalidate(): void {
    this.validFrom = this.seq + 1;
    this.ready = null;
  }

  private fallback(reason: string): void {
    this.worker?.terminate();
    this.worker = null;
    this.inflight = null;
    this.fallbackReason = reason;
    // 主线程的计算从头开始：参考照旧，里程计的跟踪段重新开始（Worker 里的状态拿不回来）
    this.inline = new VisionCore();
    if (this.ref) this.inline.handle({ type: 'ref', edges: this.ref });
    this.invalidate();
    // 新内核的跟踪段编号从 0 重新开始，可能与旧编号相同；先报一次「跟丢」，让融合清掉基于旧位移的样本与锁定
    this.ready = { align: null, motion: null, capture: { at: this.now(), attitude: null }, ms: 0, lost: true };
    this.onFallback?.();
  }
}
