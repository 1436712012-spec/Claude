// 开发用：按几组时间与机位渲染示意场景，肉眼检查透视、光线与人物是否合理。
import { drawScene } from '../src/sim/scene.ts';
import { SPOTS } from '../src/data/spots.ts';
import { cameraForSpec, subjectWorldPoints } from '../src/engine/shot.ts';
import { sunPosition } from '../src/engine/sun.ts';
import { localMidnightMs } from '../src/engine/light.ts';
import { tzOffsetForDate } from '../src/engine/tz.ts';

const q = new URLSearchParams(location.search);
const date = { y: 2026, m: Number(q.get('m') ?? 12), d: 4 };
const hours = (q.get('h') ?? '7,12,16.6,18.2').split(',').map(Number);
for (const spot of SPOTS.filter((s) => !q.get('spot') || s.id === q.get('spot'))) {
  const day = localMidnightMs(date.y, date.m, date.d, tzOffsetForDate(spot.timeZone, date));
  for (const card of spot.cards) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;width:100%';
    for (const hr of hours) {
      const cam = cameraForSpec(card.spec);
      const W = cam.aspect > 1 ? 300 : 170;
      const H = Math.round(W / cam.aspect);
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const sun = sunPosition(day + hr * 3600e3, spot.center);
      const s = card.spec.subject!;
      const joints = subjectWorldPoints({ camera: cam, compassBias: 0, anchorHeading: card.spec.heading, subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 } })!;
      drawScene(c.getContext('2d')!, W, H, cam, { sunAzimuth: sun.azimuth, sunElevation: sun.elevation }, spot.scene, { figures: [{ joints }] });
      c.title = `${card.id} ${hr}h el=${sun.elevation.toFixed(1)}`;
      row.append(c);
    }
    document.body.append(row);
  }
}
document.body.dataset.ready = '1';
