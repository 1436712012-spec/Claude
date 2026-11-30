// 统一请求层（标准件 A）运行时测试：在模拟的 wx 环境中验证登录、重放与错误处理
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const MODULE = path.resolve(__dirname, '../.out/utils/request.js');
const LOGIN_PATH = '/auth/wx-login';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 构造一个可配置的模拟服务端，并重新加载模块（清掉模块内的登录状态） */
function setup({ envVersion = 'develop', handler, delays } = {}) {
  const state = { store: {}, loginCalls: 0, apiCalls: 0, serverToken: 'T1', requests: [] };
  let i = 0;
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
    getStorageSync: (k) => state.store[k] || '',
    setStorageSync: (k, v) => { state.store[k] = v; },
    removeStorageSync: (k) => { delete state.store[k]; },
    login: async () => { state.loginCalls++; return { code: 'code' + state.loginCalls }; },
    request: (opts) => {
      state.requests.push(opts);
      const isLogin = opts.url.endsWith(LOGIN_PATH);
      const delay = isLogin ? 2 : (delays ? delays[i++ % delays.length] : 2);
      setTimeout(() => {
        if (isLogin) return opts.success({ statusCode: 200, data: { code: 0, data: { token: state.serverToken } } });
        state.apiCalls++;
        if (handler) return handler(opts, state);
        if (opts.header.Authorization !== 'Bearer ' + state.serverToken) return opts.success({ statusCode: 401, data: {} });
        opts.success({ statusCode: 200, data: { code: 0, data: { url: opts.url } } });
      }, delay);
    },
  };
  delete require.cache[MODULE];
  return { state, request: require(MODULE).request };
}

test('首次并发请求只触发一次静默登录', async () => {
  const { state, request } = setup();
  const res = await Promise.all([1, 2, 3].map((n) => request({ url: '/a' + n })));
  assert.equal(state.loginCalls, 1);
  assert.deepEqual(res.map((r) => r.url), [1, 2, 3].map((n) => 'https://dev-api.example.com/a' + n));
});

test('token 过期后多个请求先后返回 401：只重新登录一次，且全部成功', async () => {
  const { state, request } = setup({ delays: [2, 30, 60] });
  await request({ url: '/warmup' });
  state.serverToken = 'T2';
  const before = state.loginCalls;
  const res = await Promise.all([1, 2, 3].map((n) => request({ url: '/x' + n })));
  assert.equal(state.loginCalls - before, 1);
  assert.equal(res.length, 3);
  assert.equal(state.store.token, 'T2');
});

test('服务端持续返回 401 时只重放一次，不会无限循环', async () => {
  const { state, request } = setup({ handler: (o) => o.success({ statusCode: 401, data: {} }) });
  await assert.rejects(request({ url: '/always-401' }), (e) => e.status === 401);
  assert.equal(state.apiCalls, 2);
});

test('业务错误码透传 message 与 code', async () => {
  const { request } = setup({ handler: (o) => o.success({ statusCode: 200, data: { code: 4001, message: '库存不足' } }) });
  await assert.rejects(request({ url: '/buy', method: 'POST' }), (e) => {
    assert.ok(e instanceof Error);
    assert.equal(e.message, '库存不足');
    assert.equal(e.code, 4001);
    return true;
  });
});

test('HTTP 5xx 与网络超时转换为用户可读文案', async () => {
  let r = setup({ handler: (o) => o.success({ statusCode: 502, data: '' }) });
  await assert.rejects(r.request({ url: '/x' }), { status: 502, message: '服务繁忙，请稍后再试' });
  r = setup({ handler: (o) => o.fail({ errMsg: 'request:fail timeout' }) });
  await assert.rejects(r.request({ url: '/x' }), { status: -1, message: '网络超时，请重试' });
});

test('auth: false 的请求不登录、不携带 Authorization', async () => {
  const { state, request } = setup();
  await request({ url: '/public', auth: false }).catch(() => {});
  assert.equal(state.loginCalls, 0);
  assert.equal(state.requests[0].header.Authorization, undefined);
});

test('按 envVersion 映射接口地址', async () => {
  const { state, request } = setup({ envVersion: 'release' });
  await request({ url: '/ping' });
  assert.equal(state.requests.at(-1).url, 'https://api.example.com/ping');
  await wait(0);
});
