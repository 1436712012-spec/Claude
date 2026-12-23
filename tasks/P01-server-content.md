# P01：内容服务骨架与内容下发

## 目标

建立 `apps/photo-spots/server/`：一个用 Node 22 内置模块实现的 HTTP 服务，把机位内容存进 SQLite，并以整包形式下发。后续任务（P03、P05、P06）都在这个骨架上各自填一个路由文件。

先读：`apps/photo-spots/docs/ARCHITECTURE.md`、`apps/photo-spots/src/contract/api.ts`。

## 交付范围（只允许新增或修改这些文件）

- 新增 `apps/photo-spots/server/**`
- 新增 `apps/photo-spots/test/server-content.test.ts`
- 修改 `apps/photo-spots/package.json`：只在 `scripts` 中增加 `server` 与 `server:seed`
- 修改 `apps/photo-spots/tsconfig.json`：`include` 增加 `server`
- 修改 `apps/photo-spots/.gitignore`：忽略数据库文件目录 `server/data/`

不要修改：`src/contract/api.ts`、`src/engine/`、`src/data/`、已有测试。

## 目录约定

```
server/
  main.ts            读取环境变量、打开数据库、监听端口、处理退出信号
  app.ts             createApp({ store, now, adminToken }) → (req, res) => void，不监听端口，供测试使用
  http.ts            路由匹配、JSON 读写、错误转换、请求体限长
  store/
    open.ts          打开数据库、执行迁移
    content.ts       内容相关的全部 SQL
  migrations/
    001-content.sql
  routes/
    content.ts       GET /v1/bundle
    outcomes.ts      占位，P03 填写
    admin.ts         占位，P05 填写
    guides.ts        占位，P06 填写
  seed.ts            把 src/data/spots.ts 写入空数据库
```

占位路由要注册好 `ENDPOINTS` 中属于它的路径，统一返回 501 `not_implemented`，让后续任务只改自己的文件。

## 功能要求

1. **启动**：`npm run server`。环境变量：`PORT`（默认 8787）、`HOST`（默认 `127.0.0.1`，不默认对外开放）、`DATA_DIR`（默认 `server/data`）、`ADMIN_TOKEN`（可选）。启动后打印监听地址。
2. **迁移**：按文件名顺序执行 `migrations/*.sql`，用一张表记录已执行的文件名；每个文件在一个事务里执行，失败时整个文件回滚并以非零退出码结束。重复启动不重复执行。编号预留：`010` 给 P03，`020` 给 P05，`030` 给 P06。
3. **存储**：景点一行一条，机位一行一条，机位保留全部历史版本（`card_id` + `revision` 唯一）。机位内容以 JSON 文本存储，不拆成列。开启外键与 WAL。所有 SQL 只出现在 `server/store/`，一律使用参数绑定。
4. **初始数据**：`npm run server:seed` 把 `SPOTS` 写入空库，每张机位 `revision` 为 1，`evidence` 为 `{ level: 'sketch', verifiedAt: null }`。库里已有内容时不做任何修改，提示后以退出码 0 结束。数据库为空时启动服务，自动执行一次。
5. **`GET /v1/bundle`**：返回 `ContentBundle`，每张机位取最新已发布版本，景点与机位的顺序和 `SPOTS` 一致。
   - `version` 按约定计算：对象键按字典序递归排序后序列化，取 SHA-256 前 16 位十六进制。同样的内容必须得到同样的指纹，与写入顺序无关。
   - 响应头 `ETag: "<version>"`、`Cache-Control: no-cache`。请求带匹配的 `If-None-Match`（包括 `W/` 前缀与多个值）时返回 304 且没有响应体。
6. **HTTP 层**：
   - 错误一律是 `ErrorBody`，状态码取自 `ERROR_STATUS`。未知路径 404，路径存在但方法不对 405 并带 `Allow` 头。
   - 未捕获的异常返回 500 `internal`，`message` 固定为「服务内部错误」，细节只写日志，不返回给客户端。
   - 读取请求体时边读边计数，超过上限立刻停止并返回 413。JSON 解析失败返回 400。
   - 路径参数用 `decodeURIComponent` 解码，解码失败返回 400。
   - 每个请求记一行日志：方法、路径、状态码、耗时。不记录来源地址与请求体。
7. **鉴权**：`http.ts` 提供 `requireAdmin`，校验 `Authorization: Bearer <ADMIN_TOKEN>`，用 `crypto.timingSafeEqual` 比较（先各自取哈希，避免长度不同时抛错）。没有配置 `ADMIN_TOKEN` 时，所有编辑接口返回 401，不能因为没配置就放行。
8. **退出**：收到 `SIGINT` / `SIGTERM` 时停止接收新请求，等在途请求结束后关闭数据库；5 秒后仍未结束则强制退出。

## 必须覆盖的测试场景

测试用 `createApp` 加临时目录里的数据库，监听随机端口，用内置 `fetch` 请求。

- 首次请求返回全部 3 个景点 9 张机位；去掉 `revision` 与 `evidence` 后与 `SPOTS` 深度相等
- 带正确的 `If-None-Match` 返回 304 且响应体为空；内容变化后同一个标识返回 200
- 两个内容相同但写入顺序不同的数据库，`version` 相同
- 迁移重复执行无副作用；故意放一个有语法错误的迁移，已执行的部分被回滚
- 种子重复执行不产生新版本
- 未知路径 404、方法不对 405 带 `Allow`、三个占位路由返回 501
- 路由内部抛错时返回 500，响应体不含异常信息
- 未配置 `ADMIN_TOKEN` 时编辑接口返回 401；令牌错误返回 401；令牌正确时到达占位路由（501）
- 请求体超限返回 413（用一个临时注册的测试路由）

## 验收标准

- `npm run verify` 通过，已有测试数量不减少。
- 删除 `server/data` 后 `npm run server`，`curl http://127.0.0.1:8787/v1/bundle` 能得到完整内容。
- 没有新增依赖。`node:sqlite` 在 Node 22 会打印实验特性提示，属于正常现象，不要用参数屏蔽全部警告。
