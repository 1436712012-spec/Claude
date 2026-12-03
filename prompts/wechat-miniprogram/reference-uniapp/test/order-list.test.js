// 标准件 B（uni-app 版）四态分页列表页的行为测试。
// 用 vue/compiler-sfc 真实编译 src/pages/order-list/index.vue，再用 Vue 的 createRenderer 实现一个内存渲染器挂载页面：
// 节点是普通对象，不依赖 DOM。小程序侧的模板编译由 mp-compile.test.js 用 uni-app 官方编译器验证。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vue = require('vue');
const { parse, compileScript, compileTemplate } = require('vue/compiler-sfc');

const SFC_FILE = path.resolve(__dirname, '../src/pages/order-list/index.vue');
const PROMPT = fs.readFileSync(path.resolve(__dirname, '../../prompt-uniapp.md'), 'utf8');

/** 编译单文件组件：脚本与模板分开编译，便于检查 setup 内部状态 */
function compileSfc() {
  const { descriptor, errors } = parse(fs.readFileSync(SFC_FILE, 'utf8'), { filename: SFC_FILE });
  assert.deepEqual(errors, []);
  const id = 'order-list';
  const script = compileScript(descriptor, { id, inlineTemplate: false });
  const template = compileTemplate({
    source: descriptor.template.content,
    filename: SFC_FILE,
    id,
    compilerOptions: {
      bindingMetadata: script.bindings,
      // view、text 是小程序内置组件，不是 Vue 组件
      isCustomElement: (tag) => tag === 'view' || tag === 'text',
    },
  });
  assert.deepEqual(template.errors, []);
  const toCjs = (code) => ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return { scriptJs: toCjs(script.content), renderJs: toCjs(template.code) };
}
const COMPILED = compileSfc();

let env = null;

function evaluate(code) {
  const module = { exports: {} };
  const requireFor = (name) => {
    if (name === 'vue') return vue;
    if (name === '@dcloudio/uni-app') return env.uniApp;
    if (name === '../../utils/request') return { request: env.request };
    throw new Error('未模拟的依赖: ' + name);
  };
  new Function('require', 'module', 'exports', code)(requireFor, module, module.exports);
  return module.exports;
}

/**
 * 模拟 uni-app 环境：页面生命周期在 setup 中登记一次（与 uni-app 一致），由测试按平台事件触发；
 * 请求返回由测试手动结算的 Promise，精确控制时序。
 */
function createEnv() {
  const e = { hooks: {}, registrations: {}, pending: [], calls: [], toasts: [], navigations: [], stopPullDownCalls: 0 };
  const register = (name) => (fn) => {
    e.hooks[name] = fn;
    e.registrations[name] = (e.registrations[name] || 0) + 1;
  };
  e.uniApp = { onLoad: register('load'), onPullDownRefresh: register('pullDownRefresh'), onReachBottom: register('reachBottom') };
  e.request = (opts) => {
    e.calls.push(opts);
    return new Promise((resolve, reject) => e.pending.push({ opts, resolve, reject }));
  };
  global.uni = {
    showToast: (o) => { e.toasts.push(o); },
    stopPullDownRefresh: () => { e.stopPullDownCalls++; },
    navigateTo: (o) => { e.navigations.push(o.url); },
  };
  return e;
}

/** 内存渲染器：元素是 { tag, props, children } 对象 */
function createMemoryRenderer() {
  const remove = (child) => {
    const parent = child.parent;
    if (parent) {
      parent.children.splice(parent.children.indexOf(child), 1);
      child.parent = null;
    }
  };
  return vue.createRenderer({
    createElement: (tag) => ({ tag, props: {}, children: [], parent: null }),
    createText: (text) => ({ tag: '#text', text, parent: null }),
    createComment: (text) => ({ tag: '#comment', text, parent: null }),
    setText: (node, text) => { node.text = text; },
    setElementText: (el, text) => {
      el.children = text ? [{ tag: '#text', text, parent: el }] : [];
    },
    insert: (child, parent, anchor) => {
      if (child.parent) remove(child);
      const index = anchor ? parent.children.indexOf(anchor) : -1;
      if (index >= 0) parent.children.splice(index, 0, child);
      else parent.children.push(child);
      child.parent = parent;
    },
    remove,
    parentNode: (node) => node.parent,
    nextSibling: (node) => {
      if (!node.parent) return null;
      const siblings = node.parent.children;
      return siblings[siblings.indexOf(node) + 1] || null;
    },
    patchProp: (el, key, prev, next) => {
      if (next == null) delete el.props[key];
      else el.props[key] = next;
    },
  });
}

async function mountPage() {
  env = createEnv();
  const component = { ...evaluate(COMPILED.scriptJs).default, render: evaluate(COMPILED.renderJs).render };
  const root = { tag: '#root', props: {}, children: [], parent: null };
  const app = createMemoryRenderer().createApp(component);
  const warnings = [];
  app.config.warnHandler = (msg) => warnings.push(msg);
  const vm = app.mount(root);
  return { root, vm, warnings, unmount: () => app.unmount() };
}

async function settle() {
  await new Promise((r) => setImmediate(r));
  await vue.nextTick();
}
function textOf(node) {
  if (node.tag === '#text') return node.text;
  if (node.tag === '#comment') return '';
  return node.children.map(textOf).join('');
}
function findAll(node, predicate, out = []) {
  if (predicate(node)) out.push(node);
  for (const child of node.children || []) findAll(child, predicate, out);
  return out;
}
const byClass = (page, tag, className) =>
  findAll(page.root, (n) => n.tag === tag && (!className || n.props.class === className));
const cards = (page) => byClass(page, 'view', 'card');
const order = (id, amount = 1234) => ({ id, title: '订单 ' + id, amount, createdAt: '2026/12/01 10:00:00' });

async function respond(index, value) {
  env.pending[index].resolve(value);
  await settle();
}
async function fail(index, message) {
  env.pending[index].reject(Object.assign(new Error(message), { status: -1 }));
  await settle();
}

test.after(() => { delete global.uni; });

test('首屏显示骨架屏，onLoad 请求第 1 页后渲染订单与金额；生命周期只登记一次', async () => {
  const page = await mountPage();
  assert.equal(byClass(page, 'view', 'skeleton__card').length, 4);
  assert.equal(env.calls.length, 0, '挂载本身不应发请求，等 onLoad');
  env.hooks.load();
  assert.deepEqual(env.calls[0], { url: '/orders', data: { page: 1, size: 20 } });
  await respond(0, { items: [order('a', 1234), order('b', 5)], hasMore: true });
  assert.equal(cards(page).length, 2);
  assert.equal(textOf(cards(page)[0]), '订单 a¥12.34');
  assert.equal(textOf(cards(page)[1]), '订单 b¥0.05');
  assert.equal(cards(page)[0].props['hover-class'], 'card--active');
  assert.equal(textOf(byClass(page, 'view', 'footer')[0]), '加载中…');
  assert.deepEqual(env.registrations, { load: 1, pullDownRefresh: 1, reachBottom: 1 });
  assert.deepEqual(page.warnings, []);
  page.unmount();
});

test('首次加载为空时显示空状态', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [], hasMore: false });
  assert.equal(cards(page).length, 0);
  assert.equal(textOf(byClass(page, 'view', 'state')[0]), '还没有订单');
  page.unmount();
});

test('首次加载失败显示错误态且不弹 toast，点击重新加载后恢复', async () => {
  const page = await mountPage();
  env.hooks.load();
  await fail(0, '网络超时，请重试');
  assert.equal(textOf(byClass(page, 'view', 'state')[0]), '加载失败，请检查网络重新加载');
  assert.equal(env.toasts.length, 0);
  byClass(page, 'button')[0].props.onClick();
  await settle();
  assert.equal(byClass(page, 'view', 'skeleton__card').length, 4, '重试时先回到骨架屏');
  assert.deepEqual(env.calls[1].data, { page: 1, size: 20 });
  await respond(1, { items: [order('a')], hasMore: false });
  assert.equal(cards(page).length, 1);
  page.unmount();
});

test('触底加载下一页只追加，已渲染的卡片节点原样保留', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a'), order('b')], hasMore: true });
  const [firstCard, secondCard] = cards(page);
  env.hooks.reachBottom();
  assert.deepEqual(env.calls[1].data, { page: 2, size: 20 });
  await respond(1, { items: [order('c'), order('d'), order('e')], hasMore: true });
  assert.deepEqual(cards(page).map((n) => textOf(n).split('¥')[0]), ['订单 a', '订单 b', '订单 c', '订单 d', '订单 e']);
  assert.equal(cards(page)[0], firstCard);
  assert.equal(cards(page)[1], secondCard);
  page.unmount();
});

test('列表用 shallowRef：订单对象不被转换成响应式代理', async () => {
  const page = await mountPage();
  env.hooks.load();
  const items = [order('a'), order('b')];
  await respond(0, { items, hasMore: true });
  const list = page.vm.$.setupState.list;
  assert.equal(vue.isReactive(list), false);
  assert.equal(vue.isProxy(list[0]), false);
  assert.equal(list[0], items[0]);
  page.unmount();
});

test('请求进行中重复触底不会重复请求', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: true });
  env.hooks.reachBottom();
  env.hooks.reachBottom();
  env.hooks.reachBottom();
  assert.equal(env.calls.length, 2);
  page.unmount();
});

test('最后一页之后显示「没有更多了」，触底不再请求', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: false });
  assert.equal(textOf(byClass(page, 'view', 'footer')[0]), '没有更多了');
  env.hooks.reachBottom();
  assert.equal(env.calls.length, 1);
  page.unmount();
});

test('下拉刷新从第 1 页重新加载并替换列表，结束后停止下拉动画', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a'), order('b')], hasMore: true });
  env.hooks.reachBottom();
  await respond(1, { items: [order('c')], hasMore: true });
  env.hooks.pullDownRefresh();
  assert.deepEqual(env.calls[2].data, { page: 1, size: 20 });
  assert.equal(env.stopPullDownCalls, 0);
  await respond(2, { items: [order('z')], hasMore: true });
  assert.deepEqual(cards(page).map((n) => textOf(n).split('¥')[0]), ['订单 z']);
  assert.equal(env.stopPullDownCalls, 1);
  env.hooks.reachBottom();
  assert.deepEqual(env.calls[3].data, { page: 2, size: 20 }, '刷新后页码从第 2 页继续');
  page.unmount();
});

test('已有数据时刷新失败：保留列表、toast 提示，并停止下拉动画', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: true });
  env.hooks.pullDownRefresh();
  await fail(1, '服务繁忙，请稍后再试');
  assert.equal(cards(page).length, 1);
  assert.deepEqual(env.toasts, [{ title: '服务繁忙，请稍后再试', icon: 'none' }]);
  assert.equal(env.stopPullDownCalls, 1);
  page.unmount();
});

test('点击订单跳转分包详情页，id 经过编码', async () => {
  const page = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a&b=1')], hasMore: false });
  cards(page)[0].props.onClick();
  assert.deepEqual(env.navigations, ['/packages/order/pages/detail/index?id=a%26b%3D1']);
  page.unmount();
});

test('提示词中的 pages.json 片段：开启了下拉刷新，跳转目标在分包中声明', () => {
  const block = PROMPT.split('`src/pages.json`（片段）')[1].match(/```json\n([\s\S]*?)```/)[1];
  const pagesJson = JSON.parse(block);
  const listPage = pagesJson.pages.find((p) => p.path === 'pages/order-list/index');
  assert.equal(listPage.style.enablePullDownRefresh, true, '页面使用 onPullDownRefresh，需要 enablePullDownRefresh: true');
  const source = fs.readFileSync(SFC_FILE, 'utf8');
  const target = source.match(/url: `\/([^?`]+)\?/)[1];
  const declared = pagesJson.subPackages.flatMap((s) => s.pages.map((p) => `${s.root}/${p.path}`));
  assert.ok(declared.includes(target), `跳转目标 ${target} 未在 subPackages 中声明`);
});
