// 现场稳健性：防息屏、画面冻结检测、摄像头被打断后自动重开。
// 这些问题在桌面浏览器里几乎遇不到，在景点却是常态：
// - 照着指令慢慢对准要几十秒，系统 30 秒无触摸就会调暗、锁屏；
// - 来电、切去聊天软件再回来，摄像头可能被系统收回（track 结束），
//   iOS 上还常见 track 仍是 live、画面却停在最后一帧，只监听 ended 事件发现不了。
// 浏览器能力都通过参数注入，逻辑可以在 Node 里直接测试。
import type { CameraHandle } from './camera.ts';

// —— 防息屏 ——

export interface WakeLockSentinelLike {
  readonly released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', fn: () => void): void;
}

export interface WakeLockApi {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export interface VisibilitySource {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
}

export type WakeState = 'off' | 'held' | 'unsupported' | 'denied';

/**
 * 页面切到后台时系统会自动释放屏幕常亮锁，回到前台不会自动恢复，必须重新申请。
 * 申请失败（省电模式、浏览器策略）不影响使用，只是屏幕可能熄灭；下次回到前台再试。
 */
export class WakeLockKeeper {
  state: WakeState;
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private readonly api: WakeLockApi | null;
  private readonly doc: VisibilitySource;
  private readonly onVisibility = () => {
    if (this.wanted && this.doc.visibilityState === 'visible') void this.acquire();
  };

  constructor(api: WakeLockApi | null, doc: VisibilitySource) {
    this.api = api;
    this.doc = doc;
    this.state = api ? 'off' : 'unsupported';
    doc.addEventListener('visibilitychange', this.onVisibility);
  }

  async acquire(): Promise<WakeState> {
    this.wanted = true;
    if (!this.api) return this.state;
    if (this.sentinel && !this.sentinel.released) return this.state;
    if (this.doc.visibilityState !== 'visible') return this.state;
    try {
      const s = await this.api.request('screen');
      if (!this.wanted) {
        await s.release();
        return this.state;
      }
      this.sentinel = s;
      this.state = 'held';
      s.addEventListener('release', () => {
        if (this.sentinel === s) {
          this.sentinel = null;
          this.state = 'off';
        }
      });
    } catch {
      this.state = 'denied';
    }
    return this.state;
  }

  dispose(): void {
    this.wanted = false;
    this.doc.removeEventListener('visibilitychange', this.onVisibility);
    const s = this.sentinel;
    this.sentinel = null;
    if (s && !s.released) void s.release().catch(() => undefined);
    if (this.state === 'held') this.state = 'off';
  }
}

// —— 画面冻结检测 ——

/** 页面可见时连续这么久没有新帧，视为画面冻结 */
export const STALL_MS = 2500;

export class FrameWatch {
  private last: number;

  constructor(now: number) {
    this.last = now;
  }

  /** 来了一帧新画面 */
  frame(now: number): void {
    this.last = now;
  }

  /** 重新开始计时：摄像头刚打开、页面刚回到前台时，给画面恢复留出时间 */
  restart(now: number): void {
    this.last = now;
  }

  stalled(now: number): boolean {
    return now - this.last > STALL_MS;
  }
}

// —— 摄像头守护 ——

export type CameraStatus = 'live' | 'recovering' | 'failed';

/** 重开失败后的等待：第一次立即重试，之后逐渐拉长，避免和占用摄像头的应用抢来抢去 */
const RETRY_DELAYS = [0, 800, 2000];

type VideoWithFrameCallback = { requestVideoFrameCallback?: (cb: () => void) => number; currentTime: number };

export interface CameraKeeperOptions {
  open: () => Promise<CameraHandle>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** 换上了新的摄像头画面：调用方需要把新的 video 放进页面，并清掉基于旧画面的状态 */
  onReplace?: (next: CameraHandle) => void;
  onStatus?: (status: CameraStatus, reason: string) => void;
}

export class CameraKeeper {
  handle: CameraHandle;
  status: CameraStatus = 'live';
  /** 最近一次中断的原因，诊断面板显示 */
  lastReason = '';
  /** 自动重开成功的次数 */
  recoveries = 0;
  private readonly opt: CameraKeeperOptions;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly watch: FrameWatch;
  private lastTime = -1;
  private usesFrameCallback = false;
  private disposed = false;

  constructor(first: CameraHandle, opt: CameraKeeperOptions) {
    this.opt = opt;
    this.now = opt.now ?? (() => performance.now());
    this.sleep = opt.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.handle = first;
    this.watch = new FrameWatch(this.now());
    this.observe(first);
  }

  /** 每帧调用。返回 true 表示画面可用；不可用时调用方应暂停分析与引导 */
  check(visible: boolean): boolean {
    if (this.disposed || this.status !== 'live') return false;
    if (!visible) return true;
    const now = this.now();
    if (!this.usesFrameCallback) {
      // 没有逐帧回调的浏览器：播放时间在走就说明有新帧
      const t = this.handle.video.currentTime;
      if (t !== this.lastTime) {
        this.lastTime = t;
        this.watch.frame(now);
      }
    }
    const track = this.handle.stream.getVideoTracks()[0];
    if (!track || track.readyState === 'ended') {
      void this.recover('摄像头被系统中断');
      return false;
    }
    if (this.watch.stalled(now)) {
      void this.recover('画面停止更新');
      return false;
    }
    return true;
  }

  /** 页面回到前台：摄像头恢复出帧需要一点时间，重新开始冻结计时 */
  resumed(): void {
    this.watch.restart(this.now());
  }

  /** 重新打开摄像头；自动重试几次仍失败时停在 failed，等用户点击重试 */
  async recover(reason: string): Promise<boolean> {
    if (this.disposed || this.status === 'recovering') return false;
    this.status = 'recovering';
    this.lastReason = reason;
    this.opt.onStatus?.('recovering', reason);
    this.handle.stop();
    for (const delay of RETRY_DELAYS) {
      if (delay) await this.sleep(delay);
      if (this.disposed) return false;
      try {
        const next = await this.opt.open();
        if (this.disposed) {
          next.stop();
          return false;
        }
        this.handle = next;
        this.recoveries++;
        this.status = 'live';
        this.watch.restart(this.now());
        this.lastTime = -1;
        this.observe(next);
        this.opt.onReplace?.(next);
        this.opt.onStatus?.('live', reason);
        return true;
      } catch {
        // 继续下一次重试
      }
    }
    this.status = 'failed';
    this.opt.onStatus?.('failed', reason);
    return false;
  }

  dispose(): void {
    this.disposed = true;
    this.handle.stop();
  }

  private observe(h: CameraHandle): void {
    const v = h.video as unknown as VideoWithFrameCallback;
    this.usesFrameCallback = typeof v.requestVideoFrameCallback === 'function';
    if (!this.usesFrameCallback) return;
    const loop = () => {
      if (this.disposed || this.handle !== h) return;
      this.watch.frame(this.now());
      v.requestVideoFrameCallback!(loop);
    };
    v.requestVideoFrameCallback!(loop);
  }
}
