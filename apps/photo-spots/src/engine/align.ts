// 画面对齐：比对参考图与实时画面的「场景轮廓」，求出实时画面相对参考图的平移和缩放。
// 为什么用轮廓而不是像素：参考图与现场的时间、天气、曝光都不同，颜色和亮度对不上，但天际线、栏杆、建筑边缘的位置是稳定的。
// 方法：参考图提取边缘点；实时画面提取边缘后做距离变换（每个像素到最近边缘的距离）；
// 枚举平移与缩放，把参考边缘点映射到实时画面上，取平均距离最小的那组（Chamfer 匹配）。
// 计算量：80×N 的小图 + 最多 600 个边缘点，单次对齐在手机上约几毫秒，可以每帧做。

export interface GrayImage {
  w: number;
  h: number;
  /** 亮度 0~255，按行存储 */
  data: Float32Array;
}

export function grayFromRGBA(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): GrayImage {
  const data = new Float32Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) {
    data[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  }
  return { w, h, data };
}

/** 区域平均缩小：调用方一般先在 canvas 上缩小，这里用于测试与离线分析 */
export function resizeGray(src: GrayImage, w: number, h: number): GrayImage {
  const data = new Float32Array(w * h);
  const sx = src.w / w;
  const sy = src.h / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let sum = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) sum += src.data[yy * src.w + xx];
      data[y * w + x] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return { w, h, data };
}

export interface Gradients {
  gx: Float32Array;
  gy: Float32Array;
  mag: Float32Array;
}

/** Sobel 梯度；边界一像素置 0，避免画面边框被当成边缘 */
export function sobel(img: GrayImage): Gradients {
  const { w, h, data } = img;
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  const mag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = data[i - w - 1], b = data[i - w], c = data[i - w + 1];
      const d = data[i - 1], f = data[i + 1];
      const g = data[i + w - 1], hh = data[i + w], k = data[i + w + 1];
      const sx = c + 2 * f + k - (a + 2 * d + g);
      const sy = g + 2 * hh + k - (a + 2 * b + c);
      gx[i] = sx;
      gy[i] = sy;
      mag[i] = Math.hypot(sx, sy);
    }
  }
  return { gx, gy, mag };
}

export interface EdgeOptions {
  /** 保留梯度最强的比例；按比例而不是固定阈值，曝光变化时边缘数量保持稳定 */
  keep?: number;
  /** 梯度下限：纯色天空、雾天不应凭噪声凑出边缘 */
  floor?: number;
  /** 屏蔽区（1 = 忽略），用于扣掉参考图里的人物 */
  mask?: Uint8Array;
}

/**
 * 非极大值抑制：只保留沿梯度方向上的局部最大值，把 2~3 像素宽的边缘带细化成单像素。
 * 不细化时距离变换在边缘带内处处为 0，对齐会有 1~2 像素的「死区」。
 */
function thinEdges(img: GrayImage, g: Gradients): Float32Array {
  const { w, h } = img;
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = g.mag[i];
      if (m === 0) continue;
      // 梯度方向量化为 0°、45°、90°、135° 四档
      const ax = Math.abs(g.gx[i]);
      const ay = Math.abs(g.gy[i]);
      let o: number;
      if (ay <= ax * 0.4142) o = 1;
      else if (ax <= ay * 0.4142) o = w;
      else o = g.gx[i] * g.gy[i] > 0 ? w + 1 : w - 1;
      // 与前侧取 >、与后侧取 >=：平台状的边缘只保留一侧，不会两个像素都留下
      if (m > g.mag[i - o] && m >= g.mag[i + o]) out[i] = m;
    }
  }
  return out;
}

export function edgeMap(img: GrayImage, opts: EdgeOptions = {}): Uint8Array {
  const keep = opts.keep ?? 0.06;
  const floor = opts.floor ?? 40;
  const mag = thinEdges(img, sobel(img));
  const vals: number[] = [];
  for (let i = 0; i < mag.length; i++) if (!opts.mask?.[i] && mag[i] >= floor) vals.push(mag[i]);
  const out = new Uint8Array(mag.length);
  if (!vals.length) return out;
  vals.sort((a, b) => b - a);
  const total = mag.length - (opts.mask ? opts.mask.reduce((s, v) => s + v, 0) : 0);
  const th = vals[Math.min(vals.length - 1, Math.floor(total * keep))];
  for (let i = 0; i < mag.length; i++) if (!opts.mask?.[i] && mag[i] >= Math.max(th, floor)) out[i] = 1;
  return out;
}

/** 3-4 Chamfer 距离变换（两遍扫描），结果单位为像素 */
export function distanceTransform(edges: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e6;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = edges[i] ? 0 : INF;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 3);
      if (y > 0) {
        v = Math.min(v, d[i - w] + 3);
        if (x > 0) v = Math.min(v, d[i - w - 1] + 4);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + 3);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + 3);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4);
        if (x > 0) v = Math.min(v, d[i + w - 1] + 4);
      }
      d[i] = v;
    }
  }
  for (let i = 0; i < d.length; i++) d[i] /= 3;
  return d;
}

/** 边缘点（归一化坐标），均匀抽样到不超过 maxPoints 个 */
export function edgePoints(edges: Uint8Array, w: number, h: number, maxPoints = 600): Float32Array {
  let count = 0;
  for (let i = 0; i < edges.length; i++) count += edges[i];
  const stride = Math.max(1, count / maxPoints);
  const pts: number[] = [];
  let acc = 0;
  let k = 0;
  for (let i = 0; i < edges.length; i++) {
    if (!edges[i]) continue;
    if (k++ >= acc) {
      acc += stride;
      pts.push(((i % w) + 0.5) / w, (Math.floor(i / w) + 0.5) / h);
    }
  }
  return new Float32Array(pts);
}

export interface LiveEdges {
  w: number;
  h: number;
  dt: Float32Array;
}

/**
 * 实时画面的边缘阈值比参考图宽松一倍：参考图只取最强的结构作为「要找的东西」，
 * 实时画面多保留候选，避免同一条边因为曝光不同在一张图里入选、在另一张里落选。
 */
export function prepareLive(img: GrayImage, opts: EdgeOptions = {}): LiveEdges {
  const edges = edgeMap(img, { keep: 0.12, ...opts });
  return { w: img.w, h: img.h, dt: distanceTransform(edges, img.w, img.h) };
}

export interface AlignResult {
  /** 参考内容在实时画面中的平移（归一化，正值 = 偏右 / 偏下） */
  dx: number;
  dy: number;
  /** 参考内容在实时画面中的缩放（>1 = 显得更大，离得更近或镜头更长） */
  scale: number;
  /** 匹配质量 0~1：对齐后边缘贴合的程度 */
  score: number;
  /** 置信度 0~1：最优解比其他候选突出多少；场景完全不同时接近 0 */
  confidence: number;
  /**
   * 最优位置领先「同一帧里别处最好的位置」多少（归一化的代价差，0 表示不分伯仲）。
   * 真匹配独一无二；重复的窗格、栏杆会让别处也几乎一样好。与 score 不同，它不依赖光线和场景的繁简，
   * 所以可以用固定门槛。手工构造的结果可以不给，表示未知。
   */
  lead?: number;
}

/** 平移相差超过这么多（归一化）才算「别处」 */
const RIVAL_APART = 0.06;

export interface AlignOptions {
  /** 最大平移搜索范围（归一化） */
  maxShift?: number;
  scales?: number[];
}

/**
 * 把参考边缘点按「先绕中心缩放、再平移」映射到实时画面，计算截断平均距离。
 * 截断（cap）让被人物、游客遮挡的那部分边缘只贡献有限的惩罚，不会把整体结果拉偏。
 * 落到画面外的点只是「看不见」，不等于「没对上」：只给轻微惩罚，否则搜索会倾向于把内容缩小、塞回画面里。
 * 画面外的点超过一半时视为无效候选，防止把参考图整个移出画面来逃避比较。
 */
const OUTSIDE_PENALTY = 0.25;

function chamferCost(ref: Float32Array, live: LiveEdges, dx: number, dy: number, s: number, cap: number): number {
  const { w, h, dt } = live;
  let sum = 0;
  let inside = 0;
  const n = ref.length / 2;
  for (let i = 0; i < ref.length; i += 2) {
    const x = (0.5 + s * (ref[i] - 0.5) + dx) * w;
    const y = (0.5 + s * (ref[i + 1] - 0.5) + dy) * h;
    if (x < 0 || y < 0 || x >= w || y >= h) {
      sum += cap * OUTSIDE_PENALTY;
      continue;
    }
    inside++;
    const v = dt[(y | 0) * w + (x | 0)];
    sum += v < cap ? v : cap;
  }
  if (inside < n / 2) return cap;
  return sum / n;
}

/**
 * 与 chamferCost 相同，但距离变换用双线性插值采样，代价随亚像素平移连续变化。
 * 只在最后的亚像素细化里用（每次对齐十来次），网格搜索仍用最近邻，速度不受影响。
 */
function chamferCostSmooth(ref: Float32Array, live: LiveEdges, dx: number, dy: number, s: number, cap: number): number {
  const { w, h, dt } = live;
  let sum = 0;
  let inside = 0;
  const n = ref.length / 2;
  for (let i = 0; i < ref.length; i += 2) {
    // 距离变换的值定义在像素中心，所以减去半个像素再插值
    const x = (0.5 + s * (ref[i] - 0.5) + dx) * w - 0.5;
    const y = (0.5 + s * (ref[i + 1] - 0.5) + dy) * h - 0.5;
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) {
      sum += cap * OUTSIDE_PENALTY;
      continue;
    }
    inside++;
    const x0 = x | 0;
    const y0 = y | 0;
    const fx = x - x0;
    const fy = y - y0;
    const k = y0 * w + x0;
    const v = (dt[k] * (1 - fx) + dt[k + 1] * fx) * (1 - fy) + (dt[k + w] * (1 - fx) + dt[k + w + 1] * fx) * fy;
    sum += v < cap ? v : cap;
  }
  if (inside < n / 2) return cap;
  return sum / n;
}

/** 在最优点两侧各取 h 处的代价拟合抛物线，返回顶点相对最优点的偏移（限制在 ±h 内） */
function parabolicOffset(cm: number, c0: number, cp: number, h: number): number {
  const denom = cm - 2 * c0 + cp;
  if (denom <= 1e-9) return 0;
  return Math.max(-1, Math.min(1, (0.5 * (cm - cp)) / denom)) * h;
}

/** 粗搜用的参考点数：从数百个边缘点中等间隔抽取，候选位置的代价排序与用全部点基本一致 */
const COARSE_POINTS = 220;
/** 粗搜之后用全部参考点复查的候选数：取互不相邻的几个，抽样带来的排序误差或重复结构让粗搜选错时，真正的最优解仍有机会 */
const COARSE_SEEDS = 8;
const coarseCache = new WeakMap<Float32Array, Float32Array>();

function coarseSubset(ref: Float32Array): Float32Array {
  const n = ref.length / 2;
  if (n <= COARSE_POINTS) return ref;
  const hit = coarseCache.get(ref);
  if (hit) return hit;
  // 边缘点本身按扫描顺序均匀抽样过，再等间隔抽取仍保持空间上的均匀
  const out = new Float32Array(COARSE_POINTS * 2);
  const stride = n / COARSE_POINTS;
  for (let k = 0; k < COARSE_POINTS; k++) {
    const i = Math.floor(k * stride);
    out[2 * k] = ref[2 * i];
    out[2 * k + 1] = ref[2 * i + 1];
  }
  coarseCache.set(ref, out);
  return out;
}

/**
 * 由粗到细的搜索。逐帧都要跑，手机上的耗时直接决定画面是否卡顿：
 * 1. 粗搜：原步长（约 2 像素）网格、抽样的参考点，覆盖全部平移与缩放；
 * 2. 复查：最好的几个互不相邻的候选，用全部参考点在邻域内重算；
 * 3. 细化：一个像素步长 + 更细的缩放；最后亚像素。
 */
export function alignEdges(ref: Float32Array, live: LiveEdges, opts: AlignOptions = {}): AlignResult {
  const maxShift = opts.maxShift ?? 0.25;
  const scales = opts.scales ?? [0.88, 0.94, 1, 1.06, 1.13];
  const cap = Math.max(3, live.w * 0.06);
  if (ref.length < 20) return { dx: 0, dy: 0, scale: 1, score: 0, confidence: 0 };
  const stepX = 2 / live.w;
  const stepY = 2 / live.h;

  // 第一层：原步长网格、抽样的参考点，覆盖全部平移与缩放。
  // 网格不能放粗：步长 4 像素时最优解离最近格点可达 2 像素，代价被抬高近半，会输给对上别处的错误位置。
  // 每帧都要跑，代价存在定长数组里、位置由下标推出，避免每次分配上千个对象
  const sub = coarseSubset(ref);
  const nx = Math.floor((2 * maxShift) / stepX + 1e-9) + 1;
  const ny = Math.floor((2 * maxShift) / stepY + 1e-9) + 1;
  const plane = nx * ny;
  const grid = new Float64Array(plane * scales.length);
  for (let si = 0; si < scales.length; si++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        grid[si * plane + iy * nx + ix] = chamferCost(sub, live, -maxShift + ix * stepX, -maxShift + iy * stepY, scales[si], cap);
      }
    }
  }
  // 置信度里的「中位代价」：同一搜索空间、抽样参考点的代价，是全量中位数的无偏估计
  const sorted = grid.slice().sort();
  const median = sorted[sorted.length >> 1];
  // 次优位置：先找粗搜的最优格，再在它周围以外找最小代价。要在第二层把格子划掉之前算
  let top = 0;
  for (let i = 1; i < grid.length; i++) if (grid[i] < grid[top]) top = i;
  const topX = (top % plane) % nx;
  const topY = Math.floor((top % plane) / nx);
  const farX = RIVAL_APART / stepX;
  const farY = RIVAL_APART / stepY;
  let rivalCost = Infinity;
  const topCost = grid[top];
  for (let i = 0; i < grid.length; i++) {
    const k = i % plane;
    if (Math.abs((k % nx) - topX) <= farX && Math.abs(Math.floor(k / nx) - topY) <= farY) continue;
    if (grid[i] < rivalCost) rivalCost = grid[i];
  }

  // 第二层：互不相邻的最优几个候选，用全部参考点在 3×3 邻域内复查
  let best = { dx: 0, dy: 0, s: 1, c: Infinity };
  for (let k = 0; k < COARSE_SEEDS; k++) {
    let bi = -1;
    for (let i = 0; i < grid.length; i++) if (grid[i] < (bi < 0 ? Infinity : grid[bi])) bi = i;
    if (bi < 0 || grid[bi] === Infinity) break;
    const si = Math.floor(bi / plane);
    const iy = Math.floor((bi % plane) / nx);
    const ix = bi % nx;
    // 选中后把它和同一缩放下的相邻格划掉，下一个种子必须来自别处
    for (let y = Math.max(0, iy - 1); y <= Math.min(ny - 1, iy + 1); y++)
      for (let x = Math.max(0, ix - 1); x <= Math.min(nx - 1, ix + 1); x++) grid[si * plane + y * nx + x] = Infinity;
    // 邻域不出网格：画面外的点惩罚很轻，越过搜索范围的位置会因为「把内容移出画面」而显得更便宜
    const s0 = scales[si];
    for (let y = Math.max(0, iy - 1); y <= Math.min(ny - 1, iy + 1); y++) {
      for (let x = Math.max(0, ix - 1); x <= Math.min(nx - 1, ix + 1); x++) {
        const dx = -maxShift + x * stepX;
        const dy = -maxShift + y * stepY;
        const c = chamferCost(ref, live, dx, dy, s0, cap);
        if (c < best.c) best = { dx, dy, s: s0, c };
      }
    }
  }

  // 第三层：一个像素步长 + 更细的缩放
  const fine = { ...best };
  for (const ds of [-0.02, -0.01, 0, 0.01, 0.02]) {
    for (let ky = -2; ky <= 2; ky++) {
      for (let kx = -2; kx <= 2; kx++) {
        const dx = best.dx + (kx * stepX) / 2;
        const dy = best.dy + (ky * stepY) / 2;
        const s = best.s + ds;
        const c = chamferCost(ref, live, dx, dy, s, cap);
        if (c < fine.c) Object.assign(fine, { dx, dy, s, c });
      }
    }
  }
  // 亚像素：整像素网格的量化误差最多半个像素，视觉里程计接力多个关键帧时会累积成漂移
  {
    const hx = 1 / live.w;
    const hy = 1 / live.h;
    const c0 = chamferCostSmooth(ref, live, fine.dx, fine.dy, fine.s, cap);
    const ox = parabolicOffset(chamferCostSmooth(ref, live, fine.dx - hx, fine.dy, fine.s, cap), c0, chamferCostSmooth(ref, live, fine.dx + hx, fine.dy, fine.s, cap), hx);
    const oy = parabolicOffset(chamferCostSmooth(ref, live, fine.dx, fine.dy - hy, fine.s, cap), c0, chamferCostSmooth(ref, live, fine.dx, fine.dy + hy, fine.s, cap), hy);
    fine.dx += ox;
    fine.dy += oy;
  }
  const score = Math.max(0, 1 - fine.c / cap);
  // 置信度 = 「贴合得够好」×「最优解足够突出」。只看突出程度会被随机纹理骗过（总能凑出一个相对最好的位置），
  // 只看贴合度则在纹理密集的画面里虚高。阈值（0.6 / 0.25 / 0.35）由合成场景测试标定，真机需实测复核。
  const fit = Math.max(0, Math.min(1, (score - 0.6) / 0.25));
  const peak = Math.max(0, Math.min(1, (median - fine.c) / (cap * 0.35)));
  return { dx: fine.dx, dy: fine.dy, scale: fine.s, score, confidence: fit * peak, lead: (rivalCost - topCost) / cap };
}

/** 方差拉普拉斯：衡量清晰度，连拍选片时挑最不糊的那张 */
export function sharpness(img: GrayImage): number {
  const { w, h, data } = img;
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = data[i - 1] + data[i + 1] + data[i - w] + data[i + w] - 4 * data[i];
      sum += lap;
      sum2 += lap * lap;
      n++;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return sum2 / n - mean * mean;
}
