// ───────────────────────── gfx：离线电影渲染器（WebGL2） ─────────────────────────
// 一帧 = N 个子帧在 HDR 中累积：运动模糊、抗锯齿、景深、云层降噪一次解决
class Streaks {
  constructor(cap = 24000) { this.d = new Float32Array(cap * 14); this.n = 0; this.cap = cap; }
  reset() { this.n = 0; return this; }
  // 从 a 到 b 的一段光；ty: 0 光束 1 尾焰 2 虚线 3 闪电 4 炽核
  add(a, b, ra, rb, c, ty = 0, al = 0, seed = 0) {
    if (this.n >= this.cap) return;
    this.d.set([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], al, ra, rb, ty, seed], this.n++ * 14);
  }
}

// 顶视光照图的“颜料”：光斑与光束投影。dh 为云面起伏（正鼓负陷）
class Splats {
  constructor(cap = 6000) { this.d = new Float32Array(cap * 12); this.n = 0; this.cap = cap; }
  reset() { this.n = 0; return this; }
  glow(x, z, r, c, dh = 0) { if (this.n < this.cap) this.d.set([x, z, r, 0, 0, 0, 0, 0, c[0], c[1], c[2], dh], this.n++ * 12); }
  beam(x, z, dx, dz, len, w0, w1, c) { const l = Math.hypot(dx, dz) || 1; if (this.n < this.cap) this.d.set([x, z, w0, 1, dx / l, dz / l, len, w1, c[0], c[1], c[2], 0], this.n++ * 12); }
}

class Gfx {
  constructor(canvas, W, H, assets) {
    this.W = W; this.H = H; this.cv = canvas; canvas.width = W; canvas.height = H;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('no webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float target');
    gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.info = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    this.P = {}; this.streaks = new Streaks(); this.splats = new Splats();
    this.targets(); this.noise(); this.geometry(); this.canvases(assets);
  }
  prog(name, vs, fs) {
    if (this.P[name]) return this.P[name];
    const gl = this.gl, mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(h) + '\n' + s.split('\n').map((l, i) => (i + 1) + ' ' + l.slice(0, 200)).slice(0, 0).join('\n')); return h; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', ''); u[n] = { l: gl.getUniformLocation(p, a.name), t: a.type, n: a.size }; }
    return this.P[name] = { p, u };
  }
  use(q, ...objs) {
    const gl = this.gl; gl.useProgram(q.p); let unit = 0;
    for (const o of objs) for (const k in o) {
      const u = q.u[k]; if (!u) continue; const v = o[k];
      switch (u.t) {
        case gl.FLOAT: u.n > 1 ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.l, v); break;
        case gl.INT: gl.uniform1i(u.l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.l, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.k || gl.TEXTURE_2D, v.t || v); gl.uniform1i(u.l, unit++);
      }
    }
  }
  tex(w, h, i, f, t, lin = true, data = null, wrap) {
    const gl = this.gl, x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
    const m = lin ? gl.LINEAR : gl.NEAREST, r = wrap || gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, r); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, r); return x;
  }
  fbo(c, d) {
    const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
    if (!c) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo ' + s); return f;
  }
  targets() {
    const gl = this.gl, { W, H } = this, hf = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT];
    const T = this.T = {};
    T.scene = this.tex(W, H, ...hf, false); T.depth = this.tex(W, H, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, false);
    T.cw = Math.round(W / 2); T.ch = Math.round(H / 2); T.cloud = this.tex(T.cw, T.ch, ...hf); T.hdr = this.tex(W, H, ...hf); T.acc = this.tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT); T.ldr = this.tex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    const F = this.F = { scene: this.fbo(T.scene, T.depth), cloud: this.fbo(T.cloud), hdr: this.fbo(T.hdr), hdrD: this.fbo(T.hdr, T.depth), acc: this.fbo(T.acc), ldr: this.fbo(T.ldr) };
    this.mips = []; let w = W, h = H; for (let i = 0; i < 7; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const t = this.tex(w, h, ...hf), u = this.tex(w, h, ...hf); this.mips.push({ w, h, t, u, f: this.fbo(t), g: this.fbo(u) }); }
    T.shw = Math.round(W / 4); T.shh = Math.round(H / 4); T.shaft = this.tex(T.shw, T.shh, ...hf); F.shaft = this.fbo(T.shaft); T.shaft2 = this.tex(T.shw, T.shh, ...hf); F.shaft2 = this.fbo(T.shaft2);
    const S = this.SS = 2048; T.shadow = this.tex(S, S, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, true); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); F.shadow = this.fbo(null, T.shadow);
    T.lm = this.tex(1024, 1024, ...hf); F.lm = this.fbo(T.lm); this.empty = gl.createVertexArray();
  }
  fsq(q, f, w, h, ...u) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); this.use(q, ...u); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  noise() {
    const gl = this.gl, n = 1024; gl.disable(gl.BLEND);
    const t = this.T.n2 = this.tex(n, n, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, true, null, gl.REPEAT); this.fsq(this.prog('n2', FSQ_VS, NOISE2_FS), this.fbo(t), n, n);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const m = 96, v = this.T.n3 = { t: gl.createTexture(), k: gl.TEXTURE_3D }; gl.bindTexture(gl.TEXTURE_3D, v.t); gl.texStorage3D(gl.TEXTURE_3D, 5, gl.RGBA8, m, m, m);
    const f = gl.createFramebuffer(), q = this.prog('n3', FSQ_VS, NOISE3_FS);
    for (let z = 0; z < m; z++) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, v.t, 0, z); this.fsq(q, f, m, m, { uZ: (z + .5) / m }); }
    gl.bindTexture(gl.TEXTURE_3D, v.t); gl.generateMipmap(gl.TEXTURE_3D); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, a, b);
  }
  geometry() {
    const gl = this.gl; this.ibo = gl.createBuffer(); this.M = {};
    const add = (name, arr) => {
      const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo); for (const l of [3, 4, 5]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
      this.M[name] = { vao, n: arr.length / 10 };
    };
    this.lazy = { ship0: () => buildLightship(0), ship1: () => buildLightship(1), ship2: () => buildLightship(2), ship3: buildLightshipFar, moth: () => buildMoth(true), mothL: () => buildMoth(false), bird: buildBird, shell: buildShell, glass: buildGlass, rock: buildRock };
    this.mesh = n => { if (!this.M[n]) add(n, this.lazy[n]()); return this.M[n]; };
    const inst = layout => { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); let o = 0; const st = layout.reduce((a, c) => a + c, 0) * 4; layout.forEach((n, l) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, o); gl.vertexAttribDivisor(l, 1); o += n * 4; }); return { vao, b, st }; };
    this.sb = inst([3, 3, 4, 4]); this.lb = inst([4, 4, 4]); this.bb = inst([4, 4]); this.rb = inst([4, 4]); gl.bindVertexArray(this.rb.vao); gl.vertexAttribDivisor(0, 0); gl.vertexAttribDivisor(1, 0); gl.bindVertexArray(null);
  }
  canvases(A) {
    const gl = this.gl, up = (cv, mip = true) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this.up = up; this.T.decal = up(drawDecal()); this.T.keeper = up(drawKeeper(0)); this.T.keeper2 = up(drawKeeper(1)); const g = drawGlobe(A); this.T.land = up(g.land); this.T.city = up(g.city);
    this.ttl = document.createElement('canvas'); this.ttl.width = this.W; this.ttl.height = this.H; this.tc = this.ttl.getContext('2d'); this.T.title = up(this.ttl);
  }
  draw(name, inst, q) {
    const gl = this.gl, m = this.mesh(name), n = inst.length / 12; if (!n) return; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ARRAY_BUFFER, inst instanceof Float32Array ? inst : new Float32Array(inst), gl.DYNAMIC_DRAW);
    [[3, 0], [4, 16], [5, 32]].forEach(([l, o]) => gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, o)); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, n);
  }
  tick(k) { if (!this.prof) return; const gl = this.gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); gl.getError(); const n = performance.now(); if (this.pt) this.prof[k] = (this.prof[k] || 0) + n - this.pt; this.pt = performance.now(); }
  begin() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.F.acc); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.sum = 0; }
  // 渲染一个子帧；j = {x,y 子像素抖动, lx,ly 镜头抖动, frame}
  sub(v, j, weight) {
    const gl = this.gl, { W, H, T, F } = this, c = v.cam, asp = W / H, near = c.near || 1.5, far = c.far || 60000;
    let eye = c.p, M = M4.look(eye, c.t, c.up || [0, 1, 0]), lens = [0, 0, 0];
    const P = M4.persp(c.fov * Math.PI / 180, asp, near, far);
    if (c.ap) { // 薄透镜景深：镜头平移 + 投影剪切，焦平面保持不动
      const lx = j.lx * c.ap, ly = j.ly * c.ap, fd = c.focus || V3.dist(c.p, c.t), { right, up, back } = M;
      eye = V3.add(eye, V3.add(V3.mul(right, lx), V3.mul(up, ly))); M = M4.look(eye, V3.sub(eye, back), up); Object.assign(M, { right, up, back }); P[8] = -lx * P[0] / fd; P[9] = -ly * P[5] / fd; lens = V3.add(V3.mul(right, lx / fd), V3.mul(up, ly / fd));
    }
    const B0 = j.first ? null : this.basis, spin = B0 ? V3.mul(V3.add(V3.add(V3.cross(B0[0], M.right), V3.cross(B0[1], M.up)), V3.cross(B0[2], M.back)), .5) : [0, 0, 0]; this.basis = [M.right, M.up, M.back];
    P[8] += j.x * 2 / W; P[9] += j.y * 2 / H;
    const VP = M4.mul(P, M), IV = M4.inv(VP), fl = v.flash || {}, lp = v.lamp || {}, pt = v.pt || {}, B = v.beams || [], L = v.lm, S4 = (n, f) => { const o = new Float32Array(16); for (let i = 0; i < n && i < 4; i++) o.set(f(B[i]), i * 4); return o; };
    const G = this.G = {
      uVP: VP, uInvVP: IV, uCam: eye, uRight: M.right, uUp: M.up, uSun: v.sun, uSunCol: v.sunCol, uT: v.T || 0, uTime: v.time || 0, uDawn: v.dawn || 0, uCor: v.cor === undefined ? 1 : v.cor,
      uN2: T.n2, uN3: T.n3, uDepth: T.depth, uLM: T.lm, uLMc: L ? L : [0, 0, 0], uFlashP: fl.p || [0, 0, 0], uFlashC: fl.c || [1, 1, 1], uFlashI: fl.i || 0,
      uLampP: lp.p || [0, 0, 0], uLampC: lp.c || [0, 0, 0], uLampR: lp.r || 0, uPt: pt.p ? [...pt.p, pt.i] : [0, 0, 0, 0], uPtC: pt.c ? [...pt.c, pt.k || .01] : [0, 0, 0, 1],
      uLens: lens, uSpin: spin, uEcl: v.ecl || [0, 0, 0, 0], uShell: v.shell === undefined ? 1 : v.shell, uDrift: v.drift || [0, 0, 0], uStars: v.stars === undefined ? 1 : v.stars, uCrk: v.crk || 0, uSunR: v.sunR || 0, uMist: v.mist === undefined ? 1 : v.mist,
      uNB: Math.min(4, B.length), uBA: S4(B.length, b => [...b.p, b.w]), uBB: S4(B.length, b => [...V3.norm(b.d), b.s]), uBC: S4(B.length, b => [...b.c, b.len || 2000]),
    };
    if (B.length === 0) { G.uBA = G.uBB = G.uBC = new Float32Array(16); }
    gl.disable(gl.BLEND); gl.depthMask(true); this.M4 = M;
    if (v.globe) { gl.bindFramebuffer(gl.FRAMEBUFFER, F.scene); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); this.fsq(this.prog('globe', FSQ_VS, GLOBE_FS), F.hdr, W, H, G, { uLand: T.land, uCity: T.city }, v.globe); }
    else {
      const draws = v.draws || [], each = (q, d) => { const z = d.pose || [0, 0, 0, 0]; this.use(q, { uPose: z, uStream: d.stream || [0, 0, 1], uThr: d.thr || 0 }); this.draw(d.m, d.i, q); };
      // 顶视光照图
      if (L) { const sp = this.splats; gl.bindFramebuffer(gl.FRAMEBUFFER, F.lm); gl.viewport(0, 0, 1024, 1024); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (sp.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.use(this.prog('lm', LM_VS, LM_FS), { uLMc: L }); gl.bindVertexArray(this.lb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lb.b); gl.bufferData(gl.ARRAY_BUFFER, sp.d.subarray(0, sp.n * 12), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sp.n); gl.disable(gl.BLEND); } }
      // 阴影
      let shM = new Float32Array(16), on = 0;
      if (v.shadow) { on = 1; const s = v.shadow, E = V3.add(s.p, V3.mul(v.sun, s.r * 2)), lm = M4.look(E, s.p, Math.abs(v.sun[1]) > .95 ? [1, 0, 0] : [0, 1, 0]); shM = M4.mul(M4.ortho(s.r, s.r, 1, s.r * 4), lm); gl.bindFramebuffer(gl.FRAMEBUFFER, F.shadow); gl.viewport(0, 0, this.SS, this.SS); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); const q = this.prog('shadow', SHADOW_VS, SHADOW_FS); this.use(q, G, { uShM: shM }); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3); for (const d of draws) if (d.cast) each(q, d); gl.disable(gl.POLYGON_OFFSET_FILL); }
      this.tick('阴影');
      // 实体
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.scene); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const q = this.prog('mesh', MESH_VS, MESH_FS); this.use(q, G, { uShM: shM, uShadow: T.shadow, uShadowOn: on, uDecal: T.decal, uAmb: v.amb === undefined ? 1 : v.amb });
      for (const d of draws) each(q, d);
      this.tick('实体');
      // 云与天空
      const sk = [0, 1, 2].map(i => (v.shocks && v.shocks[i]) || [0, 0, 0, 0]).flat(), bo = v.bolt || {};
      this.fsq(this.prog('cloud', FSQ_VS, CLOUD_FS), F.cloud, T.cw, T.ch, G, { uShock: sk, uSteps: v.steps === undefined ? 40 : v.steps, uFrame: j.frame, uSwirl: v.swirl || 0, uTop: v.top || 0, uHaze: v.haze === undefined ? 1 : v.haze, uBolt: bo.p || [0, 0, 1], uBoltI: bo.i || 0 });
      this.tick('云'); this.fsq(this.prog('compose', FSQ_VS, COMPOSE_FS), F.hdr, W, H, G, { uSceneT: T.scene, uCloud: T.cloud, uFogK: v.fog === undefined ? 1 / 13000 : v.fog });
    }
    this.tick('合成');
    // 透明层
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.hdrD); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    if (v.ribbons && v.ribbons.length) this.ribbons(v.ribbons, G, v.ribFar || 6000);
    const inst = (b, data, n) => { gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
    const pm = () => gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (v.sprites) { pm(); const q = this.prog('sprite', SPRITE_VS, SPRITE_FS); for (const s of v.sprites) { this.use(q, G, { uPos: s.p, uAsp: s.asp || .5, uTex: T[s.tex || 'keeper'], uA: s.a === undefined ? 1 : s.a, uWind: s.wind === undefined ? 1 : s.wind, uSR: s.r || M.right, uSU: s.u || [0, 1, 0], uRim: s.rim || [0, 0, 0], uBody: s.body || [.001, .0012, .002] }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    if (v.booms && v.booms.length) { pm(); const a = v.booms.map(b => ({ ...b, z: V3.dist(b.p, eye) })).sort((p, q) => q.z - p.z), d = new Float32Array(a.length * 8); a.forEach((b, i) => d.set([b.p[0], b.p[1], b.p[2], b.r, b.a, b.s || 0, b.k || 0, 0], i * 8)); this.use(this.prog('boom', BOOM_VS, BOOM_FS), G); inst(this.bb, d, a.length); }
    const s = this.streaks; if (s.n) { pm(); this.use(this.prog('streak', STREAK_VS, STREAK_FS), G); inst(this.sb, s.d.subarray(0, s.n * 14), s.n); }
    this.tick('透明'); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.fsq(this.prog('acc', FSQ_VS, ACC_FS), F.acc, W, H, { uTex: T.hdr, uW: weight }); gl.disable(gl.BLEND); this.sum += weight; this.v = v;
    this.sun2d = M4.point(VP, v.shaftP || V3.mad(eye, v.shaftDir || v.sun, 5e4));
    // 眩光：灯在画面里且朝向镜头时
    this.fl = new Float32Array(12); (v.flares || []).slice(0, 3).forEach((f, i) => { const q = M4.point(VP, f.p); if (q[3] > 0) { const x = q[0] * .5 + .5, y = q[1] * .5 + .5, e = smooth(-.25, .02, Math.min(x, 1 - x)) * smooth(-.35, .02, Math.min(y, 1 - y)); this.fl.set([x, y, f.i * e, 0], i * 4); } });
  }
  ribbons(list, G, far) {
    const gl = this.gl; let n = 0; for (const r of list) n += r.p.length * 2 + 2; const d = new Float32Array(n * 8); let o = 0;
    for (const r of list) { const N = r.p.length; if (N < 2) continue; for (let i = 0; i < N; i++) { const a = r.p[i], t = V3.norm(V3.sub(r.p[Math.min(i + 1, N - 1)], r.p[Math.max(i - 1, 0)])), s = V3.norm(V3.cross(t, V3.sub(a, G.uCam))), w = r.w * (r.taper ? r.taper(i / (N - 1)) : 1), al = (r.a === undefined ? 1 : r.a) * (r.fade ? r.fade(i / (N - 1)) : 1); for (const e of [-1, 1]) { const vtx = [a[0] + s[0] * w * e, a[1] + s[1] * w * e, a[2] + s[2] * w * e, e, r.c[0], r.c[1], r.c[2], al]; if (i === 0 && e === -1) { d.set(vtx, o); o += 8; } d.set(vtx, o); o += 8; if (i === N - 1 && e === 1) { d.set(vtx, o); o += 8; } } } }
    this.use(this.prog('rib', RIB_VS, RIB_FS), G, { uFar: far }); gl.bindVertexArray(this.rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rb.b); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, o), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, o / 8);
  }
  // 泛光、光柱、调色、字幕
  end(p, title) {
    const gl = this.gl, { W, H, T, F, mips } = this, dn = this.prog('down', FSQ_VS, DOWN_FS), up = this.prog('up', FSQ_VS, UP_FS); let src = T.acc, w = W, h = H;
    mips.forEach((m, i) => { this.fsq(dn, m.f, m.w, m.h, { uTex: src, uPx: [1 / w, 1 / h], uFirst: i ? 0 : 1 }); src = m.t; w = m.w; h = m.h; });
    let last = mips[mips.length - 1].t, lw = w, lh = h; const K = [.30, .26, .24, .24, .26, .30, .30];
    for (let i = mips.length - 2; i >= 0; i--) { const m = mips[i]; this.fsq(up, m.g, m.w, m.h, { uTex: last, uPx: [1 / lw, 1 / lh], uK: 1 }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.fsq(this.prog('scale', FSQ_VS, SCALE_FS), m.g, m.w, m.h, { uTex: m.t, uK: K[i] }); gl.disable(gl.BLEND); last = m.u; lw = m.w; lh = m.h; }
    const s = this.sun2d || [0, 0, 0, -1], C = [s[0] * .5 + .5, s[1] * .5 + .5], I = (p.shaft === undefined ? .16 : p.shaft) * (s[3] > 0 ? 1 : 0) * smooth(1.0, .42, Math.max(Math.abs(C[0] - .5), Math.abs(C[1] - .5))), sh = this.prog('shaft', FSQ_VS, SHAFT_FS);
    this.fsq(sh, F.shaft, T.shw, T.shh, { uTex: T.acc, uDepth: T.depth, uC: C, uI: 1, uStep: .0015, uFirst: 1 }); this.fsq(sh, F.shaft2, T.shw, T.shh, { uTex: T.shaft, uDepth: T.depth, uC: C, uI: 1, uStep: .012, uFirst: 0 }); this.fsq(sh, F.shaft, T.shw, T.shh, { uTex: T.shaft2, uDepth: T.depth, uC: C, uI: I, uStep: .096, uFirst: 0 });
    if (title) { gl.bindTexture(gl.TEXTURE_2D, T.title); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.ttl); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
    this.fsq(this.prog('post', FSQ_VS, POST_FS), F.ldr, W, H, { uTex: T.acc, uBloom: last, uShaft: T.shaft, uTitle: T.title, uTi: title ? 1 : 0, uExp: 1.5, uVig: .36, uGrain: .032, uCA: .25, uBlur: 0, uFade: 0, uFadeC: [0, 0, 0], uSat: 1.06, uTint: [1, 1, 1], uBC: [.5, .5], uAsp: W / H, uBloomK: .20, uGrade: 1, uTear: 0, uTime: this.v ? this.v.time : 0, uFl: this.fl || new Float32Array(12) }, p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); this.use(this.prog('blit', FSQ_VS, BLIT_FS), { uTex: T.ldr }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  read() { const gl = this.gl, { W, H } = this, a = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, this.F.ldr); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; }
}
