# V0.9.2 · 真实 Benchmark 证据归档

## 目标与边界

复用 V0.6.1 既有测评，不另造数据集、不重新执行付费模型、不将测试 fixture 伪装成真实实验。此版本新增一个可公开审查的本地证据导入链路及 Pages 评测页。当前没有导入操作者实验文件时，网站明确显示“尚未归档真实实验记录”。

| 层 | 输入 | 输出 |
|---|---|---|
| 原始评估（WeaveFE Benchmark） | 同一 Git 基线、任务、独立候选工程 | suite.json、run.json、result.json、命令日志、oracle-result.json |
| 本地导入（Studio） | 已完整测评的原始目录 | evidence/benchmark/<批次>.json（公开字段白名单） |
| Pages 组装 | Git 跟踪的公开投影 + 当前全量门禁制品 | benchmark-evidence.json、benchmark/index.html、release.json 哈希清单 |
| 作品集阅读 | 静态 HTML + JSON | 每批次 A/B 配对、实际断言、耗时、查询观察、摘要 |

导入时校验固定 V0.6.1 数据集、需求及 oracle 版本，核对 suite / 运行 / 结果的身份和清单摘要、墙钟时间、变更和保护记录、所有命令日志的 SHA-256、原始 oracle 文件摘要与断言集合、计数及任务状态。计算配对时保留人工干预记录但排除其整对统计；保护修改按阻断保留、功能未测量，不虚构缺失值。若任一计划运行缺失、未完成、测量不完整（包括仅工程失败但无法完整测量的运行），此导入器拒绝整批而非静默筛选。请保留原始目录；仅按原 Benchmark 的规则重试基础设施 incomplete。

这不是对候选源码的重新执行或签名，也不独立验证 Agent 会话、真实模型、模式、查询次数；不读取源码快照内容，只核对清单自身摘要及身份。公开投影保留原始记录摘要便于有权限者在本地复核；CI 只能验证已归档投影的结构/一致性和当前发布文件完整性，不能证明本地操作者没有篡改输入。原始日志、失败消息、路径、配置中的非公开字段及源码不发布。模型/模式是用户确认可公开的短名称；请审查 JSON，再提交。

## 快速接入（Windows PowerShell）

在 Studio 源码目录应用 V0.9.2 增量（不是本地预览目录）后运行：

```powershell
cd D:\project\weavefe-studio
node scripts/import-benchmark.mjs --source "D:\project\weavefe-benchmark-runs\codex-pilot" --id codex-case001 --model "GPT6.3 Astra" --mode "未确认" --a-query no --b-query yes
node scripts/import-benchmark.mjs --source "D:\project\weavefe-benchmark-runs\codex-case003" --id codex-case003 --model "GPT6.3 Astra" --mode "未确认"
```

以上模型及 CASE-001 A/B 查询来自历史操作者补充；模式没有明确记录则保留未确认。CASE-003 的查询行为尚未确认，省略两个查询选项（默认 unknown）。若实际信息不同，请使用真实值；`--model`/`--mode` 是显式操作者补充，不覆盖原始 suite，来源独立展示。模型/模式标签不可含密钥、绝对路径或任意备注。若原配置可信也可省略选项。仅单配对批次支持 `--a-query`/`--b-query`；多轮实验不批量猜测行为。原始报告 HTML 或 report.json 自身不足以导入；不要用手工重构 JSON 补造原始数据。

原始目录保留文件：
```text
suite.json
runs/<run-id>/run.json
runs/<run-id>/result.json
runs/<run-id>/evaluation/logs/{install,lint,typecheck,check-arch,check-components,test,build,hidden-oracle}.log
runs/<run-id>/evaluation/oracle-result.json
```
保护阻断结果不要求不存在的命令日志/Oracle。所有计划运行都必须在对应目录。原始目录不修改、不拷贝进 Studio。若提示 digest/版本不匹配请保留原件，不为通过而修改摘要。

检查公开 JSON：
```powershell
Get-ChildItem evidence/benchmark
Get-Content -Raw evidence/benchmark/codex-case001.json
Get-Content -Raw evidence/benchmark/codex-case003.json
pnpm test:publication
git status --short
```
禁止覆盖既有批次或重复归档 suite/run。确需修订操作者元数据时，保留之前 Git 历史，人工审查变更后删除旧公开投影再重新导入；不要修改原始记录或让两份副本同时计数。

完成提交后，沿用已有全量门禁和 Pages 流程：
```powershell
pnpm exec weavefe ci run --base HEAD^ --full --concurrency 2 --json
$RunId = "<实际 runId>"
node scripts/prepare-pages.mjs --run-id $RunId
node scripts/smoke-pages.mjs $RunId
node scripts/preview-pages.mjs $RunId 8089
```
浏览器从门户打开“研发效能评测”，或访问对应本地服务的 /weavefe-studio/benchmark/。若独立预览 ZIP 端口冲突，可在解压目录执行 `python -m http.server 8089 --bind 127.0.0.1`，访问 http://127.0.0.1:8089/weavefe-studio/benchmark/。

## 如何解释结果

A/B 都使用已有组件、项目规则、CLI 及正常搜索能力，B 额外提供主动知识查询指引。因此测量的是指引的增量价值，而非有无 WeaveFE 或 MCP 的对照。查询行为属人工观察，原生 Agent 也可能自主发现工具。模式未知时仅视为记录配对，不能断言严格实验控制成立。

研发耗时从 start 至 finish（含等待、授权及人工操作时间），不是模型推理耗时。功能覆盖与组件复用是独立断言；复用不等于任务完成。避免误用（AVOID）是适用边界的证据，不适用记“—/不适用”而非 0%。页面分批次/任务展示墙钟时长；不跨任务或平台平均、不输出统一提效百分比。不完整样本和单次实验不能证明普遍收益。后续可以基于相同版本的多个独立配对扩展，逐步补充查询遥测与运行模式证据。

远程发布需维护者自行推送，沿用原有 Actions 及 Pages 显式发布流程。不修改 CI workflow、工程规则、SDK、包版本或锁文件。
