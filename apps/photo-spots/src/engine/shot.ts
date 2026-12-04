// 机位规格 → 引导目标；以及「虚拟现场」：用三维投影模拟拍摄者与人物，模拟器和闭环测试共用。
// 机位卡只需写人能理解的参数（朝向、镜头、手机高度、人物距离与姿势），画面上的目标人形由投影算出，
// 这样「蹲下用 0.5x 拍大长腿」这类效果是几何推导出来的，而不是手工画上去的。
import { DEG } from './angles.ts';
import type { CameraModel, FrameOrientation, Lens } from './camera.ts';
import { LENS_LONG_FOV, horizonYAtCenter } from './camera.ts';
import type { PoseName, Skeleton } from './body.ts';
import { POSES, blendPose, placeSkeleton, projectBody } from './body.ts';
import type { Observation, PhoneHeight, ShotTarget, Tolerance } from './guidance.ts';
import { DEFAULT_TOLERANCE, PHONE_HEIGHT_M } from './guidance.ts';
import type { Landmark } from './pose.ts';
import { fitToBox, subjectMetrics } from './pose.ts';

export interface ShotSpec {
  /** 镜头朝向（真北） */
  heading: number;
  pitch: number;
  lens: Lens;
  orientation: FrameOrientation;
  phoneHeight: PhoneHeight;
  subject: {
    /** 人物离镜头的水平距离（米） */
    distance: number;
    /** 人物相对镜头中线的横向偏移（米，正 = 拍摄者右手边） */
    offset: number;
    pose: PoseName;
  } | null;
  tolerance?: Partial<Tolerance>;
}

export const aspectOf = (o: FrameOrientation) => (o === 'portrait' ? 3 / 4 : 4 / 3);

export function cameraForSpec(spec: ShotSpec): CameraModel {
  return {
    heading: spec.heading,
    pitch: spec.pitch,
    roll: 0,
    height: PHONE_HEIGHT_M[spec.phoneHeight],
    aspect: aspectOf(spec.orientation),
    longFov: LENS_LONG_FOV[spec.lens],
  };
}

/** 人物在世界中的位置：沿镜头朝向 distance 米、向右 offset 米，面朝镜头 */
export function subjectPlacement(heading: number, distance: number, offset: number) {
  const h = heading * DEG;
  return {
    e: Math.sin(h) * distance + Math.cos(h) * offset,
    n: Math.cos(h) * distance - Math.sin(h) * offset,
    facing: heading + 180,
  };
}

export function buildTarget(spec: ShotSpec): ShotTarget {
  const cam = cameraForSpec(spec);
  let subject: ShotTarget['subject'] = null;
  if (spec.subject) {
    const s = spec.subject;
    const world = placeSkeleton(POSES[s.pose], subjectPlacement(spec.heading, s.distance, s.offset));
    const proj = projectBody(world, cam);
    const m = proj ? subjectMetrics(proj.landmarks, cam.aspect) : null;
    if (!proj || !m) throw new Error('机位规格中的人物不在镜头前方');
    // 目标框用与实时分析相同的估计方法得出，两边的系统误差相互抵消
    subject = { cx: m.cx, top: m.headTop, bottom: m.feetBottom, pose: proj.landmarks, poseName: s.pose };
  }
  return {
    heading: spec.heading,
    pitch: spec.pitch,
    orientation: spec.orientation,
    lens: spec.lens,
    phoneHeight: spec.phoneHeight,
    subject,
    horizonY: horizonYAtCenter(cam),
    tolerance: { ...DEFAULT_TOLERANCE, ...spec.tolerance },
  };
}

/** 参考姿势按导入图里识别到的人重新放置（导入攻略截图时用） */
export function targetPoseFromLandmarks(lm: Landmark[], headTop: number, box: { cx: number; top: number; bottom: number }, aspect: number) {
  return fitToBox(lm, headTop, box, aspect);
}

// ———————————————— 虚拟现场 ————————————————

export interface VirtualWorld {
  camera: CameraModel;
  /** 镜头朝向的「罗盘读数」误差：模拟罗盘未校准，引导应改用画面对齐 */
  compassBias: number;
  subject: {
    /** 相对目标机位中线的位置（米）：沿目标朝向的距离与横向偏移 */
    distance: number;
    offset: number;
    from: PoseName;
    to: PoseName;
    /** 从 from 到 to 的过渡进度 0~1 */
    blend: number;
  } | null;
  /** 目标机位的朝向：人物位置以它为参照，转动镜头时人物不跟着转 */
  anchorHeading: number;
}

export function currentSkeleton(s: NonNullable<VirtualWorld['subject']>): Skeleton {
  return s.blend >= 1 ? POSES[s.to] : blendPose(POSES[s.from], POSES[s.to], s.blend);
}

export function subjectWorldPoints(w: VirtualWorld) {
  if (!w.subject) return null;
  return placeSkeleton(currentSkeleton(w.subject), subjectPlacement(w.anchorHeading, w.subject.distance, w.subject.offset));
}

/** 从虚拟现场生成一帧观测（不含画面对齐，对齐需要渲染像素，由模拟器负责） */
export function observeWorld(w: VirtualWorld, opts: { sensors: boolean; headingTrusted: boolean }): Observation {
  const pts = subjectWorldPoints(w);
  const proj = pts ? projectBody(pts, w.camera) : null;
  return {
    attitude: opts.sensors
      ? { heading: w.camera.heading + w.compassBias, pitch: w.camera.pitch, roll: w.camera.roll }
      : null,
    headingTrusted: opts.headingTrusted,
    frameAspect: w.camera.aspect,
    longFov: w.camera.longFov,
    pose: proj ? proj.landmarks : null,
    align: null,
    toStand: null,
  };
}

/**
 * 换算到另一个镜头：网页无法切到超广角时，把 0.5x 机位换成 1x。
 * 人物离镜头的距离按视场角正切的比例放大，使人物在画面中的大小保持不变；朝向、俯仰不变。
 * 透视会变：超广角的「拉长」效果在 1x 下减弱，界面上需说明。
 */
export function adaptSpecForLens(spec: ShotSpec, lens: Lens): ShotSpec {
  if (lens === spec.lens) return spec;
  const k = Math.tan((LENS_LONG_FOV[spec.lens] / 2) * DEG) / Math.tan((LENS_LONG_FOV[lens] / 2) * DEG);
  return {
    ...spec,
    lens,
    subject: spec.subject ? { ...spec.subject, distance: spec.subject.distance * k, offset: spec.subject.offset * k } : null,
  };
}
