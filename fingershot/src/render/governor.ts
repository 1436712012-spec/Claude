/**
 * Keeps the picture fluent. Resolution is the only thing that gives way, and only if giving way helps: a screen that
 * refreshes 50, 48 or 30 times a second, or a processor that is busy elsewhere, is not a reason to blur the paper.
 */
export type Quality = 'auto' | 'high' | 'low';
interface Trial { /** where it began */ scale: number; avg: number; steps: number }

export class Governor {
  scale = 1; mode: Quality = 'auto';
  /** milliseconds per frame this machine cannot get below, whatever the resolution */
  rhythm = 1000 / 60; private avg = 1000 / 60; private hold = 0; private calm = 0; private ceiling = 1; private trial: Trial | null = null; /** seconds of calm before more is tried again: twice as long after every setback */ private patience = 8;
  /** `pixels` of the window at full sharpness, `put` applies a scale */
  constructor(private pixels: () => number, private put: (scale: number) => void) { this.fit(); }

  private get start() { return Math.min(1, Math.sqrt(2.1e6 / this.pixels())); }
  set(mode: Quality) { this.mode = mode; this.fit(); }
  fit() { const cap = Math.min(1, Math.sqrt(4.6e6 / this.pixels())); this.ceiling = 1; this.trial = null; this.calm = 0; this.hold = 1; this.patience = 8; this.go(this.mode === 'high' ? cap : this.mode === 'low' ? Math.min(0.62, this.start * 0.62) : this.start); }
  private go(scale: number) { this.scale = scale; this.put(scale); }

  /** once per frame, with the time since the last one */
  watch(ms: number) {
    if (this.mode !== 'auto' || ms > 250) return; const dt = ms / 1000; /* one stutter is not a trend */ this.avg += (Math.min(ms, this.avg * 2.2) - this.avg) * (1 - Math.exp(-Math.min(dt, 0.034) / 0.28)); this.hold -= dt; if (this.hold > 0) return;
    if (this.avg < this.rhythm * 0.88) this.rhythm = Math.max(1000 / 60, this.avg);
    const slow = this.avg > this.rhythm * 1.17, T = this.trial;
    if (T) {
      if (!slow) { this.trial = null; this.ceiling = Math.max(this.scale, T.scale * 0.93); this.patience = Math.min(240, this.patience * 2); }
      else if (this.avg < T.avg * 0.92) { T.avg = this.avg; T.steps = 0; this.lower(); }
      else if (T.steps < 3 && this.scale > 0.41) this.lower();
      // three steps down and not a millisecond gained: this is simply how fast frames arrive here
      else { this.rhythm = T.avg; this.trial = null; this.go(T.scale); this.hold = 1.4; }
      return;
    }
    if (slow) { if (this.scale > 0.41) { this.trial = { scale: this.scale, avg: this.avg, steps: 0 }; this.lower(); } this.calm = 0; }
    else if (this.avg < this.rhythm * 1.06 && (this.calm += dt) > 5) { if (this.scale < this.ceiling * 0.99) { this.calm = 0; this.go(Math.min(this.ceiling, this.scale * 1.08)); this.hold = 1; } else if (this.scale < this.start * 0.99 && this.calm > this.patience) this.ceiling = Math.min(1, this.ceiling * 1.05); }
  }
  private lower() { this.trial!.steps++; this.calm = 0; this.hold = 1.1; this.go(Math.max(0.4, this.scale * (this.avg > this.rhythm * 1.7 ? 0.76 : 0.87))); }
}
