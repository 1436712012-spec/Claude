// 人体检测 Worker：MediaPipe Pose Landmarker 在这里加载、预热、推理；主线程只截一帧 ImageBitmap 交过来。
// 为什么要搬出主线程：实测首次检测要编译模型与着色器，主线程会冻结近 3 秒；之后每次检测在没有 GPU 的设备上
// 约 100ms，与每秒 10 次的检测频率叠在一起，主线程几乎没有空闲，画面和指令一顿一顿。
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from '../engine/pose.ts';
import type { PoseRequest, PoseResponse } from './pose-client.ts';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<PoseRequest>) => void) | null;
  postMessage(msg: PoseResponse): void;
  import?: (url: string) => Promise<void>;
};

// MediaPipe 的 wasm 加载器是经典脚本，执行后定义全局 ModuleFactory。module Worker 里 importScripts 会抛 TypeError，
// MediaPipe 此时改用 self.import 加载；这里提供它：取回脚本、在全局作用域执行。脚本由本站托管（public/mediapipe/wasm）。
scope.import = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`加载 ${url} 失败：${res.status}`);
  (0, eval)(await res.text());
};

let lm: PoseLandmarker | null = null;
let lastTs = 0;

async function init(wasm: string, model: string): Promise<'GPU' | 'CPU'> {
  const vision = await import('@mediapipe/tasks-vision');
  const fileset = await vision.FilesetResolver.forVisionTasks(wasm);
  const make = (delegate: 'GPU' | 'CPU') =>
    vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  let delegate: 'GPU' | 'CPU' = 'GPU';
  try {
    lm = await make('GPU');
  } catch {
    delegate = 'CPU';
    lm = await make('CPU');
  }
  // 预热：首次推理要编译图与着色器，在这里做掉，不落在用户取景的时候
  const blank = new OffscreenCanvas(64, 64);
  blank.getContext('2d')!.fillRect(0, 0, 64, 64);
  lm.detectForVideo(blank, ++lastTs);
  return delegate;
}

scope.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'init') {
    init(msg.wasm, msg.model).then(
      (delegate) => scope.postMessage({ type: 'ready', delegate }),
      (err) => scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return;
  }
  const t0 = performance.now();
  let landmarks: Landmark[] | null = null;
  try {
    if (lm) {
      // 视频模式要求时间戳严格递增
      const ts = Math.max(msg.ts, lastTs + 1);
      lastTs = ts;
      const r = lm.detectForVideo(msg.bitmap, ts);
      const list = r.landmarks[0];
      landmarks = list && list.length >= 33 ? list.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 1 })) : null;
    }
  } finally {
    msg.bitmap.close();
  }
  scope.postMessage({ type: 'result', id: msg.id, landmarks, ms: performance.now() - t0 });
};
