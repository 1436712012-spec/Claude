/** Webcam → worker plumbing. Owns the camera stream and hands out landmark results. */
import type { VisionResult } from './worker';

export interface VisionAssets { /** source of the worker */ worker: () => Promise<ArrayBuffer>; loader: () => Promise<ArrayBuffer>; wasm: () => Promise<ArrayBuffer>; hand: () => Promise<ArrayBuffer>; face: () => Promise<ArrayBuffer>; /** share of the bytes that have arrived */ received?: () => number; }
export type CameraProblem = 'denied' | 'missing' | 'busy' | 'insecure' | 'failed';
export class CameraError extends Error { constructor(public problem: CameraProblem, message: string) { super(message); } }

export class Tracker {
  video = document.createElement('video');
  onResult: (r: VisionResult) => void = () => {};
  onProgress: (v: number) => void = () => {};
  delegate = '';
  /** smoothed numbers for the settings page and for motion prediction */
  stats = { fps: 0, ms: 0, latency: 0.06, light: 0.5 };
  /** attempts by the vision library to phone home, all refused; shown to the player as a receipt */
  blocked = { count: 0, hosts: new Set<string>() };
  running = false;
  /** the camera was unplugged, or taken back by the browser or the system */
  onLost: () => void = () => {};
  headTracking = true;
  private worker: Worker | null = null;
  private stream: MediaStream | null = null; private ticket = 0;
  private busy = false; private sent = 0;
  /** the camera opens while the model is still loading: frames only count once somebody can read them */
  private ready = false;
  private count = 0;
  private lastResult = 0;
  private readyPromise: Promise<void> | null = null;
  private probe = Object.assign(document.createElement('canvas'), { width: 16, height: 12 });

  constructor(private assets: VisionAssets) { this.video.playsInline = true; this.video.muted = true; }

  /** load the model; safe to call early so that it warms up behind the title screen */
  load(delegate: 'auto' | 'GPU' | 'CPU' = 'auto'): Promise<void> {
    this.readyPromise ??= (async () => {
      const A = this.assets, clock = A.received ? setInterval(() => this.onProgress(0.52 * A.received!()), 120) : 0; let parts: ArrayBuffer[], code: ArrayBuffer[];
      try { [code, parts] = await Promise.all([Promise.all([A.worker(), A.loader()]), Promise.all([A.wasm(), A.hand(), A.face()])]); } finally { clearInterval(clock); }
      // one script, nothing to import: works from a double-clicked file and under a strict content policy alike
      const w = (this.worker = new Worker(URL.createObjectURL(new Blob([code[0], '\n;\n', code[1]], { type: 'text/javascript' }))));
      await new Promise<void>((ok, fail) => {
        w.onerror = (e) => fail(new Error(e.message || 'worker failed to start'));
        w.onmessage = (e) => {
          const m = e.data;
          if (m.type === 'progress') this.onProgress(0.52 + 0.46 * m.value);
          else if (m.type === 'blocked') this.refuse(m.host);
          else if (m.type === 'ready') { this.delegate = m.delegate; this.onProgress(1); ok(); }
          else if (m.type === 'error') fail(new Error(m.message));
        };
        w.postMessage({ type: 'init', wasm: parts[0], hand: parts[1], face: parts[2], delegate }, parts);
      });
      w.onmessage = (e) => this.receive(e.data); this.busy = false; this.ready = true;
    })();
    this.readyPromise.catch(() => { this.readyPromise = null; this.worker?.terminate(); this.worker = null; this.ready = false; });
    return this.readyPromise;
  }

  async openCamera(deviceId?: string) {
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('insecure', 'camera API unavailable');
    this.closeCamera(); const mine = ++this.ticket, keep = (s: MediaStream) => { if (mine === this.ticket) return s; s.getTracks().forEach((t) => t.stop()); throw new CameraError('failed', 'nobody is waiting for the camera any more'); };
    const video: MediaTrackConstraints = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 } };
    if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = 'user';
    try { this.stream = keep(await navigator.mediaDevices.getUserMedia({ video, audio: false })); }
    catch (e) {
      if (e instanceof CameraError) throw e;
      const n = (e as DOMException).name;
      if (n === 'OverconstrainedError') this.stream = keep(await navigator.mediaDevices.getUserMedia({ video: true }));
      else throw new CameraError(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' ? 'missing' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'failed', (e as Error).message);
    }
    const S = this.stream; for (const t of S.getVideoTracks()) t.addEventListener('ended', () => { if (this.stream === S) { this.closeCamera(); this.onLost(); } });
    this.video.srcObject = S;
    await this.video.play(); if (this.stream !== S) throw new CameraError('failed', 'closed while it was opening');
    this.running = true;
    this.pump();
  }
  /** the player changed their mind: a permission that is granted later opens nothing */
  giveUp() { this.ticket++; this.closeCamera(); }
  closeCamera() { this.running = false; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; this.busy = false; }
  async cameras() { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); }
  get deviceId() { return this.stream?.getVideoTracks()[0]?.getSettings().deviceId; }

  private pump() {
    const v = this.video;
    const next = () => { if (!this.running) return; if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(frame); else requestAnimationFrame(() => frame(performance.now(), null)); };
    let lastTime = -1;
    const frame = async (now: number, meta: VideoFrameCallbackMetadata | null) => {
      next();
      if (this.busy && now - this.sent > 4000) this.busy = false; // an answer got lost, carry on
      if (this.busy || !this.ready || !this.worker || v.readyState < 2) return;
      if (!meta && v.currentTime === lastTime) return;
      lastTime = v.currentTime;
      this.busy = true; this.sent = now;
      const captured = meta?.captureTime && meta.captureTime > now - 400 && meta.captureTime <= now + 5 ? meta.captureTime : now - 28;
      try {
        const image = await createImageBitmap(v);
        this.count++;
        if (this.count % 45 === 1) this.measureLight();
        this.worker.postMessage({ type: 'frame', image, t: captured / 1000, face: this.headTracking && this.count % 3 === 0 }, [image]);
      } catch { this.busy = false; }
    };
    next();
  }

  private refuse(host: string) { this.blocked.count++; this.blocked.hosts.add(host); }
  private receive(m: any) {
    if (m.type === 'idle') { this.busy = false; return; }
    if (m.type === 'blocked') { this.refuse(m.host); return; }
    if (m.type === 'warn') { console.warn('[vision]', m.message); return; }
    if (m.type !== 'result') return;
    const r = m as VisionResult, now = performance.now();
    this.delegate = r.delegate;
    if (this.lastResult) this.stats.fps += (1000 / Math.max(5, now - this.lastResult) - this.stats.fps) * 0.08;
    this.lastResult = now;
    this.stats.ms += (r.ms - this.stats.ms) * 0.1;
    this.stats.latency += (Math.min(0.2, now / 1000 - r.t) - this.stats.latency) * 0.05;
    this.onResult(r);
  }

  private measureLight() {
    const g = this.probe.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(this.video, 0, 0, 16, 12);
    const d = g.getImageData(0, 0, 16, 12).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    this.stats.light = s / (d.length / 4) / 255;
  }
}
