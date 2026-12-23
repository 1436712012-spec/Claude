// 参考图分析：从一张攻略截图或用户上传的照片里，提取能照着做的机位参数。
// 能从单张图可靠推出的：人物位置、大小、姿势；地平线位置和倾斜；手机离地高度（由地平线穿过人物的位置推算）；
// 横拍还是竖拍；场景轮廓（扣除人物后用于现场对齐）。
// 推不出的：朝向（需要现场比对）、准确的镜头倍率（截图通常没有拍摄信息）——草稿里标为「待确认」。
import { RAD } from './angles.ts';
import type { GrayImage } from './align.ts';
import { edgeMap, edgePoints, sobel } from './align.ts';
import type { FrameOrientation, Lens } from './camera.ts';
import { LENS_LONG_FOV, focalY } from './camera.ts';
import type { PhoneHeight, ShotTarget } from './guidance.ts';
import { DEFAULT_TOLERANCE, PHONE_HEIGHT_M, estimateCameraHeight } from './guidance.ts';
import type { Landmark, SubjectMetrics } from './pose.ts';
import { subjectMetrics } from './pose.ts';

export interface Horizon {
  /** 画面中心列处地平线的 y（归一化） */
  y: number;
  /** 倾斜角（度）：正值表示右端偏低 */
  angle: number;
  /** 覆盖率：沿这条线有明显水平边缘的列所占比例 */
  coverage: number;
}

/**
 * 地平线检测：在一组倾斜角上枚举直线，统计沿线「水平方向边缘」的强度与覆盖率。
 * 真正的地平线（海天线、远处地面线）横贯整个画面，用两个条件刻画「横贯」：
 * - 密度：没被人物挡住的列里，至少六成有明显的水平边缘；
 * - 跨度：最左到最右的命中点覆盖画面宽度的六成以上。
 * 人物张开双臂可能挡住大半宽度，所以只要求露出的列不少于三成，跨度条件保证线是从人物两侧穿过去的；
 * 楼顶、栏杆这类只占一段的水平线跨度不够，不会被误认。看不到地平线时返回 null，由用户手动拖动。
 */
export function detectHorizon(img: GrayImage, mask?: Uint8Array): Horizon | null {
  const { w, h } = img;
  const g = sobel(img);
  // 水平边缘强度：竖直梯度明显大于水平梯度的部分
  const e = new Float32Array(w * h);
  for (let i = 0; i < e.length; i++) {
    if (mask?.[i]) continue;
    const v = Math.abs(g.gy[i]) - 1.5 * Math.abs(g.gx[i]);
    e[i] = v > 0 ? v : 0;
  }
  const strongTh = 60;
  let best: (Horizon & { score: number }) | null = null;
  const margin = Math.round(h * 0.05);
  for (let a = -8; a <= 8; a += 0.5) {
    const slope = Math.tan(a / RAD);
    for (let y0 = margin; y0 < h - margin; y0++) {
      let sum = 0;
      let hits = 0;
      let cols = 0;
      let firstHit = w;
      let lastHit = -1;
      for (let x = 1; x < w - 1; x++) {
        const y = Math.round(y0 + (x - w / 2) * slope);
        if (y < 1 || y >= h - 1) continue;
        const i = y * w + x;
        if (mask?.[i]) continue;
        cols++;
        // 允许上下一个像素的误差：地平线经过抗锯齿后常跨两行
        const v = Math.max(e[i], e[i - w], e[i + w]);
        sum += Math.min(v, 300);
        if (v > strongTh) {
          hits++;
          if (x < firstHit) firstHit = x;
          lastHit = x;
        }
      }
      if (cols < w * 0.3 || lastHit - firstHit < w * 0.6) continue;
      const coverage = hits / cols;
      const score = (sum / cols) * coverage;
      if (!best || score > best.score) best = { y: (y0 + 0.5) / h, angle: a, coverage, score };
    }
  }
  if (!best || best.coverage < 0.6) return null;
  return { y: best.y, angle: best.angle, coverage: best.coverage };
}

/** 人物所在区域的屏蔽图：以关键点包围盒外扩，提取场景轮廓与检测地平线时排除人物 */
export function subjectMask(lm: Landmark[] | null, m: SubjectMetrics | null, w: number, h: number): Uint8Array | undefined {
  if (!lm || !m) return undefined;
  const xs = lm.filter((l) => (l.visibility ?? 1) > 0.3).map((l) => l.x);
  const pad = 0.04;
  const x0 = Math.max(0, Math.floor((Math.min(...xs) - pad) * w));
  const x1 = Math.min(w, Math.ceil((Math.max(...xs) + pad) * w));
  const y0 = Math.max(0, Math.floor((m.headTop - pad) * h));
  const y1 = Math.min(h, Math.ceil((m.feetBottom + pad / 2) * h));
  const mask = new Uint8Array(w * h);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) mask[y * w + x] = 1;
  return mask;
}

export interface ReferenceAnalysis {
  aspect: number;
  orientation: FrameOrientation;
  subject: SubjectMetrics | null;
  pose: Landmark[] | null;
  horizon: Horizon | null;
  /** 假定镜头倍率下由地平线换算的俯仰角 */
  pitch: number | null;
  cameraHeight: number | null;
  phoneHeight: PhoneHeight | null;
  /** 扣除人物后的场景轮廓点（归一化坐标），用于现场画面对齐 */
  sceneEdges: Float32Array;
  notes: string[];
}

export function nearestPhoneHeight(m: number): PhoneHeight {
  let best: PhoneHeight = 'chest';
  for (const k of Object.keys(PHONE_HEIGHT_M) as PhoneHeight[]) {
    if (Math.abs(PHONE_HEIGHT_M[k] - m) < Math.abs(PHONE_HEIGHT_M[best] - m)) best = k;
  }
  return best;
}

/**
 * @param img 缩小后的灰度图（建议长边 160~240 像素）
 * @param pose 人体检测结果（归一化坐标），没有人物时为 null
 * @param lens 假定的镜头倍率；截图里通常没有焦距信息，默认按 1x，界面上允许用户改
 */
export function analyzeReference(img: GrayImage, pose: Landmark[] | null, lens: Lens = 1, horizonOverride?: Horizon | null): ReferenceAnalysis {
  const aspect = img.w / img.h;
  const orientation: FrameOrientation = aspect < 1 ? 'portrait' : 'landscape';
  const subject = subjectMetrics(pose, aspect);
  const mask = subjectMask(pose, subject, img.w, img.h);
  const horizon = horizonOverride !== undefined ? horizonOverride : detectHorizon(img, mask);
  const f = focalY({ aspect, longFov: LENS_LONG_FOV[lens] });
  const notes: string[] = [];

  let pitch: number | null = null;
  let cameraHeight: number | null = null;
  if (horizon) {
    pitch = Math.atan((horizon.y - 0.5) / f) * RAD;
    if (subject && subject.feetInFrame) {
      cameraHeight = estimateCameraHeight(subject.feetBottom, subject.headTop, pitch, f);
    } else if (subject) {
      notes.push('人物的脚不在画面内，无法由地平线推算手机高度');
    }
  } else {
    notes.push('没有找到横贯画面的地平线（城市街景常见），可以手动拖动地平线');
  }
  if (!subject) notes.push('没有识别到人物：可作为纯风景机位，或换一张有人的截图');
  if (Math.abs(horizon?.angle ?? 0) > 1.5) notes.push(`参考图本身歪了约 ${Math.abs(horizon!.angle).toFixed(1)}°，照着拍时建议保持水平`);

  return {
    aspect,
    orientation,
    subject,
    pose: subject ? pose : null,
    horizon,
    pitch,
    cameraHeight,
    phoneHeight: cameraHeight === null ? null : nearestPhoneHeight(cameraHeight),
    sceneEdges: edgePoints(edgeMap(img, { mask }), img.w, img.h),
    notes,
  };
}

/** 由分析结果生成引导目标：朝向未知（只靠画面对齐），其余按分析值 */
export function targetFromReference(r: ReferenceAnalysis, lens: Lens = 1): ShotTarget {
  return {
    heading: 0,
    headingUnknown: true,
    pitch: r.pitch ?? 0,
    ...(r.pitch === null ? { pitchUnknown: true as const } : {}),
    orientation: r.orientation,
    lens,
    phoneHeight: r.phoneHeight ?? 'chest',
    subject:
      r.subject && r.pose
        ? { cx: r.subject.cx, top: r.subject.headTop, bottom: r.subject.feetBottom, pose: r.pose, poseName: null }
        : null,
    horizonY: r.horizon?.y ?? null,
    tolerance: { ...DEFAULT_TOLERANCE, height: r.phoneHeight ? DEFAULT_TOLERANCE.height : 9 },
  };
}
