/**
 * Geometry of one tracked hand.
 *
 * MediaPipe gives two views of a hand: 21 image landmarks (accurate in x/y, vague in depth) and
 * 21 "world" landmarks (metric shape, unknown position). Fusing both gives everything a
 * finger-gun needs: where the hand is in metres, where the index finger points, how far every
 * finger is curled, and how high the thumb is cocked.
 *
 * All outputs use the player's own frame of reference: +x is the player's right, +y is up.
 */
export type V2 = [number, number];
export type V3 = [number, number, number];

export const LM = {
  WRIST: 0, THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_DIP: 7, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_DIP: 11, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_PIP: 14, RING_DIP: 15, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP: 19, PINKY_TIP: 20,
} as const;

/** raw detection: flat xyz arrays exactly as they leave the worker */
export interface RawHand {
  side: 'Left' | 'Right';
  score: number;
  lm: ArrayLike<number>;
  wl: ArrayLike<number>;
}

export interface HandFeatures {
  /** landmarks in metres on a plane at the hand's depth, origin = optical axis */
  pts: V2[];
  /** pixels-per-metre, in units of image height */
  scale: number;
  knuckle: V2;
  tip: V2;
  palm: V2;
  /** direction of the index finger as a slope (dx/dz, dy/dz) towards the screen */
  slope: V2;
  /** 1 = straight finger, ~0.3 = fully curled: thumb, index, middle, ring, pinky */
  ext: [number, number, number, number, number];
  /** thumb-tip to index-finger distance over palm width: ~1 cocked, ~0.3 pressed */
  thumb: number;
  /** angle of the knuckle line; 0 when the thumb side is up */
  roll: number;
  /** +1 palm faces the camera, -1 back of the hand */
  facing: number;
}

const FINGER = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
/** adult index finger, knuckle to tip; only the ratio to the palm matters */
export const INDEX_LEN = 0.088;
export const PALM_W = 0.07;

const d3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const d2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function segDist2(p: V2, a: V2, b: V2) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy + 1e-9)));
  return Math.hypot(p[0] - a[0] - vx * k, p[1] - a[1] - vy * k);
}
function segDist3(p: V3, a: V3, b: V3) {
  const v: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1] + (p[2] - a[2]) * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2 + 1e-9)));
  return Math.hypot(p[0] - a[0] - v[0] * k, p[1] - a[1] - v[1] * k, p[2] - a[2] - v[2] * k);
}

export function features(h: RawHand, aspect: number): HandFeatures {
  // image points: height = 1, mirrored so that the player's right is +x, y up, origin at the centre
  const im: V2[] = [], w: V3[] = [];
  for (let i = 0; i < 21; i++) {
    im.push([(0.5 - h.lm[i * 3]) * aspect, 0.5 - h.lm[i * 3 + 1]]);
    w.push([-h.wl[i * 3], -h.wl[i * 3 + 1], h.wl[i * 3 + 2]]);
  }
  // weak-perspective fit between the metric shape and its picture
  let mx = 0, my = 0, wx = 0, wy = 0;
  for (let i = 0; i < 21; i++) { mx += im[i][0]; my += im[i][1]; wx += w[i][0]; wy += w[i][1]; }
  mx /= 21; my /= 21; wx /= 21; wy /= 21;
  let num = 0, den = 1e-9;
  for (let i = 0; i < 21; i++) {
    num += (im[i][0] - mx) * (w[i][0] - wx) + (im[i][1] - my) * (w[i][1] - wy);
    den += (w[i][0] - wx) ** 2 + (w[i][1] - wy) ** 2;
  }
  const scale = Math.max(0.3, num / den);
  const pts = im.map((p) => [p[0] / scale, p[1] / scale] as V2);

  const ext = FINGER.map(([a, b, c, d]) =>
    d3(w[a], w[d]) / (d3(w[a], w[b]) + d3(w[b], w[c]) + d3(w[c], w[d]) + 1e-9)) as HandFeatures['ext'];

  // dividing by a constant palm width instead of the measured one halves the noise of the trigger
  const palmW = d3(w[5], w[17]) + 1e-6;
  const thumb = (0.5 * segDist2(pts[4], pts[5], pts[6]) + 0.5 * segDist3(w[4], w[5], w[6])) / PALM_W;

  // index direction: image displacement is trustworthy, so depth comes from the known finger length
  const len = d3(w[5], w[6]) + d3(w[6], w[7]) + d3(w[7], w[8]);
  const L = Math.max(0.05, 0.5 * len + 0.5 * INDEX_LEN);
  const dx = pts[8][0] - pts[5][0], dy = pts[8][1] - pts[5][1];
  const flat = Math.min(0.94 * L, Math.hypot(dx, dy));
  const dz = Math.sqrt(L * L - flat * flat);
  const k = flat / (Math.hypot(dx, dy) + 1e-9);
  const slope: V2 = [(dx * k) / dz, (dy * k) / dz];

  const kx = pts[5][0] - pts[17][0], ky = pts[5][1] - pts[17][1];
  const roll = Math.atan2(kx, ky);

  // signed area of wrist-index-pinky tells which face of the palm we see
  const ax = im[5][0] - im[0][0], ay = im[5][1] - im[0][1], bx = im[17][0] - im[0][0], by = im[17][1] - im[0][1];
  const cross = ax * by - ay * bx;
  const facing = Math.max(-1, Math.min(1, (cross / (scale * scale * palmW * 0.09)) * (h.side === 'Right' ? 1 : -1)));

  const c = [0, 5, 9, 13, 17];
  const palm: V2 = [c.reduce((s, i) => s + pts[i][0], 0) / 5, c.reduce((s, i) => s + pts[i][1], 0) / 5];
  return { pts, scale, knuckle: pts[5], tip: pts[8], palm, slope, ext, thumb, roll, facing };
}
export { d2, d3 };
