// 准备自托管的人体检测资源：MediaPipe wasm 运行时 + 姿态模型。
// 为什么自托管：默认的 jsDelivr / Google Storage 在国内访问不稳定，景区现场网络又差，
// 资源随页面一起部署，首次加载后还能被浏览器缓存。
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WASM_SRC = join(ROOT, 'node_modules/@mediapipe/tasks-vision/wasm');
const WASM_DST = join(ROOT, 'public/mediapipe/wasm');
const MODEL_DST = join(ROOT, 'public/models/pose_landmarker_lite.task');
// 使用带版本号的模型地址并校验摘要：latest 地址的内容可能随时更新，导致检测结果与测试基线不一致
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const MODEL_SHA256 = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function copyWasm() {
  if (!existsSync(WASM_SRC)) throw new Error('找不到 @mediapipe/tasks-vision，请先运行 npm install');
  mkdirSync(WASM_DST, { recursive: true });
  // 只需要 SIMD 与非 SIMD 两套 classic 版本：FilesetResolver 按浏览器能力二选一
  for (const name of [
    'vision_wasm_internal.js',
    'vision_wasm_internal.wasm',
    'vision_wasm_nosimd_internal.js',
    'vision_wasm_nosimd_internal.wasm',
  ]) {
    copyFileSync(join(WASM_SRC, name), join(WASM_DST, name));
  }
  console.log(`wasm 运行时已复制到 ${WASM_DST}`);
}

async function fetchModel() {
  if (existsSync(MODEL_DST) && sha256(readFileSync(MODEL_DST)) === MODEL_SHA256) {
    console.log('姿态模型已存在且校验通过');
    return;
  }
  const local = process.env.POSE_MODEL_FILE;
  let buf;
  if (local) {
    // 无法访问 Google Storage 的环境：先用其他方式拿到模型文件，再通过环境变量指定
    buf = readFileSync(local);
  } else {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`模型下载失败：HTTP ${res.status}。可设置 POSE_MODEL_FILE 指向本地文件`);
    buf = Buffer.from(await res.arrayBuffer());
  }
  const digest = sha256(buf);
  if (digest !== MODEL_SHA256) throw new Error(`模型摘要不匹配：${digest}`);
  mkdirSync(dirname(MODEL_DST), { recursive: true });
  writeFileSync(MODEL_DST, buf);
  console.log(`姿态模型已写入 ${MODEL_DST}（${(buf.length / 1048576).toFixed(1)} MB）`);
}

copyWasm();
await fetchModel();
