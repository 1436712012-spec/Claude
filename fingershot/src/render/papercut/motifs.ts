/** Things a paper-cutter knows how to cut. All in world units, y up, origin at the foot of each motif. */
import { Art, P, TAU, circle, crescent, curve, ellipse, petal, poly, rect, ribbon, sample, spiralPts, teardrop, type Pt, type Rand } from './art';

export const FLOOR = -16;

/** the valley every stage is built around: open sky in the middle, land rising to both sides */
const soft = (v: number, k = 2.2) => (v > 12 ? v : k * Math.log(1 + Math.exp(v / k)));
export const valley = (x: number, open = 6, low = -6.6, rise = 21, reach = 36) => low + rise * (1 - Math.exp(-soft(Math.abs(x) - open - 2) / reach));
/** lay a shape over what is already there, leaving a hair of light between the two */
export function inlay(a: Art, p: Path2D, gap: number, shade: number | [number, number, number?, number?]) { a.slit(p, gap * 2); a.fill(p, shade); }

export function land(a: Art, f: (x: number) => number, shade: number | [number, number, number?, number?], x0 = a.x0, x1 = a.x0 + a.w, step = 0.25) {
  const pts: Pt[] = []; for (let x = x0; x <= x1 + 1e-6; x += step) pts.push([x, f(x)]);
  a.fill(P((p) => { p.moveTo(x0, FLOOR - 1); for (const q of pts) p.lineTo(...q); p.lineTo(x1, FLOOR - 1); p.closePath(); }), shade);
  // furrows: broken lines that follow the lie of the land
  for (let j = 1; j <= 5; j++) for (let i = 0; i < pts.length; i++) {
    const len = 14 + Math.floor(26 * Math.abs(Math.sin(i * 0.37 + j * 2.1))), seg = pts.slice(i, i + len).map(([x, y]) => [x, y - 0.42 * j - 0.055 * j * j - 0.10 * Math.sin(x * 0.7 + j)] as Pt);
    if (seg.length > 6) a.line(curve(seg), 0.055, 0.62 - 0.08 * j);
    i += len + 6 + Math.floor(16 * Math.abs(Math.sin(i * 0.71 + j)));
  }
  return pts;
}

/** a peak: a leaning silhouette with shoulders, and contour lines nested inside it like growth rings */
export function peak(a: Art, r: Rand, x: number, foot: number, w: number, h: number, o: { rings?: number; lean?: number; shade?: [number, number]; gap?: number } = {}) {
  const lean = o.lean ?? (r() - 0.5) * 0.7, n = 40, b = Array.from({ length: 8 }, () => r());
  // half width as a function of depth below the summit: a steep head, a waist, a broad foot
  const half = (k: number, side: number) => {
    const j = side < 0 ? 0 : 4, head = Math.pow(k, 0.56) * 0.36, base = Math.pow(k, 2.1) * 0.64;
    const shoulder = 0.10 * Math.exp(-(((k - 0.32 - 0.16 * b[j]) / 0.09) ** 2)) + 0.07 * Math.exp(-(((k - 0.62 - 0.14 * b[j + 1]) / 0.08) ** 2));
    return w / 2 * (head + base + shoulder * (0.6 + 0.8 * b[j + 2]) + 0.018 * Math.sin(k * 26 + b[j + 3] * 6) * k);
  };
  const axis = (k: number) => x + lean * w * 0.30 * Math.pow(1 - k, 1.4);
  const outline = (q: number): Pt[] => {
    const L: Pt[] = [], R: Pt[] = [], H = h * q;
    for (let i = 0; i <= n; i++) { const k = i / n, y = foot + H * (1 - k); const cx = x + (axis(k) - x) * q; L.push([cx - half(k, -1) * q, y]); R.push([cx + half(k, 1) * q, y]); }
    return [...L.reverse(), ...R.slice(1)];
  };
  const o1 = outline(1), p = curve(o1); p.lineTo(o1[o1.length - 1][0], FLOOR - 1); p.lineTo(o1[0][0], FLOOR - 1); p.closePath();
  a.slit(curve(o1), (o.gap ?? 0.07) * 2); a.fill(p, [foot, foot + h, o.shade?.[0] ?? 0.05, o.shade?.[1] ?? 0.95]);
  a.save(); a.clip(p);
  const rings = o.rings ?? 6;
  for (let i = 1; i <= rings; i++) { const q = 1 - 0.085 * i - 0.004 * i * i; a.line(curve(outline(q)), Math.max(0.05, w * 0.0075 * (1 - i / (rings + 3))), 0.95 - 0.10 * i); }
  // a mist line cut right through the foot
  for (let i = 0; i < 3; i++) { const y = foot + h * (0.10 + 0.085 * i), W = w * (0.34 - 0.07 * i), cx = x + (r() - 0.5) * w * 0.3; a.cut(ribbon(sample(10, (k) => [cx - W / 2 + W * k, y + Math.sin(k * 5 + i * 2) * h * 0.008]), (k) => Math.max(0.03, w * 0.011 * Math.sin(Math.PI * k)))); }
  a.restore();
  return [axis(0), foot + h] as Pt;
}

/** pine: a dancing trunk and flat pads of needles, each pad a fan of cuts */
export function pine(a: Art, r: Rand, x: number, y: number, h: number, o: { lean?: number; shade?: number; pads?: number } = {}) {
  const lean = o.lean ?? (r() - 0.5) * 0.7, sh = o.shade ?? 0.35, ph = r() * 6;
  const trunk = sample(16, (k) => [x + lean * h * 0.55 * k * k + Math.sin(k * 5.2 + ph) * h * 0.045 * k, y - h * 0.03 + h * k * 0.93]);
  a.fill(ribbon(trunk, (k) => h * (0.062 * (1 - k) + 0.012)), sh * 0.6);
  // bark scales
  for (let i = 2; i < 10; i++) a.line(crescent(trunk[i][0], trunk[i][1], h * 0.03, h * 0.012, 0.4 + i), h * 0.004, 0.55);
  const n = o.pads ?? 6;
  const pads: { x: number; y: number; w: number; d: number }[] = [];
  for (let i = 0; i < n; i++) {
    const k = 0.34 + 0.66 * (i / (n - 1)), side = i === n - 1 ? 0 : i % 2 ? 1 : -1;
    const t = trunk[Math.min(16, Math.round(k * 16))], reach = side * h * (0.30 - 0.17 * k) * (0.85 + 0.4 * r());
    const px = t[0] + reach, py = t[1] + h * (0.01 + 0.035 * r()) - Math.abs(reach) * 0.05;
    if (side) a.fill(ribbon([[t[0], t[1] - h * 0.05], [t[0] + reach * 0.5, t[1] - h * 0.02], [px, py]], (u) => h * (0.022 - 0.012 * u)), sh * 0.6);
    pads.push({ x: px, y: py, w: h * (0.27 - 0.10 * k) * (0.9 + 0.35 * r()), d: h * 0.115 });
  }
  for (const p of pads) needlePad(a, r, p.x, p.y, p.w, p.d, sh);
  return trunk[16];
}

/** one pad: a scalloped cloud with needles fanning from its foot */
export function needlePad(a: Art, r: Rand, x: number, y: number, w: number, d: number, shade: number) {
  const lobes = Math.max(3, Math.round(w / d * 1.9)), fans: { x: number; r: number }[] = [];
  for (let i = 0; i < lobes; i++) { const k = lobes === 1 ? 0.5 : i / (lobes - 1), u = k * 2 - 1; fans.push({ x: x + u * w * 0.8, r: d * (1.05 - 0.42 * u * u) * (0.9 + 0.2 * r()) }); }
  a.fill(P((p) => { p.moveTo(x - w, y); p.quadraticCurveTo(x, y - d * 0.34, x + w, y); p.lineTo(x + w * 0.8, y + d * 0.3); p.lineTo(x - w * 0.8, y + d * 0.3); p.closePath(); }), [y - d * 0.2, y + d, shade * 0.4, shade * 1.4]);
  fans.sort((p, q) => Math.abs(q.x - x) - Math.abs(p.x - x));
  for (const f of fans) {
    const spikes = Math.round(11 + Math.min(16, f.r * 9));
    inlay(a, P((p) => {
      p.moveTo(f.x - f.r * 0.25, y - d * 0.02);
      for (let i = 0; i <= spikes; i++) { const an = Math.PI * (1.04 - 1.08 * i / spikes); const R = f.r * (0.94 + 0.06 * Math.sin(i * 2.1)); p.lineTo(f.x + Math.cos(an) * R, y + Math.sin(an) * R); if (i < spikes) { const b = an - Math.PI * 0.54 / spikes; p.lineTo(f.x + Math.cos(b) * R * 0.74, y + Math.sin(b) * R * 0.74); } }
      p.lineTo(f.x + f.r * 0.25, y - d * 0.02); p.closePath();
    }), Math.min(0.05, d * 0.045), [y, y + d, shade * 0.55, Math.min(1, shade * 2)]);
    const veins = Math.round(5 + Math.min(8, f.r * 5));
    for (let i = 1; i < veins; i++) { const an = Math.PI * i / veins; a.line(P((p) => { p.moveTo(f.x + Math.cos(an) * f.r * 0.2, y + Math.sin(an) * f.r * 0.2); p.lineTo(f.x + Math.cos(an) * f.r * 0.66, y + Math.sin(an) * f.r * 0.66); }), Math.min(0.05, d * 0.03), 0.6); }
  }
}

/** auspicious cloud: ruyi heads joined by a ribbon, with spiral cuts */
export function cloud(a: Art, x: number, y: number, s: number, o: { flip?: boolean; tail?: number; shade?: number; heads?: number } = {}) {
  const sh = o.shade ?? 0.6, heads = o.heads ?? 3, tail = o.tail ?? 3;
  a.at(x, y, 0, [o.flip ? -s : s, s], () => {
    const H: [number, number, number][] = heads === 1 ? [[0, 0.5, 0.62]] : heads === 2 ? [[-0.5, 0.45, 0.55], [0.42, 0.62, 0.74]] : [[-0.95, 0.36, 0.5], [0, 0.72, 0.82], [0.98, 0.42, 0.56]];
    // tail: two long tapering streams
    a.fill(ribbon(sample(14, (k) => [0.4 + k * tail, 0.10 + Math.sin(k * 4.2) * 0.13 * (1 - k * 0.4)]), (k) => 0.34 * (1 - k) + 0.02), sh * 0.8);
    a.fill(ribbon(sample(14, (k) => [-0.3 - k * tail * 0.62, 0.06 + Math.sin(k * 3.6 + 1) * 0.10]), (k) => 0.28 * (1 - k) + 0.02), sh * 0.8);
    a.fill(ribbon(sample(12, (k) => [0.1 + k * tail * 0.6, -0.22 + Math.sin(k * 4 + 2) * 0.08]), (k) => 0.15 * Math.sin(Math.PI * Math.min(1, k + 0.12)) + 0.02), sh * 0.6);
    for (const [hx, hy, R] of [...H].sort((p, q) => p[2] - q[2])) inlay(a, circle(hx, hy, R), 0.022, [hy - R, hy + R, sh * 0.35, Math.min(1, sh * 1.5)]);
    if (heads > 1) a.fill(ellipse(0, 0.06, heads > 2 ? 1.2 : 0.8, 0.20), sh * 0.5);
    for (const [hx, hy, R] of H) {
      const dir = hx < 0 ? 1 : -1;
      const sp = spiralPts(hx, hy, R * 0.80, R * 0.12, dir > 0 ? Math.PI * 1.15 : -Math.PI * 0.15, dir * 1.45, 34);
      a.cut(ribbon(sp, (k) => R * (0.105 * (1 - k) + 0.07)));
      a.cut(circle(hx, hy, R * 0.12));
    }
  });
}

/** sweeping tiled roof seen from the front; returns the ridge height */
export function roof(a: Art, x: number, y: number, w: number, h: number, o: { shade?: number; tiles?: number; curl?: number; horns?: boolean } = {}) {
  const sh = o.shade ?? 0.45, curl = o.curl ?? 0.34, t = w * 0.17;
  a.fill(P((p) => {
    p.moveTo(x - t, y + h); p.quadraticCurveTo(x - w * 0.30, y + h * 0.28, x - w * 0.5, y + h * curl * 0.5); p.quadraticCurveTo(x - w * 0.56, y + h * curl * 0.7, x - w * 0.585, y + h * (curl + 0.36));
    p.quadraticCurveTo(x - w * 0.565, y + h * 0.02, x - w * 0.46, y - h * 0.10); p.quadraticCurveTo(x, y - h * 0.26, x + w * 0.46, y - h * 0.10);
    p.quadraticCurveTo(x + w * 0.565, y + h * 0.02, x + w * 0.585, y + h * (curl + 0.36)); p.quadraticCurveTo(x + w * 0.56, y + h * curl * 0.7, x + w * 0.5, y + h * curl * 0.5); p.quadraticCurveTo(x + w * 0.30, y + h * 0.28, x + t, y + h); p.closePath();
  }), [y - h * 0.2, y + h, sh * 0.35, sh * 1.7]);
  a.fill(rect(x - t * 1.12, y + h * 0.93, t * 2.24, h * 0.13), sh * 1.8);
  if (o.horns !== false) for (const s of [-1, 1]) a.fill(crescent(x + s * t * 1.1, y + h * 1.12, h * 0.42, h * 0.14, s > 0 ? 1.15 : Math.PI - 1.15), sh * 1.8);
  const n = o.tiles ?? Math.max(5, Math.round(w / 0.42));
  for (let i = 1; i < n; i++) {
    const u = i / n * 2 - 1; const top: Pt = [x + u * t * 0.94, y + h * 0.88], bot: Pt = [x + u * w * 0.485, y + h * (0.02 + 0.10 * u * u)], mid: Pt = [x + u * w * 0.30, y + h * (0.34 + 0.03 * u * u)];
    a.slit(P((p) => { p.moveTo(...top); p.quadraticCurveTo(mid[0], mid[1], ...bot); }), Math.min(0.07, w * 0.011));
  }
  for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1; a.dot(x + u * w * 0.47, y - h * (0.115 + 0.10 * (1 - u * u)) + h * 0.03, Math.min(0.06, w * 0.012), 0.9); }
  return y + h;
}

/** a lattice pane; pattern 0 squares, 1 ice cracks, 2 swastika-free fret, 3 flower */
export function lattice(a: Art, r: Rand, x: number, y: number, w: number, h: number, bar: number, kind = 0, lit = 1) {
  a.glass(rect(x, y, w, h), lit);
  a.save(); a.clip(rect(x, y, w, h));
  const B = (p: Path2D, k = 1) => a.stroke(p, bar * k, 0.15);
  const L = (x1: number, y1: number, x2: number, y2: number) => P((p) => { p.moveTo(x1, y1); p.lineTo(x2, y2); });
  if (kind === 0) { const nx = Math.max(2, Math.round(w / (bar * 4.2))), ny = Math.max(2, Math.round(h / (bar * 4.6))); for (let i = 1; i < nx; i++) B(L(x + w * i / nx, y, x + w * i / nx, y + h)); for (let i = 1; i < ny; i++) B(L(x, y + h * i / ny, x + w, y + h * i / ny)); }
  else if (kind === 1) { for (let i = 0; i < 9; i++) { const an = r() * Math.PI, cx = x + w * r(), cy = y + h * r(), l = Math.max(w, h); B(L(cx - Math.cos(an) * l, cy - Math.sin(an) * l, cx + Math.cos(an) * l * r(), cy + Math.sin(an) * l * r()), 0.85); } }
  else if (kind === 2) { const s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2; for (const k of [0.42, 0.24]) B(P((p) => p.rect(cx - w * k, cy - h * k, 2 * w * k, 2 * h * k))); B(L(cx, y, cx, y + h * 0.26)); B(L(cx, y + h * 0.74, cx, y + h)); B(L(x, cy, x + w * 0.26, cy)); B(L(x + w * 0.74, cy, x + w, cy)); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(L(cx + u * w * 0.42, cy + v * h * 0.42, cx + u * w * 0.5, cy + v * h * 0.5)); void s; }
  else { const s = Math.min(w, h) * 0.46, cx = x + w / 2, cy = y + h / 2; for (let i = 0; i < 8; i++) { const an = i * TAU / 8; a.fill(petal(cx, cy, s * 1.25, s * 0.42, an), 0.2); } for (let i = 0; i < 8; i++) { const an = i * TAU / 8; a.glass(petal(cx + Math.cos(an) * s * 0.3, cy + Math.sin(an) * s * 0.3, s * 0.72, s * 0.20, an), lit); } B(circle(cx, cy, s * 1.0), 0.9); }
  a.restore();
  a.stroke(rect(x, y, w, h), bar * 1.35, 0.2);
}

/** multi-storey pagoda */
export function pagoda(a: Art, r: Rand, x: number, y: number, w: number, tiers: number, o: { shade?: number; lit?: number } = {}) {
  const sh = o.shade ?? 0.4; let yy = y, ww = w;
  a.fill(rect(x - w * 0.56, y - w * 0.12, w * 1.12, w * 0.14), sh * 0.7);
  for (let i = 0; i < tiers; i++) {
    const h = ww * 0.40, body = ww * 0.60;
    a.fill(rect(x - body / 2, yy, body, h * 1.2), [yy, yy + h, sh * 0.5, sh]);
    const n = i < 2 ? 3 : 1; for (let k = 0; k < n; k++) { const cw = body / n; lattice(a, r, x - body / 2 + cw * (k + 0.16), yy + h * 0.14, cw * 0.68, h * 0.66, ww * 0.018, k === (n >> 1) ? 0 : 2, o.lit ?? 0.9); }
    roof(a, x, yy + h * 1.02, ww * 1.10, ww * 0.26, { shade: sh * 1.1, horns: i === tiers - 1, tiles: Math.max(6, Math.round(12 - i)) });
    yy += h * 1.02 + ww * 0.24; ww *= 0.83;
  }
  a.fill(ribbon([[x, yy - 0.05], [x, yy + ww * 0.75]], (k) => ww * 0.07 * (1 - k) + 0.02), sh * 1.6);
  for (let i = 0; i < 4; i++) a.fill(ellipse(x, yy + ww * (0.16 + 0.13 * i), ww * (0.12 - 0.02 * i), ww * 0.028), sh * 1.7);
  return yy + ww * 0.75;
}

export function hangLantern(a: Art, x: number, y: number, s: number, o: { round?: boolean; lit?: number; cord?: number } = {}) {
  const lit = o.lit ?? 1; a.stroke(P((p) => { p.moveTo(x, y); p.lineTo(x, y - (o.cord ?? s * 0.4)); }), s * 0.05, 0.4);
  const cy = y - (o.cord ?? s * 0.4) - s * (o.round === false ? 0.62 : 0.5), rx = s * (o.round === false ? 0.36 : 0.56), ry = s * (o.round === false ? 0.58 : 0.44);
  a.glass(ellipse(x, cy, rx, ry), lit);
  for (let i = -2; i <= 2; i++) a.stroke(P((p) => { p.moveTo(x, cy + ry); p.bezierCurveTo(x + i * rx * 0.62, cy + ry * 0.7, x + i * rx * 0.62, cy - ry * 0.7, x, cy - ry); }), s * 0.022, 0.2);
  a.stroke(ellipse(x, cy, rx, ry), s * 0.05, 0.25);
  a.fill(rect(x - rx * 0.5, cy + ry * 0.90, rx, s * 0.10), 0.5); a.fill(rect(x - rx * 0.5, cy - ry * 0.90 - s * 0.10, rx, s * 0.10), 0.5);
  for (let i = -2; i <= 2; i++) a.stroke(P((p) => { p.moveTo(x + i * s * 0.035, cy - ry - s * 0.08); p.lineTo(x + i * s * 0.055, cy - ry - s * 0.42); }), s * 0.022, 0.5);
}

export function wavePts(x0: number, x1: number, y: number, amp: number, len: number, ph: number): Pt[] { return sample(Math.ceil((x1 - x0) / 0.3), (k) => { const x = x0 + (x1 - x0) * k; return [x, y + amp * Math.sin(x / len * TAU + ph)]; }); }

/** a curling wave crest in the manner of old porcelain */
export function curl(a: Art, x: number, y: number, s: number, flip = false, shade = 0.6) {
  a.at(x, y, 0, [flip ? -s : s, s], () => {
    a.fill(P((p) => { p.moveTo(-2.1, -0.6); p.bezierCurveTo(-1.2, -0.3, -0.9, 1.15, 0.2, 1.25); p.bezierCurveTo(1.05, 1.3, 1.35, 0.55, 0.92, 0.12); p.bezierCurveTo(1.02, 0.55, 0.62, 0.86, 0.22, 0.66); p.bezierCurveTo(-0.25, 0.42, 0.0, -0.25, 1.0, -0.6); p.closePath(); }), [-0.6, 1.3, shade * 0.3, shade * 1.6]);
    // foam fingers
    for (const [fx, fy, fr] of [[0.98, 0.10, 0.13], [1.2, 0.32, 0.12], [1.28, 0.6, 0.11], [1.16, 0.9, 0.11], [0.88, 1.14, 0.10], [0.72, 0.02, 0.09]] as const) a.fill(circle(fx, fy, fr), shade * 1.7);
    for (let i = 0; i < 3; i++) { const k = i * 0.17; a.line(P((p) => { p.moveTo(-1.55 + k, -0.42); p.bezierCurveTo(-0.95 + k, -0.2, -0.75 + k, 0.86 - k * 0.8, 0.16, 0.98 - k * 0.9); }), 0.035, 0.95); }
  });
}

export function lotusLeaf(a: Art, x: number, y: number, s: number, tilt = 0.35, shade = 0.5) {
  a.at(x, y, 0, [s, s * tilt], () => { a.fill(P((p) => { for (let i = 0; i <= 40; i++) { const an = 0.16 + (TAU - 0.32) * i / 40, R = 1 + 0.05 * Math.sin(i * 1.9); const q: Pt = [Math.cos(an - Math.PI / 2) * R, Math.sin(an - Math.PI / 2) * R]; i ? p.lineTo(...q) : p.moveTo(...q); } p.lineTo(0, 0); p.closePath(); }), shade); for (let i = 0; i < 11; i++) { const an = 0.4 + (TAU - 0.8) * i / 10 - Math.PI / 2; a.line(P((p) => { p.moveTo(0, 0); p.lineTo(Math.cos(an) * 0.86, Math.sin(an) * 0.86); }), 0.035, 0.8); } });
}
export function lotusFlower(a: Art, x: number, y: number, s: number, shade = 0.9) {
  for (const [an, l, w] of [[0.35, 0.85, 0.34], [Math.PI - 0.35, 0.85, 0.34], [0.8, 1, 0.38], [Math.PI - 0.8, 1, 0.38], [1.18, 1.1, 0.4], [Math.PI - 1.18, 1.1, 0.4], [Math.PI / 2, 1.16, 0.44]] as const) { a.fill(petal(x, y, s * l, s * w, an), shade); a.slit(petal(x, y, s * l, s * w, an), s * 0.022); a.line(P((p) => { p.moveTo(x + Math.cos(an) * s * 0.2, y + Math.sin(an) * s * 0.2); p.lineTo(x + Math.cos(an) * s * l * 0.8, y + Math.sin(an) * s * l * 0.8); }), s * 0.02, 0.8); }
}
export function reeds(a: Art, r: Rand, x: number, y: number, h: number, n: number, spread: number, shade = 0.3) {
  for (let i = 0; i < n; i++) { const hx = x + (r() - 0.5) * spread, hh = h * (0.6 + 0.5 * r()), lean = (r() - 0.35) * hh * 0.5; const pts = sample(10, (k) => [hx + lean * k * k, y + hh * k]); a.fill(ribbon(pts, (k) => h * 0.014 * (1 - k) + 0.02), shade); const t = pts[10]; if (r() < 0.6) a.fill(ribbon(sample(6, (k) => [t[0] + lean * 0.10 * k, t[1] - hh * 0.02 + hh * 0.20 * k]), (k) => h * 0.05 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.1)) + 0.015), shade * 1.8); for (let j = 0; j < 2; j++) { const k = 0.2 + 0.5 * r(), b = pts[Math.round(k * 10)], d = r() < 0.5 ? -1 : 1; a.fill(ribbon(sample(8, (u) => [b[0] + d * hh * 0.26 * u, b[1] + hh * (0.30 * u - 0.26 * u * u)]), (u) => h * 0.022 * Math.sin(Math.PI * Math.min(1, u + 0.06)) + 0.012), shade * 1.2); } }
}
export { teardrop };
