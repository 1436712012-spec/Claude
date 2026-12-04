// 开发用：在模拟场景里把镜头偏转已知角度，检查画面对齐能否把偏差找回来（方向、幅度、置信度）。
import { SPOTS } from '../src/data/spots.ts';
import { buildTarget, cameraForSpec, subjectWorldPoints } from '../src/engine/shot.ts';
import { alignEdges, prepareLive } from '../src/engine/align.ts';
import { RAD } from '../src/engine/angles.ts';
import { focalY } from '../src/engine/camera.ts';
import { sunPosition } from '../src/engine/sun.ts';
import { drawScene } from '../src/sim/scene.ts';
import { referenceEdges } from '../src/sim/reference.ts';
import { canvasGray } from '../src/platform/frames.ts';

const out: string[] = [];
const refTime = Date.UTC(2026, 11, 4, 21, 0); // 参考图时间
const liveTime = Date.UTC(2026, 11, 4, 22, 30); // 现场时间不同：光线不一样
for (const spot of SPOTS) {
  for (const card of spot.cards) {
    const ref = referenceEdges(spot, card.spec, refTime);
    const t = buildTarget(card.spec);
    for (const [dh, dp] of [[0, 0], [6, 0], [-9, 3], [3, -4], [14, 0]]) {
      const cam = { ...cameraForSpec(card.spec), heading: card.spec.heading + dh, pitch: card.spec.pitch + dp };
      const w = 96; const h = Math.round(w / cam.aspect);
      const c = document.createElement('canvas'); c.width = w * 4; c.height = h * 4;
      const sun = sunPosition(liveTime, spot.center);
      const s = card.spec.subject!;
      const joints = subjectWorldPoints({ camera: cam, compassBias: 0, anchorHeading: card.spec.heading, subject: { distance: s.distance, offset: s.offset, from: s.pose, to: s.pose, blend: 1 } })!;
      drawScene(c.getContext('2d')!, c.width, c.height, cam, { sunAzimuth: sun.azimuth, sunElevation: sun.elevation }, spot.scene, { figures: [{ joints }] });
      const live = prepareLive(canvasGray(c, w));
      const r = alignEdges(ref, live);
      const f = focalY(cam);
      const estH = Math.atan((r.dx * cam.aspect) / f) * RAD;
      const estP = -Math.atan(r.dy / f) * RAD;
      out.push(`${card.id.padEnd(20)} 实际 ${String(-dh).padStart(4)}° ${String(-dp).padStart(3)}° → 估计 ${estH.toFixed(1).padStart(6)}° ${estP.toFixed(1).padStart(5)}°  score ${r.score.toFixed(2)} conf ${r.confidence.toFixed(2)} pts ${ref.length / 2}`);
      void t;
    }
  }
}
console.log(out.join('\n'));
