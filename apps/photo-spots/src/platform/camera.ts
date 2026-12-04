// 相机：getUserMedia 打开后置摄像头。
// 网页无法像系统相机那样自由切换物理镜头：只有部分 Android 浏览器暴露 zoom 能力。
// 所以这里只报告「能做到的倍率」，由上层决定是数码裁切（2x、3x）还是把机位换算到 1x（0.5x 无法实现时）。

export interface CameraHandle {
  video: HTMLVideoElement;
  stream: MediaStream;
  /** 浏览器支持硬件变焦时的范围 */
  zoomRange: { min: number; max: number } | null;
  setZoom(z: number): Promise<boolean>;
  /** 画面宽高比 w/h（随手机横竖自动变化） */
  aspect(): number;
  stop(): void;
}

export class CameraError extends Error {
  readonly reason: 'insecure' | 'unsupported' | 'denied' | 'not-found' | 'busy' | 'unknown';
  constructor(reason: CameraError['reason'], message: string) {
    super(message);
    this.reason = reason;
  }
}

/** 摄像头能力（zoom）在标准类型里还没有，这里只声明用到的字段 */
interface ZoomCapabilities {
  zoom?: { min: number; max: number };
}

export async function openCamera(opts: { facing?: 'environment' | 'user' } = {}): Promise<CameraHandle> {
  if (!window.isSecureContext) {
    throw new CameraError('insecure', '摄像头只能在 HTTPS 或本机地址下使用');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('unsupported', '当前浏览器不支持网页摄像头');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: opts.facing ?? 'environment' },
        // 分析只用小图，但拍下的照片要清楚：请求 1080p，由浏览器取最接近的
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    });
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraError('denied', '没有获得摄像头权限：请在浏览器设置里允许本网页使用摄像头');
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new CameraError('not-found', '没有找到可用的摄像头');
    if (name === 'NotReadableError') throw new CameraError('busy', '摄像头正被其他应用占用');
    throw new CameraError('unknown', `打开摄像头失败：${name || String(e)}`);
  }
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.autoplay = true;
  video.srcObject = stream;
  await video.play().catch(() => undefined);
  if (!video.videoWidth) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.addEventListener('loadedmetadata', done, { once: true });
      setTimeout(done, 3000);
    });
  }
  const track = stream.getVideoTracks()[0];
  const caps = (track.getCapabilities?.() ?? {}) as ZoomCapabilities;
  const zoomRange = caps.zoom ? { min: caps.zoom.min, max: caps.zoom.max } : null;
  return {
    video,
    stream,
    zoomRange,
    async setZoom(z: number) {
      if (!zoomRange || z < zoomRange.min || z > zoomRange.max) return false;
      try {
        await track.applyConstraints({ advanced: [{ zoom: z } as MediaTrackConstraintSet] });
        return true;
      } catch {
        return false;
      }
    },
    aspect: () => (video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3),
    stop() {
      for (const t of stream.getTracks()) t.stop();
      video.srcObject = null;
    },
  };
}
