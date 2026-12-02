// 微信支付服务端（标准件 D）测试：用本地生成的 RSA 密钥与 AES-256-GCM 构造真实的签名和回调
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');

const pay = require(path.resolve(__dirname, '../server/wxpay.js'));

const merchant = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const platform = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const API_V3_KEY = '0123456789abcdef0123456789ABCDEF'; // 32 字节
const MCH_ID = '1900000001';
const APP_ID = 'wx1234567890abcdef';
const NOW = 1764633600;

const verify = (message, signature, publicKey) =>
  crypto.createVerify('RSA-SHA256').update(message).verify(publicKey, signature, 'base64');

/** 按微信支付的方式加密 resource */
function encryptResource(obj, { key = API_V3_KEY, nonce = 'a1b2c3d4e5f6', aad = 'transaction' } = {}) {
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key), Buffer.from(nonce));
  cipher.setAAD(Buffer.from(aad));
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { algorithm: 'AEAD_AES_256_GCM', ciphertext: enc.toString('base64'), nonce, associated_data: aad, original_type: 'transaction' };
}

/** 构造一条由「平台私钥」签名的回调通知 */
function buildNotify(tx = {}, { eventType = 'TRANSACTION.SUCCESS', timestamp = NOW, signKey = platform.privateKey } = {}) {
  const transaction = {
    appid: APP_ID, mchid: MCH_ID, out_trade_no: 'ORDER_001', transaction_id: '4200000001',
    trade_state: 'SUCCESS', success_time: '2026-12-02T10:00:00+08:00', amount: { total: 1990, currency: 'CNY' },
    ...tx,
  };
  const body = JSON.stringify({ id: 'evt-1', event_type: eventType, resource_type: 'encrypt-resource', resource: encryptResource(transaction) });
  const nonce = 'NONCE123';
  const signature = crypto.createSign('RSA-SHA256').update(`${timestamp}\n${nonce}\n${body}\n`).sign(signKey, 'base64');
  const headers = { 'Wechatpay-Timestamp': String(timestamp), 'Wechatpay-Nonce': nonce, 'Wechatpay-Signature': signature, 'Wechatpay-Serial': 'PUB_KEY_ID_01' };
  return { headers, body };
}

/** 内存订单库：markPaid 记录调用次数 */
function orderStore(orders = { ORDER_001: { paid: false, amountFen: 1990 } }) {
  const calls = [];
  return {
    calls,
    findOrder: async (no) => orders[no] || null,
    markPaid: async (p) => { calls.push(p); orders[p.outTradeNo].paid = true; },
  };
}

const handle = (notify, store, extra = {}) => pay.handlePayNotify({
  ...notify, platformPublicKey: platform.publicKey, apiV3Key: API_V3_KEY, mchId: MCH_ID, appId: APP_ID,
  findOrder: store.findOrder, markPaid: store.markPaid, now: NOW, ...extra,
});

test('小程序调起支付参数：签名串格式正确，可被商户公钥验证', () => {
  const p = pay.buildMiniProgramPayParams({ appId: APP_ID, prepayId: 'wx201410272009395522657a690389285100', privateKey: merchant.privateKey, timeStamp: '1414561699', nonceStr: '5K8264ILTKCH16CQ2502SI8ZNMTM67VS' });
  assert.equal(p.package, 'prepay_id=wx201410272009395522657a690389285100');
  assert.equal(p.signType, 'RSA');
  assert.equal(typeof p.timeStamp, 'string');
  assert.ok(verify(`${APP_ID}\n1414561699\n5K8264ILTKCH16CQ2502SI8ZNMTM67VS\n${p.package}\n`, p.paySign, merchant.publicKey));
  const auto = pay.buildMiniProgramPayParams({ appId: APP_ID, prepayId: 'x', privateKey: merchant.privateKey });
  assert.match(auto.timeStamp, /^\d{10}$/);
  assert.ok(auto.nonceStr.length >= 16);
});

test('Authorization 请求头：字段齐全，签名可验证；GET 请求体为空', () => {
  const header = pay.buildAuthorization({ method: 'get', urlPath: '/v3/certificates', mchId: MCH_ID, serialNo: 'SERIAL01', privateKey: merchant.privateKey, timestamp: 1554208460, nonce: '593BEC0C930BF1AFEB40B4A08C8FB242' });
  assert.ok(header.startsWith('WECHATPAY2-SHA256-RSA2048 '));
  const fields = Object.fromEntries([...header.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.keys(fields).sort(), ['mchid', 'nonce_str', 'serial_no', 'signature', 'timestamp']);
  assert.equal(fields.mchid, MCH_ID);
  assert.ok(verify(`GET\n/v3/certificates\n1554208460\n593BEC0C930BF1AFEB40B4A08C8FB242\n\n`, fields.signature, merchant.publicKey));
});

test('回调验签：正确签名通过；篡改请求体、篡改签名、时间戳超时、缺少请求头都失败', () => {
  const n = buildNotify();
  const base = { platformPublicKey: platform.publicKey, now: NOW };
  assert.equal(pay.verifyNotifySignature({ ...n, ...base }), true);
  assert.equal(pay.verifyNotifySignature({ headers: n.headers, body: n.body.replace('evt-1', 'evt-2'), ...base }), false);
  assert.equal(pay.verifyNotifySignature({ headers: { ...n.headers, 'Wechatpay-Signature': 'AAAA' + n.headers['Wechatpay-Signature'].slice(4) }, body: n.body, ...base }), false);
  assert.equal(pay.verifyNotifySignature({ ...n, platformPublicKey: platform.publicKey, now: NOW + 301 }), false);
  assert.equal(pay.verifyNotifySignature({ ...n, platformPublicKey: platform.publicKey, now: NOW + 299 }), true);
  const { 'Wechatpay-Nonce': _, ...noNonce } = n.headers;
  assert.equal(pay.verifyNotifySignature({ headers: noNonce, body: n.body, ...base }), false);
});

test('回调验签：请求头名称大小写不敏感；用其他密钥签名的通知不通过', () => {
  const n = buildNotify();
  const lower = Object.fromEntries(Object.entries(n.headers).map(([k, v]) => [k.toLowerCase(), v]));
  assert.equal(pay.verifyNotifySignature({ headers: lower, body: n.body, platformPublicKey: platform.publicKey, now: NOW }), true);
  const forged = buildNotify({}, { signKey: merchant.privateKey });
  assert.equal(pay.verifyNotifySignature({ ...forged, platformPublicKey: platform.publicKey, now: NOW }), false);
});

test('解密：正确密钥解出原文；错误密钥、被篡改的密文、错误的附加数据都抛错', () => {
  const resource = encryptResource({ out_trade_no: 'A1', amount: { total: 100 } });
  assert.deepEqual(pay.decryptResource({ resource, apiV3Key: API_V3_KEY }), { out_trade_no: 'A1', amount: { total: 100 } });
  assert.throws(() => pay.decryptResource({ resource, apiV3Key: 'ffffffffffffffffffffffffffffffff' }));
  const raw = Buffer.from(resource.ciphertext, 'base64');
  raw[0] ^= 0xff;
  assert.throws(() => pay.decryptResource({ resource: { ...resource, ciphertext: raw.toString('base64') }, apiV3Key: API_V3_KEY }));
  assert.throws(() => pay.decryptResource({ resource: { ...resource, associated_data: 'other' }, apiV3Key: API_V3_KEY }));
  assert.throws(() => pay.decryptResource({ resource, apiV3Key: 'short' }), /32 字节/);
});

test('回调处理：正常入账返回 204，markPaid 只调用一次且参数正确', async () => {
  const store = orderStore();
  const res = await handle(buildNotify(), store);
  assert.deepEqual(res, { status: 204 });
  assert.equal(store.calls.length, 1);
  assert.deepEqual(store.calls[0], { outTradeNo: 'ORDER_001', transactionId: '4200000001', amountFen: 1990, paidAt: '2026-12-02T10:00:00+08:00' });
});

test('回调处理：重复通知返回 204，不再入账', async () => {
  const store = orderStore();
  await handle(buildNotify(), store);
  const again = await handle(buildNotify(), store);
  assert.deepEqual(again, { status: 204 });
  assert.equal(store.calls.length, 1);
});

test('回调处理：金额、商户号、AppID 不一致，订单不存在，验签失败，均返回非 2xx 且不入账', async () => {
  const cases = [
    [buildNotify({ amount: { total: 1 } }), 400, '金额不一致'],
    [buildNotify({ mchid: '1999999999' }), 400, '商户号或 AppID 不匹配'],
    [buildNotify({ appid: 'wxother' }), 400, '商户号或 AppID 不匹配'],
    [buildNotify({ out_trade_no: 'NOT_EXIST' }), 404, '订单不存在'],
    [buildNotify({}, { signKey: merchant.privateKey }), 401, '签名验证失败'],
  ];
  for (const [notify, status, message] of cases) {
    const store = orderStore();
    const res = await handle(notify, store);
    assert.equal(res.status, status, message);
    assert.deepEqual(res.body, { code: 'FAIL', message });
    assert.equal(store.calls.length, 0);
  }
});

test('回调处理：非支付成功事件直接确认；入账异常返回 500 让微信重试', async () => {
  const store = orderStore();
  assert.deepEqual(await handle(buildNotify({ trade_state: 'CLOSED' }, { eventType: 'TRANSACTION.CLOSED' }), store), { status: 204 });
  assert.equal(store.calls.length, 0);
  const broken = { findOrder: async () => ({ paid: false, amountFen: 1990 }), markPaid: async () => { throw new Error('db down'); } };
  const res = await handle(buildNotify(), broken);
  assert.equal(res.status, 500);
});
