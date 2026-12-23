# AGENTS.md

本仓库由 Claude 负责产品思路、架构、接口约定、UI 设计与验收，Codex 负责按任务卡实现后端与其余部分。开始任何工作前先读完本文件。

仓库里有两个互相独立的项目，任务编号的首字母说明属于哪一个：

| 编号 | 项目 | 目录 |
|---|---|---|
| `Pxx` | 最美拍照打卡点 | `apps/photo-spots/` |
| `Txx` | 微信小程序提示词 | `prompts/wechat-miniprogram/` |

## 你的工作方式

1. 用户会让你「执行 tasks/P01-*.md」或「执行 tasks/T01-*.md」。完整读完那张任务卡，只做卡片「交付范围」中列出的事。
2. 卡片里写明「不要修改」的文件，一个字都不要改；需要改动范围外的文件时，在 PR 描述的「需要 Claude 决策」一节说明，不要自行修改。
3. 实现完成后必须运行验证，全部通过才能提交（见下文）。
4. 按下方模板撰写 PR 描述。

## 验证命令

### 打卡点（Pxx）

需要 Node.js 22（`.ts` 文件由 Node 直接运行，不需要编译）。

```bash
cd apps/photo-spots
npm ci              # 首次或依赖变化时
npm run verify      # 类型检查 + 单元测试 + 现场记录回归
npm run assets      # 端到端测试前运行一次，下载人体检测模型
npm run e2e -- --only <场景>   # 只跑任务卡点名的场景；设置不同的 E2E_PORT 可以并行
```

端到端测试需要 Playwright、ffmpeg 与 curl。环境里没有时，在 PR 的「验证结果」中写明哪些场景没有跑，不要写成已通过；Claude 验收时会补跑。

### 小程序提示词（Txx）

```bash
cd prompts/wechat-miniprogram/reference
npm ci            # 首次或依赖变化时
npm run sync      # 修改了 reference/ 下的源码后，把代码写回 prompt-full.md
npm run verify    # 类型检查 + 全部测试 + 提示词与源码一致性检查
```

Taro 版与 uni-app 版各有自己的验证包，修改 `prompt-taro.md` 或 `prompt-uniapp.md` 时，在 `reference-taro/` 或 `reference-uniapp/` 目录下运行同名命令。

### 通用要求

- `verify` 必须以退出码 0 结束。
- 不得删除、跳过或放宽已有测试来让验证通过。
- 不得新增依赖。确有必要时在 PR 描述中说明理由，由 Claude 决定。

## 代码约定：打卡点

- TypeScript 严格模式，且必须能被 Node 直接运行：不用 `enum`、`namespace`、构造函数参数属性，导入写完整的 `.ts` 扩展名，只用于类型的导入写 `import type`。
- 接口类型、路径、限制与错误码只从 `src/contract/api.ts` 引入，不另写一份，也不修改它。
- `src/engine/` 是纯计算，不得引用浏览器或 Node 接口；任务卡没有点名时不修改。
- 时间、网络、存储通过参数注入，测试里不依赖真实时钟与网络。
- 来自网络、请求体、缓存与文件的数据一律当作不可信：先校验再使用；写入页面时用文本节点，不用 `innerHTML`。
- 不在日志与错误信息里输出密钥、来源地址与用户数据。
- 界面按 `docs/UI.md` 实现；规范没有覆盖到的，沿用首页与机位卡的做法，不自行发明新的样式。
- 注释用中文，解释「为什么」；标识符用英文。每个源文件开头用一两行注释说明它负责什么。
- 测试放在 `test/<名称>.test.ts`，使用 `node:test` 与 `node:assert/strict`。

## 代码约定：小程序提示词

- 小程序代码放在 `prompts/wechat-miniprogram/reference/miniprogram/`，TypeScript 严格模式，类型来自 `miniprogram-api-typings`。
- 服务端示例代码放在 `prompts/wechat-miniprogram/reference/server/`：Node.js CommonJS，只用内置模块，用 JSDoc 标注类型。
- 每个源文件第一行用注释标注路径，格式与现有文件一致：`// 路径: miniprogram/...`、`<!-- 路径: ... -->`、`/* 路径: ... */`。JSON 文件不能写注释，在 `prompt-full.md` 中把路径写在代码块的上一行，格式为 `` `miniprogram/...` ``。
- 风格以现有的 `miniprogram/utils/request.ts` 和 `miniprogram/pages/order-list/` 为基准：注释用中文，解释「为什么」；标识符用英文。
- 必须遵守 `prompt-full.md` 第 3 节「代码输出契约」和第 5 节「真机避坑库」。本仓库的代码就是给 AI 做示范的，不能违反提示词自己的规则。
- 测试放在 `reference/test/<名称>.test.js`，使用 `node:test` 与 `node:assert/strict`，在模拟的 `wx` / `Component` 环境中运行。模拟工具写在你自己的测试文件里，不要新建共享的 helper 文件，以免与并行任务冲突。
- 测试要验证行为，而不只是验证函数存在：覆盖正常路径、失败路径和边界情况。

## 文档约定

- 提示词文件（`prompt-*.md`）是交给 AI 的正式文本：中文，客观陈述，不写角色扮演语气，不用表情符号。
- 涉及平台限制、版本号、价格、审核规则的说法，必须有官方文档依据；拿不准的写「以官方文档为准」，不要编造数值。
- 修改 `prompt-full.md` 时，只替换任务卡指定的插槽行（如 `<!-- slot:T01 ... -->`），不要改动插槽之外的内容。

## 提交与 PR

- 分支名：`codex/<任务编号>-<英文短名>`，例如 `codex/P01-server-content`。
- 提交信息用中文，第一行写 `<任务编号>: <做了什么>`。
- PR 描述模板：

```markdown
## 任务
<编号>：<标题>

## 交付内容
- <文件>：<作用>

## 验证结果
<粘贴 npm run verify 输出的最后 15 行，必须包含 tests / pass / fail 统计与一致性检查结果>

## 自查
- [ ] 只修改了任务卡「交付范围」内的文件
- [ ] 没有删除或放宽已有测试
- [ ] 没有新增依赖
- [ ] 代码符合对应项目的「代码约定」（Txx 另需符合 prompt-full.md 第 3、5 节）
- [ ] 任务卡「必须覆盖的测试场景」逐条都有对应的测试

## 依据
<文档类任务与接入外部平台的任务必填：列出关键说法对应的官方文档链接与核对日期>

## 需要 Claude 决策
<没有就写「无」>
```
