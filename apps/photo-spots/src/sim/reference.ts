// 机位卡的参考图：在目标机位、推荐时间渲染一张「示范照片」，并提取扣除人物后的场景轮廓用于画面对齐。
// 编辑精选的机位卡没有真实照片版权的顾虑，用示意场景代替；导入的攻略截图走 engine/reference.ts 的分析流程。
import { edgeMap, edgePoints } from '../engine/align.ts';
import type { ShotSpec } from '../engine/shot.ts';
import { cameraForSpec, subjectWorldPoints } from '../engine/shot.ts';
import { sunPosition } from '../engine/sun.ts';
import type { Spot } from '../data/spots.ts';
import { canvasGray } from '../platform/frames.ts';
import { drawScene } from './scene.ts';

export function renderShot(spot: Spot, spec: ShotSpec, timeMs: number, longSide: number, opts: { person?: boolean; plain?: boolean } = {}): HTMLCanvasElement {
  const cam = cameraForSpec(spec);
  const w = cam.aspect >= 1 ? longSide : Math.round(longSide * cam.aspect);
  const h = cam.aspect >= 1 ? Math.round(longSide / cam.aspect) : longSide;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const sun = sunPosition(timeMs, spot.center);
  const s = spec.subject;
  const joints =
    s && opts.person !== false
      ? subjectWorldPoints({ camera: cam, compassBias: 0, anchorHeading: spec.heading, subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 } })
      : null;
  drawScene(c.getContext('2d')!, w, h, cam, { sunAzimuth: sun.azimuth, sunElevation: sun.elevation }, spot.scene, {
    figures: joints ? [{ joints }] : [],
    plain: opts.plain,
  });
  return c;
}

/**
 * 参考轮廓：只画稳定的结构（楼群、桥、栏杆、地面），不画人、太阳和灯光，
 * 这些在现场每次都不一样，混进参考轮廓只会干扰匹配。
 */
export function referenceEdges(spot: Spot, spec: ShotSpec, timeMs: number): Float32Array {
  const c = renderShot(spot, spec, timeMs, 160, { person: false, plain: true });
  const img = canvasGray(c, c.width);
  return edgePoints(edgeMap(img), img.w, img.h);
}
