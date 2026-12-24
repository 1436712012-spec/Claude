/** Leads the evening: which piece is played, how many players join in, and when everybody holds their breath. */
import type { Happening, World } from '../game/world';
import { Bank } from './bank'; import { Band } from './band'; import { Desk } from './desk'; import { Air, Foley, type Weather } from './foley';
import { GUARDS, LENS, LESSON, MORNING, OUT, REST, TITLE, WATCHES } from './score';
import type { Scene, Sound } from './sound';

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export class Conductor implements Sound {
  bank = new Bank(); desk: Desk | null = null; band: Band | null = null; private foley: Foley | null = null; private air: Air | null = null; private live: AudioContext | null = null;
  private now: [Scene, number] = ['hush', 0]; private level: [number, number] = [0.8, 0.9]; private paused = false; private veil = 0; private shock = 0; private pulse = 0; private age = 0; private ended = false;
  constructor(private pack: () => Promise<ArrayBuffer>) {}

  /** unpacks in the background: decoding does not need permission, playing does */
  async load() { const off = new OfflineAudioContext(2, 128, 44100); await this.bank.open(await this.pack(), off); this.begin(); }
  /** true once the browser lets the page make a sound */
  get awake() { return this.live?.state === 'running'; }
  unlock() { try { this.live ??= new AudioContext({ latencyHint: 'interactive' }); } catch { return; } if (this.live.state === 'running') this.begin(); else if (this.live.state === 'suspended') void this.live.resume().then(() => this.begin()).catch(() => {}); }
  /** the tab is hidden: the band puts the instruments down */
  sleep(on: boolean) { if (!this.live || !this.desk) return; if (on) void this.live.suspend(); else void this.live.resume(); }
  private begin() { if (this.live?.state === 'running' && this.bank.ready && !this.desk) this.attach(this.live); }
  attach(ctx: BaseAudioContext, clock?: () => number, out?: AudioNode) { this.desk = new Desk(ctx, this.bank, out); if (clock) this.desk.clock = clock; this.band = new Band(this.desk); this.foley = new Foley(this.desk, this.band); this.air = new Air(this.desk); this.desk.volume(...this.level); const [s, n] = this.now; this.now = ['hush', -1]; this.scene(s, n); this.band.onBar = (b, at, sec) => this.bar(b.beats, at, sec); }

  scene(s: Scene, stage = 0) {
    const again = this.now[0] === s && this.now[1] === stage; this.now = [s, stage]; const B = this.band; if (!B || again) return; this.age = 0; this.ended = false; B.dark = false;
    const W: Record<Scene, Weather> = { hush: 'hush', title: 'hush', lens: 'hush', lesson: 'hush', stage: (['pines', 'water', 'fair', 'sky', 'dawn'] as Weather[])[stage], boss: (['pines', 'water', 'fair', 'sky', 'dawn'] as Weather[])[stage], rest: 'hush', dawn: 'dawn', out: 'sky' }; this.air!.set(W[s]);
    if (s === 'stage' || s === 'boss') B.heat = s === 'boss' ? 1.4 : 0.2; else B.heat = 1;
    if (s === 'hush') B.play(null, { on: 'now', fade: 1.6 }); if (s === 'title') B.play(TITLE, { on: 'now', fade: 1.2 }); if (s === 'lens') B.play(LENS, { on: 'beat', fade: 1.4 }); if (s === 'lesson') B.play(LESSON, { on: 'beat', fade: 1.2 });
    if (s === 'stage') B.play(WATCHES[stage] ?? WATCHES[0], { on: 'beat', fade: 1.6 }); if (s === 'boss') B.play(GUARDS[stage] ?? GUARDS[0], { on: 'beat', fade: 1.0 }); if (s === 'rest') B.play(REST, { on: 'beat', fade: 2.4 }); if (s === 'out') B.play(OUT, { on: 'now', fade: 0.8 }); if (s === 'dawn') B.play(MORNING, { on: 'now', fade: 1.6 });
  }
  hear(h: Happening) {
    if (!this.foley || (this.live && !this.awake)) return; this.foley.hear(h); if (h.type === 'hurt') this.shock = 1;
    // the guardian falls on the beat, and the band falls silent with it
    if (h.type === 'bossdown') { this.ended = true; this.band!.play(null, { on: 'beat', fade: 1.8 }); }
  }
  touch(kind: 'aim' | 'choose' | 'letter' | 'card' | 'mark', i = 0) { if (this.foley && (!this.live || this.awake)) this.foley.touch(kind, i); }

  update(real: number, w: World) {
    const B = this.band, D = this.desk; if (!B || !D || (this.live && !this.awake)) return; this.foley!.world = w; const [s] = this.now, fight = s === 'stage' || s === 'boss'; if (!this.paused) this.age += real;
    if (fight && !this.paused) {
      let want = 0.3; if (s === 'boss') { const b = w.boss; want = 1.45 + 1.35 * (b ? 1 - b.hp / b.max : 0) + 0.2 * clamp(w.bullets.list.length / 90); }
      else if (w.sky) want = 0.35 + 2.6 * clamp(w.sky.got / w.sky.need);
      else want = 0.25 + 1.0 * clamp(w.alive / 5) + 0.8 * clamp(w.bullets.list.length / 55) + 0.35 * clamp(w.chain / 24) + 0.5 * clamp(this.age / 80);
      want = clamp(want, 0, 3); B.heat += (want - B.heat) * (1 - Math.exp(-real / (want > B.heat ? 1.8 : 5.5))); B.dark = w.darkness > 0.5;
    } else if (this.paused) B.heat += (0.1 - B.heat) * (1 - Math.exp(-real / 1.5));
    this.shock = Math.max(0, this.shock - real / 1.3); const fist = fight && w.focusing, want = Math.max(this.paused ? 1 : 0, fist ? 0.62 : 0, this.shock * 0.7); if (Math.abs(want - this.veil) > 0.03 || (want === 0 && this.veil > 0)) { this.veil = want; D.muffle(want, want > 0.5 ? 0.07 : 0.2); }
    // while the lamp is folded you hear your own heart
    if (fist && !this.paused) { this.pulse -= real; if (this.pulse <= 0) { this.pulse = 0.78; const t = D.clock(); D.play('fx', 'odaiko', null, t, { vel: 0.62, rate: 0.92, dur: 0.22, release: 0.2, low: 420 }); D.play('fx', 'odaiko', null, t + 0.21, { vel: 0.42, rate: 0.88, dur: 0.22, release: 0.2, low: 420 }); } } else this.pulse = 0;
    this.gap = Math.max(real, this.gap * 0.985); B.pump(clamp(0.17 + 1.8 * this.gap, 0.2, 0.9)); this.air!.update(); this.last = fight && !this.paused && !this.ended && w.lives === 1 && w.maxLives > 1;
  }
  /** the longest pause between two frames lately: slow machines get their notes earlier */
  private gap = 0.02;
  /** one lamp left: a heartbeat under every bar */
  private last = false;
  private bar(beats: number, at: number, sec: number) { if (!this.last) return; for (let i = 0; i < beats * sec / 1.05; i++) { const t = at + i * 1.05; this.desk!.play('music', 'odaiko', null, t, { vel: 0.5, rate: 0.9, dur: 0.24, release: 0.2, low: 500 }); this.desk!.play('music', 'odaiko', null, t + 0.24, { vel: 0.33, rate: 0.86, dur: 0.24, release: 0.2, low: 500 }); } }

  volume(music: number, effects: number) { this.level = [music, effects]; this.desk?.volume(music, effects); }
  pause(on: boolean) { this.paused = on; if (on) this.foley?.hear({ type: 'out' }); }
}
