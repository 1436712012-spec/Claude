// 路径: server/wxpay.js
// 微信支付 APIv3：请求签名、小程序调起支付参数、回调验签、回调解密、回调处理。只依赖 node:crypto，不发起网络请求。
'use strict';

const crypto = require('node:crypto');

const AUTH_SCHEMA = 'WECHATPAY2-SHA256-RSA2048';
const GCM_TAG_LENGTH = 16;

const unixTime = () => Math.floor(Date.now() / 1000);
const randomNonce = () => crypto.randomBytes(16).toString('hex').toUpperCase();

/** SHA256withRSA 签名，返回 base64 */
function rsaSign(message, privateKey) {
  return crypto.createSign('RSA-SHA256').update(message).sign(privateKey, 'base64');
}

/** SHA256withRSA 验签；签名格式非法时返回 false 而不是抛错 */
function rsaVerify(message, signature, publicKey) {
  try {
    return crypto.createVerify('RSA-SHA256').update(message).verify(publicKey, signature, 'base64');
  } catch {
    return false;
  }
}

/** 请求头名称大小写不敏感（不同框架会把头名转成小写） */
function readHeader(headers, name) {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : String(headers[key]);
}

/**
 * 生成调用微信支付 API 时的 Authorization 请求头。
 * @param {object} p
 * @param {string} p.method HTTP 方法
 * @param {string} p.urlPath 不含域名的路径，带查询参数，如 /v3/pay/transactions/jsapi
 * @param {string} [p.body] 请求体原文；GET 请求为空字符串
 * @param {string} p.mchId 商户号
 * @param {string} p.serialNo 商户 API 证书序列号
 * @param {string | crypto.KeyObject} p.privateKey 商户 API 私钥
 * @param {number} [p.timestamp] 秒级时间戳
 * @param {string} [p.nonce] 随机串
 * @returns {string}
 */
function buildAuthorization({ method, urlPath, body = '', mchId, serialNo, privateKey, timestamp = unixTime(), nonce = randomNonce() }) {
  const message = `${method.toUpperCase()}\n${urlPath}\n${timestamp}\n${nonce}\n${body}\n`;
  const signature = rsaSign(message, privateKey);
  return `${AUTH_SCHEMA} mchid="${mchId}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${serialNo}"`;
}

/**
 * 生成小程序 wx.requestPayment 所需参数。
 * @param {object} p
 * @param {string} p.appId 小程序 AppID
 * @param {string} p.prepayId 下单接口返回的 prepay_id
 * @param {string | crypto.KeyObject} p.privateKey 商户 API 私钥
 * @param {string} [p.timeStamp] 秒级时间戳（字符串）
 * @param {string} [p.nonceStr] 随机串
 * @returns {{ timeStamp: string, nonceStr: string, package: string, signType: 'RSA', paySign: string }}
 */
function buildMiniProgramPayParams({ appId, prepayId, privateKey, timeStamp = String(unixTime()), nonceStr = randomNonce() }) {
  const pkg = `prepay_id=${prepayId}`;
  const paySign = rsaSign(`${appId}\n${timeStamp}\n${nonceStr}\n${pkg}\n`, privateKey);
  return { timeStamp, nonceStr, package: pkg, signType: 'RSA', paySign };
}

/**
 * 验证微信支付回调的签名。
 * body 必须是原始请求体字符串：解析成对象后再序列化，字段顺序或空白变化都会导致验签失败。
 * 平台公钥应按请求头 Wechatpay-Serial 选择（微信支付公钥或平台证书），这里由调用方传入已选好的公钥。
 * @param {object} p
 * @param {Record<string, string>} p.headers 回调请求头
 * @param {string} p.body 原始请求体
 * @param {string | crypto.KeyObject} p.platformPublicKey 微信支付公钥
 * @param {number} [p.now] 当前秒级时间戳
 * @param {number} [p.maxSkewSeconds] 允许的时间偏差，默认 300 秒，用于防重放
 * @returns {boolean}
 */
function verifyNotifySignature({ headers, body, platformPublicKey, now = unixTime(), maxSkewSeconds = 300 }) {
  const timestamp = readHeader(headers, 'Wechatpay-Timestamp');
  const nonce = readHeader(headers, 'Wechatpay-Nonce');
  const signature = readHeader(headers, 'Wechatpay-Signature');
  if (!timestamp || !nonce || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > maxSkewSeconds) return false;
  return rsaVerify(`${timestamp}\n${nonce}\n${body}\n`, signature, platformPublicKey);
}

/**
 * 解密回调通知中的 resource（AEAD_AES_256_GCM）。
 * @param {object} p
 * @param {{ algorithm?: string, ciphertext: string, nonce: string, associated_data?: string }} p.resource
 * @param {string} p.apiV3Key 32 字节的 APIv3 密钥
 * @returns {any} 解密后的 JSON 对象
 */
function decryptResource({ resource, apiV3Key }) {
  if (resource.algorithm && resource.algorithm !== 'AEAD_AES_256_GCM') {
    throw new Error(`不支持的加密算法: ${resource.algorithm}`);
  }
  const key = Buffer.from(apiV3Key, 'utf8');
  if (key.length !== 32) throw new Error('APIv3 密钥长度必须为 32 字节');
  const data = Buffer.from(resource.ciphertext, 'base64');
  if (data.length <= GCM_TAG_LENGTH) throw new Error('密文长度不合法');
  // 密文末尾 16 字节是认证标签
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(resource.nonce, 'utf8'));
  decipher.setAuthTag(data.subarray(data.length - GCM_TAG_LENGTH));
  decipher.setAAD(Buffer.from(resource.associated_data || '', 'utf8'));
  const plain = Buffer.concat([decipher.update(data.subarray(0, data.length - GCM_TAG_LENGTH)), decipher.final()]);
  return JSON.parse(plain.toString('utf8'));
}

/**
 * 处理支付成功回调：验签 → 解密 → 校验商户与应用 → 查订单 → 幂等 → 校验金额 → 入账。
 * 成功返回 204（无应答体）；失败返回 4xx / 5xx 与 { code: 'FAIL', message }，微信支付会按策略重试。
 * @param {object} p
 * @param {Record<string, string>} p.headers
 * @param {string} p.body 原始请求体
 * @param {string | crypto.KeyObject} p.platformPublicKey
 * @param {string} p.apiV3Key
 * @param {string} p.mchId
 * @param {string} p.appId
 * @param {(outTradeNo: string) => Promise<{ paid: boolean, amountFen: number } | null> | { paid: boolean, amountFen: number } | null} p.findOrder
 * @param {(paid: { outTradeNo: string, transactionId: string, amountFen: number, paidAt: string }) => Promise<void> | void} p.markPaid
 *   并发的重复通知可能同时通过「已支付」检查，markPaid 内部必须用条件更新（如 UPDATE ... WHERE status = 'UNPAID'）保证只入账一次
 * @param {number} [p.now]
 * @returns {Promise<{ status: number, body?: { code: 'FAIL', message: string } }>}
 */
async function handlePayNotify({ headers, body, platformPublicKey, apiV3Key, mchId, appId, findOrder, markPaid, now }) {
  const fail = (status, message) => ({ status, body: { code: 'FAIL', message } });

  if (!verifyNotifySignature({ headers, body, platformPublicKey, now })) return fail(401, '签名验证失败');

  let notify;
  let tx;
  try {
    notify = JSON.parse(body);
    tx = decryptResource({ resource: notify.resource, apiV3Key });
  } catch {
    return fail(400, '通知解析失败');
  }

  // 非支付成功事件：确认已收到，不做处理
  if (notify.event_type !== 'TRANSACTION.SUCCESS' || tx.trade_state !== 'SUCCESS') return { status: 204 };

  if (tx.mchid !== mchId || tx.appid !== appId) return fail(400, '商户号或 AppID 不匹配');

  const order = await findOrder(tx.out_trade_no);
  if (!order) return fail(404, '订单不存在');
  if (order.paid) return { status: 204 }; // 重复通知：直接确认，不重复入账
  if (!tx.amount || tx.amount.total !== order.amountFen) return fail(400, '金额不一致');

  try {
    await markPaid({
      outTradeNo: tx.out_trade_no,
      transactionId: tx.transaction_id,
      amountFen: tx.amount.total,
      paidAt: tx.success_time,
    });
  } catch {
    return fail(500, '入账失败');
  }
  return { status: 204 };
}

module.exports = {
  buildAuthorization,
  buildMiniProgramPayParams,
  verifyNotifySignature,
  decryptResource,
  handlePayNotify,
};
