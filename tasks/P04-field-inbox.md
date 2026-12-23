# P04：真机记录直接发到电脑

## 目标

现在真机实测要在手机上导出文件，再想办法传到电脑。改为：`npm run field` 启动的服务同时收件，手机做完一段动作，记录自动落到电脑上，并在终端里立刻打印判定结论。

没有依赖，可以立即开始。先读：`README.md` 的「真机实测」与「回归集」、`docs/UI.md`（「发到电脑」一节）。以下路径都在 `apps/photo-spots/` 下。

## 交付范围

- 修改 `scripts/field.mjs`；新增 `scripts/field-inbox.ts`（收件与判定，便于单独测试）
- 新增 `src/platform/field-link.ts`、`test/field-inbox.test.ts`
- 修改 `src/ui/pages/field.ts`、`src/platform/field-store.ts`（记录是否已发送）、`src/ui/style.css`
- 修改 `.gitignore`：忽略 `traces/inbox/`
- 修改 `e2e/run.mjs`：增加场景 `field-inbox`
- 修改 `README.md`：只改「真机实测」一节

不要修改：`src/engine/`、`traces/baseline.json`、已有的 `field` 场景。

## 功能要求

1. **访问口令**：每次启动生成一个随机口令（至少 16 字节，base64url），印在地址里：`https://<ip>:5443/?k=<口令>#/field`。局域网里的其他人不知道口令就不能写入电脑。页面读到后存 `sessionStorage`，并用 `history.replaceState` 从地址栏去掉，避免截图或分享时泄露。
2. **接口**（由 `field.mjs` 以 Vite 插件的中间件提供，不出现在普通的 `npm run dev` 与生产构建里），两者都要求请求头 `X-Field-Key`，用 `crypto.timingSafeEqual` 比较：
   - `GET /field/inbox` → 204，用来探测是否可用
   - `POST /field/inbox?name=<文件名>`，请求体为 `.pstrace` 或 `.json` 原始字节 → 201 `{ name, verdict }`；`verdict` 是一行判定结论，无法判定时为 `null`
3. **写文件的安全要求**：
   - 只接受匹配 `^[A-Za-z0-9._-]{1,120}\.(pstrace|json)$` 的文件名，且不能以点开头；最终路径必须在 `traces/inbox/` 之内。
   - 单个文件上限 24 MB，边收边计数，超过立即断开并删除半截文件。先写临时文件再改名。
   - 同名文件内容相同时视为重发，返回 200；内容不同时在名字后加序号，不覆盖。
   - `.pstrace` 必须能被 `parseTrace` 解析，否则返回 422 且不留文件。解压后的大小也要设上限（128 MB），防止很小的压缩包撑爆内存。
   - 收件目录总量上限 500 MB，超过返回 507 并提示清理。
4. **终端输出**：每收到一份记录，用现有的 `replay` 与 `judgeDrill` 判定并打印，例如：
   ```
   收到 sweep-iphone-1643.pstrace（182 KB）
     从左边扫过来：通过；4.5 秒锁定，误差 0.6°
   ```
   不通过时逐条列出没通过的项。判定失败不影响文件保存。
5. **页面**：进入实测页时探测一次（1.5 秒超时）。可用时按 `docs/UI.md` 改变按钮；每段动作结束并保存到本机后自动发送，失败时保留「未发送」状态并可以手动重试。体检报告在全部发送后一并发出。探测不到时页面与现在完全相同。
6. **不改变本机保存**：发送成功后手机上的记录仍然保留，由用户自己清空。

## 必须覆盖的测试场景

- 口令缺失、错误都返回 401，且没有写入任何文件
- 文件名为 `../x.pstrace`、`..%2fx.pstrace`、`/etc/x.json`、`.hidden.json`、带空字节、超长：都返回 400，收件目录之外没有新文件
- 超过大小上限时返回 413，没有残留临时文件
- 解压后超限、内容损坏返回 422，没有残留
- 同名同内容、同名不同内容
- 用 `traces/` 里现有的合成记录发送，返回的结论与 `npm run regress` 的判定一致
- 端到端 `field-inbox`：手机页做完一段后电脑目录里出现文件，页面显示「已发到电脑」；中途停掉服务时显示未发送，本机记录仍在

## 验收标准

- `npm run verify` 通过；`npm run e2e` 的 `field`（未修改）与 `field-inbox` 通过。
- `npm run build` 的产物里搜不到 `/field/inbox` 的服务端实现。
