// 现场记录的文件格式：取景引导每一步的输入 + 送去视觉计算的灰度帧 + 重置事件的顺序。
// 记录输入而不是结果：对齐、里程计、融合、指令都可以离线重算，改了算法以后拿旧记录回放就能看到差别。
//
// 布局：8 字节魔数 "PSTRACE1"，之后是一串记录 [类型 u8][长度 u32 LE][内容]。
// - 0 头：JSON（机位、模式、参考轮廓……）
// - 1 步：JSON（StepInput，外加当时屏幕上的指令，用来核对回放）
// - 2 帧：[JSON 长度 u32][JSON {at, att, motion}][宽 u16][高 u16][宽×高 字节灰度]
// - 3 控制：JSON {t, type}，视觉计算重置、退回主线程、画面中断、融合重置
// 数字一律走 JSON：JavaScript 的 JSON 对双精度浮点是精确往返的，回放拿到的数值与现场完全相同。
// 灰度帧存成 8 位：现场送进视觉计算之前就已取整（见取景页），记录与现场计算用的是同一份数据。
import type { ShotTarget } from './guidance.ts';
import type { FusionState } from './fusion.ts';
import type { AlignResult } from './align.ts';
import type { MotionReading } from './motion.ts';
import type { Attitude } from './orientation.ts';
import type { Landmark } from './pose.ts';
import type { StepInput } from './pipeline.ts';

export const TRACE_MAGIC = 'PSTRACE1';
export const TRACE_VERSION = 1;

export interface TraceHeader {
  version: number;
  createdAt: string;
  title: string;
  cardId: string;
  mode: string;
  practice: boolean;
  target: ShotTarget;
  /** 参考轮廓（归一化坐标，x,y 交替）；不比对参考时为 null */
  refEdges: number[] | null;
  userAgent: string;
  /** 按剧本做的实测（engine/drill.ts）：回放时据此判定对错。普通的现场记录没有这一项 */
  drill?: DrillTag;
}

export interface DrillTag {
  id: string;
  /** 定标时（拍下参考图那一刻）的罗盘读数；手机只给相对朝向时为 null，此时无法核对锁定的方向 */
  truthHeading: number | null;
}

/** 当时屏幕上的结果，回放时逐步核对 */
export interface StepShown {
  ins: string;
  text: string;
  fusion: FusionState;
  score: number;
  burst: boolean;
}

/** 本步新到的视觉结果的引用：at 指向那一帧；lost 表示「跟丢」通知（退回主线程时发出），没有对应的帧 */
export interface DeliveryRef {
  at: number;
  lost?: boolean;
  /** 现场得到的结果，回放时与重算结果比对 */
  align: AlignResult | null;
  motion: MotionReading | null;
}

export type TraceRecord =
  | { kind: 'step'; input: Omit<StepInput, 'vision'>; vision: DeliveryRef | null; shown: StepShown }
  | { kind: 'frame'; at: number; attitude: Attitude | null; motion: boolean; w: number; h: number; data: Uint8Array }
  | { kind: 'control'; t: number; type: ControlType };

export type ControlType = 'vision-reset' | 'vision-fallback' | 'discontinuity' | 'fusion-reset';

export interface Trace {
  header: TraceHeader;
  records: TraceRecord[];
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export class TraceWriter {
  private chunks: Uint8Array[] = [];
  private bytes = 0;
  private lastPose: Landmark[] | null | undefined = undefined;
  frames = 0;
  steps = 0;
  readonly startedAt: number;

  constructor(header: TraceHeader, startedAt: number) {
    this.startedAt = startedAt;
    this.push(enc.encode(TRACE_MAGIC));
    this.record(0, enc.encode(JSON.stringify(header)));
  }

  get size(): number {
    return this.bytes;
  }

  step(input: StepInput, shown: StepShown, lostDelivery = false): void {
    const { vision, pose, ...rest } = input;
    const rec: Record<string, unknown> = { ...rest };
    // 人体关键点每 100ms 才更新一次，没变时不重复写
    if (pose !== this.lastPose) {
      rec.pose = pose;
      this.lastPose = pose;
    }
    if (vision) rec.v = { at: vision.capture.at, lost: lostDelivery || undefined, align: vision.align, motion: vision.motion };
    rec.shown = shown;
    this.record(1, enc.encode(JSON.stringify(rec)));
    this.steps++;
  }

  /** gray 必须已经取整到 0~255；这里复制一份，调用方随后可以把原数组转移给 Worker */
  frame(at: number, attitude: Attitude | null, motion: boolean, gray: { w: number; h: number; data: ArrayLike<number> }): void {
    const meta = enc.encode(JSON.stringify({ at, att: attitude, motion }));
    const n = gray.w * gray.h;
    const out = new Uint8Array(4 + meta.length + 4 + n);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, meta.length, true);
    out.set(meta, 4);
    dv.setUint16(4 + meta.length, gray.w, true);
    dv.setUint16(6 + meta.length, gray.h, true);
    const px = out.subarray(8 + meta.length);
    for (let i = 0; i < n; i++) px[i] = gray.data[i];
    this.record(2, out);
    this.frames++;
  }

  control(t: number, type: ControlType): void {
    this.record(3, enc.encode(JSON.stringify({ t, type })));
  }

  finish(): Uint8Array {
    const out = new Uint8Array(this.bytes);
    let o = 0;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }

  private record(kind: number, payload: Uint8Array): void {
    const head = new Uint8Array(5);
    head[0] = kind;
    new DataView(head.buffer).setUint32(1, payload.length, true);
    this.push(head);
    this.push(payload);
  }

  private push(c: Uint8Array): void {
    this.chunks.push(c);
    this.bytes += c.length;
  }
}

export class TraceFormatError extends Error {}

/** 解析未压缩的记录；gzip 压缩的由调用方先解压（浏览器与 Node 的解压接口不同） */
export function parseTrace(bytes: Uint8Array): Trace {
  if (bytes.length < 8 || dec.decode(bytes.subarray(0, 8)) !== TRACE_MAGIC) throw new TraceFormatError('不是现场记录文件');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 8;
  let header: TraceHeader | null = null;
  const records: TraceRecord[] = [];
  let pose: Landmark[] | null = null;
  while (o < bytes.length) {
    if (o + 5 > bytes.length) throw new TraceFormatError('记录被截断');
    const kind = bytes[o];
    const len = dv.getUint32(o + 1, true);
    const start = o + 5;
    const end = start + len;
    if (end > bytes.length) throw new TraceFormatError('记录被截断');
    const body = bytes.subarray(start, end);
    o = end;
    if (kind === 0) {
      header = JSON.parse(dec.decode(body)) as TraceHeader;
      if (header.version > TRACE_VERSION) throw new TraceFormatError(`记录版本 ${header.version} 比本程序新`);
    } else if (kind === 1) {
      const r = JSON.parse(dec.decode(body)) as Omit<StepInput, 'vision' | 'pose'> & { pose?: Landmark[] | null; v?: DeliveryRef; shown: StepShown };
      if ('pose' in r) pose = r.pose ?? null;
      const { v, shown, pose: _p, ...input } = r;
      records.push({ kind: 'step', input: { ...input, pose }, vision: v ? { ...v, lost: !!v.lost } : null, shown });
    } else if (kind === 2) {
      const bdv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      const ml = bdv.getUint32(0, true);
      const meta = JSON.parse(dec.decode(body.subarray(4, 4 + ml))) as { at: number; att: Attitude | null; motion: boolean };
      const w = bdv.getUint16(4 + ml, true);
      const h = bdv.getUint16(6 + ml, true);
      const data = body.slice(8 + ml, 8 + ml + w * h);
      if (data.length !== w * h) throw new TraceFormatError('帧数据不完整');
      records.push({ kind: 'frame', at: meta.at, attitude: meta.att, motion: meta.motion, w, h, data });
    } else if (kind === 3) {
      const c = JSON.parse(dec.decode(body)) as { t: number; type: ControlType };
      records.push({ kind: 'control', t: c.t, type: c.type });
    }
    // 未知类型跳过：新版本加的记录不妨碍旧程序读其余部分
  }
  if (!header) throw new TraceFormatError('缺少文件头');
  return { header, records };
}

/** gzip 的魔数：导出时会压缩，读取时据此判断是否需要先解压 */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}
