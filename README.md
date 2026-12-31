# WeaveFE Studio · V0.7.0

WeaveFE Vue 后台管理工程模板。示例使用本地模拟订单数据，无需启动后端。

## 本地运行

1. 使用 Node.js 22.13 或以上版本、与 packageManager 字段一致的 pnpm 版本；在根目录执行 `pnpm install`。
2. 执行 `pnpm dev`，打开业务后台；另一个终端运行 `pnpm dev:workbench` 打开组件工作台。
3. 执行 `pnpm verify`，依次完成代码规范、类型、架构、组件契约、单元测试和构建检查。
4. 执行 `pnpm context`，生成可重新构建的源码索引。
5. 使用 `pnpm exec weavefe generate feature users --app admin --dry-run --json` 预览新模块，或根据 AGENTS.md 的约定直接创建源码。
6. 启用持续集成（CI）之前，请提交首次安装生成的 pnpm-lock.yaml 与 .weavefe-tooling/weavefe-cli-0.7.0.tgz（本地构建的 npm 安装包，尚未发布到仓库）。

不要直接编辑生成的 .weavefe/index.json。模块会自动发现，使用模块生成器是可选的。

## 组件复用

- `pnpm check:components`：验证清单、公开入口和 Vue 源码。
- `pnpm components search "订单 筛选" --json`：发现候选组件。
- `pnpm components inspect filter-bar --json`：检查组件属性和事件。
- 从公开包 `@weavefe-studio/ui` 导入组件，不直接访问其他应用源码。
- 新增组件需在 packages/ui/src 中添加内联 TS SFC、公开导出并同步 registry.json。工作台消费同一份清单；组件契约检查通过后再使用。

## Agent 控制台（本地演示）

- `pnpm dev:agent` 启动 Vite + 本地 HTTP/SSE 模拟服务；不需要 API Key、不操作真实仓库。
- 选择正常审批、断流自动重连或验证失败场景；可暂停观察、恢复、拒绝和取消。
- 使用 FE-Agent 工件检查导入 harness_v1_7 inspect JSON，只有只读结构校验与事实展示。
- 三个独立 SDK 位于 .weavefe-tooling 内的 npm 包，需和 CLI tarball 一并提交锁文件；正式部署需实现真实后端协议及认证和授权。


## 增量 CI/CD

先安装依赖，初始化 Git 仓库并提交全部源码、pnpm-lock.yaml 和四个 .weavefe-tooling 安装包。后续提交变更再分析（不自动提交用户代码）。

- pnpm exec weavefe ci changes / impact / plan --base HEAD^：只读分析。
- pnpm exec weavefe ci run --base HEAD^：执行实际验证，输出运行 ID 和 report.html。
- pnpm exec weavefe ci gate --run-id <RUN_ID>：重新核验版本、任务、日志和制品。
- 首次需全量验证时执行 pnpm --dir apps/agent-console exec playwright install chromium，Linux CI 使用 --with-deps；然后 pnpm exec weavefe ci run --full。未安装浏览器时，必要浏览器任务失败阻断。
- 完整制品可以执行 pnpm exec weavefe ci promote --run-id <RUN_ID> --environment test，再提升 staging；只操作 .weavefe/ci/environments/，不会部署真实服务器。
- .github/workflows/ci.yml 默认 PR 增量、push / 手动触发全量；staging 环境需要仓库管理员自行配置审批。报告和制品由 CI 上传。分支保护需自行配置。

## Quality Workbench

安装浏览器：pnpm --dir apps/agent-console exec playwright install chromium；构建：pnpm --dir apps/admin build；测量：pnpm quality。打开命令输出的 report.html。默认报告 axe 可访问性观察，配置 maxA11yViolations 可启用硬门禁。

## V0.8.1 · 远程工程交付

保留 WeaveFE V0.7.0 CLI/SDK 安装包与既有验证规则。GitHub Actions 的 PR 为实际合并候选验证，主分支推送为完整验证。CI 会在安装前校验四个本地 tarball 已被 Git 跟踪、且与冻结锁文件 SHA-512 一致。暂不发布 npm。

完整验证通过后，流水线从经过门禁校验的原始构建产物组装 Pages 目录，并使用真实 Chromium 测试仓库子路径。仅发布管理后台及组件工作台；业务数据是示例数据，Agent 控制台的本地中间件不部署到纯静态站点。

真正发布必须先在 GitHub Settings → Pages 中选择 GitHub Actions，再由你在 Actions 手动运行 main 分支的 Studio CI 并勾选 publish_pages。默认不发布，PR 不具有 Pages 写权限。详见 docs/REMOTE_DELIVERY.md。

## V0.8.2 · 工程工作台

新增独立 Vue 应用 `apps/engineering-console`，将完整 CI 的任务依赖、组件及架构检查、质量预算与交付身份投影为受校验的公开证据。Pages 根入口新增“工程工作台”；仅展示实际制品数据，远程运行记录按需查询公开 GitHub API。CLI/Agent SDK 仍使用锁定的 V0.7.0 工具包。

本地预览可执行全量 CI 后运行 `node scripts/prepare-pages.mjs --run-id <runId>`、`node scripts/preview-pages.mjs <runId>`；开发服务器本身不生成验证证据。详见 [工程工作台](docs/ENGINEERING_WORKBENCH.md)。

## V0.8.4 正式 npm 消费准备

新增只读公共发行核验、隔离 lockfile 迁移和双模式工具依赖检查。准备代码本身不切换 V0.7.0 tarball；只有五个公共 npm 包实际下载与验证制品一致后才允许迁移到 0.8.3。操作及验证见 [Registry 接入指南](docs/REGISTRY_TOOLING.md)。

## V0.9.0 · 作品集门户

Pages 根入口升级为统一的工程作品集：三项在线工作台、脚手架和 Agent SDK 本地接入指南、Benchmark 评测说明、整体架构以及当前制品的真实验证身份。继续使用原工具包与门禁，npm 发布独立推进。详见 [作品集门户与验收](docs/PORTFOLIO.md)。

## V0.9.1 · 在线工程体验

Pages 新增 `/agent/`（真实 SDK + 浏览器内存模拟协议事件）与 `/cli/`（发布组装阶段真实 CLI 固定命令结果回放）。保留本地真实 HTTP/SSE 演示，在线不调用模型、远程 API 或执行真实命令。两个入口与当前发布清单绑定，不新增依赖或修改流水线策略。详见 [在线体验指南](docs/ONLINE_EXPERIENCE.md)。

### V0.9.2 · Benchmark 实验证据

门户加入独立的 `benchmark/` 页面。原始实验记录由维护者本地校验并生成公开投影，GitHub Pages 仅展示脱敏后的 A/B 任务、断言、耗时和摘要；无证据时为空态。详见 [Benchmark 证据归档](docs/BENCHMARK_EVIDENCE.md)。

### V0.9.3 · 技术案例与面试讲解

从门户进入 `cases/`，按问题、决策、数据流、当前证据和能力边界讲解六个工程模块；提供三条面试阅读路径及 24 处固定提交的源码入口。完整口述与追问参考见 [技术案例与面试讲解手册](docs/CASEBOOK.md)。案例证据与同次 Pages 制品一起生成，保留现有真实 Benchmark 归档。

### V0.10.1 · 真实业务接口

订单应用新增可显式启用的真实 API / PostgreSQL 数据模式；默认静态 Pages 与原本的示例数据保持不变。后端在 FE-Agent 仓库的独立 `apps/agent_api/` 目录部署。启动、验证及演示边界详见 [Live API 接入指南](docs/LIVE_API.md)。
