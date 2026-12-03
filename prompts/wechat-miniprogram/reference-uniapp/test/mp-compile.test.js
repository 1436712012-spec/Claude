// 用 uni-app 官方的小程序模板编译器 @dcloudio/uni-mp-compiler，把页面模板与提示词正文中的模板写法真实编译成 WXML，
// 核验页面产物与正文中关于事件、v-html 的说法。样式块用 vue/compiler-sfc + sass 编译。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('@dcloudio/uni-mp-compiler');
const { parse, compileStyle } = require('vue/compiler-sfc');

const SFC_FILE = path.resolve(__dirname, '../src/pages/order-list/index.vue');
const PROMPT = fs.readFileSync(path.resolve(__dirname, '../../prompt-uniapp.md'), 'utf8');
const { descriptor } = parse(fs.readFileSync(SFC_FILE, 'utf8'), { filename: SFC_FILE });

/**
 * 微信小程序平台的编译选项，取自 @dcloudio/uni-mp-weixin（与 uni-mp-compiler 同版本）dist/uni.compiler.js 的 getMiniProgramOptions；
 * 省略的 vShow 只影响 v-show，页面未使用。
 */
function weixinOptions(onWxml) {
  return {
    class: { array: true },
    slot: { fallbackContent: false, dynamicSlotNames: true },
    event: { key: true },
    directive: 'wx:',
    lazyElement: {
      canvas: [
        { name: 'bind', arg: ['canvas-id', 'id'] },
        { name: 'on', arg: ['touchstart', 'touchmove', 'touchcancel', 'touchend'] },
      ],
      editor: [{ name: 'on', arg: ['ready'] }],
      'scroll-view': [{ name: 'on', arg: ['dragstart', 'dragging', 'dragend'] }],
      'picker-view': [{ name: 'bind', arg: ['value'] }],
      input: [{ name: 'bind', arg: ['type'] }],
      textarea: [{ name: 'on', arg: ['input'] }],
      'movable-view': [{ name: 'bind', arg: ['direction'] }],
      'store-home': [{ name: 'bind', arg: ['appid'] }],
    },
    component: {
      ':host': true,
      dir: 'wxcomponents',
      normalizeName: (name) => (name.startsWith('wx-') ? name.replace('wx-', 'weixin-') : name),
    },
    filter: { lang: 'wxs', setStyle: true },
    emitFile: (file) => onWxml(file.source),
  };
}

/** 编译模板，返回 WXML 与逻辑层的渲染数据函数 */
function toMiniProgram(template) {
  let wxml = null;
  const { code } = compile(template, {
    filename: SFC_FILE,
    mode: 'module',
    prefixIdentifiers: true,
    isTS: true,
    expressionPlugins: ['typescript'],
    miniProgram: weixinOptions((source) => { wxml = source; }),
  });
  assert.ok(wxml, '编译器没有产出 WXML');
  return { wxml, code };
}

const PAGE = toMiniProgram(descriptor.template.content);

test('页面模板编译为 WXML：四态依次用 wx:if / wx:elif / wx:else 连接，两个循环都带 wx:key', () => {
  const conditions = [...PAGE.wxml.matchAll(/<view (wx:if|wx:elif|wx:else)[^>]*?class="([^"]+)"|<view (wx:else)>/g)]
    .map((m) => m[1] || m[3]);
  assert.deepEqual(conditions, ['wx:if', 'wx:elif', 'wx:elif', 'wx:else']);
  const order = ['class="skeleton"', '加载失败，请检查网络', '还没有订单', 'class="card"'].map((s) => PAGE.wxml.indexOf(s));
  assert.ok(order.every((i) => i >= 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order, '四态顺序应为：骨架屏、错误、空、列表');
  const loops = [...PAGE.wxml.matchAll(/<view wx:for="[^"]+"[^>]*>/g)].map((m) => m[0]);
  assert.equal(loops.length, 2);
  for (const loop of loops) assert.match(loop, /wx:key="/);
});

test('页面模板中的事件与属性：@click 编译为 bindtap，hover-class 原样保留，不残留 Vue 语法', () => {
  assert.match(PAGE.wxml, /<button class="state__btn" size="mini" bindtap="\{\{\w+\}\}">重新加载<\/button>/);
  assert.match(PAGE.wxml, /class="card" hover-class="card--active" bindtap="\{\{order\.\w+\}\}"/);
  assert.doesNotMatch(PAGE.wxml, /\s(v-[\w-]+|@[\w.]+|:[\w-]+)=/);
});

test('模板表达式在逻辑层计算，WXML 中只剩数据绑定', () => {
  // 金额格式化与页脚文案出现在渲染数据函数里，而不是 WXML 中：渲染数据会整体参与运行时的差量比较
  assert.match(PAGE.code, /formatYuan\(order\.amount\)/);
  assert.match(PAGE.code, /hasMore \? '加载中…' : '没有更多了'/);
  assert.doesNotMatch(PAGE.wxml, /formatYuan|hasMore|status ===/);
});

test('样式块：scss 编译通过，使用 rpx 与底部安全区', () => {
  const style = descriptor.styles[0];
  assert.equal(style.lang, 'scss');
  const result = compileStyle({
    source: style.content, filename: SFC_FILE, id: 'data-v-order-list', scoped: style.scoped, preprocessLang: 'scss',
  });
  assert.deepEqual(result.errors, []);
  assert.match(result.code, /\.card__amount\[data-v-order-list\]/, 'scss 嵌套 &__amount 应展开为独立选择器');
  assert.match(result.code, /min-height:\s*88rpx/);
  assert.match(result.code, /env\(safe-area-inset-bottom\)/);
  assert.doesNotMatch(style.content, /\d+px\b/);
});

// —— 以下核验提示词正文中关于模板编译的说法 ——

/** 正文（不含代码块）中的行内代码，附带所在行 */
function inlineCodes() {
  const prose = PROMPT.replace(/^```[\s\S]*?^```/gm, '');
  return prose.split('\n').flatMap((line) => [...line.matchAll(/`([^`\n]+)`/g)].map((m) => ({ code: m[1], line })));
}
const INLINE = inlineCodes();

/** 把正文中的模板写法补成可编译的元素：省略的值补上占位，非自闭合标签改为自闭合 */
function normalizeTemplate(snippet) {
  return snippet
    .replace(/="…"/g, '="h"')
    .replace(/\s([@:][\w.-]+)(?=[\s>/])/g, ' $1="h"')
    .replace(/\s*\/?>$/, ' />');
}

test('正文：开放能力事件写小写事件名，编译器原样转为 bind 事件', () => {
  const line = PROMPT.split('\n').find((l) => l.includes('开放能力事件直接写微信文档中的小写事件名'));
  assert.ok(line, '正文中应有开放能力事件写法的说明');
  const snippets = [...line.matchAll(/`(<[a-z][^`]*>)`/g)].map((m) => m[1]);
  assert.ok(snippets.length >= 3);
  let events = 0;
  for (const snippet of snippets) {
    const { wxml } = toMiniProgram(normalizeTemplate(snippet));
    for (const [, name] of snippet.matchAll(/@([a-z]+)/g)) {
      events++;
      assert.match(wxml, new RegExp(`\\sbind${name}="`), `${snippet} 应编译出 bind${name}`);
    }
  }
  assert.ok(events >= 3, `只检查到 ${events} 个事件`);
});

test('正文中出现的模板写法都能被编译', () => {
  const snippets = [...new Set(INLINE.map((i) => i.code)
    .filter((c) => /^<[a-z][\w-]*(\s[^>]*)?\/?>$/.test(c) && !c.startsWith('<script')))];
  assert.ok(snippets.length >= 8, `只抽到 ${snippets.length} 个模板写法`);
  for (const snippet of snippets) {
    const tag = snippet.match(/^<([\w-]+)/)[1];
    const { wxml } = toMiniProgram(normalizeTemplate(snippet));
    assert.match(wxml, new RegExp(`<${tag}[\\s/>]`), `${snippet} 编译后缺少 <${tag}>`);
  }
});

test('正文：@click 编译为 bindtap，@click.stop 阻止冒泡（编译为 catchtap）', () => {
  const line = PROMPT.split('\n').find((l) => l.includes('`@click`') && l.includes('bindtap'));
  assert.ok(line, '正文中应有 @click 的说明');
  assert.match(toMiniProgram('<view @click="h" />').wxml, /<view bindtap="/);
  assert.ok(line.includes('`@click.stop`'));
  assert.match(toMiniProgram('<view @click.stop="h" />').wxml, /<view catchtap="/);
});

test('正文：v-html 在小程序中编译为 rich-text 的 nodes', () => {
  const line = PROMPT.split('\n').find((l) => l.includes('`v-html`'));
  assert.ok(line && line.includes('`<rich-text :nodes>`'), '正文中应有 v-html 的说明');
  const { wxml } = toMiniProgram('<view v-html="html" />');
  assert.match(wxml, /<rich-text nodes="\{\{\w+\}\}"\/>/);
  assert.doesNotMatch(wxml, /v-html/);
});

test('避坑：驼峰事件名会原样保留大小写，编译不出文档中的小写事件名', () => {
  const row = PROMPT.split('\n').find((l) => l.includes('驼峰') && l.includes('开放能力'));
  assert.ok(row, '避坑库中应有驼峰事件名一条');
  const camel = row.match(/`@(\w*[A-Z]\w*)`/)[1];
  const lower = camel.toLowerCase();
  const camelWxml = toMiniProgram(`<button open-type="getPhoneNumber" @${camel}="h" />`).wxml;
  assert.doesNotMatch(camelWxml, new RegExp(`bind${lower}=`));
  assert.match(camelWxml, new RegExp(`bind${camel}=`));
  assert.match(toMiniProgram(`<button open-type="getPhoneNumber" @${lower}="h" />`).wxml, new RegExp(`bind${lower}=`));
});
