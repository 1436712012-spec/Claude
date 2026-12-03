// 标准件 B（Taro 版）四态分页列表页的行为测试。
// 用 react-test-renderer 的并发模式渲染编译产物 .out/pages/order-list/index.js：
// 与 Taro 4 + React 18 一样，状态更新会被批量处理、在之后的任务中重新渲染。
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const React = require('react');
const TestRenderer = require('react-test-renderer');

const PAGE_JS = path.resolve(__dirname, '../.out/pages/order-list/index.js');
const CONFIG_JS = path.resolve(__dirname, '../.out/pages/order-list/index.config.js');

let env = null;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === '@tarojs/taro') return env.taroModule;
  if (request === '@tarojs/components') return env.components;
  if (request === '../../utils/request' && parent && parent.filename === PAGE_JS) return { request: env.request };
  if (request.endsWith('.scss')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

/**
 * 模拟 Taro 运行环境。
 * - 生命周期 Hook：与 Taro 4 的 createTaroHook 一致，每次渲染都把回调更新为本次渲染的函数，平台事件触发时调用当时登记的回调。
 * - 组件：包一层函数组件统计卡片渲染次数，用来验证 memo 是否生效。
 * - 请求：返回由测试手动结算的 Promise，精确控制时序。
 */
function createEnv() {
  const e = {
    hooks: {},
    pending: [],
    calls: [],
    toasts: [],
    navigations: [],
    stopPullDownCalls: 0,
    cardRenders: 0,
  };
  const Taro = {
    showToast: (o) => { e.toasts.push(o); },
    stopPullDownRefresh: () => { e.stopPullDownCalls++; },
    navigateTo: (o) => { e.navigations.push(o.url); },
  };
  e.taroModule = {
    __esModule: true,
    default: Taro,
    useLoad: (fn) => { e.hooks.load = fn; },
    usePullDownRefresh: (fn) => { e.hooks.pullDownRefresh = fn; },
    useReachBottom: (fn) => { e.hooks.reachBottom = fn; },
  };
  const host = (tag) => function Host(props) {
    if (props.className === 'card') e.cardRenders++;
    return React.createElement(tag, props);
  };
  e.components = { View: host('view'), Text: host('text'), Button: host('button') };
  e.request = (opts) => {
    e.calls.push(opts);
    return new Promise((resolve, reject) => e.pending.push({ opts, resolve, reject }));
  };
  return e;
}

/** 等待 React 调度器完成重新渲染 */
async function settle() {
  for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r));
  await new Promise((r) => setTimeout(r, 1));
}

/** 只让出微任务：请求的后续逻辑会执行完，但 React 还没有开始重新渲染 */
async function drainMicrotasks() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

async function mountPage() {
  env = createEnv();
  delete require.cache[PAGE_JS];
  const OrderList = require(PAGE_JS).default;
  const renderer = TestRenderer.create(React.createElement(OrderList), { unstable_isConcurrent: true });
  await settle();
  return renderer;
}

function textOf(node) {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
}
const hostNodes = (renderer, tag, className) =>
  renderer.root.findAll((n) => n.type === tag && (!className || n.props.className === className));
const cards = (renderer) => hostNodes(renderer, 'view', 'card');
const order = (id, amount = 1234) => ({ id, title: '订单 ' + id, amount, createdAt: '2026/12/01 10:00:00' });

async function respond(index, value) {
  env.pending[index].resolve(value);
  await settle();
}
async function fail(index, message) {
  env.pending[index].reject(Object.assign(new Error(message), { status: -1 }));
  await settle();
}

test('首屏显示骨架屏，onLoad 请求第 1 页后渲染订单与金额', async () => {
  const r = await mountPage();
  assert.equal(hostNodes(r, 'view', 'skeleton__card').length, 4);
  assert.equal(env.calls.length, 0, '渲染本身不应发请求，等 onLoad');
  env.hooks.load();
  assert.deepEqual(env.calls[0], { url: '/orders', data: { page: 1, size: 20 } });
  await respond(0, { items: [order('a', 1234), order('b', 5)], hasMore: true });
  assert.equal(cards(r).length, 2);
  assert.equal(textOf(cards(r)[0]), '订单 a¥12.34');
  assert.equal(textOf(cards(r)[1]), '订单 b¥0.05');
  assert.equal(textOf(hostNodes(r, 'view', 'footer')[0]), '加载中…');
});

test('首次加载为空时显示空状态', async () => {
  const r = await mountPage();
  env.hooks.load();
  await respond(0, { items: [], hasMore: false });
  assert.equal(cards(r).length, 0);
  assert.equal(textOf(hostNodes(r, 'view', 'state')[0]), '还没有订单');
});

test('首次加载失败显示错误态且不弹 toast，点击重新加载后恢复', async () => {
  const r = await mountPage();
  env.hooks.load();
  await fail(0, '网络超时，请重试');
  assert.equal(textOf(hostNodes(r, 'view', 'state')[0]), '加载失败，请检查网络重新加载');
  assert.equal(env.toasts.length, 0);
  hostNodes(r, 'button')[0].props.onClick();
  await settle();
  assert.equal(hostNodes(r, 'view', 'skeleton__card').length, 4, '重试时先回到骨架屏');
  assert.deepEqual(env.calls[1].data, { page: 1, size: 20 });
  await respond(1, { items: [order('a')], hasMore: false });
  assert.equal(cards(r).length, 1);
});

test('触底加载下一页只追加，已渲染的卡片不重新渲染', async () => {
  const r = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a'), order('b')], hasMore: true });
  const rendersAfterFirstPage = env.cardRenders;
  env.hooks.reachBottom();
  assert.deepEqual(env.calls[1].data, { page: 2, size: 20 });
  await respond(1, { items: [order('c'), order('d'), order('e')], hasMore: true });
  assert.deepEqual(cards(r).map((n) => textOf(n).split('¥')[0]), ['订单 a', '订单 b', '订单 c', '订单 d', '订单 e']);
  // memo + 稳定的 onTap：只有 3 张新卡片渲染
  assert.equal(env.cardRenders - rendersAfterFirstPage, 3);
});

test('请求进行中重复触底不会重复请求', async () => {
  await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: true });
  env.hooks.reachBottom();
  env.hooks.reachBottom();
  env.hooks.reachBottom();
  assert.equal(env.calls.length, 2);
});

test('最后一页之后显示「没有更多了」，触底不再请求', async () => {
  const r = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: false });
  assert.equal(textOf(hostNodes(r, 'view', 'footer')[0]), '没有更多了');
  env.hooks.reachBottom();
  assert.equal(env.calls.length, 1);
});

test('状态已更新、尚未重新渲染时触底，也不会多请求一页', async () => {
  await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: true });
  env.hooks.reachBottom();
  const callbackBeforeUpdate = env.hooks.reachBottom;
  env.pending[1].resolve({ items: [order('b')], hasMore: false });
  await drainMicrotasks();
  // 前提：请求后续逻辑已执行完，但页面还没有重新渲染，登记的仍是上一次渲染的回调
  assert.equal(env.hooks.reachBottom, callbackBeforeUpdate);
  env.hooks.reachBottom();
  assert.equal(env.calls.length, 2, '读 state 的回调会在这里请求第 3 页');
  await settle();
});

test('下拉刷新从第 1 页重新加载并替换列表，结束后停止下拉动画', async () => {
  const r = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a'), order('b')], hasMore: true });
  env.hooks.reachBottom();
  await respond(1, { items: [order('c')], hasMore: true });
  env.hooks.pullDownRefresh();
  assert.deepEqual(env.calls[2].data, { page: 1, size: 20 });
  assert.equal(env.stopPullDownCalls, 0);
  await respond(2, { items: [order('z')], hasMore: true });
  assert.deepEqual(cards(r).map((n) => textOf(n).split('¥')[0]), ['订单 z']);
  assert.equal(env.stopPullDownCalls, 1);
  env.hooks.reachBottom();
  assert.deepEqual(env.calls[3].data, { page: 2, size: 20 }, '刷新后页码从第 2 页继续');
});

test('已有数据时刷新失败：保留列表、toast 提示，并停止下拉动画', async () => {
  const r = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a')], hasMore: true });
  env.hooks.pullDownRefresh();
  await fail(1, '服务繁忙，请稍后再试');
  assert.equal(cards(r).length, 1);
  assert.deepEqual(env.toasts, [{ title: '服务繁忙，请稍后再试', icon: 'none' }]);
  assert.equal(env.stopPullDownCalls, 1);
});

test('点击订单跳转分包详情页，id 经过编码', async () => {
  const r = await mountPage();
  env.hooks.load();
  await respond(0, { items: [order('a&b=1')], hasMore: false });
  cards(r)[0].props.onClick();
  assert.deepEqual(env.navigations, ['/packages/order/pages/detail/index?id=a%26b%3D1']);
});

test('页面使用下拉刷新与触底时，页面配置已开启对应能力', () => {
  global.definePageConfig = (config) => config;
  try {
    delete require.cache[CONFIG_JS];
    const config = require(CONFIG_JS).default;
    assert.equal(config.enablePullDownRefresh, true, 'usePullDownRefresh 需要 enablePullDownRefresh: true');
    assert.equal(typeof config.onReachBottomDistance, 'number');
  } finally {
    delete global.definePageConfig;
  }
});
