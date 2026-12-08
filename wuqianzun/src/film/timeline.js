// frame number -> render state. Woodcut shots hold each drawing for two frames (animated on twos).
import { FPS } from './cues.js';
import { shotAt } from './shots.js';

export function frameAt(f) {
  const t0 = f / FPS;
  const s = shotAt(t0);
  if (!s.fn) return { key: `black:${s.id}`, black: true, shot: s.id };
  let t = t0;
  const probe = s.fn(t0, s.u);
  if (probe.twos) {
    const a = Math.round(s.a * FPS);
    const fq = a + Math.floor((f - a) / 2) * 2;
    t = fq / FPS;
  }
  const st = t === t0 ? probe : s.fn(t, (t - s.a) / (s.b - s.a));
  return { key: `${s.id}:${t.toFixed(4)}`, state: st, shot: s.id, t };
}
