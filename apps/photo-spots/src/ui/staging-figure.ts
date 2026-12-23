// 站位图：侧视图讲「多远、多低、仰多少」，俯视图讲「谁偏哪边、光从哪来」。几何来自 engine/staging.ts，两张图都按比例画。
import { DEG } from '../engine/angles.ts';
import { bearingDeg } from '../engine/geo.ts';
import { PHONE_HEIGHT_LABEL } from '../engine/guidance.ts';
import { lightRelation } from '../engine/light.ts';
import type { P } from '../engine/staging.ts';
import { HEAD_R, paces, planView, sideView } from '../engine/staging.ts';
import { sunPosition } from '../engine/sun.ts';
import type { ShotCard, Spot } from '../data/spots.ts';
import { landmarkDistance } from '../data/spots.ts';
import { s } from './dom.ts';

const W = 340;
const BEHIND = 0.75;

export function sideFigure(spot: Spot, card: ShotCard): SVGSVGElement {
  const v = sideView(card.spec);
  const H = 214;
  const ground = 166;
  const D = v.subject?.distance ?? 3;
  const left = 62;
  const right = W - 60;
  // 拍照的人身后留 BEHIND 米放身体，人物身后留 0.4 米
  const k = Math.min(70, (right - left) / (D + BEHIND + 0.4), (ground - 14) / 2.1);
  const x0 = left + BEHIND * k + (right - left - (D + BEHIND + 0.4) * k) / 2;
  const X = (m: number) => x0 + m * k;
  const Y = (m: number) => ground - m * k;
  const path = (pts: readonly P[]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join('');
  const px = X(0);
  const py = Y(v.phone[1]);
  const ray = (deg: number, len = 600) => [px + Math.cos(deg * DEG) * len, py - Math.sin(deg * DEG) * len];
  const [tx, ty] = ray(v.top);
  const [bx, by] = ray(v.bottom);
  const [cx, cy] = ray(v.pitch);
  const who = card.spec.subject ? `，同伴在前方 ${D.toFixed(1)} 米` : '';
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'stg', role: 'img', 'aria-label': `侧视图：${PHONE_HEIGHT_LABEL[card.spec.phoneHeight]}，离地 ${v.phone[1]} 米${who}，镜头${pitchText(v.pitch)}` });
  svg.append(
    s('defs', null,
      s('clipPath', { id: 'stg-above' }, s('rect', { x: 0, y: 0, width: W, height: ground })),
      s('linearGradient', { id: 'stg-beam', gradientUnits: 'userSpaceOnUse', x1: px, x2: W, y1: 0, y2: 0 }, s('stop', { offset: 0, class: 'stg-b0' }), s('stop', { offset: 1, class: 'stg-b1' })),
    ),
  );
  const beam = s('g', { 'clip-path': 'url(#stg-above)' }, s('path', { d: `M${px},${py} L${tx},${ty} L${bx},${by} Z`, fill: 'url(#stg-beam)' }), s('path', { d: `M${px},${py} L${tx},${ty} M${px},${py} L${bx},${by}`, class: 'stg-edge' }), s('path', { d: `M${px},${py} L${cx},${cy}`, class: 'stg-axis' }));
  const far: SVGElement[] = [];
  // 远处地标：按真实高度角画在图的右缘，能看出塔尖是否在视野里
  const lb = bearingDeg(card.stand.at, spot.landmark.at);
  const plan = planView(card.spec, { azimuth: 0, elevation: 0 }, lb);
  if (Math.abs(plan.landmark) < plan.half) {
    const e = Math.atan2(spot.landmark.heightM - v.phone[1], landmarkDistance(spot)) / DEG;
    const lx = W - 20;
    const top = Math.max(16, py - Math.tan(e * DEG) * (lx - px));
    beam.append(s('path', { d: `M${lx - 7},${ground} L${lx - 5},${top + 10} L${lx},${top} L${lx + 5},${top + 10} L${lx + 7},${ground} Z`, class: 'stg-tower' }));
    far.push(s('path', { d: `M${lx - 18},${ground} h7`, class: 'stg-break' }), s('path', { d: `M${lx - 20},${ground + 4} l4,-8 M${lx - 13},${ground + 4} l4,-8`, class: 'stg-dim' }), s('text', { x: W - 2, y: ground + 16, class: 'stg-t mute', 'text-anchor': 'end' }, spot.landmark.name));
  }
  svg.append(beam, s('line', { x1: 0, x2: W, y1: ground, y2: ground, class: 'stg-ground' }), ...far);
  // 手机离地高度：左侧的尺
  svg.append(
    s('path', { d: `M46,${ground} V${py} M42,${py} H50 M42,${ground} H50`, class: 'stg-dim' }),
    s('path', { d: `M50,${py} H${px - 6}`, class: 'stg-dot' }),
    s('text', { x: 39, y: (py + ground) / 2 + 1, class: 'stg-n', 'text-anchor': 'end' }, `${v.phone[1]}`),
    s('text', { x: 39, y: (py + ground) / 2 + 13, class: 'stg-t mute', 'text-anchor': 'end' }, '米'),
  );
  svg.append(
    s('g', { class: 'stg-me' }, s('circle', { cx: X(v.photographer.head[0]), cy: Y(v.photographer.head[1]), r: HEAD_R * k }), ...v.photographer.lines.map((l) => s('path', { d: path(l) }))),
    s('rect', { x: -2, y: -5.5, width: 4, height: 11, rx: 1.2, class: 'stg-phone', transform: `translate(${px},${py}) rotate(${-v.pitch})` }),
    s('text', { x: X(-0.45), y: ground + 16, class: 'stg-t', 'text-anchor': 'middle' }, '你'),
  );
  if (v.subject) {
    svg.append(
      s('g', { class: 'stg-ta' }, s('circle', { cx: X(v.subject.head[0]), cy: Y(v.subject.head[1]), r: HEAD_R * k }), ...v.subject.lines.map((l) => s('path', { d: path(l) }))),
      s('text', { x: X(D), y: ground + 16, class: 'stg-t', 'text-anchor': 'middle' }, 'TA'),
      s('path', { d: `M${px},${ground + 26} H${X(D)} M${px},${ground + 22} v8 M${X(D)},${ground + 22} v8`, class: 'stg-dim' }),
      s('text', { x: Math.max(70, Math.min(W - 70, (px + X(D)) / 2)), y: ground + 43, class: 'stg-n', 'text-anchor': 'middle' }, D < 2 ? `${D.toFixed(1)} 米` : paces(D)),
    );
  }
  // 仰角读数沿着视线放：两人之间够宽就放中间，否则放到人物身后，不压住人
  const gap = X(D) - px;
  const ax = gap > 110 ? px + gap / 2 : X(D) + 50;
  svg.append(s('text', { x: ax, y: py - Math.tan(v.pitch * DEG) * (ax - px) - 7, class: 'stg-n mint', 'text-anchor': 'middle' }, pitchText(v.pitch)));
  return svg;
}

export const pitchText = (p: number) => (p > 0 ? `上仰 ${p}°` : p < 0 ? `下俯 ${-p}°` : '水平');

const SIDE = { front: '顺光', side: '侧光', back: '逆光', none: '无直射光' } as const;

/** 俯视图：图的正上方是镜头朝向。太阳随光带移动，返回的 update 只重画光线部分 */
export function planFigure(spot: Spot, card: ShotCard): { el: SVGSVGElement; update(ms: number): string } {
  const H = 236;
  const cx = W / 2;
  const cy = 118;
  const R = 96;
  const lb = bearingDeg(card.stand.at, spot.landmark.at);
  const v = planView(card.spec, { azimuth: 0, elevation: 0 }, lb);
  const on = (deg: number, r = R): P => [cx + Math.sin(deg * DEG) * r, cy - Math.cos(deg * DEG) * r];
  const me: P = [cx, cy + 58];
  const k = Math.min(58, 104 / (v.subject?.[1] ?? 3));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'stg', role: 'img', 'aria-label': '俯视图：人物站位与光线方向' });
  // 视野扇形从「你」出发，裁在圆内
  const [lx, ly] = [me[0] - Math.sin(v.half * DEG) * 400, me[1] - Math.cos(v.half * DEG) * 400];
  const light = s('g', null);
  svg.append(
    s('defs', null, s('clipPath', { id: 'stg-ring' }, s('circle', { cx, cy, r: R }))),
    s('circle', { cx, cy, r: R, class: 'stg-ring' }),
    s('path', { d: `M${me[0]},${me[1]} L${lx},${ly} L${2 * cx - lx},${ly} Z`, class: 'stg-fan', 'clip-path': 'url(#stg-ring)' }),
    s('path', { d: `M${me[0]},${me[1]} V${cy - R}`, class: 'stg-axis' }),
    light,
  );
  const [nx, ny] = on(v.north, R + 13);
  svg.append(s('text', { x: nx, y: ny + 4, class: 'stg-t mute', 'text-anchor': 'middle' }, '北'));
  if (Math.abs(v.landmark) < 100) {
    const [a, b] = on(v.landmark);
    const [c, d] = on(v.landmark, R + 9);
    svg.append(s('path', { d: `M${a},${b} L${c},${d}`, class: 'stg-dim' }), s('text', { x: c, y: d - 4, class: 'stg-t', 'text-anchor': v.landmark < -8 ? 'end' : v.landmark > 8 ? 'start' : 'middle' }, spot.landmark.name));
  }
  svg.append(s('circle', { cx: me[0], cy: me[1], r: 6, class: 'stg-dot-me' }), s('text', { x: me[0], y: me[1] + 20, class: 'stg-t', 'text-anchor': 'middle' }, '你'));
  if (v.subject) {
    const tx = me[0] + v.subject[0] * k;
    const ty = me[1] - v.subject[1] * k;
    const off = v.subject[0];
    svg.append(
      s('path', { d: `M${cx},${ty} H${tx}`, class: 'stg-dim' }),
      s('ellipse', { cx: tx, cy: ty, rx: 9, ry: 5, class: 'stg-dot-ta' }),
      s('text', { x: tx + (off < 0 ? -14 : 14), y: ty + 4, class: 'stg-n', 'text-anchor': off < 0 ? 'end' : 'start' }, `TA ${off < 0 ? '偏左' : '偏右'} ${Math.abs(off).toFixed(1)} 米`),
    );
  }
  return {
    el: svg,
    update(ms) {
      const sun = sunPosition(ms, card.stand.at);
      const p = planView(card.spec, sun, lb);
      const [sx, sy] = on(p.sun, R);
      const side = p.sun > 0 ? '右' : '左';
      const a = Math.abs(p.sun);
      const from = a > 160 ? '正后方' : a > 110 ? `${side}后方` : a > 70 ? `正${side}边` : a > 20 ? `${side}前方` : '正前方';
      if (!p.sunUp) {
        if (sun.elevation < -8) {
          light.replaceChildren();
          return '天全黑了，靠灯光';
        }
        // 太阳贴在地平线下时，天边那一侧仍然最亮：剪影和蓝调靠的就是它
        light.replaceChildren(s('circle', { cx: sx, cy: sy, r: 8, class: 'stg-glow' }));
        return `太阳在地平线下，天边最亮的是${from}`;
      }
      // 三道平行光穿过场地：太阳在无穷远处，方向处处相同
      const ux = -Math.sin(p.sun * DEG);
      const uy = Math.cos(p.sun * DEG);
      const rays = [-20, 0, 20].map((o) => `M${sx - uy * o},${sy + ux * o} l${ux * 74},${uy * 74}`).join('');
      light.replaceChildren(s('path', { d: rays, class: 'stg-rays' }), s('circle', { cx: sx, cy: sy, r: 8, class: 'stg-sun' }));
      const rel = lightRelation(sun.azimuth, sun.elevation, card.spec.heading);
      return `光从${from}来，${SIDE[rel]}`;
    },
  };
}
