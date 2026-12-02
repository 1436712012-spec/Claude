// Layout of the call tree: every frame (spell invocation) becomes a circle,
// and the whole ritual becomes a mandala of circles around the cast.
//
// Sector layout. Each frame owns an angular sector around the origin and a
// distance from it. Children split their parent's sector in proportion to
// their subtree weight, and sit strictly farther out than the parent's outer
// edge. A circle never leaves its sector (r / rho <= sin(half-sector)), so
// circles cannot overlap by construction; test/mandala.test.js checks it.
//
// Chains (one child per frame, e.g. factorial) would make a straight line,
// so while the sector is still the full turn they curl into a logarithmic
// spiral instead: the angle advances in proportion to the radial step.

const TAU = Math.PI * 2;
export const ROOT_R = 1000;

export function layoutMandala(frames, { alpha = 0.42, beta = 0.78 } = {}) {
  const W = frames[0]?.weight || 1;
  const out = new Array(frames.length);
  out[0] = { x: 0, y: 0, r: ROOT_R, rho: 0, theta: -Math.PI / 2, a0: -Math.PI * 1.5, a1: Math.PI * 0.5, rot: 0, link: null };
  for (const f of frames) {
    const P = out[f.id];
    if (!P || !f.children.length) continue;
    const span = P.a1 - P.a0;
    const fullTurn = span >= TAU - 1e-9;
    const kids = f.children.map((c) => frames[c]);
    const shares = kids.map((k) => Math.pow(k.weight, beta));
    const total = shares.reduce((a, b) => a + b, 0);
    let cur = P.a0;
    kids.forEach((k, i) => {
      let ca0 = cur, ca1 = cur + (span * shares[i]) / total;
      cur = ca1;
      const half = (ca1 - ca0) / 2;
      const s = Math.min(0.78, Math.sin(Math.min(half, Math.PI / 2)) * 0.86);
      const desired = Math.max(4, ROOT_R * Math.pow(k.weight / W, alpha));
      const base = P.rho + P.r + 40;
      const cap = (s * base) / (1 - 1.25 * s);
      const r = Math.min(desired, cap);
      const rho = base + 1.25 * r;
      let theta = (ca0 + ca1) / 2;
      if (kids.length === 1 && fullTurn) {
        const step = Math.min(0.9, Math.max(0.12, (1.1 * (rho - P.rho)) / rho));
        theta = (f.id === 0 ? -Math.PI / 2 - 0.35 : P.theta) + step;
        ca0 = theta - Math.PI; ca1 = theta + Math.PI;
      }
      const x = Math.cos(theta) * rho, y = Math.sin(theta) * rho;
      out[k.id] = { x, y, r, rho, theta, a0: ca0, a1: ca1, rot: theta + Math.PI / 2, link: makeLink(P, { x, y, r, rho, theta }) };
    });
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of out) {
    minX = Math.min(minX, p.x - p.r); maxX = Math.max(maxX, p.x + p.r);
    minY = Math.min(minY, p.y - p.r); maxY = Math.max(maxY, p.y + p.r);
  }
  return { nodes: out, bounds: { minX, minY, maxX, maxY } };
}

/** A ley line from parent rim to child rim: leaves radially, bends toward the child. */
function makeLink(P, C) {
  const ux = C.x - P.x, uy = C.y - P.y;
  const L = Math.hypot(ux, uy) || 1;
  const p0 = [P.x + (ux / L) * P.r, P.y + (uy / L) * P.r];
  const p2 = [C.x - (ux / L) * C.r, C.y - (uy / L) * C.r];
  const midRho = (P.rho + P.r + C.rho - C.r) / 2;
  const th = P.rho === 0 ? C.theta : P.theta;
  let c = [Math.cos(th) * midRho, Math.sin(th) * midRho];
  // keep the curve gentle when the child sits far round the circle
  c = [(c[0] + (p0[0] + p2[0]) / 2) / 2, (c[1] + (p0[1] + p2[1]) / 2) / 2];
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, u = 1 - t;
    pts.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]);
  }
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { p0, c, p2, pts, len };
}
