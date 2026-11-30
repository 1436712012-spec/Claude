# T02：标准件 D —— 微信支付闭环（前端 + 服务端）

## 目标

给出微信支付 APIv3 在小程序中的完整闭环示范：前端发起支付并确认结果，服务端生成签名、验证回调、解密通知、幂等入账。所有密码学逻辑用本地生成的密钥对做真实测试，不调用任何外部网络。

## 交付范围（只允许新增或修改这些文件）

- 新增 `prompts/wechat-miniprogram/reference/miniprogram/utils/pay.ts`
- 新增 `prompts/wechat-miniprogram/reference/server/wxpay.js`
- 新增 `prompts/wechat-miniprogram/reference/test/pay-client.test.js`
- 新增 `prompts/wechat-miniprogram/reference/test/wxpay-server.test.js`
- 修改 `prompts/wechat-miniprogram/prompt-full.md`：只替换 `<!-- slot:T02 ... -->` 这一行

不要修改：`README.md`、`reference/package.json`、`reference/tsconfig.json`、`reference/scripts/`、已有的测试文件和源码、其他插槽。

## 前端：`miniprogram/utils/pay.ts`

导出 `payOrder(orderId: string): Promise<PayResult>`，其中 `PayResult = { status: 'paid' | 'cancelled' | 'pending' | 'failed'; message?: string }`。

1. 通过已有的 `request`（`./request`）调用 `POST /pay/prepay`，入参 `{ orderId }`，返回 `{ timeStamp, nonceStr, package, signType, paySign }`。
2. 调用 `wx.requestPayment`。
3. 用户取消（`errMsg` 包含 `cancel`）返回 `cancelled`；其他失败返回 `failed` 并附带可读文案。
4. **`requestPayment` 成功不代表支付成功**：成功后轮询 `GET /orders/{orderId}/pay-status`（返回 `{ status: 'PAID' | 'NOTPAY' | ... }`），间隔 1 秒，最多 5 次；查到 `PAID` 返回 `paid`，查不到返回 `pending`（页面应显示「支付结果确认中」）。
5. **防重复支付**：同一个 `orderId` 正在支付时再次调用，直接返回同一个 Promise。
6. 轮询间隔与次数做成可选参数，方便测试时缩短。

## 服务端：`server/wxpay.js`（只用 `node:crypto`）

导出以下纯函数，全部写 JSDoc：

| 函数 | 说明 |
|---|---|
| `buildAuthorization({ method, urlPath, body, mchId, serialNo, privateKey, timestamp?, nonce? })` | 生成调用支付 API 时的 `Authorization` 头。签名串为 `${method}\n${urlPath}\n${timestamp}\n${nonce}\n${body}\n`，SHA256withRSA，base64；格式 `WECHATPAY2-SHA256-RSA2048 mchid="",nonce_str="",signature="",timestamp="",serial_no=""` |
| `buildMiniProgramPayParams({ appId, prepayId, privateKey, timeStamp?, nonceStr? })` | 生成 `wx.requestPayment` 参数。签名串为 `${appId}\n${timeStamp}\n${nonceStr}\nprepay_id=${prepayId}\n`，`signType` 为 `RSA` |
| `verifyNotifySignature({ headers, body, platformPublicKey, now?, maxSkewSeconds = 300 })` | 用 `Wechatpay-Timestamp`、`Wechatpay-Nonce`、`Wechatpay-Signature` 验签，签名串为 `${timestamp}\n${nonce}\n${body}\n`；时间戳偏差超过 5 分钟视为无效；请求头名称大小写不敏感 |
| `decryptResource({ resource, apiV3Key })` | AEAD_AES_256_GCM 解密：`ciphertext` 为 base64，最后 16 字节是认证标签；`nonce`、`associated_data` 来自 `resource`；返回解析后的 JSON |
| `handlePayNotify({ headers, body, platformPublicKey, apiV3Key, mchId, appId, findOrder, markPaid, now? })` | 回调处理主流程：验签 → 解密 → 校验 `mchid`、`appid` → 按 `out_trade_no` 查订单 → 校验 `amount.total` 与订单金额（单位：分）→ 已支付则直接返回成功（幂等）→ 调用 `markPaid` 入账。成功返回 `{ status: 204 }`；失败返回 `{ status: 4xx 或 5xx, body: { code: 'FAIL', message } }` |

`findOrder`、`markPaid` 由调用方注入，可以是异步函数。签名串格式和回调应答要求以微信支付官方文档为准，在 PR 的「依据」一节附上对应文档链接。

## 必须覆盖的测试场景

前端（模拟 `wx`）：
- 支付成功且第 2 次轮询查到 `PAID` → `paid`
- 用户取消 → `cancelled`，且不发起轮询
- 支付成功但 5 次轮询都是 `NOTPAY` → `pending`
- 预下单接口报错 → `failed`，不调用 `requestPayment`
- 同一订单并发调用两次 → 只预下单一次，两个调用拿到同一个结果

服务端（用 `crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })` 生成商户与平台两对密钥）：
- `buildMiniProgramPayParams` 的签名能被商户公钥验证通过
- `buildAuthorization` 的签名能被验证，格式字段齐全
- 回调验签：正确签名通过；篡改 body、篡改签名、时间戳超过 5 分钟都失败
- 解密：正确密钥能解出原文；错误密钥或被篡改的密文会抛错
- `handlePayNotify`：正常入账返回 204 且 `markPaid` 只调用一次；重复通知返回 204 且不再调用 `markPaid`；金额不一致、商户号不一致、订单不存在、验签失败分别返回非 2xx

## 提示词插槽内容

把 `<!-- slot:T02 ... -->` 这一行替换为：

1. 一段「能力：……」说明，并用一句话强调「前端的 success 不代表支付成功，以后端回调或查单为准」；
2. 一张流程表或流程代码块：前端 → 预下单 → 调起支付 → 回调 → 查单；
3. `pay.ts` 与 `wxpay.js` 两个代码块，首行带路径注释，内容先留空，再运行 `npm run sync` 填充。

## 验收标准

- `npm run verify` 通过，新测试全部通过。
- 服务端代码不发起任何网络请求，不读取任何真实密钥文件。
- PR 描述按 AGENTS.md 模板填写，「依据」一节附微信支付官方文档链接。
