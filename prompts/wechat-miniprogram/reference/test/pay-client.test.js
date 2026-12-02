// 小程序端支付（标准件 D 前端部分）测试：模拟预下单、收银台与查单
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const PAY = path.resolve(__dirname, '../.out/utils/pay.js');
const REQUEST = path.resolve(__dirname, '../.out/utils/request.js');
const FAST = { pollInterval: 1, maxPolls: 5 };

/**
 * opts.prepayFails: 预下单失败
 * opts.payResult: 'ok' | 'cancel' | 'fail'
 * opts.paidAtPoll: 第几次查单返回 PAID（不传则一直 NOTPAY）
 */
function setup({ prepayFails = false, payResult = 'ok', paidAtPoll } = {}) {
  const calls = { prepay: 0, requestPayment: 0, polls: 0, urls: [] };
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } }),
    getStorageSync: () => 'TOKEN',
    setStorageSync() {}, removeStorageSync() {},
    login: async () => ({ code: 'c' }),
    request: (o) => setTimeout(() => {
      calls.urls.push(o.url);
      if (o.url.endsWith('/pay/prepay')) {
        calls.prepay++;
        if (prepayFails) return o.success({ statusCode: 200, data: { code: 5001, message: '订单已关闭' } });
        return o.success({ statusCode: 200, data: { code: 0, data: { timeStamp: '1', nonceStr: 'n', package: 'prepay_id=p', signType: 'RSA', paySign: 's' } } });
      }
      calls.polls++;
      const status = paidAtPoll && calls.polls >= paidAtPoll ? 'PAID' : 'NOTPAY';
      o.success({ statusCode: 200, data: { code: 0, data: { status } } });
    }, 1),
    requestPayment: async (params) => {
      calls.requestPayment++;
      calls.payParams = params;
      if (payResult === 'cancel') throw { errMsg: 'requestPayment:fail cancel' };
      if (payResult === 'fail') throw { errMsg: 'requestPayment:fail system error' };
      return { errMsg: 'requestPayment:ok' };
    },
  };
  delete require.cache[PAY];
  delete require.cache[REQUEST];
  return { calls, payOrder: require(PAY).payOrder };
}

test('支付成功且第 2 次查单确认到账 → paid', async () => {
  const { calls, payOrder } = setup({ paidAtPoll: 2 });
  assert.deepEqual(await payOrder('O1', FAST), { status: 'paid' });
  assert.equal(calls.polls, 2);
  assert.deepEqual(calls.payParams, { timeStamp: '1', nonceStr: 'n', package: 'prepay_id=p', signType: 'RSA', paySign: 's' });
});

test('用户取消 → cancelled，且不查单', async () => {
  const { calls, payOrder } = setup({ payResult: 'cancel' });
  assert.deepEqual(await payOrder('O1', FAST), { status: 'cancelled' });
  assert.equal(calls.polls, 0);
});

test('收银台其他失败 → failed，附带可读文案', async () => {
  const { payOrder } = setup({ payResult: 'fail' });
  const res = await payOrder('O1', FAST);
  assert.equal(res.status, 'failed');
  assert.equal(res.message, '支付未完成，请稍后重试');
});

test('支付成功但 5 次查单都未到账 → pending', async () => {
  const { calls, payOrder } = setup();
  const res = await payOrder('O1', FAST);
  assert.equal(res.status, 'pending');
  assert.equal(calls.polls, 5);
});

test('预下单失败 → failed，不拉起收银台', async () => {
  const { calls, payOrder } = setup({ prepayFails: true });
  assert.deepEqual(await payOrder('O1', FAST), { status: 'failed', message: '订单已关闭' });
  assert.equal(calls.requestPayment, 0);
});

test('同一订单并发调用：只预下单一次，两次调用拿到同一个结果；结束后可再次发起', async () => {
  const { calls, payOrder } = setup({ paidAtPoll: 1 });
  const a = payOrder('O1', FAST);
  const b = payOrder('O1', FAST);
  assert.equal(a, b);
  assert.deepEqual(await Promise.all([a, b]), [{ status: 'paid' }, { status: 'paid' }]);
  assert.equal(calls.prepay, 1);
  await payOrder('O1', FAST);
  assert.equal(calls.prepay, 2);
});

test('查单路径对订单号做 URL 编码', async () => {
  const { calls, payOrder } = setup({ paidAtPoll: 1 });
  await payOrder('A/B 1', FAST);
  assert.ok(calls.urls.some((u) => u.endsWith('/orders/A%2FB%201/pay-status')));
});
