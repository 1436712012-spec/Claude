/**
 * Everything the page loads at run time, in two shapes. Shared by the dev server, the tests and the build.
 *   plain()  a folder for the web: every file in its own format, so that anybody can open and check it
 *   packs()  gzipped, by name, to be written into the single offline page
 */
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
/** the files inside an uncompressed zip */
export function unzip(b) { const out = {}; for (let at = b.readUInt32LE(b.lastIndexOf('PK\x05\x06', undefined, 'latin1') + 16); b.readUInt32LE(at) === 0x02014b50;) { const n = b.readUInt16LE(at + 28), h = b.readUInt32LE(at + 42), size = b.readUInt32LE(at + 24); if (b.readUInt16LE(at + 10)) throw new Error('compressed'); const from = h + 30 + b.readUInt16LE(h + 26) + b.readUInt16LE(h + 28); out[b.toString('utf8', at + 46, at + 46 + n)] = b.subarray(from, from + size); at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32); } return out; }
/** neural weights as text, with their papers: claude.ai serves no model files, and a page that hides what it carries deserves no trust */
const model = (file, what, from, data) => Buffer.from(JSON.stringify({ file, what, from, licence: 'Apache License 2.0, The MediaPipe Authors', bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), crc32: zlib.crc32(data), encoding: 'base64', data: data.toString('base64') }, null, 1));
const GOOGLE = 'https://storage.googleapis.com/mediapipe-models/', HAND = GOOGLE + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
export async function plain({ minify = false } = {}) {
  const read = (k) => fs.readFileSync(FILES[k]), hand = unzip(read('hand')), pack = read('music'), n = pack.readUInt32LE(0);
  return {
    'worker.js': Buffer.from(await bundle(at('src/vision/worker.ts'), { sourcemap: false, minify, legalComments: 'none' })), 'vision.js': read('vision-loader'), 'vision.wasm': read('vision-wasm'),
    'hand-detector.json': model('hand_detector.tflite', 'Finds hands in a picture. Weights of the first of the two networks in the MediaPipe hand landmarker.', HAND, hand['hand_detector.tflite']),
    'hand-landmarks.json': model('hand_landmarks_detector.tflite', 'Finds the 21 joints of a hand. Weights of the second of the two networks in the MediaPipe hand landmarker.', HAND, hand['hand_landmarks_detector.tflite']),
    'face-detector.json': model('blaze_face_short_range.tflite', 'Finds the eyes, for the depth of the paper stage. Weights of the MediaPipe face detector.', GOOGLE + 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', read('face')),
    'mashan.woff2': read('font-mashan'), 'wenkai.woff2': read('font-wenkai'), 'music.json': pack.subarray(4, 4 + n), 'music.mp3': pack.subarray(4 + n), 'licences.txt': Buffer.from(licences()),
  };
}
export const HEAD = (o = {}) => `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>弹指破夜</title>
<meta name="claude:search" content="《弹指破夜》是一款用摄像头和双手玩的弹幕射击闯关游戏：人站在屏幕外，右手比枪、拇指一扣就开火，左手张开带着纸鹤灯躲弹幕，握拳能让时间慢下来。画面是一座会动的纸雕灯箱，五更五关、四位守关者，每一枪都在夜幕上打出一个透光的洞，天亮时连成自己的星图。没有摄像头也可以用鼠标和键盘玩；摄像头画面只在这台电脑里辨认手势，不保存，不上传。Holes in the Night: a webcam finger-gun bullet-hell shooter inside a paper-cut lightbox.">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark">
<style>html,body{margin:0;height:100%;background:#05060f}</style>${o.head ?? ''}</head><body><canvas id="stage" aria-label="弹指破夜"></canvas><noscript>这个游戏需要 JavaScript。</noscript>${o.body ?? ''}</body></html>`;
export const app = (sizes = {}, extra = {}) => bundle(at('src/main.ts'), { loader: { '.css': 'text' }, define: { __SIZES__: JSON.stringify(sizes) }, ...extra });
export const sizes = (files) => Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.length]));
