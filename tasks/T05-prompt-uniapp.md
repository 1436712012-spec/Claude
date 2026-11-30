# T05：uni-app 专版提示词

## 目标

以 `prompts/wechat-miniprogram/prompt-full.md` 为蓝本，写一份面向 **uni-app + Vue 3（`<script setup>`）+ TypeScript + Vite** 开发微信小程序的完整版提示词。平台规则保持一致，代码写法、生命周期、条件编译、工程配置换成 uni-app 的方式。

## 交付范围

- 新增 `prompts/wechat-miniprogram/prompt-uniapp.md`

不要修改任何其他文件。

## 写作要求

1. **结构**：保留 `prompt-full.md` 的 0～12 节编号与标题顺序；内容按 uni-app 改写。不适用的小节写明「同原生版」并只列出差异。
2. **必须覆盖的 uni-app 差异**（以 uni-app 官方文档为准，版本号写成「以官方文档为准」）：
   - 项目结构：`pages.json`（页面、`subPackages`、`preloadRule`、`tabBar`、`globalStyle`）、`manifest.json` 中 `mp-weixin` 的配置（appid、`setting`、`optimization.subPackages`、`lazyCodeLoading` 等）；
   - 生命周期：从 `@dcloudio/uni-app` 引入的 `onLoad`、`onShow`、`onReachBottom`、`onPullDownRefresh`、`onShareAppMessage` 等，与 Vue 组件生命周期的区别；
   - API：`uni.request` 与 `uni.addInterceptor`、`uni.login`；`uni.xxx` 与 `wx.xxx` 的关系，何时必须直接使用 `wx`；
   - 条件编译：`#ifdef MP-WEIXIN` / `#endif` 在 js、模板、样式、`pages.json` 中的写法；
   - 组件：`easycom` 自动引入、原生小程序组件的引入方式（`wxcomponents` 目录）；
   - 性能：响应式数据量控制、长列表、避免深层响应式大对象（`shallowRef` / `markRaw`）、高频事件节流；
   - 样式：rpx 的使用、`uni.scss` 变量；
   - 只能用原生实现或需要额外处理的能力：worklet 动画 / Skyline、部分开放能力组件属性。
3. **标准件**：把标准件 A（统一请求层）和 B（四态分页列表页）改写成 uni-app 版。语义与原生版一致：并发请求共享一次登录、401 后只重放一次、错误文案统一、四态、追加数据不整体替换。在第 10 节开头注明：「本节代码为 uni-app 写法示范，未纳入 reference/ 的自动化测试」。
4. **语气与格式**：与 `prompt-full.md` 一致，中文，客观陈述，不写角色扮演语气，不用表情符号。
5. **依据**：uni-app 相关的每个关键说法都要能在 uni-app 官方文档中找到；在 PR 描述的「依据」一节逐条列出链接。

## 验收标准

- 文件存在，0～12 节齐全。
- 第 4.14 节（废弃写法）中的每一项，在本文件的代码示例中都没有出现。
- PR 描述按 AGENTS.md 模板填写，「依据」一节完整。
- `npm run verify` 仍然通过（本任务不应影响它）。
