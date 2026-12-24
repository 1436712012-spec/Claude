/** The mixing desk: one channel strip per instrument, a shared valley for the echo, and a hand on the faders. */
import type { Bank } from './bank';
import { valley } from './paper';

type Eq = [type: BiquadFilterType, freq: number, q: number, gain?: number];
interface Strip { gain: number; pan: number; send: number; eq?: Eq[] }
/** how the orchestra sits: zither left of the middle, flute right of it, drums behind everybody */
const SEATS: Record<string, Strip> = {
  zheng: { gain: 0.52, pan: -0.22, send: 0.30, eq: [['peaking', 2600, 0.8, 1.5]] }, sweep: { gain: 0.34, pan: -0.15, send: 0.45 }, xiao: { gain: 0.44, pan: 0.20, send: 0.55, eq: [['lowpass', 5200, 0.6], ['peaking', 900, 0.9, 1.5]] }, flute: { gain: 0.66, pan: 0.16, send: 0.50 },
  // the small snakeskin box of the erhu: no bottom, two nasal peaks, soft top
  erhu: { gain: 0.44, pan: 0.10, send: 0.50, eq: [['highpass', 270, 0.7], ['peaking', 680, 1.6, 5], ['peaking', 1480, 2.2, 6], ['peaking', 3100, 1.4, -5], ['lowpass', 6200, 0.7]] },
  strings: { gain: 0.44, pan: 0, send: 0.55, eq: [['lowpass', 7500, 0.6]] }, tremolo: { gain: 0.34, pan: 0.1, send: 0.6 }, spic: { gain: 0.46, pan: 0.12, send: 0.28 }, pizz: { gain: 0.52, pan: 0.04, send: 0.18 }, horn: { gain: 0.52, pan: -0.12, send: 0.65, eq: [['lowpass', 3600, 0.6]] },
  glass: { gain: 0.42, pan: 0.05, send: 0.8 }, bowed: { gain: 0.36, pan: -0.1, send: 0.8 }, chime: { gain: 0.46, pan: 0.25, send: 0.6 }, bell: { gain: 0.42, pan: -0.05, send: 0.7 },
  odaiko: { gain: 0.7, pan: 0, send: 0.25, eq: [['lowshelf', 90, 0.7, 2]] }, tang: { gain: 0.56, pan: -0.08, send: 0.28 }, tangh: { gain: 0.72, pan: 0.14, send: 0.28 }, skin: { gain: 0.56, pan: 0.2, send: 0.25 }, rub: { gain: 0.7, pan: 0, send: 0.4 },
  gong: { gain: 0.50, pan: 0.0, send: 0.45 }, luo: { gain: 0.40, pan: 0.18, send: 0.4 }, scrape: { gain: 0.35, pan: -0.2, send: 0.6 }, bo: { gain: 0.38, pan: 0.22, send: 0.25 }, swell: { gain: 0.24, pan: 0, send: 0.4 }, cymbal: { gain: 0.24, pan: -0.15, send: 0.35 }, ling: { gain: 0.26, pan: 0.3, send: 0.6 }, handbell: { gain: 0.32, pan: -0.3, send: 0.6 }, tree: { gain: 0.18, pan: 0.2, send: 0.6 },
  bang: { gain: 0.5, pan: -0.1, send: 0.45 }, ban: { gain: 0.24, pan: 0.2, send: 0.3 }, muyu: { gain: 0.58, pan: -0.25, send: 0.25 }, sha: { gain: 0.36, pan: 0.32, send: 0.12, eq: [['highpass', 2500, 0.7]] }, shatter: { gain: 0.4, pan: 0, send: 0.4 },
  puncture: { gain: 0.5, pan: 0, send: 0.14 }, snap: { gain: 0.4, pan: 0, send: 0.10 }, crumple: { gain: 0.42, pan: 0, send: 0.12 }, tear: { gain: 0.32, pan: 0, send: 0.14 }, puff: { gain: 0.3, pan: 0, send: 0.12 }, wind: { gain: 0.3, pan: 0, send: 0.2 }, cricket: { gain: 0.12, pan: 0, send: 0.7 }, bird: { gain: 0.14, pan: 0, send: 0.8 }, bubble: { gain: 0.16, pan: 0, send: 0.8, eq: [['lowpass', 1500, 0.6]] },
};

export interface Say {
  vel?: number; /** on top of what the velocity does */ gain?: number; /** seconds; endless without it for looped notes, whole recording for others */ dur?: number; attack?: number; release?: number;
  /** slide in from this many half tones away */ from?: number; slide?: number; /** depth of the vibrato in half tones */ vib?: number; vibAt?: number; pan?: number; name?: string; rate?: number; /** begin this far inside the recording */ skip?: number; /** swell: where the loudest point is, 0..1 of dur */ peak?: number; /** second pitch target */ to?: number; toAt?: number; low?: number;
}
export interface Voice { inst: string; end: number; stop(at: number, release?: number): void }

export class Desk {
  music: GainNode; fx: GainNode; private master: GainNode; private veil: BiquadFilterNode; private ducker: GainNode; private echo: GainNode; private strips = new Map<string, AudioNode>(); private sends = new Map<string, GainNode>(); voices: Voice[] = [];
  /** scheduled clock: real time while playing, a pencil when a score is rendered to a file */
  clock: () => number;

  /** somebody who wants to hear every instrument alone */
  tap: ((inst: string, node: AudioNode) => void) | null = null;
  constructor(public ctx: BaseAudioContext, public bank: Bank, out: AudioNode = ctx.destination) {
    const c = ctx; this.clock = () => c.currentTime; this.master = c.createGain(); this.master.gain.value = 2.1;
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -15; glue.ratio.value = 2.6; glue.knee.value = 12; glue.attack.value = 0.012; glue.release.value = 0.22; const trim = c.createGain(); trim.gain.value = 0.62;
    const soft = c.createWaveShaper(), N = 2049, curve = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 1.5, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.25 * Math.tanh((a - 0.72) / 0.25)); } soft.curve = curve; soft.oversample = '2x'; const pre = c.createGain(); pre.gain.value = 1 / 1.5;
    this.master.connect(glue).connect(trim).connect(pre).connect(soft).connect(out);
    this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = 20000; this.veil.Q.value = 0.5; this.ducker = c.createGain(); this.music = c.createGain(); this.fx = c.createGain(); this.music.connect(this.veil).connect(this.ducker).connect(this.master); this.fx.connect(this.master);
    const verb = c.createConvolver(); verb.normalize = false; verb.buffer = valley(c); this.echo = c.createGain(); this.echo.gain.value = 0.42; verb.connect(this.echo).connect(this.master);
    for (const [bus, node] of [['music', this.music], ['fx', this.fx]] as const) { const s = c.createGain(); s.gain.value = 1; s.connect(verb); this.sends.set(bus, s); node.gain.value = 1; }
  }

  private strip(bus: 'music' | 'fx', inst: string): AudioNode {
    const key = bus + inst, had = this.strips.get(key); if (had) return had; const c = this.ctx, s = SEATS[inst] ?? { gain: 0.3, pan: 0, send: 0.3 }, input = c.createGain(); input.gain.value = s.gain; let n: AudioNode = input;
    for (const [type, f, q, g] of s.eq ?? []) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (g) b.gain.value = g; n.connect(b); n = b; }
    const p = c.createStereoPanner(); p.pan.value = bus === 'fx' ? 0 : s.pan; n.connect(p); p.connect(bus === 'music' ? this.music : this.fx); const send = c.createGain(); send.gain.value = s.send * (bus === 'fx' ? 0.8 : 1); p.connect(send).connect(this.sends.get(bus)!); this.strips.set(key, input); this.tap?.(inst, p); return input;
  }

  play(bus: 'music' | 'fx', inst: string, midi: number | null, at: number, o: Say = {}): Voice | null {
    const vel = o.vel ?? 0.6, t = this.bank.pick(inst, midi, vel, o.name); if (!t?.buffer) return null; const c = this.ctx; at = Math.max(at, this.clock());
    const rate = (midi !== null && t.m !== undefined ? 2 ** ((midi - t.m) / 12) : 1) * (o.rate ?? 1), src = c.createBufferSource(); src.buffer = t.buffer; const R = src.playbackRate;
    if (o.from) { const s = o.slide ?? 0.09; R.setValueAtTime(rate * 2 ** (o.from / 12), at); R.setValueAtTime(rate * 2 ** (o.from / 12), at + s * 0.25); R.exponentialRampToValueAtTime(rate, at + s * 1.25); } else R.setValueAtTime(rate, at);
    if (o.to !== undefined) { const a = at + (o.toAt ?? 0.3); R.setValueAtTime(rate, a); R.exponentialRampToValueAtTime(rate * 2 ** (o.to / 12), a + (o.slide ?? 0.6)); }
    const looped = !!t.l; if (looped) { src.loop = true; src.loopStart = t.l![0]; src.loopEnd = t.l![1]; }
    const skip = t.on + (o.skip ?? 0), natural = (t.buffer.duration - skip) / rate, rel = o.release ?? (looped ? 0.6 : 0.25), dur = looped ? o.dur ?? 4 : Math.min(o.dur ?? natural, natural), end = at + dur + (dur < natural || looped ? rel : 0);
    const amp = (o.gain ?? 1) * vel ** 1.35, g = c.createGain(), A = g.gain, atk = o.attack ?? 0.002, swell = o.peak !== undefined, pk = at + Math.max(atk, dur * (o.peak ?? 0)), held = at + Math.max(atk, dur); A.value = 0;
    const loud = (t: number) => (t <= at ? 0 : t < at + atk ? (swell ? 0.62 : 1) * amp * (t - at) / atk : t < held ? (!swell ? amp : t < pk ? amp * (0.62 + 0.38 * (t - at - atk) / Math.max(1e-3, pk - at - atk)) : amp * (1 - 0.34 * (t - pk) / Math.max(1e-3, held - pk))) : (swell ? 0.66 : 1) * amp * Math.exp(-(t - held) * 3.5 / rel));
    if (swell) { A.setValueAtTime(0, at); A.linearRampToValueAtTime(amp * 0.62, at + atk); A.linearRampToValueAtTime(amp, pk); A.linearRampToValueAtTime(amp * 0.66, Math.max(pk + 0.01, held)); } else { A.setValueAtTime(0, at); A.linearRampToValueAtTime(amp, at + atk); if (dur < natural || looped) A.setValueAtTime(amp, at + Math.max(atk, dur)); }
    if (dur < natural || looped) A.setTargetAtTime(0, at + Math.max(atk + 0.012, dur), rel / 3.5);
    let last: AudioNode = src; if (o.low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.low; f.Q.value = 0.4; last.connect(f); last = f; } last.connect(g);
    if (o.vib) { const l = c.createOscillator(), d = c.createGain(), v = at + (o.vibAt ?? 0.35); l.frequency.value = 5.1 + Math.random() * 0.5; d.gain.setValueAtTime(0, at); d.gain.setValueAtTime(0, v); d.gain.linearRampToValueAtTime(rate * o.vib * 0.0578, v + 0.4); l.connect(d).connect(R); l.start(at); l.stop(end + 0.1); }
    if (o.pan !== undefined) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p).connect(this.strip(bus, inst)); } else g.connect(this.strip(bus, inst));
    src.start(at, skip); src.stop(end + 0.08);
    const voice: Voice = { inst, end, stop: (when, release = 0.4) => { if (when >= voice.end) return; voice.end = when + release; const v = loud(when); A.cancelScheduledValues(when); A.setValueAtTime(v, when); A.setTargetAtTime(0, when, release / 4); try { src.stop(when + release + 0.08); } catch { /* already over */ } } };
    if (bus === 'music') { this.voices.push(voice); if (this.voices.length > 90) { const now = this.clock(); this.voices = this.voices.filter((v) => v.end > now); } }
    return voice;
  }

  /** everything the band is still playing dies away */
  hush(at: number, release: number) { for (const v of this.voices) v.stop(at, release); this.voices = []; }
  /** 1 = the music plays behind a wall of paper */
  muffle(k: number, tau = 0.12) { const t = this.clock(); this.veil.frequency.cancelScheduledValues(t); this.veil.frequency.setTargetAtTime(20000 * (420 / 20000) ** k, t, tau); }
  duck(depth: number, back: number) { const t = this.clock(), g = this.ducker.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, 0.02); g.setTargetAtTime(1, t + 0.12, back / 3); }
  volume(music: number, fx: number) { const t = this.clock(); const m = 1.75 * music ** 1.7, f = 0.92 * fx ** 1.7; for (const [g, v] of [[this.music.gain, m], [this.fx.gain, f], [this.sends.get('music')!.gain, m], [this.sends.get('fx')!.gain, f]] as const) g.setTargetAtTime(v, t, 0.05); }
}
