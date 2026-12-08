import { createEngine } from '../engine.js';
import { frameAt } from './timeline.js';

const qs = new URLSearchParams(location.search);
const W = +(qs.get('w') || 1920), H = +(qs.get('h') || 2 * Math.round(W / 2.39 / 2));
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const engine = createEngine({ canvas, W, H, gs: +(qs.get('gs') || 0.5) });

let lastKey = null;
// render frame f; returns { key, reused } so the driver can skip work on held (twos) frames.
// `over` (checks only) is merged into the frame's state, e.g. { cam: {...}, style: 0 } for a look from elsewhere.
window.__renderFrame = async (f, over) => {
  const fr = frameAt(f);
  if (over) fr.key += JSON.stringify(over);
  if (fr.key === lastKey) return { key: fr.key, reused: true, shot: fr.shot };
  if (fr.black) {
    const gl = engine.renderer.getContext();
    engine.renderer.setRenderTarget(null); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  } else await engine.render(over ? { ...fr.state, ...over } : fr.state);
  lastKey = fr.key;
  return { key: fr.key, reused: false, shot: fr.shot };
};
// raw RGBA (GL row order) as base64
window.__readFrame = () => {
  const px = engine.readFrame();
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < px.length; i += CH) s += String.fromCharCode.apply(null, px.subarray(i, i + CH));
  return btoa(s);
};
window.__ready = true;
