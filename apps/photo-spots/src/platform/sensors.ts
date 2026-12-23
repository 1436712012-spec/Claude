// 方向传感器：deviceorientation → 镜头姿态（朝向、俯仰、横滚）。
// 朝向的可信度分三种：
// - absolute：Android Chrome 的 deviceorientationabsolute，以磁北为参照，加上磁偏角换算到真北；
// - relative：iOS 等只给相对朝向，alpha 的零点是任意的，朝向不可信，取景方向改用画面比对；
// - calibrated：用户对准地标点了「以此为准」，以地标方位为参照，最可信。
// 俯仰和横滚由重力决定，三种情况下都可靠。
import { CircularSmoother, Smoother, norm360 } from '../engine/angles.ts';
import type { Attitude } from '../engine/orientation.ts';
import { attitudeFromDevice } from '../engine/orientation.ts';

export type HeadingSource = 'absolute' | 'relative' | 'calibrated';

export interface SensorReading {
  attitude: Attitude;
  source: HeadingSource;
  /** 朝向是否可以直接用于引导 */
  trusted: boolean;
}

interface OrientationEventCtor {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/** iOS 13+ 需要在用户点击时申请权限；其他平台直接返回 true */
export async function requestOrientationPermission(): Promise<boolean> {
  const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationEventCtor }).DeviceOrientationEvent;
  if (!ctor) return false;
  if (typeof ctor.requestPermission !== 'function') return true;
  try {
    return (await ctor.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

function screenAngle(): number {
  const a = screen.orientation?.angle;
  if (typeof a === 'number') return a;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === 'number' ? legacy : 0;
}

export class OrientationSensor {
  private heading = new CircularSmoother(0.25);
  private pitch = new Smoother(0.3);
  private roll = new Smoother(0.3);
  private latest: SensorReading | null = null;
  private lastAt = 0;
  /** 最近的事件时刻，用来报告上报频率 */
  private stamps: number[] = [];
  private absoluteSeen = false;
  /** 罗盘读数 + offset = 真北朝向 */
  private offset: number;
  private calibrated = false;
  private readonly onAbs = (e: DeviceOrientationEvent) => this.handle(e, true);
  private readonly onRel = (e: DeviceOrientationEvent) => this.handle(e, false);

  /** @param declination 磁偏角（东偏为正），absolute 模式下用于磁北换算真北 */
  constructor(declination: number) {
    this.offset = declination;
  }

  start(): void {
    window.addEventListener('deviceorientationabsolute', this.onAbs as EventListener);
    window.addEventListener('deviceorientation', this.onRel);
  }

  stop(): void {
    window.removeEventListener('deviceorientationabsolute', this.onAbs as EventListener);
    window.removeEventListener('deviceorientation', this.onRel);
  }

  private handle(e: DeviceOrientationEvent, absoluteEvent: boolean) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    // 两种事件都在时只用 absolute 那一路，避免两个零点不同的读数混在一起
    const absolute = absoluteEvent || e.absolute === true;
    if (absolute) this.absoluteSeen = true;
    else if (this.absoluteSeen) return;
    const raw = attitudeFromDevice({ alpha: e.alpha, beta: e.beta, gamma: e.gamma }, screenAngle());
    const attitude: Attitude = {
      heading: this.heading.push(norm360(raw.heading + this.offset)),
      pitch: this.pitch.push(raw.pitch),
      roll: this.roll.push(raw.roll),
    };
    const source: HeadingSource = this.calibrated ? 'calibrated' : absolute ? 'absolute' : 'relative';
    this.latest = { attitude, source, trusted: source !== 'relative' };
    this.lastAt = performance.now();
    this.stamps.push(this.lastAt);
    if (this.stamps.length > 60) this.stamps.shift();
  }

  /** 每秒上报次数；没有读数时为 0。明显低于 30 时指令会跟不上手 */
  rate(): number {
    const n = this.stamps.length;
    if (n < 2 || !this.read()) return 0;
    return Math.round(((n - 1) * 1000) / (this.stamps[n - 1] - this.stamps[0]));
  }

  /** 最近 1 秒内没有读数视为没有传感器（桌面浏览器会注册事件但从不触发） */
  read(): SensorReading | null {
    return this.latest && performance.now() - this.lastAt < 1000 ? this.latest : null;
  }

  /** 对准已知方位的地标后调用：把当前朝向校正为该方位 */
  calibrate(trueBearing: number): void {
    const r = this.latest;
    if (!r) return;
    const rawHeading = norm360(r.attitude.heading - this.offset);
    this.offset = norm360(trueBearing - rawHeading);
    this.calibrated = true;
    this.heading.reset();
  }
}
