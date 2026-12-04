// 从视频或画布截取画面：缩成小灰度图用于对齐与清晰度，按原尺寸截图用于保存照片。
// 截取时按目标宽高比做居中裁切，与屏幕上 object-fit: cover 的显示保持一致，
// 这样「屏幕上看到的位置」和「分析时的坐标」是同一套。
import type { GrayImage } from '../engine/align.ts';
import { grayFromRGBA } from '../engine/align.ts';

export type FrameSource = HTMLVideoElement | HTMLCanvasElement | HTMLImageElement | ImageBitmap;

export function sourceSize(src: FrameSource): { w: number; h: number } {
  if (src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight };
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

/** 以 aspect（w/h）居中裁切源画面，返回源坐标中的裁切矩形 */
export function coverCrop(sw: number, sh: number, aspect: number) {
  if (sw / sh > aspect) {
    const w = sh * aspect;
    return { x: (sw - w) / 2, y: 0, w, h: sh };
  }
  const h = sw / aspect;
  return { x: 0, y: (sh - h) / 2, w: sw, h };
}

const scratch = document.createElement('canvas');
const sctx = scratch.getContext('2d', { willReadFrequently: true })!;

/**
 * 截取小灰度图。zoom > 1 时先取中央 1/zoom 区域（数码变焦），网页无法切换长焦镜头时用它模拟 2x、3x。
 */
export function grabGray(src: FrameSource, width: number, aspect?: number, zoom = 1): GrayImage | null {
  const { w: sw, h: sh } = sourceSize(src);
  if (!sw || !sh) return null;
  const a = aspect ?? sw / sh;
  const c = coverCrop(sw, sh, a);
  const zw = c.w / zoom;
  const zh = c.h / zoom;
  const w = Math.round(width);
  const h = Math.max(1, Math.round(width / a));
  scratch.width = w;
  scratch.height = h;
  sctx.drawImage(src as CanvasImageSource, c.x + (c.w - zw) / 2, c.y + (c.h - zh) / 2, zw, zh, 0, 0, w, h);
  return grayFromRGBA(sctx.getImageData(0, 0, w, h).data, w, h);
}

/** 按显示比例截一张照片（JPEG 用的画布），长边不超过 maxLong */
export function snapshot(src: FrameSource, aspect: number, maxLong = 1600, zoom = 1): HTMLCanvasElement {
  const { w: sw, h: sh } = sourceSize(src);
  const c = coverCrop(sw, sh, aspect);
  const zw = c.w / zoom;
  const zh = c.h / zoom;
  const k = Math.min(1, maxLong / Math.max(zw, zh));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(zw * k));
  out.height = Math.max(1, Math.round(zh * k));
  out.getContext('2d')!.drawImage(src as CanvasImageSource, c.x + (c.w - zw) / 2, c.y + (c.h - zh) / 2, zw, zh, 0, 0, out.width, out.height);
  return out;
}

/** 从画布直接取灰度（模拟器与导入的图片用） */
export function canvasGray(canvas: HTMLCanvasElement, width: number): GrayImage {
  return grabGray(canvas, width)!;
}
