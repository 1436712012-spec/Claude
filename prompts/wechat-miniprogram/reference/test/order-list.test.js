// 四态分页列表页（标准件 B）测试：模拟 Component 与 setData 的路径更新语义
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.resolve(__dirname, '../.out');
const PAGE = path.join(OUT, 'pages/order-list/index.js');
const REQUEST = path.join(OUT, 'utils/request.js');
const SRC = path.resolve(__dirname, '../miniprogram/pages/order-list');
const flush = () => new Promise((r) => setTimeout(r, 15));

/** total: 服务端订单总数；fail: 返回 true 时该次请求失败 */
function mountPage({ total = 45, fail = () => false } = {}) {
  const calls = { list: 0, toast: [], navigate: [], stopPull: 0, patches: [] };
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } }),
    getStorageSync: () => 'TOKEN',
    setStorageSync() {}, removeStorageSync() {},
    login: async () => ({ code: 'c' }),
    request: (o) => setTimeout(() => {
      calls.list++;
      if (fail(calls.list)) return o.fail({ errMsg: 'request:fail' });
      const { page, size } = o.data;
      const start = (page - 1) * size;
      const items = Array.from({ length: Math.max(0, Math.min(size, total - start)) },
        (_, k) => ({ id: 'o' + (start + k), title: '订单' + (start + k), amount: 1990, createdAt: '2026/11/30 12:00:00' }));
      o.success({ statusCode: 200, data: { code: 0, data: { items, hasMore: start + items.length < total } } });
    }, 1),
    showToast: (o) => calls.toast.push(o.title),
    navigateTo: (o) => calls.navigate.push(o.url),
    stopPullDownRefresh: () => { calls.stopPull++; },
  };
  let def;
  global.Component = (d) => { def = d; };
  delete require.cache[PAGE];
  delete require.cache[REQUEST];
  require(PAGE);
  const page = {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(patch) {
      calls.patches.push(patch);
      for (const [key, value] of Object.entries(patch)) {
        const m = key.match(/^(\w+)\[(\d+)\]$/);
        if (m) this.data[m[1]][Number(m[2])] = value; else this.data[key] = value;
      }
    },
    ...def.methods,
  };
  return { page, calls, def };
}

test('首次加载：loading → ready，并声明纯数据字段', async () => {
  const { page, def } = mountPage();
  assert.equal(page.data.status, 'loading');
  assert.ok(def.options.pureDataPattern.test('_page'));
  page.onLoad();
  await flush();
  assert.equal(page.data.status, 'ready');
  assert.equal(page.data.list.length, 20);
  assert.equal(page.data.hasMore, true);
});

test('触底加载用路径更新追加，且不重复请求', async () => {
  const { page, calls } = mountPage();
  page.onLoad(); await flush();
  calls.patches.length = 0;
  page.onReachBottom(); page.onReachBottom(); // 连续触发两次
  await flush();
  assert.equal(calls.list, 2, '第二次触底应被 _loading 拦截');
  const appendPatch = calls.patches.find((p) => 'list[20]' in p);
  assert.ok(appendPatch && !('list' in appendPatch), '追加时只传新增路径，不传整个数组');
  assert.equal(page.data.list.length, 40);
  page.onReachBottom(); await flush();
  assert.equal(page.data.list.length, 45);
  assert.equal(page.data.hasMore, false);
  page.onReachBottom(); await flush();
  assert.equal(calls.list, 3, '没有更多时不再请求');
});

test('空数据显示 empty 状态', async () => {
  const { page } = mountPage({ total: 0 });
  page.onLoad(); await flush();
  assert.equal(page.data.status, 'empty');
});

test('首屏失败显示 error，点击重试后恢复', async () => {
  const { page, calls } = mountPage({ fail: (n) => n === 1 });
  page.onLoad(); await flush();
  assert.equal(page.data.status, 'error');
  assert.equal(calls.toast.length, 0, '无数据时用错误态承载，不额外弹 toast');
  page.onRetry();
  assert.equal(page.data.status, 'loading');
  await flush();
  assert.equal(page.data.status, 'ready');
});

test('已有数据时加载更多失败：保留列表并 toast 提示', async () => {
  const { page, calls } = mountPage({ fail: (n) => n === 2 });
  page.onLoad(); await flush();
  page.onReachBottom(); await flush();
  assert.equal(page.data.status, 'ready');
  assert.equal(page.data.list.length, 20);
  assert.deepEqual(calls.toast, ['网络异常，请检查网络']);
});

test('下拉刷新结束后停止刷新动画；点击跳转分包页并编码参数', async () => {
  const { page, calls } = mountPage();
  page.onPullDownRefresh(); await flush();
  assert.equal(calls.stopPull, 1);
  page.onTapItem({ currentTarget: { dataset: { id: 'a&b' } } });
  assert.deepEqual(calls.navigate, ['/packages/order/pages/detail/index?id=a%26b']);
});

test('WXML 中绑定的事件都在 methods 中有实现；页面配置开启了下拉刷新', () => {
  const { def } = mountPage();
  const wxml = fs.readFileSync(path.join(SRC, 'index.wxml'), 'utf8');
  const handlers = [...wxml.matchAll(/\b(?:bind|catch|mut-bind):?\w+="(\w+)"/g)].map((m) => m[1]);
  assert.ok(handlers.length > 0);
  for (const h of handlers) assert.equal(typeof def.methods[h], 'function', `缺少事件处理函数 ${h}`);
  const json = JSON.parse(fs.readFileSync(path.join(SRC, 'index.json'), 'utf8'));
  assert.equal(json.enablePullDownRefresh, true);
});
