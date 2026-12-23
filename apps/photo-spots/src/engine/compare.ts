// 复盘对照台的标注：参考（目标）该是什么样、照片里实际是什么样、人物该往哪挪。
// 判断差异用的坐标归一化到照片画面（0~1），与取景引导判分的口径一致；
// 画到屏幕上时，参考标注跟着参考图实际显示的区域走（见 fitRect），这样虚线骨架正好落在参考图的人身上。
import { DEG } from './angles.ts';
import { LENS_LONG_FOV, focalY } from './camera.ts';
import type { Assessment, ShotTarget } from './guidance.ts';
import type { Landmark } from './pose.ts';
import { aspectOf } from './shot.ts';

export interface Pt {
  x: number;
  y: number;
}

/** 人物在画面中的竖向范围：中线横坐标、头顶、脚底 */
export interface Span {
  cx: number;
  top: number;
  bottom: number;
}

/** 参考图在画框中实际显示的区域（以画框为单位，可以超出 0~1：居中裁切时参考图比画框大） */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_FRAME: Rect = { x: 0, y: 0, w: 1, h: 1 };

export interface CompareMarks {
  /** 参考里的地平线与人物（虚线），坐标属于参考图自己的画面 */
  target: { horizonY: number | null; span: Span | null; pose: Landmark[] | null };
  /** 照片里实测的地平线与人物（实线）；horizonTilt 是地平线在照片里的倾角（度，顺时针为正） */
  shot: { horizonY: number | null; horizonTilt: number; span: Span | null; pose: Landmark[] | null };
  /** 人物该往哪挪：从照片里的位置指向参考位置；在容差内或无法比较时为 null */
  move: { from: Pt; to: Pt } | null;
  /** 人物高度 / 参考高度：大于 1 表示拍大了；无法比较为 null */
  sizeRatio: number | null;
  /** 地平线高低差（照片 - 参考，画面高度的比例，正数表示照片里地平线更低）；无法比较为 null */
  horizonShift: number | null;
  /** 横竖拍反了：两个画面的坐标没有可比性，只提示横竖，不画箭头、不比大小 */
  orientationMismatch: boolean;
  /** 超出容差的差异，作为图例旁的读数；按「先改什么」排列：横竖、人物入画、方向、位置、大小、地平线 */
  notes: string[];
  /** 有可以比较的内容，并且全部在容差内 */
  matched: boolean;
}

const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
const deg = (v: number) => `${Math.round(Math.abs(v))}°`;

/**
 * 由机位目标、连拍时的评估结果和那一刻的人体关键点，算出对照台要画的标注。
 * 判断「超出」用与取景引导相同的容差，复盘里标出来的差异就是引导时没有达标的那几项。
 */
export function compareMarks(target: ShotTarget, a: Assessment, pose: Landmark[] | null): CompareMarks {
  const tol = target.tolerance;
  const t = target.subject;
  const s = a.subject;
  const targetSpan: Span | null = t ? { cx: t.cx, top: t.top, bottom: t.bottom } : null;
  const shotSpan: Span | null = s ? { cx: s.cx, top: s.headTop, bottom: s.feetBottom } : null;
  const orientationMismatch = a.factors.some((f) => f.key === 'orientation' && !f.ok);
  const notes: string[] = [];
  let move: CompareMarks['move'] = null;
  let sizeRatio: number | null = null;
  let horizonShift: number | null = null;
  // 上下方向的容差：引导按角度放行（俯仰差 tol.pitch 以内就自动连拍），这里必须用同一把尺换算成画面高度，
  // 否则用户刚听到「全部到位」，复盘又说拍歪了；长焦下同样的角度在画面里移动得多，差别尤其大
  // 离画面中心越远，同样的角度移动得越多，所以按目标所在的高度 y 计算
  const f = focalY({ aspect: aspectOf(target.orientation), longFov: LENS_LONG_FOV[target.lens] });
  const verticalTol = (y: number) => {
    const a = Math.atan((0.5 - y) / f);
    const shift = (d: number) => Math.abs(Math.tan(a + d * DEG) - Math.tan(a)) * f;
    return Math.max(tol.position, shift(tol.pitch), shift(-tol.pitch));
  };

  if (orientationMismatch) {
    notes.push(`横竖拍反了：这个机位要${target.orientation === 'portrait' ? '竖' : '横'}着拍`);
  } else {
    if (targetSpan && !shotSpan) notes.push('照片里没有检测到完整的人物');
    const aim = a.aimError;
    if (aim && Math.abs(aim.heading) > tol.heading) notes.push(`镜头应向${aim.heading > 0 ? '右' : '左'}转 ${deg(aim.heading)}`);
    if (targetSpan && shotSpan) {
      // 箭头连接人物的中点：横向是站位，纵向是镜头高低与远近一起造成的上下偏移
      const from = { x: shotSpan.cx, y: (shotSpan.top + shotSpan.bottom) / 2 };
      const to = { x: targetSpan.cx, y: (targetSpan.top + targetSpan.bottom) / 2 };
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (Math.abs(dx) > tol.position || Math.abs(dy) > verticalTol(to.y)) move = { from, to };
      if (Math.abs(dx) > tol.position) notes.push(`人物应在画面${dx < 0 ? '更左' : '更右'} ${pct(dx)}`);
      const targetH = targetSpan.bottom - targetSpan.top;
      if (targetH > 0) {
        sizeRatio = (shotSpan.bottom - shotSpan.top) / targetH;
        if (Math.abs(sizeRatio - 1) > tol.size) notes.push(`人物${sizeRatio > 1 ? '大了' : '小了'} ${pct(sizeRatio - 1)}`);
      }
    }
    if (target.horizonY !== null && a.horizonY !== null) {
      horizonShift = a.horizonY - target.horizonY;
      if (Math.abs(horizonShift) > verticalTol(target.horizonY)) notes.push(`地平线${horizonShift > 0 ? '低了' : '高了'} ${pct(horizonShift)}`);
    } else if (aim && Math.abs(aim.pitch) > tol.pitch) {
      // 看不到地平线的机位，俯仰偏差没有别的标注能体现，直接说角度
      notes.push(`镜头应${aim.pitch > 0 ? '上仰' : '下压'} ${deg(aim.pitch)}`);
    }
  }

  const comparable = !orientationMismatch && ((targetSpan !== null && shotSpan !== null) || horizonShift !== null);
  return {
    target: { horizonY: target.horizonY, span: targetSpan, pose: t?.pose ?? null },
    // 照片里地平线的倾斜方向与手机横滚相反，与取景时水平仪的画法一致
    shot: { horizonY: a.horizonY, horizonTilt: a.roll === null ? 0 : -a.roll, span: shotSpan, pose },
    move,
    sizeRatio,
    horizonShift,
    orientationMismatch,
    notes,
    matched: comparable && notes.length === 0,
  };
}

/**
 * 参考图按 object-fit 放进画框后实际占据的区域。cover 居中裁切铺满，contain 完整显示、两侧留黑边。
 * 宽高比未知（图还没加载）时按铺满整个画框处理。
 */
export function fitRect(refAspect: number, frameAspect: number, mode: 'cover' | 'contain'): Rect {
  if (!(refAspect > 0) || !(frameAspect > 0)) return FULL_FRAME;
  const wider = refAspect > frameAspect;
  // cover 时较「宽」的一边超出画框；contain 时较「宽」的一边贴边、另一边留空
  if (wider === (mode === 'cover')) {
    const w = refAspect / frameAspect;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = frameAspect / refAspect;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

/** 参考图坐标（0~1）换算到画框坐标 */
export function toFrame(p: Pt, r: Rect): Pt {
  return { x: r.x + p.x * r.w, y: r.y + p.y * r.h };
}

/**
 * 参考图按照片的宽高比居中裁切（object-fit: cover）后，原图被裁掉的比例。
 * 比例不同时对照只看构图大意，图例里要说明，免得用户以为是自己拍偏了。
 */
export function coverLoss(refAspect: number, frameAspect: number): number {
  if (!(refAspect > 0) || !(frameAspect > 0)) return 0;
  return 1 - Math.min(refAspect, frameAspect) / Math.max(refAspect, frameAspect);
}

/** 分割线位置：指针坐标换算成 0~1，并在两端留出一点余量，保证拖到边上也还能抓住分割线 */
export function splitFromPointer(clientX: number, left: number, width: number, margin = 0.02): number {
  if (!(width > 0)) return 0.5;
  const v = (clientX - left) / width;
  return Math.min(1 - margin, Math.max(margin, v));
}
