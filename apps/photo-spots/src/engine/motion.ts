// 画面自身的运动（视觉里程计）：没有陀螺仪时，用它代替陀螺仪去检验「对齐参考图」的结果。
// 为什么需要：标定表明，单帧对齐的置信度分不清「对准了」和「指向别处但地平线恰好重合」——
// 以水平线为主的场景，镜头朝哪边看结构都差不多。能区分两者的是运动：手机转动时，
// 正确的对齐结果会和画面内容一起移动，假匹配要么停在原处，要么乱跳。
// 前后帧之间内容相同、位移很小，这个匹配比「和参考图比」容易得多，也可靠得多。
// 以关键帧为参照计算位移，画面移动超过 8% 才换关键帧，避免逐帧相加把误差越积越大。
import { alignEdges, edgeMap, edgePoints, type GrayImage, type LiveEdges } from './align.ts';

export interface MotionReading {
  /** 画面内容自起点以来的累计位移（归一化，正值 = 内容向右 / 向下移动；镜头右转时内容左移） */
  dx: number;
  dy: number;
  /** 跟踪段编号：跟丢后从 0 重新累计，编号加一；不同编号之间的位移不可比较 */
  epoch: number;
}

/** 关键帧匹配的最低要求：前后帧是同一画面，贴合度应当很高；达不到说明画面突变（遮挡、快速甩动） */
const TRACK_MIN_SCORE = 0.72;
const TRACK_MIN_CONFIDENCE = 0.2;
/** 离关键帧超过这个位移就换关键帧，保证下一次匹配仍在搜索范围内 */
const REKEY_SHIFT = 0.08;

export class VisualMotion {
  private key: { pts: Float32Array; ox: number; oy: number } | null = null;
  private epoch = 0;

  /** 画面不再连续（摄像头重开、从后台切回）：开始新的跟踪段，之前的累计位移不再可比 */
  reset(): void {
    if (this.key) this.epoch++;
    this.key = null;
  }

  /**
   * 输入当前帧的灰度图与已经算好的距离变换（对齐参考图时也要用，避免重复计算）。
   * 返回累计位移；画面没有足够的边缘或跟丢时返回 null，并开始新的跟踪段。
   */
  update(gray: GrayImage, live: LiveEdges): MotionReading | null {
    if (!this.key) return this.rekey(gray, 0, 0) ? { dx: 0, dy: 0, epoch: this.epoch } : null;
    const r = alignEdges(this.key.pts, live, { maxShift: 0.15, scales: [1] });
    if (r.score < TRACK_MIN_SCORE || r.confidence < TRACK_MIN_CONFIDENCE) {
      // 跟丢：之前累计的位移和之后的不再可比，换一个跟踪段
      this.epoch++;
      this.key = null;
      return null;
    }
    const dx = this.key.ox + r.dx;
    const dy = this.key.oy + r.dy;
    if (Math.abs(r.dx) > REKEY_SHIFT || Math.abs(r.dy) > REKEY_SHIFT) this.rekey(gray, dx, dy);
    return { dx, dy, epoch: this.epoch };
  }

  private rekey(gray: GrayImage, ox: number, oy: number): boolean {
    const pts = edgePoints(edgeMap(gray), gray.w, gray.h, 400);
    if (pts.length < 40) {
      this.key = null;
      return false;
    }
    this.key = { pts, ox, oy };
    return true;
  }
}
