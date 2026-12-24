/** The recordings: unpacked, decoded, tuned by what was measured and not by what the label says. */
import { PAPER } from './paper';

export interface Take { /** instrument */ i: string; /** how hard it was played, 0..1 */ v: number; /** seconds */ d: number; /** measured pitch in midi steps */ m?: number; /** loop */ l?: [number, number]; n?: string; o: number; s: number; buffer?: AudioBuffer; /** where the sound really begins: mp3 decoders disagree about the silence in front */ on: number }

export class Bank {
  private shelf = new Map<string, Take[]>(); ready = false; private turn = new Map<string, number>();

  /** any context can decode, even one that is not allowed to make a sound yet */
  async open(pack: ArrayBuffer, ctx: BaseAudioContext) {
    const n = new DataView(pack).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(pack, 4, n))) as Take[], base = 4 + n;
    const jobs = index.map(async (t) => { const b = await ctx.decodeAudioData(pack.slice(base + t.o, base + t.o + t.s)); t.on = onset(b); t.buffer = t.l ? weave(ctx, b, t) : b; return t; });
    for (const t of await Promise.all(jobs)) this.put(t);
    for (const [name, make] of Object.entries(PAPER)) make(ctx.sampleRate).forEach((data) => { const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.copyToChannel(data, 0); this.put({ i: name, v: 0.5, d: b.duration, o: 0, s: 0, on: 0, buffer: b }); });
    for (const s of this.shelf.values()) s.sort((a, b) => (a.m ?? 0) - (b.m ?? 0)); this.ready = true;
  }
  private put(t: Take) { const s = this.shelf.get(t.i); if (s) s.push(t); else this.shelf.set(t.i, [t]); }

  /** the best recording for a note: near in pitch first, then near in force; unpitched ones take turns */
  pick(inst: string, midi: number | null, vel = 0.6, name?: string): Take | undefined {
    const s = this.shelf.get(inst); if (!s) return undefined; if (name) return s.find((t) => t.n === name); if (s.length === 1) return s[0];
    if (midi !== null && s[0].m !== undefined) { let best = s[0], d = 1e9; for (const t of s) { const up = midi - t.m!, q = Math.abs(up) * (up > 0 ? 1 : 1.25) + Math.abs(t.v - vel) * 5; if (q < d) { d = q; best = t; } } return best; }
    const spread = Math.max(...s.map((t) => t.v)) - Math.min(...s.map((t) => t.v)); if (spread > 0.05) return s.reduce((a, b) => (Math.abs(b.v - vel) < Math.abs(a.v - vel) ? b : a));
    const k = ((this.turn.get(inst) ?? -1) + 1 + (Math.random() < 0.3 ? 1 : 0)) % s.length; this.turn.set(inst, k); return s[k];
  }
}

function onset(b: AudioBuffer) { const x = b.getChannelData(0); let top = 0; for (let i = 0; i < x.length; i += 3) top = Math.max(top, Math.abs(x[i])); const th = top * 0.012, n = Math.min(x.length, b.sampleRate * 0.25); for (let i = 0; i < n; i++) if (Math.abs(x[i]) > th) return Math.max(0, i / b.sampleRate - 0.003); return 0; }

/** an endless note: the end of the loop is dissolved into what came before its beginning */
function weave(ctx: BaseAudioContext, b: AudioBuffer, t: Take): AudioBuffer {
  const sr = b.sampleRate, a = Math.round((t.on + t.l![0]) * sr), z = Math.min(b.length, Math.round((t.on + t.l![1]) * sr)), x = b.getChannelData(0), f = Math.min(a, Math.floor((z - a) * 0.6)), out = ctx.createBuffer(1, z, sr), y = out.getChannelData(0); y.set(x.subarray(0, z));
  for (let i = 0; i < f; i++) { const k = i / f, q = z - f + i; y[q] = x[q] * Math.cos(k * Math.PI / 2) + x[a - f + i] * Math.sin(k * Math.PI / 2); }
  t.l = [a / sr, z / sr]; return out;
}
