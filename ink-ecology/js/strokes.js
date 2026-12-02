/* 墨迹生态 · strokes — parametric brush gestures with realistic timing.
 * Used by the ghost-brush demo, the intro specimens, and the headless tests.
 * Every generator returns a raw pointer trace [{x, y, t, p}] exactly like the
 * one a real mouse / pen produces, so it goes through the same genome pipeline. */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  const TAU = Math.PI * 2;

  /* Walk a path f(u) (u: 0..1) over `dur` ms, optional brush rests [{u, ms}],
   * and an easing that makes the brush accelerate / decelerate like a hand. */
  function trace(f, dur, rests, ease) {
    rests = rests || [];
    ease = ease || ((u) => u);
    const out = [];
    let t = 0;
    const dt = 8;
    const steps = Math.max(2, Math.round(dur / dt));
    let ri = 0;
    for (let k = 0; k <= steps; k++) {
      const u = ease(k / steps);
      while (ri < rests.length && rests[ri].u <= u) {
        const p = f(rests[ri].u);
        for (let h = 0; h < rests[ri].ms; h += 40) out.push({ x: p.x, y: p.y, t: (t += 40), p: 0 });
        ri++;
      }
      const p = f(u);
      out.push({ x: p.x, y: p.y, t: (t += dt), p: 0 });
    }
    return out;
  }
  const easeHand = (u) => u * u * (3 - 2 * u) * 0.6 + u * 0.4;

  const S = {
    /* quick wavy line → slim, fast, agile grazer */
    wave(cx, cy, len, amp, periods, dur, ang) {
      ang = ang || 0;
      const co = Math.cos(ang), si = Math.sin(ang);
      return trace((u) => {
        const x = (u - 0.5) * len, y = Math.sin(u * TAU * periods) * amp * (0.35 + 0.65 * Math.sin(u * Math.PI));
        return { x: cx + x * co - y * si, y: cy + x * si + y * co };
      }, dur, [], easeHand);
    },
    /* slow loop that closes on itself, resting first → armoured, watchful */
    loop(cx, cy, r, dur, rest) {
      return trace((u) => {
        const a = -Math.PI / 2 + u * TAU * 1.04;
        const rr = r * (1 - 0.08 * u);
        return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.86 };
      }, dur, rest ? [{ u: 0, ms: rest }] : [], easeHand);
    },
    /* zigzag with hard corners → fanged predator */
    zigzag(cx, cy, len, amp, corners, dur, ang) {
      ang = ang || 0;
      const co = Math.cos(ang), si = Math.sin(ang);
      const pts = [];
      for (let i = 0; i <= corners + 1; i++) {
        pts.push({ x: (i / (corners + 1) - 0.5) * len, y: i === 0 || i === corners + 1 ? 0 : (i % 2 ? -amp : amp) });
      }
      return trace((u) => {
        const f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
        const x = pts[i].x + (pts[i + 1].x - pts[i].x) * t, y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
        return { x: cx + x * co - y * si, y: cy + x * si + y * co };
      }, dur, [], (u) => u);
    },
    /* rest, then a flick → tadpole with a big eye */
    comma(cx, cy, r, dur, rest) {
      return trace((u) => {
        const a = Math.PI * 0.95 * u;
        const rr = r * (0.25 + 0.75 * u);
        return { x: cx + Math.sin(a) * rr, y: cy - Math.cos(a) * rr * 0.6 + u * r * 0.9 };
      }, dur, [{ u: 0, ms: rest }], (u) => u * u);
    },
    /* inward spiral → coiled, curly creature */
    spiral(cx, cy, r, turns, dur) {
      return trace((u) => {
        const a = u * TAU * turns;
        const rr = r * (1 - 0.72 * u);
        return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr };
      }, dur, [], easeHand);
    },
    /* plain fast line → minimal swimmer */
    line(cx, cy, len, dur, ang) {
      ang = ang || 0;
      return trace((u) => ({ x: cx + Math.cos(ang) * (u - 0.5) * len, y: cy + Math.sin(ang) * (u - 0.5) * len }), dur, [], easeHand);
    },
    /* slow S-curve with two rests → big, slow, many-eyed grazer */
    sCurve(cx, cy, len, dur) {
      return trace((u) => ({ x: cx + (u - 0.5) * len, y: cy + Math.sin(u * TAU) * len * 0.22 }), dur, [{ u: 0, ms: 520 }, { u: 0.5, ms: 520 }], easeHand);
    },
  };

  /* The demo ecosystem: positions are fractions of the stage size. */
  function demoSet(W, H) {
    const m = Math.min(W, H);
    const k = m / 800; // scale gestures with the viewport
    if (H > W * 1.15) {
      // portrait (phones): stack the gestures down the sheet
      const q = Math.min(1, W / 420);
      return [
        { pigment: 0, raw: S.wave(W * 0.42, H * 0.2, 170 * q, 18 * q, 1.6, 360, -0.2), caption: '疾笔一挥' },
        { pigment: 4, raw: S.comma(W * 0.62, H * 0.3, 60 * q, 260, 760), caption: '驻笔，再一挑' },
        { pigment: 2, raw: S.loop(W * 0.32, H * 0.42, 40 * q, 1500, 420), caption: '圆笔成环' },
        { pigment: 3, raw: S.sCurve(W * 0.58, H * 0.53, 190 * q, 1700), caption: '缓笔如山' },
        { pigment: 1, raw: S.zigzag(W * 0.45, H * 0.65, 170 * q, 28 * q, 4, 620, 0.3), caption: '折笔生牙' },
      ];
    }
    return [
      { pigment: 0, raw: S.wave(W * 0.30, H * 0.36, 210 * k, 22 * k, 1.6, 360, -0.25), caption: '疾笔一挥' },
      { pigment: 4, raw: S.comma(W * 0.64, H * 0.30, 70 * k, 260, 760), caption: '驻笔，再一挑' },
      { pigment: 2, raw: S.loop(W * 0.42, H * 0.66, 52 * k, 1500, 420), caption: '圆笔成环' },
      { pigment: 3, raw: S.sCurve(W * 0.70, H * 0.62, 230 * k, 1700), caption: '缓笔如山' },
      { pigment: 1, raw: S.zigzag(W * 0.55, H * 0.47, 190 * k, 34 * k, 4, 620, 0.35), caption: '折笔生牙' },
    ];
  }

  Ink.strokes = { trace, demoSet, ...S };
})(typeof window !== 'undefined' ? window : globalThis);
