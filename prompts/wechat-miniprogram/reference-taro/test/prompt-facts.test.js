// prompt-taro.md 正文中的事实性说法核验：从正文的行内代码中抽取 API 名、Hook 名、组件写法，
// 交给 TypeScript 对照官方类型定义检查。升级 Taro 版本后重新运行，即可发现过时或写错的说法。
// 代码块不在这里检查：嵌入的标准件由 tsc 完整类型检查，并由 sync 脚本保证与源码一致。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const sass = require('sass');

const ROOT = path.resolve(__dirname, '..');
const PROMPT = fs.readFileSync(path.resolve(ROOT, '../prompt-taro.md'), 'utf8');

/** 正文（不含代码块）中的行内代码 */
function inlineCodes(markdown) {
  const prose = markdown.replace(/^```[\s\S]*?^```/gm, '');
  return [...prose.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
}
const isPlaceholder = (name) => name === 'xxx' || /Xxx/.test(name);
const unique = (arr) => [...new Set(arr)];

const INLINE = inlineCodes(PROMPT);
const taroMembers = unique(INLINE.flatMap((code) => [...code.matchAll(/\bTaro\.([A-Za-z]\w*)/g)].map((m) => m[1])))
  .filter((n) => !isPlaceholder(n));
const hookMentions = unique(INLINE.flatMap((code) => [...code.matchAll(/\b(use[A-Z]\w*)/g)].map((m) => m[1])));
const jsxSnippets = unique(INLINE.filter((c) => /^<[A-Z]\w*(\s[^>]*)?\/?>$/.test(c)));

/** 把正文里的 JSX 写法改成可编译的自闭合元素：{...} 与无值属性替换为任意值，只检查属性名与字面量取值 */
function normalizeJsx(snippet) {
  // 先补无值属性，再替换 {...}，避免把替换结果里的 as / any 误当成属性名
  return snippet
    .replace(/\s*\/?>$/, '')
    .replace(/\s([A-Za-z]\w*)(?=\s|$)/g, ' $1={undefined as any}')
    .replace(/=\{[^}]*\}/g, '={undefined as any}') + ' />';
}

/** 生成一份虚拟的 TSX 文件，每条事实单独一行，诊断信息按行号对应回事实 */
function checkFacts() {
  const components = unique(jsxSnippets.map((s) => s.match(/^<([A-Z]\w*)/)[1]));
  const header = [
    "import Taro from '@tarojs/taro';",
    "import * as ReactModule from 'react';",
    "import type { ComponentProps } from 'react';",
    "import { VirtualList } from '@tarojs/components-advanced';",
    `import { ${components.join(', ')} } from '@tarojs/components';`,
    'type VirtualListProps = ComponentProps<typeof VirtualList>;',
  ];
  const jsxLines = jsxSnippets.map((s, i) => `export const jsx${i} = ${normalizeJsx(s)};`);
  const content = [...header, ...jsxLines].join('\n') + '\n';
  const file = path.join(ROOT, '__prompt_facts__.tsx');
  const options = {
    strict: true, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, skipLibCheck: true, noEmit: true,
    module: ts.ModuleKind.CommonJS, moduleResolution: ts.ModuleResolutionKind.Node10, target: ts.ScriptTarget.ES2020, types: [],
  };
  const host = ts.createCompilerHost(options);
  const base = { getSourceFile: host.getSourceFile, fileExists: host.fileExists, readFile: host.readFile };
  host.getSourceFile = (f, lang, ...rest) =>
    f === file ? ts.createSourceFile(f, content, lang, true, ts.ScriptKind.TSX) : base.getSourceFile(f, lang, ...rest);
  host.fileExists = (f) => f === file || base.fileExists(f);
  host.readFile = (f) => (f === file ? content : base.readFile(f));
  const program = ts.createProgram([file, path.join(ROOT, 'types/global.d.ts')], options, host);
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(file);

  const errorsByLine = new Map();
  for (const d of ts.getPreEmitDiagnostics(program, sf)) {
    const { line } = sf.getLineAndCharacterOfPosition(d.start);
    errorsByLine.set(line, (errorsByLine.get(line) || []).concat(ts.flattenDiagnosticMessageText(d.messageText, ' ')));
  }
  const [taroImport, reactImport] = sf.statements.filter(ts.isImportDeclaration);
  const taroType = checker.getTypeAtLocation(taroImport.importClause.name);
  const reactExports = checker.getExportsOfModule(checker.getSymbolAtLocation(reactImport.moduleSpecifier)).map((s) => s.name);
  const vlAlias = sf.statements.find(ts.isTypeAliasDeclaration);
  const vlRequired = checker.getPropertiesOfType(checker.getTypeAtLocation(vlAlias.name))
    .filter((p) => !(p.flags & ts.SymbolFlags.Optional)).map((p) => p.name);
  return {
    headerErrors: [...errorsByLine].filter(([line]) => line < header.length).flatMap(([, msgs]) => msgs),
    jsxErrors: (i) => errorsByLine.get(header.length + i) || [],
    isTaroMember: (name) => Boolean(checker.getPropertyOfType(taroType, name)),
    reactExports,
    vlRequired,
  };
}

const facts = checkFacts();

test('事实抽取本身有效：正文中确实抽到了足够的 API、Hook 与组件写法', () => {
  assert.deepEqual(facts.headerErrors, []);
  assert.ok(taroMembers.length >= 15, `Taro API 只抽到 ${taroMembers.length} 个`);
  assert.ok(hookMentions.length >= 15, `Hook 只抽到 ${hookMentions.length} 种`);
  assert.ok(jsxSnippets.length >= 5, `组件写法只抽到 ${jsxSnippets.length} 个`);
});

test('正文提到的 Taro.xxx 都存在于 @tarojs/taro 的类型定义中', () => {
  const missing = taroMembers.filter((n) => !facts.isTaroMember(n));
  assert.deepEqual(missing, [], `不存在的 API: ${missing.join(', ')}`);
});

test('正文提到的 Hook 都来自 @tarojs/taro 或 react', () => {
  const wrong = hookMentions.filter((name) => !(facts.isTaroMember(name) || facts.reactExports.includes(name)));
  assert.deepEqual(wrong, []);
});

test('正文中的组件写法（属性名与取值）通过 @tarojs/components 类型检查', () => {
  const failures = jsxSnippets
    .map((s, i) => ({ snippet: s, errors: facts.jsxErrors(i) }))
    .filter((f) => f.errors.length);
  assert.deepEqual(failures, []);
});

test('VirtualList 的必填属性与类型定义完全一致', () => {
  const line = PROMPT.split('\n').find((l) => l.includes('VirtualList') && l.includes('必填'));
  assert.ok(line, '正文中应有 VirtualList 必填属性的说明');
  const documented = [...line.slice(line.indexOf('必填')).split('）')[0].matchAll(/`(\w+)`/g)].map((m) => m[1]);
  assert.deepEqual([...documented].sort(), [...facts.vlRequired].sort());
});

test('页面样式能被 Sass 编译，且按 Taro 约定写 px、不手写 rpx', () => {
  const file = path.join(ROOT, 'src/pages/order-list/index.scss');
  const css = sass.compile(file).css;
  assert.match(css, /\.card\s*\{/);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\d+rpx/);
});
