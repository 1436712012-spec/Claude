# 任务调度板

Claude 负责拆解任务、编写任务卡和验收；Codex 负责按任务卡实现并提交 PR。Codex 的长期规则见根目录 [`AGENTS.md`](../AGENTS.md)。

## 任务一览

| 编号 | 任务 | 类型 | 依赖 | 可并行 |
|---|---|---|---|---|
| [T01](T01-privacy-popup.md) | 标准件 C：隐私授权弹窗组件 | 代码 + 测试 | 无 | 是 |
| [T02](T02-wxpay.md) | 标准件 D：微信支付闭环（前端 + 服务端） | 代码 + 测试 | 无 | 是 |
| [T03](T03-nav-bar.md) | 标准件 E：自定义导航栏组件 | 代码 + 测试 | 无 | 是 |
| [T04](T04-prompt-taro.md) | Taro 专版提示词 | 文档 | 无 | 是 |
| [T05](T05-prompt-uniapp.md) | uni-app 专版提示词 | 文档 | 无 | 是 |
| [T06](T06-integration.md) | 集成收尾 | 文档 | T01～T05 合并后 | 否 |

T01～T03 各自修改 `prompt-full.md` 中不同的插槽，插槽之间隔着不变的标题行，并行合并时不会冲突。

## 派发方式

### Codex 云端（chatgpt.com/codex）

1. 在 Codex 中连接 GitHub 仓库 `1436712012-spec/Claude`。
2. 环境的 setup script 填写：
   ```bash
   cd prompts/wechat-miniprogram/reference && npm ci
   ```
3. 新建任务时，分支选择 `claude/vigilant-feynman-lwyyx3`，输入：
   ```text
   执行 tasks/T01-privacy-popup.md
   ```
4. T01～T05 可以同时开 5 个任务。完成后在 Codex 中点击创建 PR。

### Codex CLI（本地）

```bash
git clone https://github.com/1436712012-spec/Claude.git && cd Claude
git checkout claude/vigilant-feynman-lwyyx3
cd prompts/wechat-miniprogram/reference && npm ci && cd -
codex "执行 tasks/T01-privacy-popup.md"
```

## 验收流程

PR 提交后告诉 Claude「验收 T01」或直接给出 PR 编号。Claude 会：

1. 拉取 PR 分支，运行 `npm run verify`；
2. 对照任务卡逐条检查交付范围、测试场景和提示词插槽；
3. 重点审查易错点（授权时机、签名串格式、兜底逻辑、是否违反提示词自身规则）；
4. 给出「通过」或带具体修改意见的「退回」，退回意见可以直接粘贴给 Codex 继续修改。

## 状态

| 编号 | 状态 | 提交 | 备注 |
|---|---|---|---|
| T01 | 已完成（Claude 实现） | `7b86751` | 9 个测试 |
| T02 | 已完成（Claude 实现） | `17ea611` | 16 个测试；8 种变异全部被发现 |
| T03 | 已完成（Claude 实现） | `26f02fc` | 8 个测试 |
| T04 | 已完成（Claude 实现） | `719b3d1` | 调整：平台规则压缩后完整保留，不写「同原生版」，保证提示词可独立使用 |
| T05 | 已完成（Claude 实现） | `4f7d0fa` | 同 T04 的调整；修正 v-html 在 Vue 3 中会编译为 rich-text |
| T06 | 已完成（Claude 实现） | 本次提交 | 一致性检查扩展到 server/；完整版补充标准件交叉引用 |
