// 主线程这一侧的人体检测客户端：截好的分析帧（ImageBitmap）转移给 Worker，拿回关键点。
// 与视觉计算客户端同样的约定：同一时刻最多一帧在途，忙时跳过不排队；
// Worker 初始化失败、出错或长时间不回应时，退回主线程检测器（原来的做法），功能不丢。
import type { Landmark } from '../engine/pose.ts';
import { sharedDetector, type PoseDetector } from './pose-detector.ts';

export type PoseRequest = { type: 'init'; wasm: string; model: string } | { type: 'frame'; id: number; ts: number; bitmap: ImageBitmap };

export type PoseResponse =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'error'; message: string }
  | { type: 'result'; id: number; landmarks: Landmark[] | null; ms: number };

export interface PoseWorkerLike {
  postMessage(msg: PoseRequest, transfer?: Transferable[]): void;
  onmessage: ((e: { data: PoseResponse }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  terminate(): void;
}

/** 在途超过这么久没有结果，视为 Worker 卡死 */
const WATCHDOG_MS = 3000;
/** 模型下载 + 初始化 + 预热的时限：慢网络下模型约 5MB */
const INIT_TIMEOUT_MS = 30000;

export function spawnPoseWorker(): PoseWorkerLike | null {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  try {
    return new Worker(new URL('./pose-worker.ts', import.meta.url), { type: 'module' }) as unknown as PoseWorkerLike;
  } catch {
    return null;
  }
}

export interface PoseResult {
  landmarks: Landmark[] | null;
  ms: number;
}

export type PoseClientState = 'loading' | 'ready' | 'failed';

export interface PoseClientOptions {
  spawn?: () => PoseWorkerLike | null;
  /** 退回主线程时用的检测器；默认是原来的主线程 MediaPipe */
  fallback?: () => Promise<Pick<PoseDetector, 'detectVideo' | 'delegate'>>;
  now?: () => number;
  wasmUrl?: string;
  modelUrl?: string;
}

export class PoseClient {
  state: PoseClientState = 'loading';
  /** 'worker' 或 'inline'（主线程） */
  where: 'worker' | 'inline' = 'worker';
  delegate: 'GPU' | 'CPU' | null = null;
  fallbackReason: string | null = null;
  /** 就绪或失败时回调，页面据此提示用户 */
  onState: ((s: PoseClientState) => void) | null = null;
  private worker: PoseWorkerLike | null;
  private inline: Pick<PoseDetector, 'detectVideo' | 'delegate'> | null = null;
  private inflight: { id: number; sentAt: number } | null = null;
  private pending = false;
  private nextId = 0;
  /** 编号小于它的结果属于重置之前，作废 */
  private validFrom = 0;
  private ready: PoseResult | null = null;
  private readonly now: () => number;
  private readonly opts: PoseClientOptions;
  private initTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: PoseClientOptions = {}) {
    this.opts = opts;
    this.now = opts.now ?? (() => performance.now());
    this.worker = (opts.spawn ?? spawnPoseWorker)();
    if (!this.worker) {
      void this.fallback('Worker 不可用');
      return;
    }
    this.worker.onmessage = (e) => this.onMessage(e.data);
    this.worker.onerror = () => void this.fallback('Worker 出错');
    const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/';
    this.worker.postMessage({ type: 'init', wasm: opts.wasmUrl ?? new URL('mediapipe/wasm', base).href, model: opts.modelUrl ?? new URL('models/pose_landmarker_lite.task', base).href });
    this.initTimer = setTimeout(() => {
      if (this.state === 'loading') void this.fallback('Worker 初始化超时');
    }, INIT_TIMEOUT_MS);
  }

  /** 有一帧在途（含正在截帧）：调用方跳过本次检测 */
  get busy(): boolean {
    if (this.inflight && this.now() - this.inflight.sentAt > WATCHDOG_MS) void this.fallback('Worker 超时无响应');
    return this.pending || this.inflight !== null;
  }

  /**
   * 提交一帧。source 是已经按显示比例裁好的分析画布：Worker 模式下转成 ImageBitmap 转移过去，
   * 主线程模式下直接同步检测。返回是否接受。
   */
  submit(source: HTMLCanvasElement | OffscreenCanvas, ts: number): boolean {
    if (this.state !== 'ready' || this.busy) return false;
    if (this.where === 'inline') {
      const t0 = this.now();
      let landmarks: Landmark[] | null = null;
      try {
        landmarks = this.inline!.detectVideo(source, ts);
      } catch {
        landmarks = null;
      }
      this.ready = { landmarks, ms: this.now() - t0 };
      return true;
    }
    const w = this.worker!;
    const id = ++this.nextId;
    this.pending = true;
    createImageBitmap(source).then(
      (bitmap) => {
        this.pending = false;
        if (this.worker !== w) {
          bitmap.close();
          return;
        }
        this.inflight = { id, sentAt: this.now() };
        w.postMessage({ type: 'frame', id, ts, bitmap }, [bitmap]);
      },
      () => {
        this.pending = false;
      },
    );
    return true;
  }

  /** 画面不再连续（切后台回来、摄像头重开）：之前截的帧，结果晚到也不用 */
  reset(): void {
    this.validFrom = this.nextId + 1;
    this.ready = null;
  }

  /** 取走新到的结果；同一结果只返回一次 */
  take(): PoseResult | null {
    const r = this.ready;
    this.ready = null;
    return r;
  }

  dispose(): void {
    if (this.initTimer) clearTimeout(this.initTimer);
    this.worker?.terminate();
    this.worker = null;
    this.inflight = null;
    this.state = 'failed';
  }

  private onMessage(m: PoseResponse): void {
    if (m.type === 'ready') {
      if (this.initTimer) clearTimeout(this.initTimer);
      this.delegate = m.delegate;
      this.setState('ready');
    } else if (m.type === 'error') {
      void this.fallback(`Worker 初始化失败：${m.message}`);
    } else if (this.inflight && m.id === this.inflight.id) {
      this.inflight = null;
      if (m.id >= this.validFrom) this.ready = { landmarks: m.landmarks, ms: m.ms };
    }
  }

  private async fallback(reason: string): Promise<void> {
    if (this.where === 'inline') return;
    if (this.initTimer) clearTimeout(this.initTimer);
    this.worker?.terminate();
    this.worker = null;
    this.inflight = null;
    this.pending = false;
    this.where = 'inline';
    this.fallbackReason = reason;
    this.setState('loading');
    try {
      this.inline = await (this.opts.fallback ?? (() => sharedDetector('VIDEO')))();
      this.delegate = this.inline.delegate;
      this.setState('ready');
    } catch {
      this.setState('failed');
    }
  }

  private setState(s: PoseClientState): void {
    this.state = s;
    this.onState?.(s);
  }
}
