// The memory collapse: one animation between the plain ritual and the
// memoised one.
//
// Both runs evaluate in exactly the same order, except that a memoised call
// whose answer is already known stops at an echo. Walking the two call trees
// side by side therefore pairs every plain frame with a memo frame:
//   - frames on the surviving path map one-to-one;
//   - the plain frame at an echo's position maps to that echo;
//   - everything below it has no counterpart and folds into the echo.
// The morph flies every plain circle to its partner (in polar coordinates,
// so the mandala swirls rather than slides) and lets folded subtrees shrink
// into their echo ring.

import { SPRITE_SPAN } from './atlas.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const wrap = (a) => { let x = (a + Math.PI) % TAU; if (x < 0) x += TAU; return x - Math.PI; };
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

/**
 * @returns {{to:Int32Array, merged:Uint8Array, orphans:number[]}}
 *   to[i]     memo frame that plain frame i becomes (-1 if none)
 *   merged[i] 1 if plain frame i folds into an echo (no circle of its own)
 *   orphans   memo frames with no plain partner (beyond a truncated trace)
 */
export function pairFrames(plain, memo) {
  const to = new Int32Array(plain.length).fill(-1);
  const merged = new Uint8Array(plain.length);
  const hit = new Uint8Array(memo.length);
  const fold = (i, target) => {
    const stack = [...plain[i].children];
    while (stack.length) {
      const j = stack.pop();
      to[j] = target; merged[j] = 1;
      stack.push(...plain[j].children);
    }
  };
  const stack = [[0, 0]];
  while (stack.length) {
    const [a, b] = stack.pop();
    to[a] = b; hit[b] = 1;
    const B = memo[b];
    if (B.status === 'echo') { fold(a, b); continue; }
    const ka = plain[a].children, kb = B.children;
    for (let k = 0; k < ka.length; k++) {
      if (k < kb.length) stack.push([ka[k], kb[k]]);
      else { to[ka[k]] = b; merged[ka[k]] = 1; fold(ka[k], b); }
    }
  }
  const orphans = [];
  for (let b = 0; b < memo.length; b++) if (!hit[b]) orphans.push(b);
  return { to, merged, orphans };
}

/** Bounds of the two layouts blended by p (0 = plain, 1 = memo). */
export function morphBounds(m, p) {
  const A = m.plain.mandala.bounds, B = m.memo.mandala.bounds;
  const q = ease(clamp01(p));
  const L = (a, b) => a + (b - a) * q;
  return { minX: L(A.minX, B.minX), minY: L(A.minY, B.minY), maxX: L(A.maxX, B.maxX), maxY: L(A.maxY, B.maxY) };
}

/**
 * Draw the collapse at progress p in [0, 1] (0 = plain mandala, 1 = memoised).
 * `R` is the Renderer: its atlases, theme and canvas are reused.
 */
export function drawMorph(R, m, p, cam, opts = {}) {
  const { ctx, theme, dpr } = R;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  R.drawBackground(cam);
  cam.apply(ctx, dpr);
  const z = cam.zoom;
  const plain = m.plain.ritual.frames, memo = m.memo.ritual.frames;
  const PA = m.plain.mandala.nodes, MB = m.memo.mandala.nodes;
  const { to, merged } = m.pairs;
  const N = plain.length;
  const ambient = opts.ambient || 0;

  // per-frame progress: a wave that runs out from the cast along call order
  const local = (i) => {
    const delay = 0.38 * (plain[i].order / Math.max(1, N - 1));
    return ease(clamp01((p - delay) / 0.62));
  };
  const pos = new Array(N);
  for (let i = 0; i < N; i++) {
    const A = PA[i];
    const tgt = to[i] >= 0 ? MB[to[i]] : A;
    const q = local(i);
    const rho = A.rho + (tgt.rho - A.rho) * q;
    const th = A.theta + wrap(tgt.theta - A.theta) * q;
    let r = Math.exp(Math.log(A.r) + (Math.log(merged[i] ? tgt.r * 0.3 : tgt.r) - Math.log(A.r)) * q);
    const x = i === 0 ? 0 : Math.cos(th) * rho, y = i === 0 ? 0 : Math.sin(th) * rho;
    pos[i] = { x, y, r, rot: A.rot + wrap(tgt.rot - A.rot) * q, q };
  }
  // where everything actually is right now, for the camera's next frame
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < N; i++) {
    const P = pos[i];
    if (merged[i] && P.q > 0.85) continue;
    box.minX = Math.min(box.minX, P.x - P.r); box.maxX = Math.max(box.maxX, P.x + P.r);
    box.minY = Math.min(box.minY, P.y - P.r); box.maxY = Math.max(box.maxY, P.y + P.r);
  }
  m.box = box;

  // ley lines between surviving partners
  ctx.lineCap = 'round';
  ctx.strokeStyle = theme.link;
  ctx.lineWidth = 1.4 / z;
  ctx.beginPath();
  for (let i = 1; i < N; i++) {
    const a = pos[plain[i].parent], b = pos[i];
    const fade = merged[i] ? 1 - b.q : 1;
    if (fade < 0.05) continue;
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  // echo threads fade in as the collapse completes
  const tw = clamp01((p - 0.7) / 0.3);
  if (tw > 0) {
    ctx.save();
    ctx.globalAlpha = 0.5 * tw;
    ctx.strokeStyle = theme.echo;
    ctx.lineWidth = 1.3 / z;
    ctx.setLineDash([7 / z, 6 / z]);
    ctx.beginPath();
    for (const th of (m.threads ||= memoThreads(m))) { ctx.moveTo(th.p0[0], th.p0[1]); ctx.quadraticCurveTo(th.c[0], th.c[1], th.p2[0], th.p2[1]); }
    ctx.stroke();
    ctx.restore();
  }

  // circles: folded ones first so the survivors sit on top
  const order = [];
  for (let i = 0; i < N; i++) if (merged[i]) order.push(i);
  for (let i = 0; i < N; i++) if (!merged[i]) order.push(i);
  const lit = theme.spentAlpha + (0.92 - theme.spentAlpha) * 0.8;
  for (const i of order) {
    const P = pos[i];
    const sr = P.r * z;
    if (sr < 0.8) continue;
    const isEcho = !merged[i] && to[i] >= 0 && memo[to[i]].status === 'echo';
    let alpha = lit;
    if (merged[i]) alpha *= 1 - P.q * P.q;
    if (alpha < 0.02) continue;
    ctx.save();
    ctx.translate(P.x, P.y);
    ctx.rotate(P.rot);
    const k = P.r / 1000;
    ctx.scale(k, k);
    if (sr < 3.5) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = merged[i] || isEcho ? theme.echo : theme.line;
      ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.fill();
      ctx.restore();
      continue;
    }
    const atlas = R.atlases[plain[i].sigil];
    const dia = sr * 2 * dpr * (SPRITE_SPAN / 2000);
    const H = SPRITE_SPAN / 2;
    const ghost = isEcho ? 1 - 0.7 * P.q : 1;
    ctx.globalAlpha = alpha * ghost;
    ctx.save(); ctx.rotate(opts.reduced ? 0 : ambient * 0.05 + i * 0.7); ctx.drawImage(atlas.sprite('band', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN); ctx.restore();
    ctx.save(); ctx.rotate(opts.reduced ? 0 : -ambient * 0.035 - i * 0.4); ctx.drawImage(atlas.sprite('star', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN); ctx.restore();
    ctx.drawImage(atlas.sprite('core', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN);
    // folded circles and echoes take on the colour of memory as they go
    const tint = merged[i] ? P.q : isEcho ? P.q : 0;
    if (tint > 0) {
      ctx.globalAlpha = alpha * tint;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1000);
      g.addColorStop(0, rgba(theme.echoRGB, 0.3));
      g.addColorStop(1, rgba(theme.echoRGB, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.fill();
      ctx.strokeStyle = theme.echo;
      ctx.lineWidth = Math.max(10, 1.6 / (k * z));
      ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  // memo frames that never existed in the (truncated) plain trace
  if (m.pairs.orphans.length) {
    const a = clamp01((p - 0.6) / 0.4);
    if (a > 0) {
      ctx.globalAlpha = a * lit;
      ctx.fillStyle = theme.echo;
      for (const b of m.pairs.orphans) {
        const n = MB[b];
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, TAU); ctx.fill();
      }
    }
  }

  // the tally, in screen space
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  const q = ease(clamp01(p));
  const from = m.plain.ritual.stats.calls, toCalls = m.memo.ritual.stats.calls;
  const calls = Math.round(Math.exp(Math.log(from + 1) + (Math.log(toCalls + 1) - Math.log(from + 1)) * q) - 1);
  const echoes = Math.round(m.memo.ritual.stats.echoes * q);
  const text = `${calls.toLocaleString('zh-CN')} 次召唤${echoes ? ` · ${echoes} 次回响` : ''}`;
  const cx = cam.view.cx, cy = cam.view.cy + cam.view.h / 2 - 34;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 13px "Cormorant SC", "ZCOOL XiaoWei", serif';
  ctx.fillStyle = theme.echo;
  ctx.fillText(m.dir > 0 ? '记 忆 坍 缩' : '记 忆 展 开', cx, cy - 22);
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = theme.value;
  const w = ctx.measureText(text).width + 28;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = theme.valueBg;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2, cy - 17, w, 34, 17) : ctx.rect(cx - w / 2, cy - 17, w, 34); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.value;
  ctx.fillText(text, cx, cy + 1);
}

function memoThreads(m) {
  const nodes = m.memo.mandala.nodes;
  return m.memo.ritual.frames.filter((f) => f.status === 'echo').map((f) => echoThread(nodes[f.echoOf], nodes[f.id], f));
}

/** A thread arching outward from the remembering circle to its echo. */
export function echoThread(A, B, f) {
  const dx = B.x - A.x, dy = B.y - A.y;
  const L = Math.hypot(dx, dy) || 1;
  const p0 = [A.x + (dx / L) * A.r, A.y + (dy / L) * A.r];
  const p2 = [B.x - (dx / L) * B.r, B.y - (dy / L) * B.r];
  const mx = (p0[0] + p2[0]) / 2, my = (p0[1] + p2[1]) / 2;
  // bow away from the centre of the mandala so threads do not cut through it
  let nx = -dy / L, ny = dx / L;
  if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
  const bow = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) * 0.32;
  const c = [mx + nx * bow, my + ny * bow];
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    pts.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]);
  }
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { id: f.id, src: f.echoOf, p0, c, p2, pts, len };
}

