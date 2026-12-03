// 标准件 A（uni-app 版）请求层的运行时测试：把 src/utils/request.ts 转译为 CommonJS，在模拟的全局 uni 环境中运行。
// 类型检查由 vue-tsc 完成，这里只关心运行行为。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const SOURCE = path.resolve(__dirname, '../src/utils/request.ts');
const compiled = ts.transpileModule(fs.readFileSync(SOURCE, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

/** 每次加载都得到全新的模块实例，模块级的登录状态互不影响 */
function loadRequest(env) {
  global.uni = env.uni;
  const m = new Module(SOURCE);
  m.filename = SOURCE;
  m.paths = Module._nodeModulePaths(path.dirname(SOURCE));
  m._compile(compiled, SOURCE);
  return m.exports.request;
}

/**
 * 模拟服务端：/auth/wx-login 发放 serverToken；其他接口只认当前 serverToken，否则返回 401。
 * uni.request 与 Vue 3 版 uni-app 一致：不传回调时返回 Promise，成功 resolve 响应对象，失败 reject。
 */
function createUniEnv({ envVersion = 'develop' } = {}) {
  const env = {
    store: {},
    serverToken: 'T1',
    loginCalls: 0,
    loginOptions: [],
    loginFail: false,
    calls: [],
    delays: null,
    delayIndex: 0,
    handler: null,
  };
  env.uni = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
    getStorageSync: (k) => (k in env.store ? env.store[k] : ''),
    setStorageSync: (k, v) => { env.store[k] = v; },
    removeStorageSync: (k) => { delete env.store[k]; },
    login: async (opts) => {
      env.loginCalls++;
      env.loginOptions.push(opts);
      if (env.loginFail) throw { errMsg: 'login:fail' };
      return { code: 'code' + env.loginCalls, errMsg: 'login:ok' };
    },
    request: (opts) => {
      env.calls.push(opts);
      const delay = env.delays ? env.delays[env.delayIndex++ % env.delays.length] : 1;
      return new Promise((resolve, reject) => setTimeout(() => {
        try {
          if (opts.url.endsWith('/auth/wx-login')) {
            resolve({ statusCode: 200, data: { code: 0, message: 'ok', data: { token: env.serverToken } } });
            return;
          }
          if (env.handler) {
            const res = env.handler(opts);
            if (res) return resolve(res);
          }
          if (opts.header.Authorization !== 'Bearer ' + env.serverToken) {
            resolve({ statusCode: 401, data: {} });
            return;
          }
          resolve({ statusCode: 200, data: { code: 0, message: 'ok', data: { url: opts.url } } });
        } catch (err) {
          reject(err);
        }
      }, delay));
    },
  };
  return env;
}

const apiCalls = (env) => env.calls.filter((c) => !c.url.endsWith('/auth/wx-login'));

test.after(() => { delete global.uni; });

test('按 envVersion 选择接口地址', async () => {
  for (const [envVersion, host] of [
    ['develop', 'https://dev-api.example.com'],
    ['trial', 'https://test-api.example.com'],
    ['release', 'https://api.example.com'],
  ]) {
    const env = createUniEnv({ envVersion });
    const request = loadRequest(env);
    await request({ url: '/ping' });
    assert.equal(apiCalls(env)[0].url, host + '/ping');
  }
});

test('首次并发请求共享一次静默登录，用微信登录且登录请求本身不带 token', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  await Promise.all([1, 2, 3].map((n) => request({ url: '/a' + n })));
  assert.equal(env.loginCalls, 1);
  assert.deepEqual(env.loginOptions, [{ provider: 'weixin' }]);
  const loginCall = env.calls.find((c) => c.url.endsWith('/auth/wx-login'));
  assert.equal(loginCall.method, 'POST');
  assert.deepEqual(loginCall.data, { code: 'code1' });
  assert.equal(loginCall.header.Authorization, undefined);
  for (const c of apiCalls(env)) assert.equal(c.header.Authorization, 'Bearer T1');
});

test('token 过期后多个 401 先后到达，只重新登录一次', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  await request({ url: '/warmup' });
  env.serverToken = 'T2';
  env.delays = [1, 20, 40];
  const before = env.loginCalls;
  const results = await Promise.all([1, 2, 3].map((n) => request({ url: '/x' + n })));
  assert.equal(env.loginCalls - before, 1);
  assert.equal(results.length, 3);
  assert.equal(env.store.token, 'T2');
});

test('持续 401 时原请求只重放一次，然后抛出「登录已失效」', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  await request({ url: '/warmup' });
  env.handler = (opts) => (opts.url.endsWith('/always401') ? { statusCode: 401, data: {} } : null);
  const before = apiCalls(env).length;
  await assert.rejects(request({ url: '/always401' }), (e) => e.status === 401 && e.message === '登录已失效');
  assert.equal(apiCalls(env).length - before, 2);
});

test('auth: false 的请求不登录、不带 Authorization，401 也不重放', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  env.handler = () => ({ statusCode: 401, data: {} });
  await assert.rejects(request({ url: '/public', auth: false }), (e) => e.status === 401);
  assert.equal(env.loginCalls, 0);
  assert.equal(env.calls.length, 1);
  assert.equal(env.calls[0].header.Authorization, undefined);
});

test('网络层失败按原因给出可读文案', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  env.handler = (opts) => {
    if (opts.url.endsWith('/timeout')) throw { errMsg: 'request:fail timeout' };
    if (opts.url.endsWith('/offline')) throw { errMsg: 'request:fail' };
    return null;
  };
  await assert.rejects(request({ url: '/timeout' }), (e) => e.status === -1 && e.message === '网络超时，请重试');
  await assert.rejects(request({ url: '/offline' }), (e) => e.status === -1 && e.message === '网络异常，请检查网络');
});

test('HTTP 错误与业务错误统一转换，业务错误码保留在 code 上', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  env.handler = (opts) => {
    if (opts.url.endsWith('/500')) return { statusCode: 500, data: {} };
    if (opts.url.endsWith('/biz')) return { statusCode: 200, data: { code: 40001, message: '库存不足', data: null } };
    if (opts.url.endsWith('/biz-empty')) return { statusCode: 200, data: { code: 40002, message: '', data: null } };
    return null;
  };
  await assert.rejects(request({ url: '/500' }), (e) => e.status === 500 && e.message === '服务繁忙，请稍后再试');
  await assert.rejects(request({ url: '/biz' }), (e) => e.status === 200 && e.code === 40001 && e.message === '库存不足');
  await assert.rejects(request({ url: '/biz-empty' }), (e) => e.code === 40002 && e.message === '操作失败');
});

test('调用方的 header 与默认 header 合并，可覆盖默认值', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  await request({ url: '/h', method: 'PUT', header: { 'Content-Type': 'text/plain', 'X-Trace': 't1' }, timeout: 3000 });
  const call = apiCalls(env)[0];
  assert.equal(call.method, 'PUT');
  assert.equal(call.timeout, 3000);
  assert.equal(call.header['Content-Type'], 'text/plain');
  assert.equal(call.header['X-Trace'], 't1');
  assert.equal(call.header.Authorization, 'Bearer T1');
});

test('登录失败后不会卡住，下一次请求可以重新发起登录', async () => {
  const env = createUniEnv();
  const request = loadRequest(env);
  env.loginFail = true;
  await assert.rejects(request({ url: '/first' }));
  env.loginFail = false;
  const res = await request({ url: '/second' });
  assert.equal(res.url, 'https://dev-api.example.com/second');
  assert.equal(env.loginCalls, 2);
});
