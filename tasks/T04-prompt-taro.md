# T04：Taro 专版提示词

## 目标

以 `prompts/wechat-miniprogram/prompt-full.md` 为蓝本，写一份面向 **Taro + React + TypeScript** 开发微信小程序的完整版提示词。平台规则（审核、隐私、支付、包体积、真机问题）保持一致，代码写法、生命周期、性能手段、工程配置换成 Taro 的方式。

## 交付范围

- 新增 `prompts/wechat-miniprogram/prompt-taro.md`

不要修改任何其他文件。

## 写作要求

1. **结构**：保留 `prompt-full.md` 的 0～12 节编号与标题顺序，方便对照；内容按 Taro 改写。不适用的小节写明「同原生版」并只列出差异，不要整段照抄。
2. **必须覆盖的 Taro 差异**（以 Taro 官方文档为准，版本号写成「以官方文档为准」，不要编造）：
   - 项目结构：`src/app.config.ts`、`src/pages/*/index.config.ts`（`definePageConfig`）、分包配置位置；
   - 生命周期 Hooks：`useLoad`、`useDidShow`、`useReachBottom`、`usePullDownRefresh`、`useShareAppMessage`、`useRouter` 等，与原生生命周期的对应关系；
   - API 调用：`Taro.request` 与拦截器、`Taro.login` 等；`Taro.xxx` 与 `wx.xxx` 的关系；
   - 性能：Taro 运行时与 setData 的关系；`CustomWrapper` 缩小更新范围；长列表使用虚拟列表组件；避免在高频事件中更新大状态；需要时混用原生页面或原生组件；
   - 样式：`pxtransform` 的单位换算规则、`designWidth` 配置，与 rpx 的关系；CSS Modules 的使用注意；
   - 只能用原生实现或需要额外处理的能力：worklet 动画 / Skyline、部分开放能力组件属性；
   - 编译产物与包体积：如何查看分析产物体积、按需引入、分包与独立分包配置。
3. **标准件**：把标准件 A（统一请求层）和 B（四态分页列表页）改写成 Taro 版，作为提示词中的代码示例。语义与原生版一致：并发请求共享一次登录、401 后只重放一次、错误文案统一、四态、路径级别的局部更新思路（在 React 中对应为不可变追加、列表项组件 memo 化）。在第 10 节开头注明：「本节代码为 Taro 写法示范，未纳入 reference/ 的自动化测试」。
4. **语气与格式**：与 `prompt-full.md` 一致，中文，客观陈述，不写角色扮演语气，不用表情符号。
5. **依据**：Taro 相关的每个关键说法（Hooks 名称、配置字段、组件名）都要能在 Taro 官方文档中找到；在 PR 描述的「依据」一节逐条列出链接。

## 验收标准

- 文件存在，0～12 节齐全。
- 第 4.14 节（废弃写法）中的每一项，在本文件的代码示例中都没有出现。
- PR 描述按 AGENTS.md 模板填写，「依据」一节完整。
- `npm run verify` 仍然通过（本任务不应影响它）。
