/** Everything the page loads at run time, gzipped, by name. Shared by the dev server, the tests and the build. */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto'; import { bundle, ROOT } from './serve.mjs';
const at = (...p) => path.join(ROOT, ...p), WASM = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal', CACHE = at('test/.cache/packs');
export const FILES = { 'vision-loader': at(WASM + '.js'), 'vision-wasm': at(WASM + '.wasm'), hand: at('assets/models/hand_landmarker.task'), face: at('assets/models/blaze_face.tflite'), 'font-mashan': at('assets/fonts/mashan.woff2'), 'font-wenkai': at('assets/fonts/wenkai.woff2'), music: at('assets/audio/music.pack') };
/** every licence that travels with the game, in one text */
export function licences() {
  const read = (...p) => fs.readFileSync(at(...p), 'utf8').trim(), rule = '\n\n' + '='.repeat(100) + '\n';
  return ['弹指破夜 · Holes in the Night\n\nThis game is built on the work of others. Their terms follow.\n\n'
    + 'three.js                                  MIT\nMediaPipe Tasks Vision and its models      Apache License 2.0 (its usage metrics are switched off here)\nMa Shan Zheng, LXGW WenKai                 SIL Open Font License 1.1\n'
    + 'Versilian Community Sample Library         CC0 1.0 · recorded by Sam Gossner / Versilian Studios\nVS Chamber Orchestra: Community Edition    CC0 1.0 · recorded by Sam Gossner and Simon Dalzell (Ivy Audio)\n                                           http://vis.versilstudios.net/vsco-community.html',
  'three.js\n\n' + read('node_modules/three/LICENSE'), 'Fonts\n\n' + read('assets/fonts/OFL.txt'), 'MediaPipe Tasks Vision\n\n' + read('node_modules/@mediapipe/tasks-vision/LICENSE'), 'MediaPipe Tasks Vision: notices of the parts it contains\n\n' + read('node_modules/@mediapipe/tasks-vision/NOTICE')].join(rule) + '\n';
}
function zip(raw, level) { const key = createHash('sha1').update(raw).update(String(level)).digest('hex'), f = path.join(CACHE, key); if (fs.existsSync(f)) return fs.readFileSync(f); const z = zlib.gzipSync(raw, { level }); fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(f, z); return z; }
export async function packs({ level = 6, minify = false } = {}) {
  const out = {}; for (const [n, f] of Object.entries(FILES)) if (fs.existsSync(f)) out[n] = zip(fs.readFileSync(f), level);
  out.licences = zip(Buffer.from(licences()), level); out.worker = zip(Buffer.from(await bundle(at('src/vision/worker.ts'), { sourcemap: false, minify })), level); return out;
}
export const HEAD = (o = {}) => `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>弹指破夜</title>
<meta name="claude:search" content="弹指破夜：用摄像头和双手玩的纸雕弹幕射击游戏。右手比枪弹指射击，左手掌灯躲避，五更闯关，把夜打穿。">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark">
<style>html,body{margin:0;height:100%;background:#05060f}</style>${o.head ?? ''}</head><body><canvas id="stage" aria-label="弹指破夜"></canvas><noscript>这个游戏需要 JavaScript。</noscript>${o.body ?? ''}</body></html>`;
export const app = (packed, extra = {}) => bundle(at('src/main.ts'), { loader: { '.css': 'text' }, define: { __SIZES__: JSON.stringify(Object.fromEntries(Object.entries(packed).map(([k, v]) => [k, v.length]))) }, ...extra });
