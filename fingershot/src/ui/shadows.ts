/** Your hands as shadow puppets on a small paper window: beautiful, and an honest picture of what the camera understood. */
import type { HandPilot, Pose } from '../vision/hands';
import type { V2 } from '../vision/handmath';

const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]], PALM = [0, 1, 2, 5, 9, 13, 17];
export function drawShadows(c: HTMLCanvasElement, p: HandPilot, o: { ghost?: boolean; hold?: number; names?: Record<Pose, string> } = {}) {
  const k = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d')!; g.clearRect(0, 0, w, h);
  if (!o.ghost) { const q = g.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, w * 0.72); q.addColorStop(0, '#f8d9a0'); q.addColorStop(0.6, '#d99a4e'); q.addColorStop(1, '#6b3320'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,28,20,.28)'; g.lineWidth = Math.max(1, h * 0.012); for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(w * i / 4, 0); g.lineTo(w * i / 4, h); g.stroke(); } for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(0, h * i / 3); g.lineTo(w, h * i / 3); g.stroke(); } }
  for (const side of ['Left', 'Right'] as const) {
    const t = p.tracks[side]; if (!t.x || t.lost > 0.25) continue; const s = t.scale * h, P = t.x.pts.map(([x, y]) => [w / 2 + x * s, h / 2 - y * s] as V2), gun = side === p.gunSide, a = 1 - t.lost / 0.25;
    g.globalAlpha = a; g.lineCap = g.lineJoin = 'round'; const ink = o.ghost ? (gun ? 'rgba(255,196,110,.92)' : 'rgba(255,226,170,.92)') : '#26101a'; g.strokeStyle = g.fillStyle = ink; if (o.ghost) { g.shadowColor = '#ff9b2e'; g.shadowBlur = h * 0.03; }
    if (o.ghost) { g.lineWidth = Math.max(2, h * 0.008); for (const f of FINGERS) { g.beginPath(); g.moveTo(...P[f[0] === 1 ? 0 : 0]); for (const i of f) g.lineTo(...P[i]); g.stroke(); } g.beginPath(); for (const i of [5, 9, 13, 17]) g.lineTo(...P[i]); g.stroke(); for (let i = 0; i < 21; i++) { g.beginPath(); g.arc(P[i][0], P[i][1], h * (i % 4 === 0 ? 0.011 : 0.007), 0, 7); g.fill(); } }
    else { const ball = 0.0175 * s; g.lineWidth = ball * 1.15; g.beginPath(); for (const i of PALM) g.lineTo(...P[i]); g.closePath(); g.fill(); g.stroke(); FINGERS.forEach((f, n) => { for (let j = 0; j < 3; j++) { g.lineWidth = ball * (n ? 1.06 : 1.25) * (1 - j * 0.13); g.beginPath(); g.moveTo(...P[f[j]]); g.lineTo(...P[f[j + 1]]); g.stroke(); } }); }
    g.shadowBlur = 0; const tip = gun ? P[8] : [(P[0][0] + P[9][0]) / 2, (P[0][1] + P[9][1]) / 2] as V2, r = h * (gun ? 0.055 : 0.075), q = g.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], r); if (t.pose !== 'none' && (gun ? t.pose === 'gun' || t.pose === 'sword' : true)) { q.addColorStop(0, '#fff6d8'); q.addColorStop(0.35, t.pose === 'sword' ? 'rgba(150,230,255,.85)' : 'rgba(255,190,80,.85)'); q.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = q; g.beginPath(); g.arc(tip[0], tip[1], r, 0, 7); g.fill(); }
    if (o.names && t.pose !== 'none') { g.font = `${h * 0.17}px MaShan, KaiTi, serif`; g.textAlign = 'center'; g.fillStyle = 'rgba(120,24,14,.9)'; g.fillText(o.names[t.pose], P[0][0], Math.min(h * 0.96, P[0][1] + h * 0.2)); }
  }
  g.globalAlpha = 1;
  if (o.hold) { g.strokeStyle = '#ffc870'; g.shadowColor = '#ff9b2e'; g.shadowBlur = h * 0.04; g.lineWidth = h * 0.018; g.beginPath(); g.moveTo(w * 0.5 - w * 0.3 * o.hold, h * 0.965); g.lineTo(w * 0.5 + w * 0.3 * o.hold, h * 0.965); g.stroke(); g.shadowBlur = 0; }
}
