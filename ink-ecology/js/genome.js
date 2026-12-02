/* 墨迹生态 · genome — a brush stroke *is* the genome.
 *
 * A genome is the stroke itself: N body points in a normalised local frame
 * (head = where the brush first touched, facing +x, max radius 1), an ink-width
 * per point (how slowly the brush moved / where it rested), and a body radius.
 * Every trait is *read off the shape*, so mutation and crossover only ever edit
 * the stroke and the creature's abilities drift together with its looks.
 *
 *   fast stroke  → thin line        → 迅 swift
 *   resting brush → ink pool         → 觉 sense organs (eyes)
 *   sharp corners → fangs            → 牙 fang / carnivory
 *   head meets tail → closed ring    → 甲 shell
 *   meandering line → many turns     → 敏 agile
 *   large gesture → big body         → 体 size
 */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  const U = Ink.util;
  const { clamp, lerp, rand, gauss, smoothstep } = U;

  const N = 32;            // body points per creature
  const MIN_STROKE = 26;   // px; shorter strokes are just a dab of ink

  const TRAITS = [
    ['swift', '迅', '笔疾线细，游速快'],
    ['agile', '敏', '线条蜿蜒，转身灵'],
    ['fang', '牙', '折笔生棱，善捕食'],
    ['shell', '甲', '首尾相合，生甲壳'],
    ['sense', '觉', '驻笔成池，目力远'],
    ['size', '体', '笔势越大，身躯越大'],
  ];

  /* ------------------------------------------------------------------
   * Stroke binning: split a raw pointer trace into n equal arc-length bins,
   * measure how long the brush lingered in each, and turn that into ink width.
   * raw: [{x, y, t(ms), p(pressure 0..1 or 0 when unknown)}]
   * ------------------------------------------------------------------ */
  function binStroke(raw, n) {
    const m = raw.length;
    if (m < 2) return null;
    const cum = new Float64Array(m);
    for (let i = 1; i < m; i++) cum[i] = cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    const L = cum[m - 1];
    if (L < 2) return null;
    const binLen = L / n;
    const binT = new Float64Array(n), still = new Float64Array(n);
    const pSum = new Float64Array(n), pCnt = new Float64Array(n);
    let hasPressure = false;
    for (let i = 1; i < m; i++) {
      const ds = cum[i] - cum[i - 1];
      const dt = clamp(raw[i].t - raw[i - 1].t, 0, 2500);
      if (ds < 1.5) {
        const b = Math.min(n - 1, Math.floor(cum[i] / binLen));
        still[b] += dt;
        binT[b] += dt;
      } else {
        const s0 = cum[i - 1], s1 = cum[i];
        const b0 = Math.min(n - 1, Math.floor(s0 / binLen)), b1 = Math.min(n - 1, Math.floor(s1 / binLen));
        for (let b = b0; b <= b1; b++) {
          const ov = Math.min(s1, (b + 1) * binLen) - Math.max(s0, b * binLen);
          if (ov > 0) binT[b] += (dt * ov) / ds;
        }
      }
      const p = raw[i].p;
      if (p > 0 && p < 1) hasPressure = true;
      const b = Math.min(n - 1, Math.floor(cum[i] / binLen));
      pSum[b] += p || 0.5; pCnt[b]++;
    }
    // positions at bin centres
    const xs = new Float32Array(n), ys = new Float32Array(n);
    let j = 1;
    for (let b = 0; b < n; b++) {
      const s = (b + 0.5) * binLen;
      while (j < m - 1 && cum[j] < s) j++;
      const sA = cum[j - 1], sB = cum[j];
      const t = sB > sA ? (s - sA) / (sB - sA) : 0;
      xs[b] = lerp(raw[j - 1].x, raw[j].x, t);
      ys[b] = lerp(raw[j - 1].y, raw[j].y, t);
    }
    // ink width: slow brush → wide, resting brush → ink pool
    const base = new Float32Array(n), pool = new Float32Array(n), ws = new Float32Array(n);
    for (let b = 0; b < n; b++) {
      const pace = binT[b] / binLen; // ms per px
      base[b] = 0.2 + 0.3 * Math.log10(1 + pace);
      pool[b] = clamp(still[b] / 900, 0, 0.85) * 0.9;
      if (hasPressure && pCnt[b]) base[b] *= 0.55 + 0.9 * (pSum[b] / pCnt[b]);
    }
    for (let b = 0; b < n; b++) {
      const a = Math.max(0, b - 1), c = Math.min(n - 1, b + 1);
      const bw = 0.25 * base[a] + 0.5 * base[b] + 0.25 * base[c];
      const pw = 0.2 * pool[a] + 0.6 * pool[b] + 0.2 * pool[c];
      ws[b] = clamp(bw + pw, 0.18, 1.45);
    }
    return { xs, ys, ws, L };
  }

  /* drawn extent (px) → body radius (px) */
  const bodyRadius = (extent) => clamp(8 + 2.2 * Math.sqrt(extent), 11, 46);

  /* Put points into the creature frame: centroid at origin, head (index 0)
   * pointing along +x, furthest point at radius 1. */
  function normalize(xs, ys, ws, R) {
    const n = xs.length;
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += xs[i]; cy += ys[i]; }
    cx /= n; cy /= n;
    let hx = xs[0] - cx, hy = ys[0] - cy;
    if (Math.hypot(hx, hy) < 1e-4) { hx = xs[0] - xs[1]; hy = ys[0] - ys[1]; }
    const ang = Math.atan2(hy, hx);
    const co = Math.cos(-ang), si = Math.sin(-ang);
    const s = new Float32Array(n * 2);
    let maxR = 1e-6;
    for (let i = 0; i < n; i++) {
      const x = xs[i] - cx, y = ys[i] - cy;
      const rx = x * co - y * si, ry = x * si + y * co;
      s[2 * i] = rx; s[2 * i + 1] = ry;
      maxR = Math.max(maxR, Math.hypot(rx, ry));
    }
    for (let i = 0; i < n * 2; i++) s[i] /= maxR;
    const g = { s, w: Float32Array.from(ws), R, extent: maxR, angle: ang, cx, cy };
    g.tr = analyze(g);
    return g;
  }

  function fromStroke(raw) {
    const b = binStroke(raw, N);
    if (!b || b.L < MIN_STROKE) return null;
    let cx = 0, cy = 0;
    for (let i = 0; i < N; i++) { cx += b.xs[i]; cy += b.ys[i]; }
    cx /= N; cy /= N;
    let ext = 0;
    for (let i = 0; i < N; i++) ext = Math.max(ext, Math.hypot(b.xs[i] - cx, b.ys[i] - cy));
    const g = normalize(b.xs, b.ys, b.ws, bodyRadius(ext));
    g.drawn = { xs: b.xs, ys: b.ys, ws: b.ws }; // screen-space copy for the birth animation
    return g;
  }

  /* re-space points evenly along the body after an edit */
  function resampleEven(s, w) {
    const n = w.length;
    const cum = new Float64Array(n);
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(s[2 * i] - s[2 * i - 2], s[2 * i + 1] - s[2 * i - 1]);
    const L = cum[n - 1] || 1;
    const xs = new Float32Array(n), ys = new Float32Array(n), ws = new Float32Array(n);
    let j = 1;
    for (let k = 0; k < n; k++) {
      const d = (k / (n - 1)) * L;
      while (j < n - 1 && cum[j] < d) j++;
      const a = cum[j - 1], b = cum[j];
      const t = b > a ? clamp((d - a) / (b - a), 0, 1) : 0;
      xs[k] = lerp(s[2 * j - 2], s[2 * j], t);
      ys[k] = lerp(s[2 * j - 1], s[2 * j + 1], t);
      ws[k] = lerp(w[j - 1], w[j], t);
    }
    return { xs, ys, ws };
  }

  /* ------------------------------------------------------------------
   * Reading traits off the shape
   * ------------------------------------------------------------------ */
  function analyze(g) {
    const s = g.s, w = g.w, n = w.length;
    let L = 0;
    const segA = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      const dx = s[2 * i + 2] - s[2 * i], dy = s[2 * i + 3] - s[2 * i + 1];
      L += Math.hypot(dx, dy);
      segA[i] = Math.atan2(dy, dx);
    }
    const th = new Float32Array(n); // turning angle at interior vertex i
    let curv = 0, net = 0, signCh = 0, lastSign = 0;
    for (let i = 1; i < n - 1; i++) {
      const t = U.wrapAngle(segA[i] - segA[i - 1]);
      th[i] = t;
      curv += Math.abs(t);
      net += t;
      if (Math.abs(t) > 0.12) {
        const sg = t > 0 ? 1 : -1;
        if (lastSign && sg !== lastSign) signCh++;
        lastSign = sg;
      }
    }
    // corners: turning concentrated at one or two vertices, straight on either side
    const cs = new Float32Array(n);
    for (let i = 1; i < n - 1; i++) {
      const paired = i + 1 < n - 1 && Math.sign(th[i + 1]) === Math.sign(th[i]);
      const pair = paired ? th[i] + th[i + 1] : th[i];
      // a real corner turns at one vertex; a smooth crest spreads it evenly over two
      const peak = paired ? Math.max(Math.abs(th[i]), Math.abs(th[i + 1])) / (Math.abs(pair) || 1) : 1;
      const around = Math.abs(th[Math.max(1, i - 2)] || 0) + Math.abs(th[Math.min(n - 2, i + 3)] || 0);
      cs[i] = Math.abs(pair) * (0.55 + 0.45 * peak) - 1.1 * around;
    }
    let corners = 0, cornerStr = 0, lastCorner = -9;
    for (let i = 1; i < n - 1; i++) {
      if (cs[i] > 0.95 && cs[i] >= cs[i - 1] && cs[i] >= cs[i + 1] && i - lastCorner > 1) {
        corners++;
        cornerStr += Math.min(cs[i] - 0.95, 1.6);
        lastCorner = i;
      }
    }
    const dEnd = Math.hypot(s[0] - s[2 * n - 2], s[1] - s[2 * n - 1]);
    const closed = curv > 4.3 && Math.abs(net) > 3.5 ? clamp(1 - (dEnd - 0.15) / 0.55, 0, 1) : 0;
    // elongation via PCA
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += s[2 * i]; my += s[2 * i + 1]; }
    mx /= n; my /= n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      const x = s[2 * i] - mx, y = s[2 * i + 1] - my;
      sxx += x * x; syy += y * y; sxy += x * y;
    }
    const tr = sxx + syy, det = sxx * syy - sxy * sxy;
    const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
    const l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
    const elong = l1 > 0 ? 1 - Math.sqrt(l2 / l1) : 0;
    // ink pools
    let meanW = 0;
    for (let i = 0; i < n; i++) meanW += w[i];
    meanW /= n;
    const pools = [];
    for (let i = 0; i < n; i++) {
      const a = w[Math.max(0, i - 1)], b = w[Math.min(n - 1, i + 1)];
      if (w[i] > 0.78 && w[i] >= a && w[i] >= b && (!pools.length || i - pools[pools.length - 1] > 2)) pools.push(i);
    }

    const swift = clamp(1.18 - meanW * 1.3, 0, 1) * (0.55 + 0.45 * elong);
    const agile = clamp(0.08 + signCh * 0.085 + (curv - cornerStr) * 0.055, 0, 1);
    const fang = clamp(cornerStr * 0.5 + corners * 0.12, 0, 1);
    const shell = clamp(closed * 0.9 + clamp(meanW - 0.55, 0, 0.5) * 0.4, 0, 1);
    const sense = clamp(0.1 + pools.length * 0.27 + clamp(meanW - 0.3, 0, 0.6) * 0.25, 0, 1);
    const size = clamp((g.R - 11) / 35, 0, 1);
    const diet = smoothstep(0.3, 0.9, fang);
    return { swift, agile, fang, shell, sense, size, diet, closed, elong, pools, corners, curv, meanW, L };
  }

  const TRAIT_KEYS = TRAITS.map((t) => t[0]);
  function traitDist(a, b) {
    let d = 0;
    for (const k of TRAIT_KEYS) { const e = a[k] - b[k]; d += e * e; }
    return Math.sqrt(d / TRAIT_KEYS.length);
  }
  /* shape distance in the normalised frame (mirror-insensitive) */
  function shapeDist(a, b) {
    const n = a.w.length;
    let d1 = 0, d2 = 0;
    for (let i = 0; i < n; i++) {
      const ax = a.s[2 * i], ay = a.s[2 * i + 1], bx = b.s[2 * i], by = b.s[2 * i + 1];
      d1 += Math.hypot(ax - bx, ay - by);
      d2 += Math.hypot(ax - bx, ay + by);
    }
    return Math.min(d1, d2) / n;
  }
  const genomeDist = (a, b) => traitDist(a.tr, b.tr) * 0.75 + shapeDist(a, b) * 0.25;

  /* ------------------------------------------------------------------
   * Mutation & crossover: edits to the stroke itself
   * ------------------------------------------------------------------ */
  function normalAt(s, i, n) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const tx = s[2 * b] - s[2 * a], ty = s[2 * b + 1] - s[2 * a + 1];
    const l = Math.hypot(tx, ty) || 1;
    return [-ty / l, tx / l];
  }

  function mutate(g, rate) {
    rate = rate === undefined ? 1 : rate;
    const n = g.w.length;
    const s = Float32Array.from(g.s), w = Float32Array.from(g.w);
    let R = g.R;
    // 1. gentle bends: gaussian bumps along the body normal
    const bumps = 1 + (rand() < 0.45 ? 1 : 0);
    for (let k = 0; k < bumps; k++) {
      const c = rand() * (n - 1), sig = 1.5 + rand() * 4.5, amp = gauss() * 0.075 * rate;
      const off = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const f = Math.exp(-((i - c) * (i - c)) / (2 * sig * sig));
        const [nx, ny] = normalAt(s, i, n);
        off[2 * i] = nx * amp * f; off[2 * i + 1] = ny * amp * f;
      }
      for (let i = 0; i < n * 2; i++) s[i] += off[i];
    }
    // 2. a new corner
    if (rand() < 0.13 * rate) {
      const i = 2 + ((rand() * (n - 4)) | 0);
      const amp = (rand() < 0.5 ? -1 : 1) * (0.16 + 0.16 * rand());
      const [nx, ny] = normalAt(s, i, n);
      for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) {
        const f = j === i ? 1 : 0.25;
        s[2 * j] += nx * amp * f; s[2 * j + 1] += ny * amp * f;
      }
    }
    // 3. smoothing a stretch of the body (rounds corners off)
    if (rand() < 0.13 * rate) {
      const a = (rand() * (n - 8)) | 0, b = Math.min(n - 2, a + 6 + ((rand() * 8) | 0));
      for (let it = 0; it < 2; it++) {
        for (let i = Math.max(1, a); i <= b; i++) {
          s[2 * i] = lerp(s[2 * i], (s[2 * i - 2] + s[2 * i + 2]) / 2, 0.5);
          s[2 * i + 1] = lerp(s[2 * i + 1], (s[2 * i - 1] + s[2 * i + 3]) / 2, 0.5);
        }
      }
    }
    // 4. stretch / squash
    if (rand() < 0.1 * rate) {
      const ax = rand() < 0.5 ? 0 : 1, f = 1 + gauss() * 0.12;
      for (let i = 0; i < n; i++) s[2 * i + ax] *= f;
    }
    // 5. tail drifting toward / away from the head (opens or closes rings)
    if (rand() < 0.09 * rate) {
      const f = (rand() < 0.5 ? 1 : -0.6) * (0.12 + 0.2 * rand());
      for (let k = 0; k < 7; k++) {
        const i = n - 1 - k, r = f * (1 - k / 7);
        s[2 * i] = lerp(s[2 * i], s[0], r);
        s[2 * i + 1] = lerp(s[2 * i + 1], s[1], r);
      }
    }
    // 6. ink: per-point jitter, global drift, pools appearing / drying up
    const drift = Math.exp(gauss() * 0.06 * rate);
    for (let i = 0; i < n; i++) w[i] = w[i] * drift * Math.exp(gauss() * 0.05 * rate);
    if (rand() < 0.11 * rate) {
      const c = rand() * (n - 1);
      for (let i = 0; i < n; i++) w[i] += 0.38 * Math.exp(-((i - c) * (i - c)) / 1.4);
    }
    if (rand() < 0.1 * rate) {
      for (let i = 0; i < n; i++) if (w[i] > 0.7) w[i] = lerp(w[i], 0.5, 0.5);
    }
    for (let i = 0; i < n; i++) w[i] = clamp(w[i], 0.16, 1.45);
    // 7. body size
    R = clamp(R * Math.exp(gauss() * 0.06 * rate), 10, 52);
    const e = resampleEven(s, w);
    return normalize(e.xs, e.ys, e.ws, R);
  }

  function cross(a, b) {
    const n = a.w.length;
    const t = 0.3 + 0.4 * rand();
    // align mirror images before blending
    let d1 = 0, d2 = 0;
    for (let i = 0; i < n; i++) {
      d1 += Math.abs(a.s[2 * i + 1] - b.s[2 * i + 1]);
      d2 += Math.abs(a.s[2 * i + 1] + b.s[2 * i + 1]);
    }
    const flip = d2 < d1 ? -1 : 1;
    const xs = new Float32Array(n), ys = new Float32Array(n), ws = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = lerp(a.s[2 * i], b.s[2 * i], t);
      ys[i] = lerp(a.s[2 * i + 1], b.s[2 * i + 1] * flip, t);
      ws[i] = lerp(a.w[i], b.w[i], t);
    }
    const R = Math.pow(a.R, 1 - t) * Math.pow(b.R, t);
    return mutate(normalize(xs, ys, ws, R), 0.5);
  }

  function clone(g) {
    const c = { s: Float32Array.from(g.s), w: Float32Array.from(g.w), R: g.R, extent: g.extent };
    c.tr = analyze(c);
    return c;
  }

  /* ------------------------------------------------------------------
   * Names: prefix (strongest trait) + pigment + body-plan suffix
   * ------------------------------------------------------------------ */
  const PIGMENT_CHARS = ['玄', '朱', '靛', '黄', '青', '胭'];
  const PREFIX = {
    swift: ['疾', '纤', '飞', '掠'],
    agile: ['旋', '曲', '绕', '漪'],
    fang: ['棘', '锯', '牙', '刺'],
    shell: ['甲', '环', '盾', '壳'],
    sense: ['瞳', '目', '灵', '望'],
    size: ['巨', '硕', '厚', '重'],
    none: ['墨', '游', '微', '素'],
  };
  const SUFFIX = {
    ring: ['螺', '蚌', '蛸', '蜗'],
    fang: ['蚣', '蝎', '蛟', '螯'],
    long: ['蛇', '鳗', '鲦', '蚓'],
    curl: ['蛉', '虬', '蜒', '蠕'],
    small: ['蚪', '虾', '蝣', '蚁'],
    plain: ['鱼', '蝣', '虫', '鳅'],
  };
  function nameFor(tr, pigment, seed) {
    const h = U.hash32(seed >>> 0);
    let best = 'none', bv = 0.42;
    for (const k of TRAIT_KEYS) {
      const v = tr[k] * (k === 'size' ? 0.85 : 1);
      if (v > bv) { bv = v; best = k; }
    }
    const pre = PREFIX[best][h % 4];
    let body = 'plain';
    if (tr.closed > 0.5) body = 'ring';
    else if (tr.fang > 0.55) body = 'fang';
    else if (tr.elong > 0.8 && tr.L > 2.2) body = 'long';
    else if (tr.agile > 0.55) body = 'curl';
    else if (tr.size < 0.25) body = 'small';
    const suf = SUFFIX[body][(h >>> 8) % 4];
    return pre + PIGMENT_CHARS[pigment % 6] + suf;
  }
  /* a name seed read off the shape itself, so the preview name matches the birth name */
  const nameSeed = (g) => U.hash32((Math.round(g.tr.curv * 1000) * 31 + Math.round(g.R * 10) * 7 + Math.round(g.tr.meanW * 500)) >>> 0);
  const dietLabel = (d) => (d < 0.3 ? '食草' : d > 0.7 ? '食肉' : '杂食');

  /* ------------------------------------------------------------------
   * 笔码 — a shareable text code for a genome
   * ------------------------------------------------------------------ */
  function encode(g, pigment) {
    const n = g.w.length;
    const bytes = new Uint8Array(3 + n * 3);
    bytes[0] = 1; bytes[1] = pigment & 255; bytes[2] = clamp(Math.round(g.R * 4), 0, 255);
    for (let i = 0; i < n; i++) {
      bytes[3 + i * 3] = clamp(Math.round(((g.s[2 * i] + 1.25) / 2.5) * 255), 0, 255);
      bytes[4 + i * 3] = clamp(Math.round(((g.s[2 * i + 1] + 1.25) / 2.5) * 255), 0, 255);
      bytes[5 + i * 3] = clamp(Math.round((g.w[i] / 1.5) * 255), 0, 255);
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = (typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64'))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'INK1.' + b64;
  }
  function decode(code) {
    try {
      const m = String(code).trim().match(/INK1\.([A-Za-z0-9_-]+)/);
      if (!m) return null;
      let b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (bytes[0] !== 1 || bytes.length !== 3 + N * 3) return null;
      const xs = new Float32Array(N), ys = new Float32Array(N), ws = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        xs[i] = (bytes[3 + i * 3] / 255) * 2.5 - 1.25;
        ys[i] = (bytes[4 + i * 3] / 255) * 2.5 - 1.25;
        ws[i] = clamp((bytes[5 + i * 3] / 255) * 1.5, 0.16, 1.45);
      }
      const g = normalize(xs, ys, ws, clamp(bytes[2] / 4, 10, 52));
      return { genome: g, pigment: bytes[1] % 6 };
    } catch (e) {
      return null;
    }
  }

  Ink.genome = {
    N, MIN_STROKE, TRAITS, TRAIT_KEYS, PIGMENT_CHARS,
    binStroke, fromStroke, normalize, analyze, mutate, cross, clone,
    traitDist, shapeDist, genomeDist, nameFor, nameSeed, dietLabel, encode, decode, bodyRadius,
  };
})(typeof window !== 'undefined' ? window : globalThis);
