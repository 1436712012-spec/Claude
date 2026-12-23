/* ---------- 30 · the ink simulation on the GPU ---------- */
const SEG_FLOATS = 16;          // p0.xy p1.xy | r0 r1 dry0 dry1 | w0 w1 c0 c1 | tip offset q0.xy q1.xy
const MAXSEG = 24;
const SNAP_SLOTS = 7;

class InkSim {
  constructor(gl, caps) {
    this.gl = gl; this.caps = caps;
    const def = caps.floatLinear ? '' : '#define MANUAL_BILERP\n';
    const R = FS_RENDER.replace('precision highp sampler2D;\n', 'precision highp sampler2D;\n' + def);
    this.p = {
      fluid: new Prog(gl, FS_FLUID, VS_FULL, 'fluid'),
      pig: new Prog(gl, FS_PIGMENT, VS_FULL, 'pigment'),
      injF: new Prog(gl, FS_INJECT_FLUID, VS_FULL, 'injectFluid'),
      injP: new Prog(gl, FS_INJECT_PIG, VS_FULL, 'injectPigment'),
      reset: new Prog(gl, FS_RESET_COV, VS_FULL, 'resetCov'),
      snapSave: new Prog(gl, FS_SNAP_SAVE, VS_FULL, 'snapSave'),
      snapF: new Prog(gl, FS_SNAP_FLUID, VS_FULL, 'snapFluid'),
      snapP: new Prog(gl, FS_SNAP_PIG, VS_FULL, 'snapPig'),
      wet: new Prog(gl, FS_WET, VS_FULL, 'wet'),
      render: new Prog(gl, R, VS_FULL, 'render'),
      seal: new Prog(gl, FS_SEAL, VS_QUAD, 'seal'),
    };
    this.vao = gl.createVertexArray();
    this.segBuf = { a: new Float32Array(MAXSEG * 4), b: new Float32Array(MAXSEG * 4), c: new Float32Array(MAXSEG * 4), d: new Float32Array(MAXSEG * 4) };
    this.W = 0; this.H = 0;
  }

  /* (Re)allocate every lattice texture for a new sheet. */
  allocate(W, H, dW, dH) {
    const gl = this.gl;
    this.dispose();
    this.W = W; this.H = H; this.dW = dW; this.dH = dH;
    const lin = this.caps.floatLinear ? gl.LINEAR : gl.NEAREST;
    const f32 = () => makeTex(gl, W, H, { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, filter: lin });
    this.A = [f32(), f32()]; this.B = [f32(), f32()]; this.C = [f32(), f32()];
    this.P = [f32(), f32()]; this.F = [f32(), f32()];
    this.fbF = [0, 1].map(k => makeFBO(gl, [this.A[k], this.B[k], this.C[k]]));
    this.fbP = [0, 1].map(k => makeFBO(gl, [this.P[k], this.F[k]]));
    this.iF = 0; this.iP = 0;
    this.snaps = [];
    for (let k = 0; k < SNAP_SLOTS; k++) {
      const s1 = makeTex(gl, W, H, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
      const s2 = makeTex(gl, W, H, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
      this.snaps.push({ s1, s2, fb: makeFBO(gl, [s1, s2]) });
    }
    this.wOut = [48, Math.max(8, Math.round(48 * H / W))];
    this.wetTex = makeTex(gl, this.wOut[0], this.wOut[1], { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT });
    this.wetFB = makeFBO(gl, [this.wetTex]);
    this.wetBuf = new Float32Array(this.wOut[0] * this.wOut[1] * 4);
    const u8 = (w, h, data, filter) => makeTex(gl, w, h, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data, filter });
    this.paperSim = u8(W, H, null, gl.NEAREST);
    this.paperDisp = u8(dW, dH, null, gl.LINEAR);
    this.aux = u8(dW, dH, null, gl.LINEAR);
    this.sealTex = u8(dW, dH, null, gl.LINEAR);
    this.sealFB = makeFBO(gl, [this.sealTex]);
    this.maskTex = u8(4, 4, null, gl.LINEAR);
    this.sealMask = u8(4, 4, null, gl.LINEAR);
    this.clear();
  }
  dispose() {
    const gl = this.gl;
    if (!this.A) return;
    [...this.A, ...this.B, ...this.C, ...this.P, ...this.F, this.wetTex, this.paperSim, this.paperDisp, this.aux, this.sealTex, this.maskTex, this.sealMask]
      .forEach(t => gl.deleteTexture(t));
    this.snaps.forEach(s => { gl.deleteTexture(s.s1); gl.deleteTexture(s.s2); gl.deleteFramebuffer(s.fb.fb); });
    [...this.fbF, ...this.fbP, this.wetFB, this.sealFB].forEach(f => gl.deleteFramebuffer(f.fb));
    this.A = null;
  }
  setPaper(paper) {
    const gl = this.gl;
    const up = (tex, w, h, data) => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data); };
    up(this.paperSim, this.W, this.H, paper.sim);
    up(this.paperDisp, this.dW, this.dH, paper.disp);
    up(this.aux, this.dW, this.dH, paper.aux);
    this.phys = paper.phys; this.sealCol = paper.seal;
  }
  clear() {
    const gl = this.gl, z = new Float32Array(4);
    for (const set of [...this.fbF, ...this.fbP]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, set.fb);
      for (let i = 0; i < set.n; i++) gl.clearBufferfv(gl.COLOR, i, z);
    }
    this.clearSeal();
  }
  clearSeal() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sealFB.fb);
    gl.clearBufferfv(gl.COLOR, 0, new Float32Array(4));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _target(fb, w, h) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fb);
    gl.viewport(0, 0, w ?? this.W, h ?? this.H);
  }
  _draw() { const gl = this.gl; gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  _cur() { return { A: this.A[this.iF], B: this.B[this.iF], C: this.C[this.iF], P: this.P[this.iP], F: this.F[this.iP] }; }

  /* One lattice step: fluid, then pigment riding on the new flow. */
  step(st) {
    const gl = this.gl, ph = this.phys, c = this._cur(), nF = 1 - this.iF, nP = 1 - this.iP;
    gl.disable(gl.BLEND);
    this._target(this.fbF[nF]);
    const blow = st.blow;
    this.p.fluid.use().t('uA', c.A).t('uB', c.B).t('uC', c.C).t('uPaper', this.paperSim)
      .f('uTau', ph.tau).f('uFric', ph.fric).f('uEvap', ph.evap * st.evapScale).f('uEvapEdge', ph.evapEdge * st.evapScale)
      .f('uTheta', ph.theta).f('uDryThr', 0.012).f('uMaxU', 0.25)
      .f('uAccel', st.tilt[0], st.tilt[1])
      .f('uBlow', blow ? blow.x : -1e4, blow ? blow.y : -1e4, blow ? blow.dx : 0, blow ? blow.dy : 0)
      .f('uBlowP', blow ? blow.r : 1, blow ? blow.s : 0);
    gl.uniform2i(this.p.fluid.l('uSize'), this.W, this.H);
    this._draw();
    this._target(this.fbP[nP]);
    this.p.pig.use().t('uCo', c.C).t('uA', this.A[nF]).t('uB', this.B[nF]).t('uC', this.C[nF]).t('uP', c.P).t('uF', c.F).t('uPaper', this.paperSim)
      .f('uDep', ph.dep).f('uLift', ph.lift).f('uStain', ph.stain);
    gl.uniform2i(this.p.pig.l('uSize'), this.W, this.H);
    this._draw();
    this.iF = nF; this.iP = nP;
  }

  _brushUniforms(prog, segs, n, stroke, box) {
    const { a, b, c, d } = this.segBuf;
    for (let k = 0; k < n; k++) {
      const o = k * SEG_FLOATS;
      a.set(segs.subarray(o, o + 4), k * 4); b.set(segs.subarray(o + 4, o + 8), k * 4); c.set(segs.subarray(o + 8, o + 12), k * 4); d.set(segs.subarray(o + 12, o + 16), k * 4);
    }
    prog.v4('uSegA', a).v4('uSegB', b).v4('uSegC', c).v4('uSegD', d).i('uSegN', n)
      .f('uBox', box[0], box[1], box[2], box[3]).u('uSeed', stroke.seed)
      .f('uTipAmt', stroke.tipAmt).f('uTipConc', stroke.tipConc)
      .i('uMode', stroke.mask ? 1 : 0);
    if (stroke.mask) {
      const m = stroke.mask;
      prog.f('uMaskRect', m.x, m.y, m.w, m.h).f('uMaskP', m.reveal, m.window, m.water).f('uMaskConc', m.conc);
    }
    prog.t('uMask', stroke.mask ? this.maskTex : this.paperSim);
  }

  /* Inject a batch of brush segments (or the inscription mask) into water and pigment. */
  inject(segs, stroke) {
    const n = stroke.mask ? 1 : segs.length / SEG_FLOATS;
    for (let s0 = 0; s0 < n; s0 += MAXSEG) {
      const cnt = stroke.mask ? 0 : Math.min(MAXSEG, n - s0);
      const part = stroke.mask ? null : segs.subarray(s0 * SEG_FLOATS, (s0 + cnt) * SEG_FLOATS);
      let box;
      if (stroke.mask) { const m = stroke.mask; box = [m.x - 2, m.y - 2, m.x + m.w + 2, m.y + m.h + 2]; }
      else {
        box = [1e9, 1e9, -1e9, -1e9];
        for (let k = 0; k < cnt; k++) {
          const o = k * SEG_FLOATS, r = Math.max(part[o + 4], part[o + 5]) + 2;
          for (let e = 0; e < 2; e++) {               // belly and tip at both ends
            const x = part[o + e * 2], y = part[o + e * 2 + 1], tx = x + part[o + 12 + e * 2], ty = y + part[o + 13 + e * 2];
            box[0] = Math.min(box[0], x - r, tx - r); box[1] = Math.min(box[1], y - r, ty - r);
            box[2] = Math.max(box[2], x + r, tx + r); box[3] = Math.max(box[3], y + r, ty + r);
          }
        }
      }
      this._injectOnce(part, cnt, stroke, box);
    }
  }
  _injectOnce(part, cnt, stroke, box) {
    const gl = this.gl, c = this._cur(), nF = 1 - this.iF, nP = 1 - this.iP;
    gl.disable(gl.BLEND);
    this._target(this.fbF[nF]);
    const pf = this.p.injF.use().t('uA', c.A).t('uB', c.B).t('uC', c.C).t('uPaper', this.paperSim);
    this._brushUniforms(pf, part || new Float32Array(0), cnt, stroke, box);
    this._draw();
    this._target(this.fbP[nP]);
    const pp = this.p.injP.use().t('uA', this.A[nF]).t('uB', this.B[nF]).t('uC', this.C[nF]).t('uP', c.P).t('uF', c.F).t('uPaper', this.paperSim)
      .f('uPig', stroke.pig[0], stroke.pig[1], stroke.pig[2]).f('uMix', stroke.mix).f('uDryK', stroke.dryK);
    this._brushUniforms(pp, part || new Float32Array(0), cnt, stroke, box);
    this._draw();
    this.iF = nF; this.iP = nP;
  }
  uploadMask(w, h, data) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  resetCoverage() {
    const gl = this.gl, c = this._cur(), nP = 1 - this.iP;
    gl.disable(gl.BLEND);
    this._target(this.fbP[nP]);
    this.p.reset.use().t('uP', c.P).t('uF', c.F);
    this._draw();
    this.iP = nP;
  }

  /* Undo snapshots: water depth, pigment in water and fixed pigment (velocities are dropped). */
  saveSnapshot(slot) {
    const gl = this.gl, c = this._cur();
    gl.disable(gl.BLEND);
    this._target(this.snaps[slot].fb);
    this.p.snapSave.use().t('uA', c.A).t('uB', c.B).t('uC', c.C).t('uP', c.P).t('uF', c.F);
    this._draw();
  }
  loadSnapshot(slot) {
    const gl = this.gl, s = this.snaps[slot], nF = 1 - this.iF, nP = 1 - this.iP;
    gl.disable(gl.BLEND);
    this._target(this.fbF[nF]); this.p.snapF.use().t('uS1', s.s1); this._draw();
    this._target(this.fbP[nP]); this.p.snapP.use().t('uS1', s.s1).t('uS2', s.s2); this._draw();
    this.iF = nF; this.iP = nP;
  }

  /* Fraction of sampled cells still wet (synchronous readback of a tiny texture). */
  wetFraction() {
    const gl = this.gl;
    this._target(this.wetFB, this.wOut[0], this.wOut[1]);
    this.p.wet.use().t('uC', this.C[this.iF]);
    gl.uniform2i(this.p.wet.l('uSize'), this.W, this.H);
    gl.uniform2i(this.p.wet.l('uOut'), this.wOut[0], this.wOut[1]);
    this._draw();
    gl.readPixels(0, 0, this.wOut[0], this.wOut[1], gl.RGBA, gl.FLOAT, this.wetBuf);
    let s = 0;
    for (let i = 0; i < this.wetBuf.length; i += 4) s += this.wetBuf[i];
    return s / (this.wOut[0] * this.wOut[1]);
  }

  /* What one lattice step costs on this device, in nanoseconds per cell: the best of a few short
     runs over a wet patch of the sheet just laid, each ended by a read-back so that the work is
     really done. Leaves the sheet clean. */
  measure() {
    const W = this.W, H = this.H, st = { tilt: [0, 0], blow: null, evapScale: 1 };
    const run = k => { const t = performance.now(); for (let i = 0; i < k; i++) this.step(st); this.wetFraction(); return performance.now() - t; };
    this.resetCoverage();
    this.inject(new Float32Array(blot(W * 0.3, H / 2, W * 0.7, H / 2, H * 0.22, H * 0.22, 0, 0, 1.4, 1.4, 1, 1)), { pig: [1, 1, 1], mix: 0.85, dryK: 0.42, tipAmt: 0, tipConc: 0, seed: 1 });
    run(1);                                                // compiles the programs and wakes the card
    let k = 1, best = Infinity;
    for (let i = 0, spent = 0; i < 10 && spent < 160; i++) {
      const t = run(k); spent += t;
      if (t < 12 && k < 64) k *= 2; else best = Math.min(best, t / k);
    }
    this.clear();
    return best * 1e6 / (W * H);
  }

  /* Seal stamps live in their own opaque-paste layer at display resolution. */
  setSealMask(size, data) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.sealMask);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  stampSeal(u, v, halfW, rot, seed, ink) {
    const gl = this.gl;
    this._target(this.sealFB, this.dW, this.dH);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    const asp = this.dW / this.dH;
    this.p.seal.use().t('uMaskT', this.sealMask).t('uPaperD', this.paperDisp)
      .f('uRect', u, v, halfW, halfW * asp).f('uRot', rot).f('uAspect', asp).u('uSeed', seed).f('uInk', ink);
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
  }

  render(w, h, light, sheen = 1) {
    const gl = this.gl, c = this._cur();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    this.p.render.use().t('uA', c.A).t('uB', c.B).t('uC', c.C).t('uP', c.P).t('uF', c.F)
      .t('uPaperD', this.paperDisp).t('uAux', this.aux).t('uSeal', this.sealTex)
      .f('uSim', this.W, this.H).f('uDisp', this.dW, this.dH).f('uLight', light[0], light[1], light[2])
      .f('uSealCol', ...this.sealCol).f('uSheen', sheen);
    this._draw();
  }
}
