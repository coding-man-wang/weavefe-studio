# V0.9.1 · 在线工程能力体验

## 1. 为什么这样设计

GitHub Pages 是静态托管，不能运行 Vite HTTP 中间件、终端或真实模型。作品集需要同时展示真实 SDK 的交互能力与真实 CLI 工程能力，但不能把模拟后端或固定回放误称为实际 AI 研发。

| 入口 | 实际运行 | 不执行 |
|---|---|---|
| /agent/ | SDK 的 HttpTransport、SSE 解码、AgentClient、归约器、Vue 绑定和审批面板；Fetch Response + ReadableStream 内存适配 | 网络 API、模型、真实仓库操作、真实测试命令 |
| /cli/ | 4 个固定只读 CLI 命令在 release 组装阶段实际执行；浏览器展开其公开投影 | 任意终端命令、动态查询访问者仓库、文件写入 |
| pnpm dev:agent | 真实本地 HTTP/SSE 请求，同一协议演示引擎 | 真实模型、生产后端及文件操作 |

## 2. SDK 双模式

```text
Agent UI / useAgentRun
  → AgentClient → HttpTransport → SSE decode → event reducer
                    │
                    ├─ Vite dev：真实 HTTP/SSE → server/demo.ts
                    └─ Pages 构建：注入内存 fetcher
                                   ↓
                         shared/demo-engine.ts
                   固定事件 / 提案身份 / 日志 / 幂等 / 重连
```

两条路径共用一个演示引擎，不重写 SDK 状态机、不直接给 UI 设置任务终态。SDK 只消费合法事件，审批仍绑定提案 ID、digest、revision 与 cursor。SHA-256 与随机 ID 通过 Web Crypto 计算；Pages HTTPS 或 localhost/127.0.0.1 安全上下文可用。

开发服务器默认 HTTP；构建产物默认内存模拟。仅 loopback 根路径的 Vite preview 可显式指定 `/?transport=http`，保证本地浏览器测试仍真实访问 HTTP；Pages 子路径始终使用内存模拟（即使 URL 指定 http）。`pnpm dev:agent` 也可用 `/?transport=browser` 开发内存模式。无自动网络失败降级。

体验场景：
- 正常审批：查看两个固定文件的模拟 Diff，批准后观察 apply/verify 及完成。拒绝则明确失败。
- 断连：流在序号 4 后中断，真实 SDK 自动按游标重放，不创建新任务。
- 验证失败：批准后进入固定失败测试结果，不能显示成功。
- 暂停观察只停止读取事件，不取消任务；恢复从游标继续。取消产生 terminal 事件。
- 输入 runId 可重放同一演示；内存模式刷新后全部清除、不同页面不共享；不写 localStorage、不上传任务或用户选择的 inspect 文件。
- 工件检查仅在本机解析结构与身份，不证明运行真实性，不能恢复真实后端。

原 Node HTTP 适配器保留跨站 POST 拒绝、请求体上限、SSE 传输与断开清理；有限固定演示最多 50 次运行，非生产调度服务。

## 3. CLI 实验室

```text
干净 Git HEAD + 已通过全量 Gate
  → captureCliEvidence
  → 子进程运行锁定 CLI（固定 argv，不使用 shell）
  → 组件查询 / 契约 / dry-run / 架构
  → 结构校验 + 公开字段白名单
  → cli-evidence.json + cli/index.html
  → release.json 哈希清单
  → Pages 浏览器验收与已有逐文件发布校验
```

捕获前后检查 Git HEAD 和干净工作区；命令失败或输出结构异常则组装失败。四个命令均由维护者代码固定，浏览器只能选择回放。展示退出码、提交、Run ID、时间、实际公开结果。生成预览的绝对路径转换为固定项目相对路径；不公开原始日志、堆栈、机器路径或任意环境变量。组件描述来自工程公开契约，HTML 输出转义。公开投影不是签名，真实性仍依赖可信的 CI/CD 来源。若用户未来真的新增 customers 模块或替换 FilterBar，需要同步调整这个固定演示案例。

## 4. 验证与使用（PowerShell）

在 Studio 根目录应用增量：
```powershell
node scripts/verify-tooling.mjs
pnpm install --frozen-lockfile
pnpm test:publication
pnpm verify
pnpm --dir apps/agent-console exec playwright install chromium
```

检查并提交此次增量，按原流程在干净工作区执行：
```powershell
pnpm exec weavefe ci run --base HEAD^ --full --concurrency 2 --json
$RunId = "<实际 runId>"
node scripts/prepare-pages.mjs --run-id $RunId
node scripts/smoke-pages.mjs $RunId
node scripts/preview-pages.mjs $RunId
```

访问 `http://127.0.0.1:4178/weavefe-studio/`，在门户点击 Agent 控制台、CLI 实验室。Smoke 保留原有证据篡改校验，并检查四个命令回放等于公开 JSON、Agent 正常/断连拒绝/失败、重放、刷新隔离及不发出 API 请求。

独立预览 ZIP 可解压到单独目录，使用 `python -m http.server 4178 --bind 127.0.0.1`。不是源码增量，禁止覆盖源仓。

## 5. 远程发布与后续边界

不修改现有 CI workflow、工程规则、包版本、锁文件或 npm 注册策略。自行推送，等待全量门禁与 Pages Browser Smoke，再手动勾选 publish_pages 发布并等待线上逐文件校验。Benchmark 原始证据归档、真实 Agent 后端和公网 npm 发布不在本次范围。
