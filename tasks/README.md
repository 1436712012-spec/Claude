# 任务调度板

Claude 负责产品思路、架构、接口约定、UI 设计、任务卡与验收；Codex 负责按任务卡实现并提交 PR。Codex 的长期规则见根目录 [`AGENTS.md`](../AGENTS.md)。

## 打卡点（当前）

总体设计见 [`ARCHITECTURE.md`](../apps/photo-spots/docs/ARCHITECTURE.md)，界面规范见 [`UI.md`](../apps/photo-spots/docs/UI.md)。

| 批次 | 编号 | 任务 | 依赖 | 状态 |
|---|---|---|---|---|
| 一 | [P01](P01-server-content.md) | 服务骨架与内容下发 | 无 | 待派发 |
| 一 | [P04](P04-field-inbox.md) | 真机记录直接发到电脑 | 无 | 待派发 |
| 二 | [P02](P02-client-content.md) | 页面读取内容包 | P01 | 等 P01 |
| 二 | [P03](P03-outcomes-insight.md) | 现场结果回传与机位洞察 | P01 | 等 P01 |
| 二 | [P05](P05-admin-api.md) | 机位草稿与发布接口 | P01 | 等 P01 |
| 二 | [P06](P06-guides.md) | 攻略检索（YouTube 官方接口） | P01 | 等 P01 |
| 三 | [P08](P08-offline.md) | 离线可用 | P02 | 等 P02 |
| 三 | [P07](P07-ui-rollout.md) | 导入、实测、复盘三页套用新视觉规范 | P03、P04、P06 | 等依赖 |

同一批里的任务可以同时派发。第二批的四张卡都会往 `style.css`、`e2e/run.mjs` 追加内容，P02、P03、P06 还会改 `browse.ts` 的不同函数；合并时如有冲突，两边的内容都保留。

## 派发方式

### Codex 云端（chatgpt.com/codex）

1. 在 Codex 中连接 GitHub 仓库 `1436712012-spec/Claude`。
2. 环境选 Node.js 22，setup script 填写：
   ```bash
   cd apps/photo-spots && npm ci && npm run assets
   ```
   `npm run assets` 需要联网下载人体检测模型，请在环境设置里允许 setup 阶段联网。
3. 新建任务时，分支选择 `claude/vigilant-feynman-lwyyx3`，输入：
   ```text
   执行 tasks/P01-server-content.md
   ```
4. 同一批可以同时开多个任务。完成后在 Codex 中点击创建 PR，目标分支选 `claude/vigilant-feynman-lwyyx3`。

### Codex CLI（本地）

```bash
git clone https://github.com/1436712012-spec/Claude.git && cd Claude
git checkout claude/vigilant-feynman-lwyyx3
cd apps/photo-spots && npm ci && npm run assets && cd -
codex "执行 tasks/P01-server-content.md"
```

## 验收流程

PR 提交后告诉 Claude「验收 P01」或直接给出 PR 编号。Claude 会：

1. 拉取 PR 分支，运行 `npm run verify` 与任务卡点名的端到端场景；
2. 对照任务卡逐条检查交付范围与测试场景；
3. 故意改坏关键逻辑，确认测试会失败，避免测试只是走过场；
4. 界面类任务按 `docs/UI.md` 末尾的清单看截图；
5. 给出「通过」或带具体修改意见的「退回」，退回意见可以直接粘贴给 Codex 继续修改。

## 小程序提示词（已完成）

| 编号 | 任务 | 类型 | 依赖 | 可并行 |
|---|---|---|---|---|
| [T01](T01-privacy-popup.md) | 标准件 C：隐私授权弹窗组件 | 代码 + 测试 | 无 | 是 |
| [T02](T02-wxpay.md) | 标准件 D：微信支付闭环（前端 + 服务端） | 代码 + 测试 | 无 | 是 |
| [T03](T03-nav-bar.md) | 标准件 E：自定义导航栏组件 | 代码 + 测试 | 无 | 是 |
| [T04](T04-prompt-taro.md) | Taro 专版提示词 | 文档 | 无 | 是 |
| [T05](T05-prompt-uniapp.md) | uni-app 专版提示词 | 文档 | 无 | 是 |
| [T06](T06-integration.md) | 集成收尾 | 文档 | T01～T05 合并后 | 否 |

T01～T03 各自修改 `prompt-full.md` 中不同的插槽，插槽之间隔着不变的标题行，并行合并时不会冲突。

### 状态

| 编号 | 状态 | 提交 | 备注 |
|---|---|---|---|
| T01 | 已完成（Claude 实现） | `7b86751` | 9 个测试 |
| T02 | 已完成（Claude 实现） | `17ea611` | 16 个测试；8 种变异全部被发现 |
| T03 | 已完成（Claude 实现） | `26f02fc` | 8 个测试 |
| T04 | 已完成（Claude 实现） | `719b3d1` | 调整：平台规则压缩后完整保留，不写「同原生版」，保证提示词可独立使用 |
| T05 | 已完成（Claude 实现） | `4f7d0fa` | 同 T04 的调整；修正 v-html 在 Vue 3 中会编译为 rich-text |
| T06 | 已完成（Claude 实现） | 本次提交 | 一致性检查扩展到 server/；完整版补充标准件交叉引用 |
