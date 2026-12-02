#!/usr/bin/env node
/**
 * 让 prompt-full.md 中「标准件」代码块与 reference/miniprogram、reference/server 下验证过的源码保持一致。
 *   --write  用源码覆盖提示词中的对应代码块
 *   --check  只比对，不一致时退出码为 1
 * 代码块对应的文件路径来自：代码块首行的「路径: xxx」注释，或代码块上一行的 `miniprogram/...`。
 */
const fs = require('fs');
const path = require('path');

const REF_ROOT = path.resolve(__dirname, '..');
const PROMPT_FILE = path.resolve(REF_ROOT, '..', 'prompt-full.md');
const BLOCK = /^```(\w+)\n([\s\S]*?)^```/gm;

function blockPath(textBefore, body) {
  const fromComment = body.split('\n')[0].match(/路径:\s*(\S+)/);
  if (fromComment) return fromComment[1];
  const prevLine = textBefore.trimEnd().split('\n').pop() || '';
  const fromLabel = prevLine.match(/^`(miniprogram\/[^`]+)`$/);
  return fromLabel ? fromLabel[1] : null;
}

function listSourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? listSourceFiles(p) : [path.relative(REF_ROOT, p)];
  });
}

const mode = process.argv[2];
if (mode !== '--write' && mode !== '--check') {
  console.error('用法: node scripts/sync-prompt.js --write | --check');
  process.exit(2);
}

const prompt = fs.readFileSync(PROMPT_FILE, 'utf8');
const embedded = new Set();
const mismatched = [];

const next = prompt.replace(BLOCK, (whole, lang, body, offset) => {
  const rel = blockPath(prompt.slice(0, offset), body);
  if (!rel) return whole; // 非标准件代码块（目录树、流程图等）
  const file = path.join(REF_ROOT, rel);
  if (!fs.existsSync(file)) throw new Error(`提示词引用了不存在的文件: ${rel}`);
  embedded.add(rel.split(path.sep).join('/'));
  const source = fs.readFileSync(file, 'utf8');
  if (body !== source) mismatched.push(rel);
  return '```' + lang + '\n' + source + '```';
});

const notEmbedded = ['miniprogram', 'server']
  .filter((dir) => fs.existsSync(path.join(REF_ROOT, dir)))
  .flatMap((dir) => listSourceFiles(path.join(REF_ROOT, dir)))
  .map((p) => p.split(path.sep).join('/'))
  .filter((p) => !embedded.has(p));

if (mode === '--write') {
  fs.writeFileSync(PROMPT_FILE, next);
  console.log(`已同步 ${embedded.size} 个代码块` + (mismatched.length ? `，更新: ${mismatched.join(', ')}` : '，无变化'));
} else if (mismatched.length) {
  console.error(`提示词中的代码块与源码不一致: ${mismatched.join(', ')}\n运行 npm run sync 修复`);
  process.exitCode = 1;
} else {
  console.log(`提示词与源码一致（${embedded.size} 个代码块）`);
}
if (notEmbedded.length) {
  console.error(`以下源码没有嵌入提示词: ${notEmbedded.join(', ')}`);
  process.exitCode = 1;
}
