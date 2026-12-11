// The sixth draft's accelerated edit, laid over the fifth draft's choreography.
//
// SCRIPT.md (the screen clock) says how long each shot is on screen. WINDOW says which stretch of that shot's
// fifth-draft choreography it plays: [in, out] in seconds from the shot's old start. The stretch is played at
// rate = (out - in) / new length, so a shot can be trimmed, sped up, or (after the flash) slowed down, and
// everything built on the old seconds — the renders, the records' animation, the tally, the five thousand voices —
// stays in step with itself.
//
// Before the flash every version plays faster than the last (1.6x, 2x, then cut down to the bone, then 2.5x),
// the title cards become six-frame stamps, and the flash is a full stop. After it, shots keep their own speed or
// slow down: the slowness is paid for by what came before.
export const WINDOW = {
  '01': [0.5, 8],      // the opening: carved, shrunk to a block, sealed, in three seconds
  '03': [1, 9],        // the state's poster at 1.6x: the march is faster than it was
  '05': [0.3, 5],
  '06': [0, 7], '07': [0, 3], '08': [0, 5], '09': [0, 4],   // the street, the academy, the rumour: 2x and more
  '11': [2.5, 10],     // the door is already open; the crane is quicker
  '13': [0, 5],        // the vote: the tally runs at 1.7x
  '14': [1, 3],        // from here the walk is cut to its bones: a second or two of each record
  '15': [1.5, 5],      // she points at the sun, then at him, and throws
  '16': [0, 2],
  '17': [0.2, 2.2],    // the hit, the escort turns his face away
  '18': [0.5, 2.5],    // the shore; the hand on the pack
  '19': [0.3, 2.7],    // the click
  '20': [0.3, 3],      // the pocket
  '22': [0, 7], '23': [0, 5], '24': [0, 5], '25': [0, 4], '26': [0, 1],   // the hour at 2.5x, into the flash
  '27': [0, 4],
  '29': [0, 3],        // after the flash: as slow as it was, or slower
  '33': [0.5, 4], '34': [0, 5], '35': [0.5, 3],
};

export function makeRetime(edit, edit5) {
  const S = edit.shots, O = edit5.shots;
  if (S.length !== O.length || S.some((s, i) => s.id !== O[i].id)) throw new Error('retime: the two edits must have the same shots in the same order');
  const R = S.map((s, i) => {
    const o = O[i], [a, b] = WINDOW[s.id] || [0, o.b - o.a];
    if (a < 0 || b > o.b - o.a + 1e-9 || b <= a) throw new Error(`retime: window of ${s.id} is outside its choreography`);
    return { id: s.id, s, o, in: a, out: b, rate: (b - a) / (s.b - s.a) };
  });
  const byNew = (t) => R.find((r) => t >= r.s.a && t < r.s.b) || R[R.length - 1];
  const byOld = (t) => R.find((r) => t >= r.o.a && t < r.o.b) || R[R.length - 1];
  return {
    R,
    // screen time -> the shot on screen, and where in its old choreography we are
    at(t) { const r = byNew(t), uNew = t - r.s.a, uOld = r.in + uNew * r.rate; return { ...r, uNew, uOld, tOld: r.o.a + uOld }; },
    // choreography time -> screen time (clamped into the shot's window: what was trimmed lands on the cut)
    warp(tOld) { const r = byOld(tOld), u = Math.min(r.out, Math.max(r.in, tOld - r.o.a)); return r.s.a + (u - r.in) / r.rate; },
    unwarp(tNew) { const r = byNew(tNew); return r.o.a + r.in + (tNew - r.s.a) * r.rate; },
    // is this moment of the choreography on screen at all, or was it trimmed away? (one frame of grace either side)
    shown(tOld) { const r = byOld(tOld), u = tOld - r.o.a; return u >= r.in - 1 / 24 && u <= r.out + 1 / 24; },
  };
}
