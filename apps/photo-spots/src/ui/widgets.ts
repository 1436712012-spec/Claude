// 可视化部件：光线时间轴、太阳轨迹罗盘、手机高度示意、镜头与横竖标识、取景框叠加层、复盘对照标注。
import { DEG, angleDiff, norm360 } from '../engine/angles.ts';
import { BONES } from '../engine/pose.ts';
import type { Landmark } from '../engine/pose.ts';
import { FULL_FRAME, toFrame } from '../engine/compare.ts';
import type { CompareMarks, Rect, Span } from '../engine/compare.ts';
import type { PhoneHeight, ShotTarget } from '../engine/guidance.ts';
import { PHONE_HEIGHT_LABEL, PHONE_HEIGHT_M } from '../engine/guidance.ts';
import type { FrameOrientation, Lens } from '../engine/camera.ts';
import { hfovDeg } from '../engine/camera.ts';
import { aspectOf } from '../engine/shot.ts';
import type { TimeWindow, WindowKind } from '../engine/light.ts';
import { WINDOW_LABEL, formatClock } from '../engine/light.ts';
import { sunPosition } from '../engine/sun.ts';
import { bearingDeg } from '../engine/geo.ts';
import type { ShotCard, Spot } from '../data/spots.ts';
import type { LocalDay } from './lightinfo.ts';
import { h, s } from './dom.ts';

export const COLOR = {
  mint: '#7ef0c4',
  gold: '#f2b25c',
  blue: '#7b9cf0',
  ink: '#ece7dd',
  mute: '#8d93a0',
  red: '#ff7a66',
};

export const KIND_COLOR: Record<WindowKind, string> = {
  night: '#121a33',
  'blue-am': '#3d5cb8',
  'golden-am': '#eaa24c',
  day: '#a9cdea',
  'golden-pm': '#eaa24c',
  'blue-pm': '#3d5cb8',
};

/** 今天的光线时间轴：0~24 点的色带 + 现在 + 各机位的可拍时间窗 */
export function lightTimeline(day: LocalDay, nowMs: number, marks: { label: string; windows: TimeWindow[] }[]): SVGSVGElement {
  const W = 340;
  const barY = 18 + marks.length * 12;
  const H = barY + 40;
  const x = (ms: number) => ((ms - day.light.dayStartMs) / 86400000) * W;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'timeline', role: 'img', 'aria-label': '今日光线时间轴' });
  for (const seg of day.light.segments) {
    svg.append(s('rect', { x: x(seg.startMs), y: barY, width: Math.max(0.5, x(seg.endMs) - x(seg.startMs)), height: 14, fill: KIND_COLOR[seg.kind] }, s('title', null, WINDOW_LABEL[seg.kind])));
  }
  marks.forEach((m, i) => {
    const y = 10 + i * 12;
    svg.append(s('text', { x: 0, y: y + 3, class: 'tl-label' }, m.label));
    for (const w of m.windows) {
      svg.append(s('rect', { x: x(w.startMs), y: y - 1, width: Math.max(2, x(w.endMs) - x(w.startMs)), height: 6, rx: 3, fill: COLOR.mint }));
    }
  });
  for (let hr = 0; hr <= 24; hr += 6) {
    svg.append(s('text', { x: (hr / 24) * W, y: barY + 28, class: 'tl-hour', 'text-anchor': hr === 0 ? 'start' : hr === 24 ? 'end' : 'middle' }, `${hr}:00`));
  }
  const nx = x(nowMs);
  if (nx >= 0 && nx <= W) {
    svg.append(s('line', { x1: nx, x2: nx, y1: 4, y2: barY + 18, stroke: COLOR.ink, 'stroke-width': 1.5 }));
    svg.append(s('circle', { cx: nx, cy: barY + 7, r: 4, fill: COLOR.ink }));
  }
  if (day.light.sunriseMs) svg.append(s('text', { x: x(day.light.sunriseMs), y: barY + 40, class: 'tl-sun', 'text-anchor': 'middle' }, `日出 ${formatClock(day.light.sunriseMs, day.offset)}`));
  if (day.light.sunsetMs) svg.append(s('text', { x: x(day.light.sunsetMs), y: barY + 40, class: 'tl-sun', 'text-anchor': 'middle' }, `日落 ${formatClock(day.light.sunsetMs, day.offset)}`));
  return svg;
}

/**
 * 太阳轨迹罗盘：北在上，外圈是地平线，越往圆心太阳越高。
 * 叠加各机位的取景扇区（按镜头视场角画开口），一眼看出「太阳在镜头前方还是身后」。
 */
export function sunDial(spot: Spot, day: LocalDay, nowMs: number, cards: ShotCard[]): SVGSVGElement {
  const R = 92;
  const C = 110;
  const svg = s('svg', { viewBox: '0 0 220 220', class: 'sundial', role: 'img', 'aria-label': '太阳轨迹与机位朝向' });
  const pt = (az: number, el: number, r = R) => {
    const rr = el >= 0 ? (r * (90 - el)) / 90 : r + Math.min(14, -el * 1.5);
    return [C + Math.sin(az * DEG) * rr, C - Math.cos(az * DEG) * rr];
  };
  for (const el of [0, 30, 60]) svg.append(s('circle', { cx: C, cy: C, r: (R * (90 - el)) / 90, class: el === 0 ? 'dial-horizon' : 'dial-ring' }));
  for (const [az, label] of [[0, '北'], [90, '东'], [180, '南'], [270, '西']] as const) {
    const [x, y] = pt(az, 0, R + 12);
    svg.append(s('text', { x, y: y + 4, class: 'dial-cardinal', 'text-anchor': 'middle' }, label));
  }
  // 机位扇区
  cards.forEach((c, i) => {
    const half = hfovDeg({ aspect: aspectOf(c.spec.orientation), longFov: lensFov(c.spec.lens) }) / 2;
    const [x0, y0] = pt(c.spec.heading - half, 0, R);
    const [x1, y1] = pt(c.spec.heading + half, 0, R);
    svg.append(s('path', { d: `M${C},${C} L${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1} Z`, class: 'dial-cone' }));
    const [lx, ly] = pt(c.spec.heading, 0, R * 0.55);
    svg.append(s('text', { x: lx, y: ly + 4, class: 'dial-cone-label', 'text-anchor': 'middle' }, String(i + 1)));
  });
  // 地标方向
  const lb = bearingDeg(spot.center, spot.landmark.at);
  const [tx, ty] = pt(lb, 0, R);
  svg.append(s('line', { x1: C, y1: C, x2: tx, y2: ty, class: 'dial-landmark' }));
  // 今天的太阳轨迹：每 10 分钟一个点，黄金时刻段用金色
  if (day.light.sunriseMs && day.light.sunsetMs) {
    let d = '';
    let gold = '';
    for (let t = day.light.sunriseMs - 1800000; t <= day.light.sunsetMs + 1800000; t += 600000) {
      const p = sunPosition(t, spot.center);
      if (p.elevation < -4) continue;
      const [x, y] = pt(p.azimuth, p.elevation);
      d += `${d ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
      if (p.elevation < 6) gold += `M${x.toFixed(1)},${y.toFixed(1)}h0.01`;
    }
    svg.append(s('path', { d, class: 'dial-path' }));
    svg.append(s('path', { d: gold, class: 'dial-gold' }));
  }
  const now = sunPosition(nowMs, spot.center);
  const [sx, sy] = pt(now.azimuth, now.elevation);
  svg.append(s('circle', { cx: sx, cy: sy, r: 7, class: now.elevation > -4 ? 'dial-sun' : 'dial-sun below' }));
  return svg;
}

function lensFov(l: Lens): number {
  return { 0.5: 106.1, 1: 67.3, 2: 36.8, 3: 25.3 }[l];
}

/** 手机高度示意：1.65 米的人形 + 四档高度，目标档位高亮 */
export function phoneHeightFigure(target: PhoneHeight): SVGSVGElement {
  const H = 150;
  const ground = 140;
  const scale = 120 / 1.9;
  const y = (m: number) => ground - m * scale;
  const svg = s('svg', { viewBox: `0 0 150 ${H}`, class: 'height-fig', role: 'img', 'aria-label': PHONE_HEIGHT_LABEL[target] });
  svg.append(s('line', { x1: 8, x2: 142, y1: ground, y2: ground, class: 'hf-ground' }));
  // 人形（1.65 米）
  const top = y(1.65);
  const g = s('g', { class: 'hf-person' });
  g.append(s('circle', { cx: 44, cy: top + 9, r: 9 }));
  g.append(s('path', { d: `M44,${top + 20} L44,${y(0.85)} M44,${top + 28} L30,${y(0.95)} M44,${top + 28} L58,${y(0.95)} M44,${y(0.85)} L35,${ground} M44,${y(0.85)} L53,${ground}` }));
  svg.append(g);
  for (const k of Object.keys(PHONE_HEIGHT_M) as PhoneHeight[]) {
    const yy = y(PHONE_HEIGHT_M[k]);
    const on = k === target;
    svg.append(s('line', { x1: 70, x2: 142, y1: yy, y2: yy, class: on ? 'hf-level on' : 'hf-level' }));
    svg.append(s('rect', { x: 96, y: yy - 7, width: 9, height: 14, rx: 2, class: on ? 'hf-phone on' : 'hf-phone' }));
    svg.append(s('text', { x: 142, y: yy - 4, class: on ? 'hf-text on' : 'hf-text', 'text-anchor': 'end' }, `${PHONE_HEIGHT_M[k]} m`));
  }
  return svg;
}

export function lensChips(lens: Lens): HTMLElement {
  return h('div', { class: 'chips' }, ...([0.5, 1, 2, 3] as Lens[]).map((l) => h('span', { class: l === lens ? 'chip on' : 'chip' }, `${l}x`)));
}

export function orientationIcon(o: FrameOrientation): SVGSVGElement {
  const [w, hh] = o === 'portrait' ? [18, 26] : [26, 18];
  return s('svg', { viewBox: '0 0 30 30', class: 'orient-icon' }, s('rect', { x: (30 - w) / 2, y: (30 - hh) / 2, width: w, height: hh, rx: 3 }));
}

/** 「对准地标右侧 6°」这类人能理解的朝向描述 */
export function headingPhrase(spot: Spot, heading: number): string {
  const d = angleDiff(heading, bearingDeg(spot.center, spot.landmark.at));
  if (Math.abs(d) < 1.5) return `正对${spot.landmark.name}`;
  return `${spot.landmark.name}${d > 0 ? '右' : '左'}侧 ${Math.round(Math.abs(d))}°`;
}

// —————— 取景框叠加层（画布） ——————

export interface OverlayOptions {
  thirds?: boolean;
  ghost?: boolean;
  box?: boolean;
  horizon?: number | null;
  /** 实时骨架 */
  live?: Landmark[] | null;
  /** 参考轮廓点（归一化）与它在实时画面中的偏移 */
  edges?: { pts: Float32Array; dx: number; dy: number; scale: number } | null;
  /** 目标方向在画面中的位置（取景准星）；r 为容差圈半径（画面宽度的比例） */
  aim?: { x: number; y: number; r: number } | null;
  /** 参考轮廓的不透明度：对准后淡出，不再遮挡画面 */
  edgeAlpha?: number;
  /** 横滚（度）：画水平仪 */
  roll?: number | null;
  rollOk?: boolean;
}

export function drawOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, target: ShotTarget | null, o: OverlayOptions) {
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (o.thirds) {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const k of [1, 2]) {
      ctx.moveTo((w * k) / 3, 0);
      ctx.lineTo((w * k) / 3, h);
      ctx.moveTo(0, (h * k) / 3);
      ctx.lineTo(w, (h * k) / 3);
    }
    ctx.stroke();
  }
  if (o.edges) {
    const { pts, dx, dy, scale } = o.edges;
    ctx.fillStyle = `rgba(126,240,196,${o.edgeAlpha ?? 0.6})`;
    const r = Math.max(1.2, w / 380);
    for (let i = 0; i < pts.length; i += 2) {
      const x = (0.5 + scale * (pts[i] - 0.5) + dx) * w;
      const y = (0.5 + scale * (pts[i + 1] - 0.5) + dy) * h;
      ctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
  }
  if (o.horizon !== undefined && o.horizon !== null) {
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(126,240,196,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, o.horizon * h);
    ctx.lineTo(w, o.horizon * h);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const t = target?.subject;
  if (t && o.box) {
    // 目标框只画四个角：比完整矩形更不挡画面
    const bh = t.bottom - t.top;
    const bw = bh * 0.42 * (h / w);
    const x0 = (t.cx - bw / 2) * w;
    const x1 = (t.cx + bw / 2) * w;
    const y0 = t.top * h;
    const y1 = t.bottom * h;
    const c = Math.min(18, (x1 - x0) / 3);
    ctx.strokeStyle = COLOR.mint;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
      ctx.moveTo(x + sx * c, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * c);
    }
    ctx.stroke();
  }
  if (t?.pose && o.ghost) drawSkeleton(ctx, w, h, t.pose, 'rgba(126,240,196,0.85)', true);
  if (o.live) drawSkeleton(ctx, w, h, o.live, 'rgba(255,255,255,0.9)', false);
  if (o.roll !== undefined && o.roll !== null) drawLevel(ctx, w, h, o.roll, !!o.rollOk);
  if (o.aim) drawAim(ctx, w, h, o.aim);
}

// —————— 复盘对照台的标注 ——————

/**
 * 参考用薄荷绿虚线、照片实测用白色实线、该挪的方向用金色箭头。
 * 参考标注画在参考图实际显示的区域 ref 里（居中裁切或完整显示），照片标注画满整个画框。
 * 照片背景亮暗不定（天空、水面、夜景），线条统一带一圈暗色投影，任何底色上都看得清。
 */
export function drawCompareMarks(ctx: CanvasRenderingContext2D, w: number, h: number, m: CompareMarks, ref: Rect = FULL_FRAME) {
  ctx.clearRect(0, 0, w, h);
  const u = Math.max(1, w / 420);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 4 * u;
  const mint = 'rgba(126,240,196,0.9)';
  const white = 'rgba(255,255,255,0.92)';

  // —— 参考：只在参考图显示的区域内画，横竖拍反、完整显示时不会画到黑边上 ——
  const rx = ref.x * w;
  const ry = ref.y * h;
  const rw = ref.w * w;
  const rh = ref.h * h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.max(0, rx), Math.max(0, ry), Math.min(w, rx + rw) - Math.max(0, rx), Math.min(h, ry + rh) - Math.max(0, ry));
  ctx.clip();
  ctx.translate(rx, ry);
  if (m.target.horizonY !== null) strokeLine(ctx, 0, m.target.horizonY * rh, rw, m.target.horizonY * rh, mint, 1.6 * u, [9 * u, 7 * u]);
  if (m.target.pose) drawSkeleton(ctx, rw, rh, m.target.pose, mint, true);
  else if (m.target.span) drawSpan(ctx, rw, rh, m.target.span, mint, true, u);
  ctx.restore();

  // —— 照片实测：地平线绕画面中心按横滚转过去，和照片里看到的那条线重合 ——
  if (m.shot.horizonY !== null) {
    const th = m.shot.horizonTilt * DEG;
    const d = (m.shot.horizonY - 0.5) * h;
    const px = w / 2 - Math.sin(th) * d;
    const py = h / 2 + Math.cos(th) * d;
    const L = Math.hypot(w, h);
    strokeLine(ctx, px - Math.cos(th) * L, py - Math.sin(th) * L, px + Math.cos(th) * L, py + Math.sin(th) * L, 'rgba(255,255,255,0.85)', 1.6 * u, []);
  }
  if (m.shot.pose) drawSkeleton(ctx, w, h, m.shot.pose, white, false);
  else if (m.shot.span) drawSpan(ctx, w, h, m.shot.span, white, false, u);

  if (m.move) {
    const to = toFrame(m.move.to, ref);
    const x0 = m.move.from.x * w;
    const y0 = m.move.from.y * h;
    const x1 = to.x * w;
    const y1 = to.y * h;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const head = Math.min(14 * u, len * 0.45);
    ctx.strokeStyle = COLOR.gold;
    ctx.fillStyle = COLOR.gold;
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.arc(x0, y0, 4 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 - Math.cos(ang) * head * 0.6, y1 - Math.sin(ang) * head * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(ang - 0.45) * head, y1 - Math.sin(ang - 0.45) * head);
    ctx.lineTo(x1 - Math.cos(ang + 0.45) * head, y1 - Math.sin(ang + 0.45) * head);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function strokeLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, width: number, dash: number[]) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** 身高标尺：竖线连接头顶与脚底，两端短横 */
function drawSpan(ctx: CanvasRenderingContext2D, w: number, h: number, s: Span, color: string, dashed: boolean, u: number) {
  const x = s.cx * w;
  const tick = 10 * u;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2 * u;
  ctx.setLineDash(dashed ? [7 * u, 5 * u] : []);
  ctx.beginPath();
  ctx.moveTo(x, s.top * h);
  ctx.lineTo(x, s.bottom * h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const y of [s.top * h, s.bottom * h]) {
    ctx.moveTo(x - tick, y);
    ctx.lineTo(x + tick, y);
  }
  ctx.stroke();
}

function drawSkeleton(ctx: CanvasRenderingContext2D, w: number, h: number, lm: Landmark[], color: string, dashed: boolean) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, w / 220);
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  for (const [a, b] of BONES) {
    const p = lm[a];
    const q = lm[b];
    if ((p.visibility ?? 1) < 0.3 || (q.visibility ?? 1) < 0.3) continue;
    ctx.moveTo(p.x * w, p.y * h);
    ctx.lineTo(q.x * w, q.y * h);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  const nose = lm[0];
  const sh = { x: (lm[11].x + lm[12].x) / 2, y: (lm[11].y + lm[12].y) / 2 };
  const r = Math.hypot((nose.x - sh.x) * w, (nose.y - sh.y) * h) * 0.55;
  if ((nose.visibility ?? 1) > 0.3) {
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(nose.x * w, nose.y * h - r * 0.3, Math.max(4, r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** 水平仪：屏幕中央一条随横滚倾斜的线，两端短横是「正」的参照；摆正后变金色 */
function drawLevel(ctx: CanvasRenderingContext2D, w: number, h: number, roll: number, ok: boolean) {
  const cx = w / 2;
  const cy = h / 2;
  const L = Math.min(w, h) * 0.28;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-L - 26, 0);
  ctx.lineTo(-L - 8, 0);
  ctx.moveTo(L + 8, 0);
  ctx.lineTo(L + 26, 0);
  ctx.stroke();
  // 画面里的水平线方向与手机横滚相反
  ctx.rotate(-roll * DEG);
  ctx.strokeStyle = ok ? COLOR.gold : 'rgba(255,255,255,0.9)';
  ctx.lineWidth = ok ? 3 : 2;
  ctx.beginPath();
  ctx.moveTo(-L, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(L, 0);
  ctx.stroke();
  ctx.restore();
}

/** 取景准星：中心的圆是允许的误差范围，目标方向是会移动的点；把点移进圆里就对准了 */
function drawAim(ctx: CanvasRenderingContext2D, w: number, h: number, aim: { x: number; y: number; r: number }) {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.max(12, aim.r * w);
  const tx = Math.min(w - 14, Math.max(14, aim.x * w));
  const ty = Math.min(h - 14, Math.max(14, aim.y * h));
  const inside = Math.hypot(tx - cx, ty - cy) < r;
  ctx.strokeStyle = inside ? COLOR.mint : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (!inside) {
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(126,240,196,0.6)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = COLOR.mint;
  ctx.beginPath();
  ctx.arc(tx, ty, inside ? r * 0.45 : 6, 0, Math.PI * 2);
  ctx.fill();
}

/** 朝向刻度带：当前朝向居中，标出目标、太阳、地标 */
/**
 * @param labels compass：朝向是真实的，标东南西北与度数；offset：朝向只相对参考图有意义，标与参考方向相差的度数；
 *   none：朝向的零点是任意的（未校准的 iPhone），只画刻度，标方位会误导
 */
export function drawHeadingTape(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  heading: number,
  marks: { az: number; color: string; label: string; shape: 'tri' | 'dot' | 'sun' }[],
  labels: 'compass' | 'offset' | 'none' = 'compass',
) {
  ctx.clearRect(0, 0, w, h);
  const span = 90;
  const px = w / span;
  const xOf = (az: number) => w / 2 + angleDiff(az, heading) * px;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  const start = Math.floor((heading - span / 2) / 5) * 5;
  for (let a = start; a <= heading + span / 2; a += 5) {
    const x = xOf(a);
    const major = norm360(a) % 45 === 0;
    ctx.beginPath();
    ctx.moveTo(x, h - 4);
    ctx.lineTo(x, h - (major ? 14 : a % 15 === 0 ? 10 : 6));
    ctx.stroke();
    if (labels === 'none') continue;
    if (labels === 'offset') {
      // 参考方向为 0：左右各标多少度
      if (norm360(a) % 15 === 0) ctx.fillText(String(Math.abs(angleDiff(a, 0))), x, h - 17);
    } else if (major) ctx.fillText(['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(norm360(a) / 45) % 8], x, h - 17);
    else if (norm360(a) % 15 === 0) ctx.fillText(String(norm360(a)), x, h - 17);
  }
  for (const m of marks) {
    const x = xOf(m.az);
    if (x < -10 || x > w + 10) continue;
    ctx.fillStyle = m.color;
    ctx.beginPath();
    if (m.shape === 'tri') {
      ctx.moveTo(x, 12);
      ctx.lineTo(x - 6, 2);
      ctx.lineTo(x + 6, 2);
    } else ctx.arc(x, 8, m.shape === 'sun' ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLOR.ink;
  ctx.fillRect(w / 2 - 1, 0, 2, h);
}
