# T01：标准件 C —— 隐私授权弹窗组件

## 目标

实现一个可直接复用的隐私授权弹窗组件：页面引入后，任何隐私接口触发授权时自动弹出；用户同意或拒绝后，正确恢复或中止原来的接口调用。

## 交付范围（只允许新增或修改这些文件）

- 新增 `prompts/wechat-miniprogram/reference/miniprogram/components/privacy-popup/index.{json,wxml,wxss,ts}`
- 新增 `prompts/wechat-miniprogram/reference/test/privacy-popup.test.js`
- 修改 `prompts/wechat-miniprogram/prompt-full.md`：只替换 `<!-- slot:T01 ... -->` 这一行

不要修改：`README.md`、`reference/package.json`、`reference/tsconfig.json`、`reference/scripts/`、已有的测试文件和源码、其他插槽。

## 功能要求

1. **监听接管**：在组件 `attached` 和所在页面 `show`（`pageLifetimes.show`）时调用 `wx.onNeedPrivacyAuthorization` 注册监听，让当前可见页面上的弹窗接管授权。原因：全局只有一个监听生效（以官方文档为准），页面切换后需要重新接管。
2. **排队与统一结算**：弹窗打开期间若监听被多次触发，把所有 `resolve` 存入队列；用户同意或拒绝时一次性全部结算，结算后清空队列。
3. **同意**：使用 `<button id="agree-btn" open-type="agreePrivacyAuthorization" bindagreeprivacyauthorization="onAgree">`；在 `onAgree` 中对队列中的每个 resolve 调用 `resolve({ buttonId: 'agree-btn', event: 'agree' })`。
4. **拒绝**：对队列中的每个 resolve 调用 `resolve({ event: 'disagree' })`，关闭弹窗，并触发组件事件 `disagree`，让页面做降级处理。
5. **查看协议**：弹窗中有「查看《隐私保护指引》」入口，调用 `wx.openPrivacyContract()`；协议名称在 `attached` 时通过 `wx.getPrivacySetting` 读取 `privacyContractName`，读取失败时显示默认文案。
6. **对外属性与事件**：属性 `title`（默认「用户隐私保护提示」）、`desc`（默认说明文案）；事件 `agree`、`disagree`；监听回调中的 `eventInfo.referrer`（触发授权的接口名）存入 `pureDataPattern` 字段，供调试使用。
7. **低版本兼容**：基础库不支持 `wx.onNeedPrivacyAuthorization` 时（用 `wx.canIUse` 或判断函数是否存在），组件什么都不做，不报错。
8. **样式**：底部弹层、遮罩、按钮区留出 `env(safe-area-inset-bottom)`；两个按钮的可点击高度不小于 88rpx；只用 class 选择器，声明 `styleIsolation`。

## 必须覆盖的测试场景（在模拟的 `wx` 和 `Component` 环境中）

- 监听触发 → 弹窗显示；点击同意 → resolve 被以 `{ buttonId: 'agree-btn', event: 'agree' }` 调用，弹窗关闭，触发 `agree` 事件
- 弹窗打开期间连续触发 3 次 → 同意时 3 个 resolve 都被调用且只调用一次；队列被清空
- 点击拒绝 → 所有 resolve 收到 `{ event: 'disagree' }`，触发 `disagree` 事件
- 页面 show 时重新注册监听（注册次数增加）
- `wx.onNeedPrivacyAuthorization` 不存在时组件挂载不报错
- `getPrivacySetting` 失败时显示默认协议名
- WXML 中绑定的所有事件处理函数都在 methods 中实现

## 提示词插槽内容

把 `<!-- slot:T01 ... -->` 这一行替换为：

1. 一段「能力：……」说明（格式参照标准件 A、B）；
2. 页面中的使用方法示例（页面 json 引入、wxml 中放置组件），写在一个不带路径注释的 `text` 或 `xml` 代码块中；
3. 四个文件的代码块：JSON 块上方单独一行写 `` `miniprogram/components/privacy-popup/index.json` ``，其余三个块首行带路径注释，内容先留空，然后运行 `npm run sync` 自动填充。

## 验收标准

- `npm run verify` 通过，测试总数比任务开始前多，且新测试全部通过。
- 一致性检查显示的代码块数量增加了 4 个。
- PR 描述按 AGENTS.md 模板填写。
