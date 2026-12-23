/**
 * The hammer: turns the thumb-to-index distance into a trigger.
 *
 * The absolute distance is useless on its own. Turning the wrist changes it by as much as a shot
 * does, and at the edge of the screen a cocked thumb can read lower than a pressed one does in the
 * middle. What separates the two is time: a shot halves the distance within two or three video
 * frames, a turning wrist takes ten. So the detector compares each sample with the last tenth of a
 * second, as a ratio, and predicts one frame ahead so the shot leaves while the thumb is falling.
 */
import { ease } from './filters';

export interface TriggerState {
  /** hammer position for display: 1 cocked, 0 down */
  hammer: number;
  pressed: boolean;
  /** this very sample fired */
  fired: boolean;
  /** when the thumb started to move; the aim is taken from just before */
  onset: number;
  /** seconds since the hammer was last raised */
  cockedFor: number;
}

const WINDOW = 0.13;

export class ThumbTrigger {
  /** 1 = default; larger fires on a lighter press. `trust` (0..1) raises the bar when the hand is badly seen */
  sensitivity = 1;
  private ring: { t: number; f: number }[] = [];
  private low = 0;
  private top = 1;
  private lastF = 0;
  private lastT = 0;
  private cockT = 0;
  private refractory = 0;
  private bornT = 0;
  state: TriggerState = { hammer: 1, pressed: false, fired: false, onset: 0, cockedFor: 0 };

  reset() {
    this.ring.length = 0;
    this.state = { hammer: 1, pressed: false, fired: false, onset: 0, cockedFor: 0 };
  }

  push(raw: number, t: number, motion: number, trust = 1): TriggerState {
    const s = this.state;
    s.fired = false;
    const f = Math.min(1.6, Math.max(0.02, raw));
    if (!this.ring.length || t - this.lastT > 0.35) {
      this.ring = [{ t, f }];
      this.top = f; this.lastF = f; this.lastT = t; this.cockT = t; this.bornT = t;
      s.pressed = false; s.onset = t;
      return s;
    }
    const dt = Math.min(0.1, Math.max(1e-3, t - this.lastT));
    const vel = (f - this.lastF) / dt;
    const ahead = f + Math.max(-0.35 * f, Math.min(0, vel * 0.022));

    // recent height of the thumb: second largest value, so that one bad frame cannot raise the bar
    let a = 0, b = 0, onset = t;
    for (const r of this.ring) if (r.f > a) { b = a; a = r.f; } else if (r.f > b) b = r.f;
    const ref = this.ring.length > 2 ? b : Math.min(a, this.ring[this.ring.length - 1].f);
    for (let i = this.ring.length - 1; i >= 0; i--) { onset = this.ring[i].t; if (this.ring[i].f > ref * 0.9) break; }

    if (!s.pressed) {
      const need = Math.min(0.62, (0.36 + Math.min(0.12, motion * 0.12) + 0.2 * (1 - trust)) / this.sensitivity);
      if (ahead < ref * (1 - need) && f < ref * (1 - need * 0.55) && ref - ahead > 0.1 && t > this.refractory && t - this.bornT > 0.2) {
        s.pressed = true; s.fired = true; s.onset = onset;
        this.top = ref; this.low = ahead;
        this.refractory = t + 0.1;
      }
      s.cockedFor = t - this.cockT;
    } else {
      // follow slow drift upwards so that turning the wrist does not lift the hammer
      this.low = f < this.low ? f : this.low + (f - this.low) * ease(dt, 0.5);
      const risen = f > this.low * 1.42 && f - this.low > 0.08;
      if (risen || f > this.top * 0.92) {
        s.pressed = false; this.cockT = t;
        this.ring.length = 0;
        this.refractory = Math.max(this.refractory, t + 0.04);
      }
      s.cockedFor = 0;
    }
    this.ring.push({ t, f });
    while (this.ring.length > 1 && this.ring[0].t < t - WINDOW) this.ring.shift();
    if (!s.pressed) this.top += (f - this.top) * ease(dt, 0.12);
    const lo = s.pressed ? this.low : this.top * 0.45;
    const target = Math.max(0, Math.min(1, (f - lo) / Math.max(0.08, this.top - lo)));
    s.hammer += (target - s.hammer) * ease(dt, 0.02);
    this.lastF = f; this.lastT = t;
    return s;
  }
}
