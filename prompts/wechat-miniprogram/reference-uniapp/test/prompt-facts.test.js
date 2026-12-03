// prompt-uniapp.md 正文中的事实性说法核验：从正文的行内代码中抽取 uni API 名与生命周期名，
// 交给 TypeScript 对照 @dcloudio/types、@dcloudio/uni-app、vue 的类型定义检查。
// 模板写法与事件编译的说法由 mp-compile.test.js 用 uni-app 编译器核验；代码块由 vue-tsc 与 sync 脚本保证。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const PROMPT = fs.readFileSync(path.resolve(ROOT, '../prompt-uniapp.md'), 'utf8');

/** 正文（不含代码块）中的行内代码，附带所在句子：同一行可能先后讲 uni-app 与 Vue，按句判断来源 */
function inlineCodes(markdown) {
  const prose = markdown.replace(/^```[\s\S]*?^```/gm, '');
  return prose.split('\n').flatMap((line) => line.split('。')).flatMap((sentence) =>
    [...sentence.matchAll(/`([^`\n]+)`/g)].map((m) => ({ code: m[1], sentence })));
}
const isPlaceholder = (name) => name === 'xxx' || /Xxx/.test(name);
const unique = (arr) => [...new Set(arr)];

const INLINE = inlineCodes(PROMPT);
const uniMembers = unique(INLINE
  .filter(({ code }) => !/^uni\.(scss|css|json)$/.test(code)) // uni.scss 是文件名
  .flatMap(({ code }) => [...code.matchAll(/\buni\.([A-Za-z]\w*)/g)].map((m) => m[1])))
  .filter((n) => !isPlaceholder(n));
/** source：句子点名 @dcloudio/uni-app 时为 'uni-app'，点名 Vue 时为 'vue'，都没有点名时为 null */
const lifecycleMentions = INLINE.flatMap(({ code, sentence }) =>
  [...code.matchAll(/(?<![.\w])(on[A-Z]\w*)/g)]
    .map((m) => ({
      name: m[1],
      source: sentence.includes('@dcloudio/uni-app') ? 'uni-app' : /\bVue\b/.test(sentence) ? 'vue' : null,
    }))
    .filter(({ name }) => !isPlaceholder(name)));

function checkFacts() {
  const content = [
    "import * as UniAppModule from '@dcloudio/uni-app';",
    "import * as VueModule from 'vue';",
    'export const uniObject = uni;',
  ].join('\n') + '\n';
  const file = path.join(ROOT, '__prompt_facts__.ts');
  const options = {
    strict: true, esModuleInterop: true, skipLibCheck: true, noEmit: true,
    module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Node10, target: ts.ScriptTarget.ES2020,
    types: ['@dcloudio/types'],
  };
  const host = ts.createCompilerHost(options);
  const base = { getSourceFile: host.getSourceFile, fileExists: host.fileExists, readFile: host.readFile };
  host.getSourceFile = (f, lang, ...rest) =>
    f === file ? ts.createSourceFile(f, content, lang, true, ts.ScriptKind.TS) : base.getSourceFile(f, lang, ...rest);
  host.fileExists = (f) => f === file || base.fileExists(f);
  host.readFile = (f) => (f === file ? content : base.readFile(f));
  const program = ts.createProgram([file], options, host);
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(file);
  const [uniAppImport, vueImport] = sf.statements.filter(ts.isImportDeclaration);
  const exportsOf = (decl) => checker.getExportsOfModule(checker.getSymbolAtLocation(decl.moduleSpecifier)).map((s) => s.name);
  const uniDecl = sf.statements.find(ts.isVariableStatement).declarationList.declarations[0];
  const uniType = checker.getTypeAtLocation(uniDecl.initializer);
  return {
    errors: ts.getPreEmitDiagnostics(program, sf).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')),
    isUniMember: (name) => Boolean(checker.getPropertyOfType(uniType, name)),
    uniAppExports: exportsOf(uniAppImport),
    vueExports: exportsOf(vueImport),
  };
}

const facts = checkFacts();

test('事实抽取本身有效：类型环境正常，正文中确实抽到了足够的 API 与生命周期', () => {
  assert.deepEqual(facts.errors, []);
  assert.ok(uniMembers.length >= 15, `uni API 只抽到 ${uniMembers.length} 个`);
  assert.ok(lifecycleMentions.length >= 10, `生命周期只抽到 ${lifecycleMentions.length} 个`);
});

test('正文提到的 uni.xxx 都存在于 @dcloudio/types 的类型定义中', () => {
  const missing = uniMembers.filter((n) => !facts.isUniMember(n));
  assert.deepEqual(missing, [], `不存在的 API: ${missing.join(', ')}`);
});

test('生命周期的来源与正文所说一致：点名 @dcloudio/uni-app 的由它导出，点名 Vue 的由 vue 导出', () => {
  const exportsBy = { 'uni-app': facts.uniAppExports, vue: facts.vueExports };
  const wrong = lifecycleMentions.filter(({ name, source }) => (source
    ? !exportsBy[source].includes(name)
    : !(facts.uniAppExports.includes(name) || facts.vueExports.includes(name))));
  assert.deepEqual(unique(wrong.map((w) => `${w.name}（${w.source || '任一'}）`)), []);
  assert.ok(lifecycleMentions.some((m) => m.source === 'uni-app') && lifecycleMentions.some((m) => m.source === 'vue'));
});

test('页面生命周期不是从 vue 导入的：vue 没有同名导出，写错来源会在编译时报错', () => {
  const pageHooks = unique(lifecycleMentions.filter((m) => m.source === 'uni-app').map((m) => m.name));
  assert.ok(pageHooks.includes('onLoad') && pageHooks.includes('onReachBottom'));
  const alsoInVue = pageHooks.filter((n) => facts.vueExports.includes(n));
  assert.deepEqual(alsoInVue, []);
});
