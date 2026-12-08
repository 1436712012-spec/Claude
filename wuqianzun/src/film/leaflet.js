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
