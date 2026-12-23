// 舞台：在任意时刻渲染某个机位看出去的场景。
// 画得比成片宽一圈，中间的取景框才是会拍到的画面——用户先看到「这个地方」，再看到「该框住哪一块」。
import { focalY } from '../engine/camera.ts';
import { DEG } from '../engine/angles.ts';
import type { ShotSpec } from '../engine/shot.ts';
import { cameraForSpec, subjectWorldPoints } from '../engine/shot.ts';
import { sunPosition } from '../engine/sun.ts';
import type { ShotCard, Spot } from '../data/spots.ts';
import { drawScene } from '../sim/scene.ts';
import { h } from './dom.ts';
import { COLOR } from './widgets.ts';

export interface SceneStage {
  el: HTMLElement;
  show(spot: Spot, card: ShotCard, ms: number, good: boolean): void;
  dispose(): void;
}

const TOP_BAR = 40;
const longFovFor = (aspect: number, f: number) => (2 * Math.atan((aspect >= 1 ? aspect / 2 : 0.5) / f)) / DEG;

/** 与机位同一个镜头朝向、但画幅换成舞台比例的相机；取景框正好占舞台高度的 k */
function wideCamera(spec: ShotSpec, W: number, H: number) {
  const cam = cameraForSpec(spec);
  const k = Math.min(0.86, (0.86 * W) / (H * cam.aspect));
  const aspect = W / H;
  const f = focalY(cam) * k;
  return { cam: { ...cam, aspect, longFov: longFovFor(aspect, f) }, frame: { w: k * H * cam.aspect, h: k * H } };
}

export function sceneStage(label: string): SceneStage {
  const canvas = h('canvas', { role: 'img', 'aria-label': label });
  const el = h('div', { class: 'scene-stage' }, canvas);
  let last: [Spot, ShotCard, number, boolean] | null = null;
  let raf = 0;

  function draw() {
    raf = 0;
    if (!last || !el.clientWidth) return;
    const [spot, card, ms, good] = last;
    // 限制像素数：拖动时间时每帧都要重画，超过 900 像素宽肉眼看不出差别
    const scale = Math.min(devicePixelRatio || 1, 900 / el.clientWidth, 2);
    const W = Math.round(el.clientWidth * scale);
    const H = Math.round(el.clientHeight * scale);
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    const ctx = canvas.getContext('2d')!;
    // 顶部压着一条导航：把画面整体下移半个导航高，取景框不被它挡住
    const V = H - TOP_BAR * scale;
    const { cam, frame } = wideCamera(card.spec, W, V);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, W, H);
    const sun = sunPosition(ms, spot.center);
    const s = card.spec.subject;
    const joints = s ? subjectWorldPoints({ camera: cam, compassBias: 0, anchorHeading: card.spec.heading, subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 } }) : null;
    // 先按「上下都多出一个导航高」的画幅渲染再平移，导航底下露出来的是真实的天空而不是黑边
    const full = H + TOP_BAR * scale;
    const tall = { ...cam, aspect: W / full, longFov: longFovFor(W / full, focalY(cam) * (V / full)) };
    drawScene(ctx, W, full, tall, { sunAzimuth: sun.azimuth, sunElevation: sun.elevation }, spot.scene, { figures: joints ? [{ joints }] : [] });
    // 取景框外压暗，框角在可拍时变成薄荷绿：和取景页「对齐了」用同一种颜色
    const x = (W - frame.w) / 2;
    const y = TOP_BAR * scale + (V - frame.h) / 2;
    ctx.fillStyle = 'rgba(7,9,14,0.42)';
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.rect(x, y, frame.w, frame.h);
    ctx.fill('evenodd');
    ctx.strokeStyle = good ? COLOR.mint : 'rgba(236,231,221,0.85)';
    ctx.lineWidth = 2 * scale;
    const L = 18 * scale;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + frame.w, y, -1, 1], [x, y + frame.h, 1, -1], [x + frame.w, y + frame.h, -1, -1]]) {
      ctx.moveTo(cx + dx * L, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * L);
    }
    ctx.stroke();
  }
  const queue = () => (raf ||= requestAnimationFrame(draw));
  const ro = new ResizeObserver(queue);
  ro.observe(el);
  return {
    el,
    show(...a) {
      last = a;
      queue();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}
