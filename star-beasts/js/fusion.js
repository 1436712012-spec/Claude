'use strict';
/* =====================================================================
   星图兽 · fusion.js — 合宿
   Lay one constellation over another. Stars that land on each other
   merge into one, so rotation and placement create new rings and
   symmetry that neither parent had.
   ===================================================================== */

const MERGE_R = .045;      // sky units: stars closer than this become one
const SNAP_R = MERGE_R * 2.6;
const FU = {
  picking: false, pick: [], open: false, a: null, b: null,
  rot: 0, mir: false, dx: .2, dy: 0, drag: null, res: null, anim: null,
  k: 200, cx: 0, cy: 0, radar: { cur: [0, 0, 0, 0, 0], tgt: [0, 0, 0, 0, 0], col: '#e8c67a' },
};
const fel = {
  sec: $('#fuse'), cv: $('#f-cv'), rot: $('#f-rot'), warn: $('#f-warn'), go: $('#f-go'),
};

/* ---------- picking two beasts in the bestiary ---------- */
function fuseTogglePicking(on) {
  if (on && S.save.beasts.length < 2) { toast('图鉴里至少要有两只星图兽才能合宿'); return; }
  FU.picking = on; FU.pick = [];
  el.atlas.classList.toggle('picking', on);
  $('#a-fuse').textContent = on ? '取消合宿' : '合宿';
  $('#a-fuse').classList.toggle('btn-primary', !on);
  document.querySelectorAll('.bcard.picked').forEach(c => c.classList.remove('picked'));
  if (on) toast('选两只星图兽：先选的居于星盘中央，后选的可以移动与旋转', 3600);
}
function fusePick(rec, card) {
  const i = FU.pick.indexOf(rec);
  if (i >= 0) { FU.pick.splice(i, 1); card.classList.remove('picked'); return; }
  FU.pick.push(rec); card.classList.add('picked'); AU.tick();
  if (FU.pick.length === 2) { const [a, b] = FU.pick; fuseTogglePicking(false); openFuse(a, b); }
}

/* ---------- geometry ---------- */
function fuseTransformB() {
  const c = Math.cos(FU.rot), s = Math.sin(FU.rot), m = FU.mir ? -1 : 1;
  return FU.b.nodes.map(p => { const x = p.x * m; return { x: x * c - p.y * s + FU.dx, y: x * s + p.y * c + FU.dy, cls: p.cls, mag: p.mag }; });
}
function fuseCompute() {
  const A = FU.a.nodes, B = fuseTransformB();
  const pts = A.map(p => ({ ...p })), map = [], merged = [], usedA = new Set(), near = [];
  B.forEach((q, j) => {
    let best = -1, bd = MERGE_R, ni = -1, nd = SNAP_R;
    A.forEach((p, i) => {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (!usedA.has(i) && d < bd) { bd = d; best = i; }
      if (d < nd) { nd = d; ni = i; }
    });
    if (best >= 0) {
      usedA.add(best); map[j] = best; merged.push(best);
      if (q.mag > pts[best].mag) { pts[best].mag = q.mag; pts[best].cls = q.cls; }
    } else {
      map[j] = pts.length; pts.push({ ...q });
      if (ni >= 0) near.push([ni, j]);
    }
  });
  const key = new Set(), edges = [];
  const add = (a, b) => { if (a === b) return; const k = Math.min(a, b) * 64 + Math.max(a, b); if (key.has(k)) return; key.add(k); edges.push([a, b]); };
  FU.a.edges.forEach(([a, b]) => add(a, b));
  FU.b.edges.forEach(([a, b]) => add(map[a], map[b]));
  let cx = 0, cy = 0; pts.forEach(p => { cx += p.x; cy += p.y; }); cx /= pts.length; cy /= pts.length;
  const ext = Math.max(...pts.map(p => Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy))));
  let problem = '', res = null;
  if (!merged.length) problem = '至少让一颗星重合，两座星宿才能合为一体';
  else if (pts.length > STAR_CAP_MAX) problem = `合宿后共 ${pts.length} 颗星，超过上限 ${STAR_CAP_MAX}。让更多星重合`;
  else if (edges.length > 40) problem = '星线过于繁密，无法合宿';
  else if (ext > 1.2) problem = '星图过于辽阔，把两座星宿靠拢一些';
  if (!problem) {
    const q = quantPoints(pts);
    res = hydrate({
      id: uid(), nodes: q.pts, edges, mansion: FU.a.mansion,
      level: Math.max(FU.a.level, FU.b.level), wins: (FU.a.wins || 0) + (FU.b.wins || 0),
      born: Date.now(), origin: 'fusion', parents: [FU.a.name, FU.b.name],
    });
  }
  FU.res = { res, problem, merged, B, map, near, V: pts.length };
  updateFusePanel();
}
function fuseSnap() {
  const A = FU.a.nodes, B = fuseTransformB();
  let best = null, bd = SNAP_R;
  for (const p of A) for (const q of B) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = [p.x - q.x, p.y - q.y]; } }
  if (best) { FU.dx += best[0]; FU.dy += best[1]; AU.tick(); }
}

/* ---------- open / close ---------- */
function openFuse(a, b) {
  FU.a = a; FU.b = b; FU.rot = 0; FU.mir = false; FU.anim = null; FU.open = true;
  // start with b's head parked on a's farthest star, so one merge exists from the first frame
  const far = a.nodes.reduce((m, p) => Math.hypot(p.x, p.y) > Math.hypot(m.x, m.y) ? p : m, a.nodes[0]);
  const hb = b.nodes[b.g.head];
  FU.dx = far.x - hb.x; FU.dy = far.y - hb.y;
  fel.rot.value = 0;
  $('#f-title').innerHTML = `<span style="color:${ELEMENTS[a.g.element].color}">${a.name}</span> <i>＋</i> <span style="color:${ELEMENTS[b.g.element].color}">${b.name}</span>`;
  fel.sec.hidden = false; FU.radar.cur = [0, 0, 0, 0, 0]; el.toast.classList.remove('show');
  fuseLayout(); fuseCompute(); AU.whoosh();
}
function closeFuse() { FU.open = false; FU.drag = null; fel.sec.hidden = true; }
function fuseLayout() {
  const portrait = W < 760 || W < H;
  FU.cx = portrait ? W / 2 : W * .38;
  FU.cy = portrait ? Math.max(170, H * .3) : H * .54;
  FU.rr = portrait ? Math.min(W * .4, H * .2) : Math.min(W * .26, H * .37);
  // scale so the two constellations, laid end to end, still fit inside the dial
  const rad = r => Math.max(...r.nodes.map(p => Math.hypot(p.x, p.y)));
  const ext = FU.a ? rad(FU.a) + rad(FU.b) : .6;
  FU.k = FU.rr * .9 / Math.max(.22, ext);
}
const fz = (x, y) => [FU.cx + x * FU.k, FU.cy + y * FU.k];

/* ---------- panel ---------- */
function updateFusePanel() {
  const R5 = FU.res, r = R5.res;
  fel.warn.textContent = R5.problem || `重合 ${R5.merged.length} 颗星 · 合宿后 ${R5.V} / ${STAR_CAP_MAX} 星`;
  fel.warn.classList.toggle('bad', !!R5.problem);
  fel.go.disabled = !r; fel.go.classList.toggle('ready', !!r);
  if (!r) { $('#f-name').textContent = '未能成形'; $('#f-name').style.color = ''; $('#f-rar').hidden = true; $('#f-tags').innerHTML = ''; $('#f-geo').textContent = ''; FU.radar.tgt = [0, 0, 0, 0, 0]; return; }
  const g = r.g, E = ELEMENTS[g.element], Rr = RARITY[g.rarity];
  $('#f-name').textContent = r.name; $('#f-name').style.color = E.color;
  const rs = $('#f-rar'); rs.hidden = false; rs.textContent = Rr.ch; rs.style.background = Rr.seal;
  $('#f-tags').innerHTML = tagHTML(r, g, r.mansion);
  const pa = FU.a.g, pb = FU.b.g;
  const delta = (v, a, b) => { const m = Math.max(a, b); return v > m ? ` <em>↑${v - m}</em>` : ''; };
  $('#f-geo').innerHTML = `${g.V} 星 · ${g.E} 线 · ${g.C} 环${delta(g.C, pa.C, pb.C)} · 锐角 ${g.acute} · 对称 ${Math.round(g.sym * 100)}%${g.sym > Math.max(pa.sym, pb.sym) + .02 ? ' <em>↑</em>' : ''} · 战力 ${r.power}`;
  FU.radar.tgt = normStats(g.stats); FU.radar.col = E.color;
}

/* ---------- ceremony ---------- */
function fuseConfirm() {
  if (!FU.res || !FU.res.res || FU.anim) return;
  FU.anim = { t: 0, rec: FU.res.res, fired: false };
  const E = ELEMENTS[FU.res.res.g.element];
  FU.res.merged.forEach(i => { const [x, y] = fz(FU.a.nodes[i].x, FU.a.nodes[i].y); burst(x, y, '#ffe7a0', 24, 260, 4); ring(x, y, '#ffe7a0', 60, .7, 2); });
  AU.awaken(FU.res.res.nodes.slice(0, 8).map((_, i) => AU.note(i * 2)));
  flashScreen(E.color, .3);
}
function fuseFinish() {
  const rec = FU.anim.rec, a = FU.a, b = FU.b;
  const wasTeam = S.save.team.includes(a.id) || S.save.team.includes(b.id);
  for (const p of [a, b]) for (const k in S.save.claimed) if (S.save.claimed[k] === p.id) delete S.save.claimed[k];
  S.save.beasts = S.save.beasts.filter(x => x.id !== a.id && x.id !== b.id);
  S.save.team = S.save.team.filter(id => id !== a.id && id !== b.id);
  S.save.beasts.push(rec);
  if (wasTeam || S.save.team.length < 3) S.save.team.push(rec.id);
  persist(); closeFuse(); updateHud(); buildAtlas();
  showCard(rec, 'detail');
  AU.roar();
  toast(`「${a.name}」与「${b.name}」合宿，化为「${rec.name}」。两座星宿离开了夜空`, 4600);
}

/* ---------- drawing ---------- */
function fuseDrawConst(g, nodes, edges, col, alpha, t) {
  g.lineCap = 'round';
  g.beginPath();
  for (const [i, j] of edges) { const p = fz(nodes[i].x, nodes[i].y), q = fz(nodes[j].x, nodes[j].y); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); }
  g.globalAlpha = .45 * alpha; g.strokeStyle = col; g.lineWidth = 6; g.stroke();
  g.globalAlpha = .9 * alpha; g.strokeStyle = '#fff6e4'; g.lineWidth = 1.4; g.stroke();
  const sc = clamp(FU.k / 260, .8, 1.6);
  for (const p of nodes) { const [x, y] = fz(p.x, p.y); drawStar(g, x, y, (1.4 + p.mag * 2.6) * sc, SPEC[p.cls].c, alpha, p.mag > .7); }
}
function fuseRender(dt) {
  const c = fel.cv;
  if (c.width !== Math.round(W * DPR) || c.height !== Math.round(H * DPR)) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); fuseLayout(); }
  const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  const t = S.t, R5 = FU.res, A = FU.a, E = ELEMENTS[A.g.element];
  // star-chart dial around the centre
  g.save(); g.strokeStyle = 'rgba(232,198,122,.16)'; g.lineWidth = 1;
  const rr = FU.rr;
  g.beginPath(); g.arc(FU.cx, FU.cy, rr, 0, TAU); g.stroke();
  g.beginPath(); g.arc(FU.cx, FU.cy, rr * 1.08, 0, TAU); g.stroke();
  g.setLineDash([2, 7]); g.beginPath(); g.arc(FU.cx, FU.cy, rr * .55, 0, TAU); g.stroke(); g.setLineDash([]);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${Math.max(10, rr * .055)}px ${FONT_SERIF}`;
  for (let i = 0; i < 28; i++) {
    const an = i * TAU / 28 - Math.PI / 2 + t * .02, cs = Math.cos(an), sn = Math.sin(an);
    g.beginPath(); g.moveTo(FU.cx + cs * rr, FU.cy + sn * rr); g.lineTo(FU.cx + cs * rr * 1.08, FU.cy + sn * rr * 1.08); g.stroke();
    g.fillStyle = i === A.mansion ? 'rgba(255,230,160,.9)' : 'rgba(232,198,122,.28)';
    g.fillText(MANSIONS[i], FU.cx + cs * rr * 1.15, FU.cy + sn * rr * 1.15);
  }
  // rotation indicator for the moving constellation
  const ra = FU.rot - Math.PI / 2;
  g.strokeStyle = rgba(ELEMENTS[FU.b.g.element].color, .8); g.lineWidth = 2;
  g.beginPath(); g.arc(FU.cx, FU.cy, rr * 1.08, ra - .12, ra + .12); g.stroke();
  g.restore();

  g.save(); g.globalCompositeOperation = 'lighter';
  const pulse = FU.anim ? Math.min(1, FU.anim.t / .9) : 0;
  fuseDrawConst(g, A.nodes, A.edges, E.color, 1, t);
  fuseDrawConst(g, R5.B, FU.b.edges, ELEMENTS[FU.b.g.element].color, .9, t);
  // merge radii and hints
  g.globalCompositeOperation = 'source-over';
  if (FU.drag) {
    g.strokeStyle = 'rgba(232,198,122,.12)'; g.lineWidth = 1;
    for (const p of A.nodes) { const [x, y] = fz(p.x, p.y); g.beginPath(); g.arc(x, y, MERGE_R * FU.k, 0, TAU); g.stroke(); }
  }
  g.setLineDash([4, 5]); g.strokeStyle = 'rgba(232,198,122,.7)'; g.lineWidth = 1.2;
  for (const [i, j] of R5.near) { const p = fz(A.nodes[i].x, A.nodes[i].y), q = fz(R5.B[j].x, R5.B[j].y); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  g.setLineDash([]);
  g.globalCompositeOperation = 'lighter';
  for (const i of R5.merged) {
    const [x, y] = fz(A.nodes[i].x, A.nodes[i].y), p = (t * 1.2 + i * .13) % 1;
    g.globalAlpha = .9 * (1 - p); g.strokeStyle = '#ffe7a0'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 8 + p * 18, 0, TAU); g.stroke();
    g.globalAlpha = .55 + pulse * .45; const s = 18 + pulse * 40;
    g.drawImage(glowSprite('#ffd36a'), x - s, y - s, s * 2, s * 2);
  }
  g.restore();
  drawFx(g, H); drawTexts(g);
  if (JUICE.flash > .003) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = JUICE.flash * .55; g.fillStyle = JUICE.flashCol; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
}
function fuseFrame(dt) {
  if (!FU.open) return;
  if (FU.anim) { FU.anim.t += dt; if (FU.anim.t > 1.15 && !FU.anim.fired) { FU.anim.fired = true; fuseRender(dt); fuseFinish(); return; } }
  for (let i = 0; i < 5; i++) FU.radar.cur[i] = lerp(FU.radar.cur[i], FU.radar.tgt[i], Math.min(1, dt * 7));
  const rc = $('#f-radar'); if (rc.clientWidth) drawRadar(rc, FU.radar);
  fuseRender(dt);
}

/* ---------- input ---------- */
fel.cv.addEventListener('pointerdown', e => {
  if (FU.anim) return;
  FU.drag = { x: e.clientX, y: e.clientY };
  try { fel.cv.setPointerCapture(e.pointerId); } catch (_) { }
});
fel.cv.addEventListener('pointermove', e => {
  if (!FU.drag) return;
  FU.dx += (e.clientX - FU.drag.x) / FU.k; FU.dy += (e.clientY - FU.drag.y) / FU.k;
  FU.drag.x = e.clientX; FU.drag.y = e.clientY; fuseCompute();
});
const fuseEnd = () => { if (!FU.drag) return; FU.drag = null; fuseSnap(); fuseCompute(); };
fel.cv.addEventListener('pointerup', fuseEnd);
fel.cv.addEventListener('pointercancel', fuseEnd);
fel.cv.addEventListener('wheel', e => {
  e.preventDefault(); if (FU.anim) return;
  FU.rot = (FU.rot + Math.sign(e.deltaY) * Math.PI / 36 + TAU) % TAU;
  fel.rot.value = Math.round(FU.rot * 180 / Math.PI) % 360; fuseCompute();
}, { passive: false });
fel.rot.addEventListener('input', () => { FU.rot = +fel.rot.value * Math.PI / 180; fuseCompute(); });
fel.rot.addEventListener('change', () => { fuseSnap(); fuseCompute(); });
$('#f-mir').addEventListener('click', () => { FU.mir = !FU.mir; $('#f-mir').classList.toggle('on', FU.mir); fuseCompute(); AU.tick(); });
$('#f-reset').addEventListener('click', () => { if (FU.a) openFuse(FU.a, FU.b); });
$('#f-cancel').addEventListener('click', () => { if (!FU.anim) closeFuse(); });
fel.go.addEventListener('click', fuseConfirm);
$('#a-fuse').addEventListener('click', () => fuseTogglePicking(!FU.picking));
window.addEventListener('keydown', e => {
  if (!FU.open) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); if (!FU.anim) closeFuse(); }
  else if (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') {
    e.stopImmediatePropagation();
    FU.rot = (FU.rot + (e.key.toLowerCase() === 'e' ? 1 : -1) * Math.PI / 36 + TAU) % TAU;
    fel.rot.value = Math.round(FU.rot * 180 / Math.PI) % 360; fuseCompute();
  } else if (e.key === 'Enter') { e.stopImmediatePropagation(); fuseConfirm(); }
}, true);
window.addEventListener('resize', () => { if (FU.open) fuseLayout(); });
