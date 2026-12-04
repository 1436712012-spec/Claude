// 视觉计算的 Worker 入口：只负责收发消息，计算全部在 engine/vision.ts。
import { VisionCore, type VisionRequest, type VisionResult } from '../engine/vision.ts';

// tsconfig 只带 DOM 类型库（页面代码用），这里按 Worker 实际用到的两个成员声明
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<VisionRequest>) => void) | null;
  postMessage(msg: VisionResult): void;
};

const core = new VisionCore();
scope.onmessage = (e) => {
  const out = core.handle(e.data);
  if (out) scope.postMessage(out);
};
