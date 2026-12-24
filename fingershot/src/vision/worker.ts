/// <reference lib="webworker" />
/**
 * Vision worker. Everything the camera sees stays inside this thread and is reduced to 21 points
 * per hand. MediaPipe ships usage metrics to Google by default; the guard below refuses every
 * request that is not a local blob, so nothing about the player ever leaves the computer.
 */
import { FaceDetector, HandLandmarker } from '@mediapipe/tasks-vision';

declare const self: DedicatedWorkerGlobalScope & { ModuleFactory?: unknown };

const realFetch = self.fetch.bind(self);
/** the compiled recogniser lies in memory under this name; asking for it is not a request to anybody */
const WASM = 'blob:recogniser'; let wasm: ArrayBuffer | null = null;
self.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url === WASM && wasm) return Promise.resolve(new Response(wasm, { headers: { 'content-type': 'application/wasm' } }));
  if (/^(blob:|data:)/.test(url)) return realFetch(input as RequestInfo, init);
  let host = 'unknown'; try { host = new URL(url).host; } catch { /* keep the placeholder */ }
  self.postMessage({ type: 'blocked', host });
  return Promise.reject(new TypeError('blocked: this game never talks to the network'));
}) as typeof fetch;
// the other ways out of a worker are not used by anyone here, so they are simply closed
for (const k of ['XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport'] as const) { try { Object.defineProperty(self, k, { value: undefined, configurable: true }); } catch { /* not present */ } }

/** the library's own loader is appended to this script by whoever starts the worker */
export interface InitMessage { type: 'init'; wasm: ArrayBuffer; hand: ArrayBuffer; face: ArrayBuffer | null; delegate: 'auto' | 'GPU' | 'CPU'; }
export interface FrameMessage { type: 'frame'; image: ImageBitmap; t: number; face: boolean; }
export interface VisionResult {
  type: 'result'; t: number; ms: number; aspect: number; delegate: string;
  hands: { side: 'Left' | 'Right'; score: number; lm: Float32Array; wl: Float32Array }[];
  /** eye midpoint (0..1, unmirrored) and distance between the eyes, or null */
  face: { x: number; y: number; eyes: number } | null;
}

let factory: unknown;
let model: Uint8Array;
let hand: HandLandmarker | null = null;
let face: FaceDetector | null = null;
let delegate: 'GPU' | 'CPU' = 'GPU';
let auto = false;
const times: number[] = [];
let gpuMean = 0;

const fileset = () => { self.ModuleFactory = factory; return { wasmLoaderPath: '', wasmBinaryPath: WASM }; };
const makeHand = (d: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(fileset(), {
  baseOptions: { modelAssetBuffer: model.slice(), delegate: d }, runningMode: 'VIDEO', numHands: 2,
  // a held pose is easy to follow and hard to find again, so be strict when searching and loyal when tracking
  minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4,
});

async function init(m: InitMessage) {
  factory = self.ModuleFactory; if (!factory) throw new Error('the recogniser is missing');
  wasm = m.wasm;
  model = new Uint8Array(m.hand);
  auto = m.delegate === 'auto';
  delegate = m.delegate === 'CPU' ? 'CPU' : 'GPU';
  self.postMessage({ type: 'progress', value: 0.4 });
  try {
    if (delegate === 'GPU' && !new OffscreenCanvas(1, 1).getContext('webgl2')) throw new Error('no webgl2 in workers');
    hand = await makeHand(delegate);
    hand.detectForVideo(new ImageData(64, 64), 1);
  } catch (e) {
    if (delegate === 'CPU') throw e;
    hand?.close(); delegate = 'CPU'; auto = false;
    hand = await makeHand('CPU');
    hand.detectForVideo(new ImageData(64, 64), 1);
  }
  self.postMessage({ type: 'progress', value: 0.85 });
  if (m.face) {
    try {
      face = await FaceDetector.createFromOptions(fileset(), { baseOptions: { modelAssetBuffer: new Uint8Array(m.face), delegate: 'CPU' }, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
    } catch { face = null; }
  }
  self.postMessage({ type: 'ready', delegate, face: !!face });
}

/** the game itself is heavy on the GPU: keep whichever processor answers sooner on this machine */
async function choose(ms: number) {
  if (!auto) return;
  times.push(ms);
  if (times.length < 24) return;
  const mean = times.slice(8).reduce((a, b) => a + b, 0) / (times.length - 8);
  times.length = 0;
  if (delegate === 'GPU') {
    if (mean < 16) { auto = false; return; }
    gpuMean = mean;
    const cpu = await makeHand('CPU'); hand?.close(); hand = cpu; delegate = 'CPU';
  } else {
    auto = false;
    if (gpuMean && mean > gpuMean) { const gpu = await makeHand('GPU'); hand?.close(); hand = gpu; delegate = 'GPU'; }
  }
}

let lastTs = 1;
let lastFace: VisionResult['face'] = null;
self.onmessage = async (ev: MessageEvent<InitMessage | FrameMessage>) => {
  const m = ev.data;
  if (m.type === 'init') {
    try { await init(m); } catch (e) { self.postMessage({ type: 'error', message: String((e as Error)?.message ?? e) }); }
    return;
  }
  const a = performance.now();
  const ts = Math.max(lastTs + 1, Math.round(m.t * 1000)); lastTs = ts;
  const out: VisionResult = { type: 'result', t: m.t, ms: 0, aspect: m.image.width / m.image.height, delegate, hands: [], face: null };
  try {
    const r = hand!.detectForVideo(m.image, ts);
    const flat = (l: { x: number; y: number; z: number }[]) => { const f = new Float32Array(63); l.forEach((p, i) => f.set([p.x, p.y, p.z], i * 3)); return f; };
    out.hands = r.landmarks.map((l, i) => ({ side: r.handedness[i][0].categoryName as 'Left' | 'Right', score: r.handedness[i][0].score, lm: flat(l), wl: flat(r.worldLandmarks[i]) }));
    if (m.face && face) {
      const d = face.detectForVideo(m.image, ts).detections[0]; const k = d?.keypoints;
      lastFace = k && k.length > 1 ? { x: (k[0].x + k[1].x) / 2, y: (k[0].y + k[1].y) / 2, eyes: Math.hypot((k[0].x - k[1].x) * out.aspect, k[0].y - k[1].y) } : null;
    }
    out.face = lastFace;
  } catch (e) { self.postMessage({ type: 'warn', message: String((e as Error)?.message ?? e) }); }
  m.image.close();
  out.ms = performance.now() - a;
  self.postMessage(out, out.hands.flatMap((h) => [h.lm.buffer, h.wl.buffer]) as Transferable[]);
  await choose(out.ms);
  self.postMessage({ type: 'idle' });
};
