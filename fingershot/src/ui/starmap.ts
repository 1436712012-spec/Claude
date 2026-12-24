/** The keepsake: every hole the player shot into the night, as a chart of stars. */
import type { Star, World } from '../game/world';
import { STAGES } from '../game/stages';

const TINT = ['#ffd9a0', '#a8f0dc', '#ffb98a', '#d9c4ff', '#ffe9b8'];
export const RANKS: [string, string][] = [['不夜', '一盏灯也没有灭过'], ['破夜人', '整个夜晚都怕你'], ['穿云手', '云也挡不住'], ['掌灯人', '灯一直亮到天明'], ['守夜人', '灯灭过，又被你点亮']];
export function rank(w: World, relit: number): [string, string] { const s = w.stats, acc = s.hits / Math.max(1, s.shots); if (relit) return RANKS[4]; if (!s.hurts) return RANKS[0]; if (acc > 0.82 && s.maxChain >= 60) return RANKS[1]; if (acc > 0.7) return RANKS[2]; return RANKS[3]; }

export function starMap(w: World, relit: number, W = 1600, H = 900): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, S = w.stats;
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#070a24'); sky.addColorStop(0.62, '#141a4a'); sky.addColorStop(1, '#3b2a55'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // paper fibres
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; g.globalAlpha = 0.05; g.strokeStyle = '#cfd4ff'; for (let i = 0; i < 1500; i++) { const x = rnd() * W, y = rnd() * H, a = rnd() * 6.3, l = 8 + rnd() * 30; g.lineWidth = 0.5 + rnd() * 0.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } g.globalAlpha = 1;
  // the first light of the morning along the lower edge
  const dawn = g.createRadialGradient(W / 2, H * 1.18, 0, W / 2, H * 1.18, W * 0.62); dawn.addColorStop(0, 'rgba(255,190,110,.62)'); dawn.addColorStop(0.5, 'rgba(220,110,110,.22)'); dawn.addColorStop(1, 'rgba(120,70,150,0)'); g.fillStyle = dawn; g.fillRect(0, 0, W, H);
  const at = (s: Star): [number, number] => [W / 2 + s.x / 8 * W * 0.47, H * 0.385 - s.y / 4.5 * H * 0.31];
  // the heavy shots of each watch, in the order they were fired, become one constellation
  for (let n = 0; n < 5; n++) { const big = w.stars.filter((s) => s.stage === n && s.size > 1.2).slice(0, 26); g.strokeStyle = TINT[n]; g.globalAlpha = 0.34; g.lineWidth = 1.2; g.setLineDash([2, 5]); g.beginPath(); big.forEach((s, i) => { const [x, y] = at(s); if (i && Math.hypot(x - at(big[i - 1])[0], y - at(big[i - 1])[1]) < W * 0.34) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.setLineDash([]); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'lighter';
  for (const s of w.stars) { const [x, y] = at(s), r = 0.55 + s.size * 1.25, q = g.createRadialGradient(x, y, 0, x, y, r * 4.6), t = TINT[s.stage] ?? TINT[0]; q.addColorStop(0, '#fffaf0'); q.addColorStop(0.16, t); q.addColorStop(0.3, t + '55'); q.addColorStop(1, t + '00'); g.fillStyle = q; g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12); if (s.size > 1.35) { g.strokeStyle = t; g.globalAlpha = 0.6; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x - r * 7, y); g.lineTo(x + r * 7, y); g.moveTo(x, y - r * 7); g.lineTo(x, y + r * 7); g.stroke(); g.globalAlpha = 1; } }
  g.globalCompositeOperation = 'source-over';
  // cut hills, darker towards the reader, each with a thread of light on its crest
  const hill = (y0: number, a: number, f: number, ph: number, fill: string, rimc: string) => { const y = (x: number) => y0 - a * (Math.sin(x * f + ph) * 0.6 + Math.sin(x * f * 2.3 + ph * 1.7) * 0.28 + Math.abs(Math.sin(x * f * 0.9 + ph * 0.6)) * 0.5); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, y(x)); g.lineTo(W, H); g.closePath(); g.save(); g.shadowColor = 'rgba(4,3,16,.8)'; g.shadowBlur = 26; g.fillStyle = fill; g.fill(); g.restore(); g.strokeStyle = rimc; g.lineWidth = 1.6; g.beginPath(); for (let x = 0; x <= W; x += 6) g.lineTo(x, y(x)); g.stroke(); g.globalAlpha = 0.16; for (let k = 1; k < 4; k++) { g.beginPath(); for (let x = 0; x <= W; x += 6) g.lineTo(x, y(x) + k * 11); g.stroke(); } g.globalAlpha = 1; return y; };
  hill(H * 0.735, 46, 0.0052, 1.2, '#4a3a72', 'rgba(255,206,160,.55)'); const mid = hill(H * 0.785, 40, 0.0043, 3.9, '#2c2656', 'rgba(255,190,140,.5)'); hill(H * 0.845, 30, 0.0061, 0.4, '#14143a', 'rgba(255,180,130,.42)');
  // the lamp that made it to the morning
  { const x = W * 0.74, y = mid(W * 0.74) - 74, q = g.createRadialGradient(x, y, 0, x, y, 120); q.addColorStop(0, 'rgba(255,214,140,.75)'); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(x - 120, y - 120, 240, 240); const f = (pts: number[], c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(x + pts[i], y + pts[i + 1]); g.closePath(); g.fill(); }; f([-6, 4, -62, -30, -20, 12], '#e6d8c4'); f([6, 4, 58, -36, 22, 12], '#fff3dc'); f([-8, 6, 0, 24, 12, 6, 2, -6], '#ffe3ae'); f([8, 0, 40, -50, 16, 8], '#fff8ea'); f([40, -50, 56, -44, 38, -40], '#c9402c'); f([-8, 6, -56, 10, -10, 14], '#d8c7b4'); }
  // writing
  const brush = (px: number) => `${px}px MaShan, "Xingkai SC", KaiTi, serif`, kai = (px: number) => `${px}px WenKai, KaiTi, "Kaiti SC", serif`, [name, why] = rank(w, relit);
  g.fillStyle = '#fff0d2'; g.shadowColor = 'rgba(255,170,80,.7)'; g.shadowBlur = 24; g.textAlign = 'left'; g.font = brush(82); g.fillText('弹指破夜', 64, H - 76); g.shadowBlur = 0; g.font = kai(25); g.fillStyle = '#f0dcc0'; g.fillText(`这一夜，你在夜幕上打了 ${w.stars.length.toLocaleString()} 个洞。天亮以前，它们都是星。`, 402, H - 108); g.fillStyle = '#d9c2ae'; g.fillText(`破 ${S.kills}　擦光 ${S.grazes}　最长连破 ${S.maxChain}　命中 ${Math.round(100 * S.hits / Math.max(1, S.shots))}%　得 ${w.score.toLocaleString()}`, 402, H - 70);
  g.textAlign = 'right'; g.font = brush(60); g.fillStyle = '#fff0d2'; g.fillText(name, W - 150, H - 84); g.font = kai(22); g.fillStyle = '#d9c2ae'; g.fillText(why, W - 150, H - 48);
  // seal
  g.save(); g.translate(W - 96, H - 88); g.rotate(-0.05); g.fillStyle = '#b1281c'; g.beginPath(); g.roundRect(-34, -34, 68, 68, 8); g.fill(); g.strokeStyle = 'rgba(255,236,214,.85)'; g.lineWidth = 2; g.strokeRect(-28, -28, 56, 56); g.fillStyle = '#ffeedb'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = brush(30); g.fillText('破', -12, -12); g.fillText('夜', 13, 14); g.restore(); g.textBaseline = 'alphabetic';
  g.textAlign = 'left'; g.font = kai(19); STAGES.forEach((s, i) => { g.fillStyle = TINT[i]; g.fillText(`● ${s.watch} ${s.name}`, 64 + i * 136, 52); });
  g.strokeStyle = 'rgba(255,226,176,.4)'; g.lineWidth = 1.5; g.strokeRect(26, 26, W - 52, H - 52); return c;
}
