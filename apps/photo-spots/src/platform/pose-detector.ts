// 人体关键点检测：MediaPipe Pose Landmarker（lite 模型），wasm 与模型都由本站托管，不依赖外部 CDN。
// 先尝试 GPU 代理，失败（例如没有 WebGL2）再退回 CPU。视频模式每秒约 10 次检测即可：
// 引导指令本身有 350ms 防抖，更高的频率只会多耗电。
import type { Landmark } from '../engine/pose.ts';
import type { PoseLandmarker } from '@mediapipe/tasks-vision';

const assetUrl = (path: string) => new URL(path, document.baseURI).href;

type Mode = 'VIDEO' | 'IMAGE';

export class PoseDetector {
  private readonly lm: PoseLandmarker;
  readonly delegate: 'GPU' | 'CPU';
  private lastTs = 0;

  private constructor(lm: PoseLandmarker, delegate: 'GPU' | 'CPU') {
    this.lm = lm;
    this.delegate = delegate;
  }

  static async create(mode: Mode): Promise<PoseDetector> {
    // 动态导入：首页不需要这 1MB 的脚本，进入引导或导入页时才加载
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(assetUrl('mediapipe/wasm'));
    const make = (delegate: 'GPU' | 'CPU') =>
      vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: assetUrl('models/pose_landmarker_lite.task'), delegate },
        runningMode: mode,
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try {
      return new PoseDetector(await make('GPU'), 'GPU');
    } catch {
      return new PoseDetector(await make('CPU'), 'CPU');
    }
  }

  /** 视频模式：时间戳必须严格递增 */
  detectVideo(frame: TexImageSource, now: number): Landmark[] | null {
    const ts = Math.max(now, this.lastTs + 1);
    this.lastTs = ts;
    const r = this.lm.detectForVideo(frame, ts);
    return toLandmarks(r.landmarks[0]);
  }

  detectImage(img: TexImageSource): Landmark[] | null {
    const r = this.lm.detect(img);
    return toLandmarks(r.landmarks[0]);
  }

  close(): void {
    this.lm.close();
  }
}

function toLandmarks(list: { x: number; y: number; z: number; visibility?: number }[] | undefined): Landmark[] | null {
  if (!list || list.length < 33) return null;
  return list.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 1 }));
}

/** 同一页面里共用一个检测器：模型加载要 1~2 秒，避免重复初始化 */
const cache = new Map<Mode, Promise<PoseDetector>>();
export function sharedDetector(mode: Mode): Promise<PoseDetector> {
  let p = cache.get(mode);
  if (!p) {
    p = PoseDetector.create(mode);
    p.catch(() => cache.delete(mode));
    cache.set(mode, p);
  }
  return p;
}
