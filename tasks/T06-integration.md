# T06：集成收尾（在 T01～T05 全部合并之后执行）

## 目标

把并行任务的成果整合成一致的交付：更新索引与说明、清理残留插槽、同步精简版要点。

## 交付范围

- 修改 `README.md`（仓库根目录）
- 修改 `prompts/wechat-miniprogram/README.md`
- 修改 `prompts/wechat-miniprogram/prompt-full.md`：只允许删除残留的 `<!-- slot:... -->` 行
- 修改 `prompts/wechat-miniprogram/prompt-lite.md`

## 要求

1. 检查 `prompt-full.md` 中是否还有 `<!-- slot:` 残留。有残留说明对应任务未完成：删除该插槽行和它上方的空标题，并在 PR 描述的「需要 Claude 决策」一节列出。
2. `prompts/wechat-miniprogram/README.md`：
   - 文件表加入 `prompt-taro.md`、`prompt-uniapp.md`（存在时），注明标准件未纳入自动化测试；
   - 「标准件的验证」一节列出全部标准件（A～E）及各自能力；
   - 测试数量写成运行 `npm run verify` 后的实际数字；
   - 用 Python 统计各提示词文件的实际字符数（`len(open(f, encoding='utf-8').read())`），更新表中的规模。
3. 根目录 `README.md`：在提示词表中补充 Taro 版与 uni-app 版的说明。
4. `prompt-lite.md`：在不超过 2000 字符的前提下，补充隐私弹窗接管、支付以后端确认为准、自定义导航栏兜底这三条要点。用 Python 统计字符数并写进 PR 描述。

## 验收标准

- `npm run verify` 通过。
- `grep -n "slot:" prompts/wechat-miniprogram/prompt-full.md` 无输出。
- README 中的数字与实际运行结果一致。
- PR 描述按 AGENTS.md 模板填写。
