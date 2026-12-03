#!/usr/bin/env node
/**
 * 让提示词中的「标准件」代码块与验证过的源码保持一致。
 *   --write  用源码覆盖提示词中的对应代码块
 *   --check  只比对，不一致时退出码为 1
 *
 * 可选参数（不传时用于原生版 reference/）：
 *   --prompt <文件>   提示词文件，默认 ../prompt-full.md
 *   --root <目录>     源码根目录，代码块中的路径相对于它解析，默认 reference/
 *   --dirs <a,b>      这些目录下的每个文件都必须嵌入提示词，默认 miniprogram,server
 * 相对路径以当前工作目录为基准，Taro 版与 uni-app 版的验证包借此复用本脚本。
 *
 * 代码块对应的文件路径来自：代码块首行的「路径: xxx」注释，或代码块上一行的 `miniprogram/...`。
 */
const fs = require('fs');
const path = require('path');

const BLOCK = /^```(\w+)\n([\s\S]*?)^```/gm;

function parseArgs(argv) {
  const opts = { mode: null, prompt: null, root: null, dirs: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--write' || a === '--check') opts.mode = a;
    else if (a === '--prompt' || a === '--root' || a === '--dirs') {
      const value = argv[++i];
      if (!value) throw new Error(`${a} 缺少参数值`);
      opts[a.slice(2)] = value;
    } else throw new Error(`未知参数: ${a}`);
  }
  return opts;
}

function blockPath(textBefore, body) {
  const fromComment = body.split('\n')[0].match(/路径:\s*(\S+)/);
  if (fromComment) return fromComment[1];
  const prevLine = textBefore.trimEnd().split('\n').pop() || '';
  const fromLabel = prevLine.match(/^`(miniprogram\/[^`]+)`$/);
  return fromLabel ? fromLabel[1] : null;
}

function listSourceFiles(root, dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? listSourceFiles(root, p) : [path.relative(root, p)];
  });
}

let opts;
try {
  opts = parseArgs(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  opts = {};
}
if (opts.mode !== '--write' && opts.mode !== '--check') {
  console.error('用法: node sync-prompt.js --write | --check [--prompt 文件] [--root 目录] [--dirs a,b]');
  process.exit(2);
}

const defaultRoot = path.resolve(__dirname, '..');
const REF_ROOT = opts.root ? path.resolve(opts.root) : defaultRoot;
const PROMPT_FILE = opts.prompt ? path.resolve(opts.prompt) : path.resolve(defaultRoot, '..', 'prompt-full.md');
const SOURCE_DIRS = opts.dirs ? opts.dirs.split(',').filter(Boolean) : ['miniprogram', 'server'];
const promptName = path.basename(PROMPT_FILE);

const prompt = fs.readFileSync(PROMPT_FILE, 'utf8');
const embedded = new Set();
const mismatched = [];

const next = prompt.replace(BLOCK, (whole, lang, body, offset) => {
  const rel = blockPath(prompt.slice(0, offset), body);
  if (!rel) return whole; // 非标准件代码块（目录树、流程图、配置片段等）
  const file = path.join(REF_ROOT, rel);
  if (!fs.existsSync(file)) throw new Error(`${promptName} 引用了不存在的文件: ${rel}`);
  embedded.add(rel.split(path.sep).join('/'));
  const source = fs.readFileSync(file, 'utf8');
  if (body !== source) mismatched.push(rel);
  return '```' + lang + '\n' + source + '```';
});

const notEmbedded = SOURCE_DIRS
  .filter((dir) => fs.existsSync(path.join(REF_ROOT, dir)))
  .flatMap((dir) => listSourceFiles(REF_ROOT, path.join(REF_ROOT, dir)))
  .map((p) => p.split(path.sep).join('/'))
  .filter((p) => !embedded.has(p));

if (opts.mode === '--write') {
  fs.writeFileSync(PROMPT_FILE, next);
  console.log(`${promptName}: 已同步 ${embedded.size} 个代码块` + (mismatched.length ? `，更新: ${mismatched.join(', ')}` : '，无变化'));
} else if (mismatched.length) {
  console.error(`${promptName} 中的代码块与源码不一致: ${mismatched.join(', ')}\n运行 npm run sync 修复`);
  process.exitCode = 1;
} else {
  console.log(`${promptName} 与源码一致（${embedded.size} 个代码块）`);
}
if (notEmbedded.length) {
  console.error(`以下源码没有嵌入 ${promptName}: ${notEmbedded.join(', ')}`);
  process.exitCode = 1;
}
