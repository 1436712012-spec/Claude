// The leaflet print run of 《怀疑》 (shot 08): one leaflet, then two, four, eight ... each batch pressed sooner
// than the last, while the camera pulls back from a wall notice of calculations until the leaflets are all there is.
// Shared by the picture (animatic.js, later the compose pass) and the sound (each batch is one press).

export const BATCHES = 13;                 // 2^13 - 1 = 8191 leaflets in all
const FIRST = 0.25, GAP0 = 0.9, SHRINK = 0.7;

// seconds after the shot starts at which batch k is pressed
export const batchTime = (k) => FIRST + GAP0 * (1 - Math.pow(SHRINK, k)) / (1 - SHRINK);

// how many leaflets have landed by local time u (seconds into the shot)
export function landed(u) {
  let n = 0;
  for (let k = 0; k < BATCHES; k++) if (u >= batchTime(k)) n += 1 << k;
  return n;
}

// world layout: cells ordered by an ellipse matching the 2.39:1 frame, so the paper spreads out the way the frame is shaped
export const CELL = { w: 0.92, h: 1.2 }, LEAF = { w: 0.8, h: 1.07 };
export function layout(aspect = 2.39) {
  const R = 60, cells = [];
  for (let j = -R; j <= R; j++) for (let i = -R * 2; i <= R * 2; i++) {
    const x = i * CELL.w, y = j * CELL.h;
    cells.push({ x, y, d: (x / aspect) ** 2 + y * y });
  }
  cells.sort((a, b) => a.d - b.d);
  return cells.slice(0, (1 << BATCHES) - 1);
}

// half-height of the visible world (in leaflet units) at local time u: starts with one leaflet filling the frame
export const viewHalf = (u) => 1.1 * Math.exp(0.65 * Math.max(0, u - FIRST));

// in the fourth draft the run is a photocopier's (shot 08): scissors and paste-up first, the run starts this far in
export const RUN0 = 1.1;
// shot 06: the academy's panel types its three lines from this far in, at this many characters a second (picture and sound share them)
export const TYPE0 = 0.5, TYPE_RATE = 22;

// shot 09: the caption 相信的人越来越多 is photocopied like the leaflets: batch k (2^k copies) lands copyTime(k) seconds
// after the caption appears, sooner and sooner, until the sentence is all there is
export const COPIES = 10;
export const copyTime = (k) => 0.5 + 0.45 * (1 - Math.pow(0.72, k)) / 0.28;

// shot 13: the vote is counted in 正 — the character used for tallies, which also means "right". Five strokes a
// character, carved round the frame: the outer ring clockwise, then an inner ring on the top and both sides
// (the bottom is left for the captions). Cell size is a fraction of the frame height, so the count is fixed.
export const TALLY = { t0: 0.5, t1: 3.2, rows: 26.8 };
export function tallyCells(aspect = 2.39) {
  const nx = Math.floor(aspect * TALLY.rows), ny = Math.floor(TALLY.rows), c = [];
  for (let x = 0; x < nx; x++) c.push([x, 0]);
  for (let y = 1; y < ny - 1; y++) c.push([nx - 1, y]);
  for (let x = nx - 1; x >= 0; x--) c.push([x, ny - 1]);
  for (let y = ny - 2; y >= 1; y--) c.push([0, y]);
  for (let x = 1; x < nx - 1; x++) c.push([x, 1]);
  for (let y = 2; y < ny - 1; y++) c.push([nx - 2, y]);
  for (let y = ny - 2; y >= 2; y--) c.push([1, y]);
  return { nx, ny, cells: c, strokes: c.length * 5 };
}
// stroke n of `total` is cut at this many seconds into the shot: slow at first, the count speeding up
export const tallyTime = (n, total) => TALLY.t0 + (TALLY.t1 - TALLY.t0) * Math.pow(n / total, 0.6);
export const tallyCount = (u, total) => (u < TALLY.t0 ? 0 : Math.min(total, Math.floor(total * Math.pow(Math.min(1, (u - TALLY.t0) / (TALLY.t1 - TALLY.t0)), 1 / 0.6)) + 1));
