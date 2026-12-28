# V0.9.0 · WeaveFE Studio 作品集门户

> 历史版本说明：自 V0.9.1 起 Pages 已增加 Agent 浏览器模拟与 CLI 命令回放，当前运行边界见 [在线体验指南](ONLINE_EXPERIENCE.md)。原 CI 与发布命令继续适用。

## 定位

WeaveFE 是面向 AI 研发的前端工程工具链，Studio 是示例应用、组件运行生态、Agent SDK 和工程交付的展示环境。门户把已有能力串联起来，不新增独立前端应用、不重建现有应用、不修改 CI 工作流和质量规则。

- 在线：业务后台（示例数据）、组件工作台、工程工作台。
- 本地：CLI 与 MCP、Agent SDK HTTP/SSE 模拟服务（非真实 Agent 后端）、外部 Agent Benchmark。
- 验证证据：来自当前整套制品的 Git HEAD、Run ID、任务数与 SHA-256 清单。Actions 模式可链接原始运行，本地模式不伪装远程证据。
- 工具包：根据当前项目依赖声明显示精确版本和消费方式。保留 0.7.0 本地 tarball，公网 npm 发布不阻塞门户。
- Benchmark：本版本不把历史报告粘贴数据当作完整归档证据，也不展示未经核验的收益；后续独立整理。

## 实现机制

```text
原有 CI plan / run / gate
  → scripts/prepare-pages.mjs（重新核验 Gate，复制已验证应用制品）
  → scripts/portfolio-page.mjs（纯静态 HTML、当前制品身份与工具依赖声明）
  → index.html + engineering-evidence.json + 三个应用
  → release.json（包含根 index.html 的大小和 SHA-256）
  → scripts/smoke-pages.mjs（仓库子路径、在线入口、移动端、证据校验）
  → 已有 GitHub Actions Pages 发布流程（显式勾选）
```

入口不请求外部资源，没有额外运行时依赖。门户不是一个独立的门禁，不能单独以渲染结果证明真实 CI 或发布。

## 本地验证（PowerShell）

应用增量后，在 weavefe-studio 根目录运行：

```powershell
node scripts/verify-tooling.mjs
pnpm install --frozen-lockfile
pnpm test:publication
pnpm verify
pnpm --dir apps/agent-console exec playwright install chromium
```

原有 CI 要求干净 Git HEAD，请先检查并提交增量：

```powershell
git status --short
git add README.md docs/PORTFOLIO.md package.json scripts/portfolio-page.mjs scripts/prepare-pages.mjs scripts/preview-pages.mjs scripts/smoke-pages.mjs tests/portfolio-page.test.mjs
git commit -m "feat(studio): 整合 AI 前端工程作品集门户"
pnpm exec weavefe ci run --base HEAD^ --full --concurrency 2 --json
```

复制实际运行生成的 runId：

```powershell
$RunId = "<实际 runId>"
node scripts/prepare-pages.mjs --run-id $RunId
node scripts/smoke-pages.mjs $RunId
node scripts/preview-pages.mjs $RunId
```

打开 http://127.0.0.1:4178/weavefe-studio/ 。已有同 ID 的 Pages 输出禁止覆盖；需要重新运行全量 CI。单独 `pnpm dev` 仍启动管理后台。

## 远程与面试展示

自行推送，确认 Actions 中完整 CI、Pages 组装与 Browser Smoke 成功。若需发布，再手动 Run workflow，选择 main 并勾选 publish_pages，等待 deploy 与线上摘要核验。无需修改 Pages 配置或新增权限。

- 30 秒：门户首屏理解项目定位、工具包真实版本和制品来源。
- 3 分钟：打开后台、组件工作台与工程工作台；通过架构区讲清知识、执行和验证的边界。
- 15 分钟：查看 CI Task DAG、质量实测、release.json 与原始 Actions；本地启动 Agent 控制台，说明何为模拟服务。源码链接用于深入阅读当前工程。Benchmark 归档和 npm 公开发布留待证据完成。

当前不展示生产 RUM、真实 Agent 线上运行或未经核验的 npm 发布。

## V0.9.2 · 真实 Benchmark 证据入口

新增 `benchmark/` 和 `benchmark-evidence.json`，与现有门禁制品和发布清单一起生成。只从已归档的本地实验公开投影加载；不将 fixture、历史 HTML 或人工截图冒充原始证据。具体导入步骤见 [BENCHMARK_EVIDENCE.md](BENCHMARK_EVIDENCE.md)。

## V0.9.3 · 技术案例与源码讲解

新增 `cases/`、`casebook-evidence.json`。技术案例通过已核验的工程、CLI、质量和 Benchmark 投影展示结果，讲解源码固定到已公开的历史版本；当前发布身份、实验基线和历史 Pages 部署严格区分。详见 [技术案例与面试讲解手册](CASEBOOK.md)。
