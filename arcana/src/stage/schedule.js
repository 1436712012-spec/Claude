// Turns the trace into a timeline. Every frame of animation is a pure
// function of time t, so scrubbing backwards is as cheap as playing forward.

export const DUR = {
  enterLeaf: 0.14, enter: 0.09, exit: 0.26,
  call: 0.9, echo: 0.95, return: 0.72, error: 1.8, finale: 3.2,
};

const LEAF = new Set(['Num', 'Bool', 'Var']);

export function schedule(ritual, program) {
  const { events, frames } = ritual;
  const n = events.length;
  const times = new Float64Array(n + 1);
  const fs = frames.map((f) => {
    const N = program.sigils[f.sigil].nodes.length;
    return {
      enter: new Float64Array(N).fill(Infinity),
      exit: new Float64Array(N).fill(Infinity),
      values: new Array(N),
      callT: f.parent < 0 ? 0 : Infinity,
      returnT: Infinity,
      errorT: Infinity,
      errorNode: -1,
      echoT: Infinity,
    };
  });
  const depthSteps = []; // [t, depth, frameId] whenever the top of stack changes
  let t = 0;
  let depth = 0;
  depthSteps.push([0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const e = events[i];
    times[i] = t;
    let d;
    switch (e.type) {
      case 'enter': {
        fs[e.frame].enter[e.node] = t;
        const node = program.sigils[frames[e.frame].sigil].nodes[e.node];
        d = LEAF.has(node.type) ? DUR.enterLeaf : DUR.enter;
        break;
      }
      case 'exit':
        fs[e.frame].exit[e.node] = t;
        fs[e.frame].values[e.node] = e.value;
        d = DUR.exit;
        break;
      case 'call':
        fs[e.child].callT = t;
        depth = frames[e.child].depth;
        depthSteps.push([t, depth, e.child]);
        d = DUR.call;
        break;
      case 'return': {
        fs[e.frame].returnT = t;
        const p = frames[e.frame].parent;
        depth = frames[p].depth;
        depthSteps.push([t + DUR.return, depth, p]);
        d = DUR.return;
        break;
      }
      case 'echo':
        fs[e.frame].echoT = t;
        d = DUR.echo;
        break;
      case 'error':
        fs[e.frame].errorT = t;
        fs[e.frame].errorNode = e.node;
        d = DUR.error;
        break;
      default: d = 0.1;
    }
    t += d;
  }
  times[n] = t;
  const end = t;
  const ok = !ritual.error && !ritual.truncated;
  if (ok) fs[0].returnT = end;
  return {
    times, end,
    total: end + (ok ? DUR.finale : ritual.error ? 1.2 : 0.8),
    frames: fs,
    depthSteps,
    ok,
  };
}

/** Index of the event active at time t (binary search). */
export function eventAt(script, t) {
  const { times } = script;
  const n = times.length - 1;
  if (n <= 0) return -1;
  if (t >= times[n]) return n - 1;
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= t) lo = mid; else hi = mid - 1;
  }
  return lo;
}

export function eventDuration(script, i) {
  return script.times[i + 1] - script.times[i];
}
