# V0.8.2 · 工程工作台

## 1. 目的与边界

把 V0.7 的 CI/质量执行产物与 V0.8.1 的真实 GitHub Actions + Pages 发布机制串联起来。在作品集中展示可查证的工程系统，而不是静态 CI 模拟图。Studio 的工作台版本是 V0.8.2，继续锁定 V0.7.0 的 CLI/Agent SDK tarball；不发布 npm、不改变现有门禁预算、不修改部署权限。

| 视图 | 数据来源 | 能证明什么 |
|---|---|---|
| 交付概览 | plan.json、execution.json、发布清单 | 当前制品绑定的完整验证、工作区及身份 |
| CI 任务 | Plan DAG 与 Execution | 真实任务、直接依赖与单项耗时；分层不是时间轴 |
| 质量报告 | 质量任务收据、report.json、integrity.json | 配置预算、实测值、样本数与诊断观察 |
| 远程运行 | GitHub 公共 REST API（主动刷新） | 最近最多 20 条当前仓库工作流的运行状态；不是发布状态 |

## 2. 数据流

```text
Git HEAD + 锁定工具包
  → weavefe ci plan / run（全量）
  → plan.json + execution.json + quality 报告 + artifact-manifest.json
  → weavefe ci gate（prepare-pages 内重新核验）
  → projectEngineeringEvidence（公开字段白名单，严格身份/收据匹配）
  → engineering-evidence.json + release.json（文件大小及 SHA-256）
  → Pages 制品（admin / workbench / engineering）
  → GitHub Pages 部署 + 线上逐文件校验（显式触发）
  → Vue 工程工作台（运行时完整性及身份一致性校验）
```

公开投影不直接暴露日志、Trace、堆栈、内部路径或样本请求详情。公开接口版本为 schemaVersion: 1；未知质量检查不直接输出，展示未纳入投影的数量。门禁未完成或证据不匹配时中止生成；浏览器读取或验证失败时展示错误，不降级为演示数字。客户端 SHA-256 一致性并不等价于数字签名；可信发布流程需要结合远程 Actions 的制品校验。

质量配置现有覆盖 admin，实验室的 FCP/LCP/CLS、JS gzip 与错误数不是生产 RUM；无障碍观察与强制预算是不同概念，不保证是否通过 WCAG。远程运行列表不读取私有工件、不需要 Token；可能受公共 API 限流、仓库权限或网络影响，失败时明确展示错误并保留上次查询时间（若有）。不生成历史性能趋势。

## 3. 本地验证（PowerShell）

确保增量文件已提交且 Git 干净。首次在本机准备浏览器：

```powershell
pnpm install --frozen-lockfile
pnpm --dir apps/agent-console exec playwright install chromium
pnpm test:publication
node scripts/verify-tooling.mjs
pnpm exec weavefe ci run --base HEAD^ --full --concurrency 2 --json
```

复制最后生成的真实 runId：

```powershell
$RunId = "<真实 runId>"
node scripts/prepare-pages.mjs --run-id $RunId
node scripts/smoke-pages.mjs $RunId
node scripts/preview-pages.mjs $RunId
```

打开 http://127.0.0.1:4178/weavefe-studio/engineering/ 。本地模式不伪装 GitHub Actions，不提供远程运行查询。pnpm dev:engineering 仅用于源码开发；无制品会明确报错。相同 runId 的 Pages 输出不可覆盖，需做新一轮全量验证。

## 4. 自行提交及远程交付

在 weavefe-studio 新建分支，提交增量（包括 pnpm-lock.yaml）。推送并创建 PR，检查 WeaveFE verification；合并到 main 后检查全量工作流。在 Actions → WeaveFE Studio CI → Run workflow 选择 main，勾选 publish_pages 后运行，完成 verify 和 deploy 后再打开现有 Pages 地址下的 /engineering/。检查页面 Commit、runId 和原始 Actions；在“远程运行”主动查询最新状态。发布仍须用户明确触发。

作品集入口的新增链接由 prepare-pages 生成；部署脚本继续验证 release.json 的摘要和其中列出的所有新旧静态文件。不发布 agent-console（仍依赖本地模拟服务），Benchmark 结果历史整理与 npm 正式发布留作后续。
