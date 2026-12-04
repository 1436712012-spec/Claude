// 模拟现场：用三维场景代替摄像头，用虚拟姿态代替传感器，用虚拟同伴代替真人。
// 用途：没有身在景点也能完整体验「转、抬、摆正、叫人挪位、按快门」的引导流程；
// 打开「虚拟游客」后由 autopilot 照着指令操作，演示引导如何一步步收敛。
// 画面对齐在这里是真实运行的：实时画面是渲染出来的像素，参考轮廓来自机位卡的参考图。
import { clamp } from '../engine/angles.ts';
import type { PoseName } from '../engine/body.ts';
import { projectBody } from '../engine/body.ts';
import { hfovDeg, vfovDeg } from '../engine/camera.ts';
import type { Action, ShotTarget } from '../engine/guidance.ts';
import type { Landmark } from '../engine/pose.ts';
import type { VirtualWorld } from '../engine/shot.ts';
import { aspectOf, subjectWorldPoints } from '../engine/shot.ts';
import { initialWorld, stepWorld } from '../engine/autopilot.ts';
import { sunPosition } from '../engine/sun.ts';
import type { Spot } from '../data/spots.ts';
import { drawScene } from './scene.ts';

export interface SimOptions {
  timeMs: number;
  /** 罗盘偏差（度）：模拟未校准的罗盘，引导应改用画面对齐 */
  compassBias?: number;
}

const POSE_CYCLE: PoseName[] = ['stand', 'open-arms', 'stride'];

export class Simulator {
  readonly canvas = document.createElement('canvas');
  world: VirtualWorld;
  timeMs: number;
  autopilot = false;
  private readonly spot: Spot;
  private readonly target: ShotTarget;
  private random = Math.random;

  constructor(spot: Spot, target: ShotTarget, opts: SimOptions) {
    this.spot = spot;
    this.target = target;
    this.timeMs = opts.timeMs;
    this.world = { ...initialWorld(target), compassBias: opts.compassBias ?? 0 };
    this.canvas.className = 'sim-canvas';
  }

  /** 固定随机种子：端到端测试需要可复现的手抖 */
  seed(s: number): void {
    let v = s;
    this.random = () => ((v = (v * 48271) % 2147483647) / 2147483647);
  }

  get aspect(): number {
    return this.world.camera.aspect;
  }

  /** 按显示区域决定渲染尺寸：长边 720 像素足够清楚，也不会拖慢手机 */
  render(longSide = 720): void {
    const a = this.aspect;
    const w = a >= 1 ? longSide : Math.round(longSide * a);
    const h = a >= 1 ? Math.round(longSide / a) : longSide;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const sun = sunPosition(this.timeMs, this.spot.center);
    const joints = subjectWorldPoints(this.world);
    drawScene(this.canvas.getContext('2d')!, w, h, this.world.camera, { sunAzimuth: sun.azimuth, sunElevation: sun.elevation }, this.spot.scene, {
      figures: joints ? [{ joints }] : [],
    });
  }

  /** 传感器读数：俯仰、横滚准确，朝向带上模拟的罗盘偏差 */
  attitude() {
    const c = this.world.camera;
    return { heading: c.heading + this.world.compassBias, pitch: c.pitch, roll: c.roll };
  }

  /** 人体关键点：模拟器直接用三维模型的投影，相当于一个不会出错的检测器 */
  pose(): Landmark[] | null {
    const pts = subjectWorldPoints(this.world);
    return pts ? projectBody(pts, this.world.camera)?.landmarks ?? null : null;
  }

  /** 虚拟游客照指令执行一步 */
  follow(action: Action, dt: number): void {
    this.world = stepWorld(this.world, action, this.target, dt, { gain: 0.85, tremor: 0.12, random: this.random });
  }

  // —————— 手动操作 ——————

  turn(dHeading: number, dPitch: number): void {
    const c = this.world.camera;
    this.world = { ...this.world, camera: { ...c, heading: c.heading + dHeading, pitch: clamp(c.pitch + dPitch, -80, 80) } };
  }

  rollBy(d: number): void {
    const c = this.world.camera;
    this.world = { ...this.world, camera: { ...c, roll: clamp(c.roll + d, -45, 45) } };
  }

  setHeight(m: number): void {
    this.world = { ...this.world, camera: { ...this.world.camera, height: clamp(m, 0.3, 2.1) } };
  }

  rotatePhone(): void {
    const c = this.world.camera;
    this.world = { ...this.world, camera: { ...c, aspect: c.aspect >= 1 ? aspectOf('portrait') : aspectOf('landscape') } };
  }

  callCompanion(): void {
    if (!this.world.subject) this.world = { ...this.world, subject: { distance: 4.5, offset: -1.2, from: 'stand', to: 'stand', blend: 1 } };
  }

  moveCompanion(dOffset: number, dDistance: number): void {
    const s = this.world.subject;
    if (!s) return;
    this.world = { ...this.world, subject: { ...s, offset: s.offset + dOffset, distance: Math.max(0.8, s.distance + dDistance) } };
  }

  cyclePose(): PoseName | null {
    const s = this.world.subject;
    if (!s) return null;
    const next = POSE_CYCLE[(POSE_CYCLE.indexOf(s.to) + 1) % POSE_CYCLE.length];
    this.world = { ...this.world, subject: { ...s, from: next, to: next, blend: 1 } };
    return next;
  }

  /** 拖动画面转镜头：拖动距离按视场角换算，手感与真实转动一致 */
  bindPointer(el: HTMLElement): () => void {
    let last: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button, input, a, .no-drag')) return;
      last = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const r = el.getBoundingClientRect();
      const cam = this.world.camera;
      // 拖动内容：向左拖 = 镜头向右转
      this.turn((-(e.clientX - last.x) / r.width) * hfovDeg(cam), ((e.clientY - last.y) / r.height) * vfovDeg(cam));
      last = { x: e.clientX, y: e.clientY };
    };
    const up = () => (last = null);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const k = e.key.toLowerCase();
      const map: Record<string, () => void> = {
        arrowleft: () => this.turn(-1.5, 0),
        arrowright: () => this.turn(1.5, 0),
        arrowup: () => this.turn(0, 1),
        arrowdown: () => this.turn(0, -1),
        q: () => this.rollBy(-1.5),
        e: () => this.rollBy(1.5),
        w: () => this.setHeight(this.world.camera.height + 0.1),
        s: () => this.setHeight(this.world.camera.height - 0.1),
        a: () => this.moveCompanion(-0.2, 0),
        d: () => this.moveCompanion(0.2, 0),
        r: () => this.moveCompanion(0, -0.3),
        f: () => this.moveCompanion(0, 0.3),
        p: () => void this.cyclePose(),
        o: () => this.rotatePhone(),
        c: () => this.callCompanion(),
      };
      const fn = map[k];
      if (fn) {
        fn();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
    };
  }
}
