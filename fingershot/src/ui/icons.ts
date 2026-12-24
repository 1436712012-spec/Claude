/** Paper-cut medallions for the nine blessings, folded and cut by formula like the real ones. */
type P = [number, number];
const f = (v: number) => (Math.round(v * 100) / 100).toString();
const polar = (r: number, a: number, cx = 50, cy = 50): P => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
const pt = (p: P) => `${f(p[0])} ${f(p[1])}`;
const circle = (cx: number, cy: number, r: number) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
/** leaf or petal from (x,y) along angle a, length l, half width w, bulging at k */
const petal = (x: number, y: number, a: number, l: number, w: number, k = 0.45) => { const d: P = [Math.sin(a), -Math.cos(a)], n: P = [-d[1], d[0]], q = (u: number, v: number): P => [x + d[0] * u + n[0] * v, y + d[1] * u + n[1] * v]; return `M${pt([x, y])}C${pt(q(l * k * 0.4, w * 1.2))} ${pt(q(l * (k + 0.25), w * 1.1))} ${pt(q(l, 0))}C${pt(q(l * (k + 0.25), -w * 1.1))} ${pt(q(l * k * 0.4, -w * 1.2))} ${pt([x, y])}Z`; };
const ring = (n: number, g: (a: number, i: number) => string) => Array.from({ length: n }, (_, i) => g((i / n) * Math.PI * 2, i)).join('');
/** the scalloped rim with its row of eyes */
const rim = () => { let d = ''; const n = 24; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI, p = polar(45.5, a), q = polar(45.5, b); d += (i ? '' : `M${pt(p)}`) + `A6.2 6.2 0 0 1 ${pt(q)}`; } return d + 'Z' + ring(24, (a) => circle(...polar(43.2, a + Math.PI / 24), 1.35)) + circle(50, 50, 38.8); };
const cloud = (x: number, y: number, s: number) => `M${f(x - 15 * s)} ${f(y)}c${f(-6 * s)} 0 ${f(-6 * s)} ${f(-9 * s)} 0 ${f(-9 * s)}c0 ${f(-9 * s)} ${f(12 * s)} ${f(-11 * s)} ${f(15 * s)} ${f(-3 * s)}c${f(5 * s)} ${f(-6 * s)} ${f(14 * s)} ${f(-1 * s)} ${f(11 * s)} ${f(5 * s)}c${f(7 * s)} 0 ${f(7 * s)} ${f(7 * s)} ${f(1 * s)} ${f(7 * s)}Z`;
const line = (x0: number, y0: number, x1: number, y1: number, w: number, w2 = w) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l; return `M${f(x0 + nx * w)} ${f(y0 + ny * w)}L${f(x1 + nx * w2)} ${f(y1 + ny * w2)}L${f(x1 - nx * w2)} ${f(y1 - ny * w2)}L${f(x0 - nx * w)} ${f(y0 - ny * w)}Z`; };
const bloom = (x: number, y: number, s: number, n = 5) => ring(n, (a) => petal(x + Math.sin(a) * 2.4 * s, y - Math.cos(a) * 2.4 * s, a, 12 * s, 4.6 * s, 0.55)) + circle(x, y, 1.9 * s);
/** a tapering arc drawn as a band */
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, w0: number, w1: number) => { const N = 14, L: P[] = [], R: P[] = []; for (let i = 0; i <= N; i++) { const k = i / N, a = a0 + (a1 - a0) * k, w = w0 + (w1 - w0) * k; L.push(polar(r + w, a, cx, cy)); R.push(polar(r - w, a, cx, cy)); } return 'M' + [...L, ...R.reverse()].map(pt).join('L') + 'Z'; };

const MOTIF: Record<string, () => string> = {
  twin: () => bloom(35, 37, 1.02) + bloom(65, 37, 1.02) + arc(18, 74, 34, 0.42, 1.62, 1.1, 1.5) + arc(82, 74, 34, -0.42, -1.62, 1.1, 1.5) + petal(50, 80, -1.15, 17, 4.4) + petal(50, 80, 1.15, 17, 4.4) + line(50, 70, 50, 84, 1.5) + circle(50, 58, 2.1),
  pierce: () => cloud(52, 47, 1.02) + cloud(40, 70, 0.72) + line(22, 78, 72, 28, 1.25) + 'M80 20L62 25L75 38Z' + line(22, 78, 14.5, 77, 1.2, 0.4) + line(22, 78, 23, 85.5, 1.2, 0.4) + line(27, 73, 19.5, 72, 1.2, 0.4) + line(27, 73, 28, 80.5, 1.2, 0.4) + circle(70, 62, 1.8) + circle(76, 56, 1.2),
  rapid: () => Array.from({ length: 9 }, (_, i) => { const a = -2.25 + i * 0.56, p = polar(24, a); return circle(p[0], p[1], 3 + i * 0.42) + (i > 3 ? circle(p[0], p[1], 1.2) : ''); }).join('') + ring(8, (a) => petal(50 + Math.sin(a) * 3, 50 - Math.cos(a) * 3, a, 9.5, 2.6)) + arc(50, 50, 24, -2.2, -2.75, 0.8, 0.3) + petal(...polar(24, -2.75), 2.6, 9, 2.4),
  quick: () => circle(50, 50, 17) + circle(50, 50, 14.2) + ring(16, (a, i) => petal(...polar(20.5, a), a, i % 2 ? 9 : 14, i % 2 ? 1.6 : 2.3)) + petal(45, 57, -0.2, 14, 3.4) + petal(49, 57, 0.35, 15, 3.2) + circle(47, 57, 4.4) + petal(51, 60, 1.5, 10, 3.2),
  wick: () => 'M50 17C61 31 66 40 60 50C57 56 43 56 40 50C34 40 43 33 50 17Z' + 'M50 32C55 39 56.5 44 53.5 48.5C52 50.6 48 50.6 46.5 48.5C43.5 44 46.5 39 50 32Z' + line(50, 55, 50, 61, 1.1) + 'M27 61H73C71 73 62 77 50 77C38 77 29 73 27 61Z' + ring(1, () => [36, 43, 50, 57, 64].map((x) => circle(x, 66.5, 1.7)).join('')) + 'M40 79H60L63 84H37Z' + petal(27, 48, -0.5, 9, 2) + petal(73, 48, 0.5, 9, 2),
  graze: () => arc(30, 88, 58, 0.08, 0.86, 1.1, 0.6) + Array.from({ length: 11 }, (_, i) => { const a = 0.12 + i * 0.068, p = polar(58, a, 30, 88); return petal(p[0], p[1], a - 1.05, 9 + i * 0.95, 2.1) + petal(p[0], p[1], a + 1.75, 5.5 + i * 0.5, 1.7); }).join('') + circle(30, 34, 2) + circle(22, 44, 1.4) + circle(66, 74, 2) + circle(76, 66, 1.4) + circle(25, 58, 1),
  ember: () => ring(8, (a) => petal(...polar(9, a), a + 0.32, 22, 5.2, 0.4)) + ring(8, (a) => petal(...polar(13, a + 0.05), a + 0.32, 11, 1.9, 0.4)) + circle(50, 50, 6.4) + circle(50, 50, 3.4) + ring(8, (a) => circle(...polar(34, a + 0.12), 1.5)),
  lead: () => line(24, 80, 70, 26, 2.2, 0.4) + 'M27.4 73.2L31 76.2L28.2 79.4L24.8 76.4Z' + arc(44, 40, 17, 1.8, 6.6, 0.9, 0.9) + arc(62, 62, 15, -1.2, 3.2, 0.9, 0.9) + arc(37, 71, 11, 0.9, 3.0, 0.9, 0.5) + bloom(73, 36, 0.62) + circle(30, 28, 1.6) + circle(76, 78, 1.8),
  blade: () => circle(36, 74, 9) + circle(36, 74, 5.2) + circle(64, 74, 9) + circle(64, 74, 5.2) + 'M40.5 66.5L63 18C68 27 66 36 61 45L46.5 69.5Z' + 'M59.5 66.5L37 18C32 27 34 36 39 45L53.5 69.5Z' + circle(50, 51, 1.9) + petal(50, 36, 0, 14, 2.2) + arc(50, 96, 32, -0.5, 0.5, 0.8, 0.8),
};
export const medallion = (k: string) => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="disc" cx="50" cy="50" r="39.5"/><path fill-rule="evenodd" d="${rim()}"/><path fill-rule="evenodd" transform="translate(50 50) scale(1.16) translate(-50 -50)" d="${MOTIF[k]?.() ?? ''}"/></svg>`;

/** small marks used in the interface */
export const MARKS: Record<string, string> = {
  flame: `<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 1.5C15 6 18.5 8.6 18.5 14A6.5 7.5 0 0 1 5.5 14C5.5 9.5 9.5 8 12 1.5ZM12 10.5C10.6 13 9 13.8 9 16.2A3 3.4 0 0 0 15 16.2C15 13.8 13.2 12.8 12 10.5Z"/></svg>`,
  palm: `<svg viewBox="0 0 48 48"><path fill-rule="evenodd" d="M15 44C13 38 8 32 5 27C3.4 24.4 6.6 22.4 8.6 24.6L13.6 30V10.5C13.6 7 18 7 18.2 10.5L19 22L20 6.5C20.2 3 24.8 3 24.8 6.5L25 22L27.4 8.4C28 5 32.2 5.8 31.8 9.2L30.4 23.4L34.6 14.4C36 11.4 39.8 13 38.8 16.2L34.6 32C33.8 37 33.4 40 32.6 44ZM24 29A4.6 4.6 0 1 0 24 38.2A4.6 4.6 0 1 0 24 29Z"/></svg>`,
  gun: `<svg viewBox="0 0 48 48"><path fill-rule="evenodd" d="M18 45C16 40 14 37.5 13.6 33L8.2 22C6.8 18.8 10.6 17 12.4 19.8L17.4 26.6L31.4 8.6C33.6 5.8 37.2 8.4 35.2 11.4L25.6 26C29.4 24.6 31.6 26 31.4 28.6C33.8 28.8 34.6 31 33.4 33C35 34 35 36.4 33.2 37.6C33.6 39.8 32.6 41 31 41.4L30.6 45ZM22.6 31.4A3.4 3.4 0 1 0 22.6 38.2A3.4 3.4 0 1 0 22.6 31.4Z"/></svg>`,
  gear: `<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${ring(8, (a) => petal(...(polar(5, a, 12, 12)), a, 6.6, 2.1, 0.7)).replace(/\n/g, '')}${circle(12, 12, 6)}${circle(12, 12, 2.6)}"/></svg>`,
};
