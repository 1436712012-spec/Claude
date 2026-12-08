import { rng } from '../core/util.js';

// One sound graph, scheduled on the film clock. Works on AudioContext (live) and OfflineAudioContext (MP4).
export function buildAudio(ctx, t0, { throws = [], rowOff = [] } = {}) {
  const R = rng(4242);
  const at = (t) => Math.max(0, t0 + t);
  const sr = ctx.sampleRate;

  // ---------- buses ----------
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.3;
  comp.connect(ctx.destination);
  const master = ctx.createGain(); master.gain.value = 0.72; master.connect(comp);
  master.gain.setValueAtTime(0.72, at(116)); master.gain.linearRampToValueAtTime(0, at(120));
  const world = ctx.createGain(); world.connect(master);
  // the hard cut at the helium flash
  world.gain.setValueAtTime(1, at(0)); world.gain.setValueAtTime(1, at(77.998)); world.gain.linearRampToValueAtTime(0, at(78.004));
  world.gain.setValueAtTime(0, at(83)); world.gain.linearRampToValueAtTime(1, at(88));
  const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 5.0, R);
  const revSend = ctx.createGain(); revSend.connect(rev);
  const revOut = ctx.createGain(); revOut.gain.value = 0.55; rev.connect(revOut); revOut.connect(world);

  const noiseBuf = (() => { const b = ctx.createBuffer(1, sr * 4, sr); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; return b; })();
  const noise = (t, dur) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(at(t), R() * 3.5); s.stop(at(t + dur)); return s; };
  const env = (param, pts) => { param.setValueAtTime(pts[0][1], at(pts[0][0])); for (const [t, v] of pts.slice(1)) param.linearRampToValueAtTime(v, at(t)); };
  const out = (node, { pan = 0, send = 0.2, dest = world } = {}) => {
    const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); p.connect(dest);
    if (send > 0) { const s = ctx.createGain(); s.gain.value = send; p.connect(s); s.connect(revSend); }
    return p;
  };
  const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  function burst(t, { type = 'bandpass', f = 1000, q = 1, dur = 0.1, g = 0.3, pan = 0, send = 0.2, attack = 0.002 }) {
    const s = noise(t, dur + 0.05), fl = filt(type, f, q), gn = ctx.createGain();
    gn.gain.setValueAtTime(0, at(t)); gn.gain.linearRampToValueAtTime(g, at(t + attack)); gn.gain.exponentialRampToValueAtTime(0.0001, at(t + dur));
    s.connect(fl); fl.connect(gn); out(gn, { pan, send });
  }
  function tone(t, { f0, f1 = f0, dur, g, type = 'sine', pan = 0, send = 0.2, attack = 0.005, dest }) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at(t)); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), at(t + dur));
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at(t)); gn.gain.linearRampToValueAtTime(g, at(t + attack)); gn.gain.exponentialRampToValueAtTime(0.0001, at(t + dur));
    o.connect(gn); out(gn, { pan, send, dest }); o.start(at(t)); o.stop(at(t + dur + 0.05));
  }

  // ---------- wind & drone ----------
  {
    const s = noise(0, 120), lp = filt('lowpass', 520, 0.8), g = ctx.createGain();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(at(0)); lfo.stop(at(120));
    s.connect(lp); lp.connect(g); out(g, { send: 0.1 });
    env(g.gain, [[0, 0], [1.5, 0.2], [8, 0.18], [9, 0.13], [16, 0.1], [28, 0.06], [38, 0.08], [44, 0.14], [52, 0.26], [60, 0.2], [74, 0.15], [88, 0], [92, 0.04], [120, 0.04]]);
    const wh = filt('bandpass', 950, 9), wg = ctx.createGain(); s.connect(wh); wh.connect(wg); out(wg, { pan: -0.3, send: 0.3 });
    env(wg.gain, [[0, 0], [3, 0.05], [8, 0.02], [52, 0.06], [74, 0.03], [78, 0]]);
    for (const [f, p] of [[41.2, -0.2], [61.7, 0.2]]) {
      const o = ctx.createOscillator(); o.frequency.value = f; const g2 = ctx.createGain(); o.connect(g2); out(g2, { pan: p, send: 0.1 });
      env(g2.gain, [[0, 0], [5, 0.05], [52, 0.05], [70, 0.06], [77.9, 0.1]]); o.start(at(0)); o.stop(at(78.1));
    }
  }

  // ---------- the door ----------
  {
    burst(8.8, { type: 'highpass', f: 3200, dur: 1.4, g: 0.16, attack: 0.05, send: 0.4 });
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 31; const lp = filt('lowpass', 150), g = ctx.createGain();
    o.connect(lp); lp.connect(g); out(g, { send: 0.4 }); env(g.gain, [[8.8, 0], [9.6, 0.32], [13.2, 0.3], [13.7, 0]]); o.start(at(8.8)); o.stop(at(13.8));
    const s = noise(8.8, 5), bp = filt('bandpass', 300, 3), g2 = ctx.createGain(); s.connect(bp); bp.connect(g2); out(g2, { send: 0.4 });
    env(bp.frequency, [[8.8, 260], [13.5, 760]]); env(g2.gain, [[8.8, 0], [9.5, 0.12], [13.3, 0.14], [13.7, 0]]);
    tone(13.65, { f0: 55, f1: 34, dur: 2.2, g: 0.75, send: 0.6 });
    burst(13.65, { type: 'lowpass', f: 320, dur: 0.6, g: 0.55, send: 0.6 });
  }

  // ---------- crowd ----------
  {
    const bus = ctx.createGain(), lp = filt('lowpass', 6000, 0.5);
    bus.connect(lp); out(lp, { send: 0.25 });
    for (const [f, rate] of [[300, 0.37], [520, 0.61], [860, 0.83], [1500, 1.13]]) {
      const s = noise(8, 70), bp = filt('bandpass', f, 1.1), g = ctx.createGain(); g.gain.value = 0.55;
      const l = ctx.createOscillator(); l.frequency.value = rate; const lg = ctx.createGain(); lg.gain.value = 0.35; l.connect(lg); lg.connect(g.gain); l.start(at(8)); l.stop(at(78));
      s.connect(bp); bp.connect(g); g.connect(bus);
    }
    env(bus.gain, [[8, 0], [12, 0.15], [16, 0.62], [28, 0.62], [28.3, 0.42], [38, 0.36], [44, 0.24], [52, 0.12], [60, 0.07], [74, 0.05], [78, 0.05]]);
    env(lp.frequency, [[8, 3000], [16, 6000], [28, 6000], [28.4, 320], [38, 320], [38.1, 900], [44, 900], [44.1, 2400], [52, 1200], [78, 1200]]);
    for (let i = 0; i < 46; i++) {
      const t = 16 + R() * 12;
      burst(t, { f: 600 + R() * 900, q: 5, dur: 0.25 + R() * 0.45, g: 0.07 + R() * 0.08, attack: 0.06, pan: R() * 1.6 - 0.8, send: 0.3 });
    }
  }

  // ---------- thrown ice and stone ----------
  for (const th of throws) {
    const pan = Math.max(-0.9, Math.min(0.9, th.hit.x * 0.15)), k = 0.45 + R() * 0.55;
    if (th.ice) { burst(th.tHit, { f: 2600, q: 1.4, dur: 0.08, g: 0.32 * k, pan }); tone(th.tHit, { f0: 1100, f1: 500, dur: 0.09, g: 0.07 * k, pan }); }
    else { burst(th.tHit, { type: 'lowpass', f: 900, dur: 0.07, g: 0.42 * k, pan }); tone(th.tHit, { f0: 150, f1: 70, dur: 0.12, g: 0.3 * k, pan }); }
    if (th.helmet) burst(th.tHit + 0.005, { type: 'highpass', f: 4200, dur: 0.035, g: 0.2 * k, pan });
  }

  // ---------- slow motion: heart, flight, impact, frost ----------
  for (let t = 28.4; t < 38; t += 1.45) { tone(t, { f0: 58, f1: 40, dur: 0.45, g: 0.38, send: 0.1 }); tone(t + 0.26, { f0: 52, f1: 38, dur: 0.4, g: 0.26, send: 0.1 }); }
  {
    const s = noise(31, 3.6), bp = filt('bandpass', 180, 2.2), g = ctx.createGain(); s.connect(bp); bp.connect(g); out(g, { send: 0.3 });
    env(bp.frequency, [[31, 160], [34.5, 650]]); env(g.gain, [[31, 0], [33.5, 0.22], [34.48, 0.3], [34.52, 0]]);
    burst(34.5, { f: 1300, q: 0.6, dur: 0.9, g: 0.62, send: 0.5 });
    tone(34.5, { f0: 80, f1: 38, dur: 1.1, g: 0.6, send: 0.4 });
    for (let i = 0; i < 16; i++) burst(34.5 + R() * 0.7, { f: 2200 + R() * 3000, q: 3, dur: 0.02 + R() * 0.04, g: 0.18, send: 0.4, pan: R() - 0.5 });
    tone(34.52, { f0: 2117, dur: 2.8, g: 0.05, send: 0.6, pan: -0.2 }); tone(34.52, { f0: 2861, dur: 2.4, g: 0.04, send: 0.6, pan: 0.2 });
    for (let i = 0; i < 34; i++) burst(35.2 + R() * 2.8, { type: 'highpass', f: 5200, dur: 0.012, g: 0.035 + R() * 0.03, pan: R() - 0.5, send: 0.2 });
  }

  // ---------- inside my helmet: breath ----------
  for (let t = 38.2; t < 44; t += 2.9) {
    const s = noise(t, 2.6), bp = filt('bandpass', 520, 0.9), g = ctx.createGain(); s.connect(bp); bp.connect(g); out(g, { send: 0.05 });
    env(g.gain, [[t, 0], [t + 0.9, 0.09], [t + 1.2, 0.02], [t + 2.2, 0.07], [t + 2.6, 0]]);
  }

  // ---------- batteries ----------
  burst(45.55, { type: 'highpass', f: 3000, dur: 0.025, g: 0.35 });
  tone(45.56, { f0: 640, f1: 300, dur: 0.06, g: 0.16, type: 'triangle' });
  burst(45.6, { type: 'lowpass', f: 800, dur: 0.09, g: 0.3 });
  tone(45.5, { f0: 540, f1: 38, dur: 1.7, g: 0.13, send: 0.3 });
  { const s = noise(45.5, 1.5), bp = filt('bandpass', 1800, 6), g = ctx.createGain(); s.connect(bp); bp.connect(g); out(g, {}); env(bp.frequency, [[45.5, 1500], [47, 2600]]); env(g.gain, [[45.5, 0], [45.7, 0.07], [46.9, 0]]); }
  rowOff.forEach((t, i) => {
    const k = Math.pow(0.93, i), pan = Math.min(0.9, -0.6 + i * 0.035);
    burst(t, { type: 'highpass', f: 3200, dur: 0.02, g: 0.16 * k, pan });
    tone(t, { f0: 420, f1: 55, dur: 0.55, g: 0.05 * k, pan, send: 0.3 });
  });

  // ---------- choir: an original wordless hymn, cut dead by the flash ----------
  {
    const N2F = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const n = { G2: 43, E2: 40, C3: 48, D3: 50, B2: 47, E3: 52, G3: 55, B3: 59, A3: 57, Fs3: 54, C4: 60, D4: 62, E4: 64, B4: 71, D5: 74, E5: 76, C5: 72, G5: 79, Fs5: 78, A5: 81, A4: 69 };
    const bar = 2.3, start = 59.5;
    const harmony = [['G2', 'D3', 'B3'], ['E2', 'B2', 'G3'], ['C3', 'G3', 'E4'], ['D3', 'Fs3', 'A3'], ['G2', 'D3', 'B3'], ['C3', 'G3', 'E4'], ['D3', 'Fs3', 'C4'], ['G2', 'D3', 'B3']];
    const melody = [['B4', 'D5'], ['E5', 'D5'], ['C5', 'E5'], ['D5', 'D5'], ['G5', 'Fs5'], ['E5', 'G5'], ['A5', 'Fs5'], ['G5', 'G5']];
    const bus = ctx.createGain(), lp = filt('lowpass', 3200, 0.5);
    bus.connect(lp);
    const choirOut = out(lp, { send: 0.95 });
    env(bus.gain, [[59.5, 0], [63, 0.13], [70, 0.2], [77.9, 0.27], [77.998, 0.27], [78.002, 0]]);
    const parts = [
      { voices: 3, f: [730, 1090, 2440], line: (b) => harmony[b][0] },
      { voices: 3, f: [730, 1090, 2440], line: (b) => harmony[b][1] },
      { voices: 3, f: [850, 1220, 2810], line: (b) => harmony[b][2] },
      { voices: 4, f: [850, 1220, 2810], line: (b, h) => melody[b][h], gain: 1.25 },
    ];
    for (const part of parts) {
      const pg = ctx.createGain(); pg.gain.value = (part.gain || 1) * 0.5;
      const fb = part.f.map((f, i) => { const b = filt('bandpass', f, 7); const g = ctx.createGain(); g.gain.value = [1, 0.55, 0.28][i]; b.connect(g); g.connect(pg); return b; });
      pg.connect(bus);
      for (let v = 0; v < part.voices; v++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = (R() - 0.5) * 22;
        const vib = ctx.createOscillator(); vib.frequency.value = 4.6 + R() * 1.4; const vg = ctx.createGain(); vg.gain.value = 10 + R() * 8; vib.connect(vg); vg.connect(o.detune);
        for (let b = 0; b < 8; b++) for (let h = 0; h < 2; h++) {
          const t = start + b * bar + h * bar / 2;
          o.frequency.setTargetAtTime(N2F(n[part.line(b, h)]), at(t), b === 0 && h === 0 ? 0.001 : 0.07);
        }
        const vgain = ctx.createGain(); vgain.gain.value = 0.25;
        const pan = ctx.createStereoPanner(); pan.pan.value = (R() - 0.5) * 1.4;
        o.connect(vgain); vgain.connect(pan); fb.forEach((b) => pan.connect(b));
        o.start(at(start)); o.stop(at(78.05)); vib.start(at(start)); vib.stop(at(78.05));
      }
    }
    void choirOut;
  }

  // ---------- blind: tinnitus only ----------
  for (const [f, g0, p] of [[7350, 0.1, -0.1], [7377, 0.08, 0.1], [3190, 0.025, 0]]) {
    const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain();
    g.gain.setValueAtTime(0, at(77.999)); g.gain.linearRampToValueAtTime(g0, at(78.01)); g.gain.setTargetAtTime(g0 * 0.25, at(79), 2.5); g.gain.linearRampToValueAtTime(0, at(90));
    o.connect(g); const pn = ctx.createStereoPanner(); pn.pan.value = p; g.connect(pn); pn.connect(master); o.start(at(77.99)); o.stop(at(90.1));
  }

  // ---------- after: sub swell, sublimation, the ice breaking, a warm chord, aurora ----------
  {
    const o = ctx.createOscillator(); o.frequency.value = 36.7; const g = ctx.createGain(); o.connect(g); out(g, { send: 0.2 });
    env(g.gain, [[83, 0], [87, 0.12], [97, 0.1], [106, 0.05], [118, 0]]); o.start(at(83)); o.stop(at(119));
    tone(85.85, { f0: 46, f1: 29, dur: 3.5, g: 0.28, send: 0.7, attack: 0.3 });
    const s = noise(89.5, 31), hp = filt('highpass', 1900, 0.7), g2 = ctx.createGain(); s.connect(hp); hp.connect(g2); out(g2, { send: 0.3 });
    env(g2.gain, [[89.5, 0], [92, 0.17], [100, 0.11], [112, 0.04], [120, 0.02]]);
    for (let i = 0; i < 110; i++) burst(90 + R() * 11, { type: 'highpass', f: 5000, dur: 0.012, g: 0.025 + R() * 0.05, pan: R() * 1.6 - 0.8, send: 0.1 });
    [93.0, 93.4, 94.3, 95.0, 95.6, 96.2, 96.6].forEach((t, i) => {
      const k = i === 0 ? 0.35 : 1, pan = (R() - 0.5) * 0.8;
      burst(t, { f: 1400, q: 0.7, dur: 0.14, g: 0.7 * k, pan, send: 0.8 });
      tone(t, { f0: 78, f1: 25, dur: 2.6, g: 0.95 * k, pan, send: 0.7 });
      burst(t + 0.02, { type: 'lowpass', f: 170, dur: 2.6, g: 0.5 * k, pan, send: 0.8, attack: 0.05 });
      tone(t + 0.05, { f0: 190, f1: 85, dur: 1.1, g: 0.07 * k, type: 'triangle', pan, send: 0.6 });
    });
    const padLp = filt('lowpass', 1900, 0.5), padG = ctx.createGain(); padLp.connect(padG); out(padG, { send: 0.7 });
    env(padG.gain, [[97, 0], [101.5, 0.16], [114, 0.15], [119.5, 0]]);
    for (const [f, ty] of [[98, 'triangle'], [146.8, 'sine'], [196, 'triangle'], [246.9, 'sine'], [293.7, 'sine'], [392, 'sine']]) {
      const o2 = ctx.createOscillator(); o2.type = ty; o2.frequency.value = f; o2.detune.value = (R() - 0.5) * 8; const g3 = ctx.createGain(); g3.gain.value = 0.18; o2.connect(g3); g3.connect(padLp); o2.start(at(97)); o2.stop(at(120));
    }
    [[1568, -0.6], [1975.5, 0.5], [2349.3, 0.1], [2960, -0.2]].forEach(([f, p], i) => {
      const o3 = ctx.createOscillator(); o3.frequency.value = f; const g4 = ctx.createGain();
      const tr = ctx.createOscillator(); tr.frequency.value = 0.25 + i * 0.13; const tg = ctx.createGain(); tg.gain.value = 0.008; tr.connect(tg); tg.connect(g4.gain);
      env(g4.gain, [[100, 0], [103, 0.012], [116, 0.012], [119.5, 0]]);
      o3.connect(g4); out(g4, { pan: p, send: 0.9 }); o3.start(at(100)); o3.stop(at(120)); tr.start(at(100)); tr.stop(at(120));
    });
  }
}

function impulse(ctx, secs, R) {
  const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) { const x = i / n; d[i] = (R() * 2 - 1) * Math.pow(1 - x, 3.2) * (i < 200 ? i / 200 : 1); } }
  return b;
}

export function encodeWav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, sr, true);
  out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Uint8Array(out.buffer);
}
