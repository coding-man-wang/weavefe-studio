# V0.9.3 · WeaveFE 技术案例与面试讲解手册

## 定位

WeaveFE 是面向 AI Coding 的前端工程工具链：研发入口可以是人工、Cursor、Codex 或自研 Agent，工程知识由真实项目提供，依赖边界、组件契约、业务测试和质量门禁由确定性工具验证。Studio 是这一工具链的示例业务、组件和验证生态。FE-Agent 是独立 Python Coding Agent，不将其未接入的后端运行能力算作 Studio 已上线能力。

本期资料来自既有项目事实与独立验证产物，不将个人项目当作前雇主生产经历。重点讲清「工程问题 → 为什么这样设计 → 源码如何执行 → 如何证明 → 边界与取舍」。

## 推荐讲解路线

| 时间 | 讲解重点 | 体验路径 |
|---|---|---|
| 3 分钟 | 工程问题、生成开放与治理统一、项目架构 | 门户 → 技术案例 → CLI 与工程工作台 |
| 10 分钟 | 前端工程架构、组件契约、影响分析、质量门禁 | 技术案例的架构、组件、交付、质量 |
| 15 分钟 | AI 工程、Agent SDK、证据评测与交付 | 技术案例的组件、SDK、交付、Benchmark |

### 3 分钟项目介绍（口述参考）

我在前端架构工作中关注的不是如何让 AI 多生成代码，而是如何让生成的代码能够长期演进、可测试且可交付。传统脚手架只管项目创建，但 AI Coding 可以直接编辑文件，组件复用、依赖方向和质量标准不能依赖生成命令或者模型自我声明。

因此我将 WeaveFE 拆成工程事实层、组件知识层和确定性治理层。事实层解析实际 Vue/TypeScript 源码与工程配置，形成模块、文件和依赖索引；共享组件通过清单和源码校验提供可发现的真实属性和事件。Agent 可以按需查询而不必强制使用脚手架。代码完成后，架构规则和真实测试负责校验，CI Engine 根据 Git 变化与依赖保守计算影响范围，完整发布再重验全部任务和同一构建文件摘要。

面向 Agent 应用，我另外实现了独立的前端 SDK，把 SSE 传输、运行状态归约、人工审批身份与 Vue 绑定解耦。最后使用 Studio 的实际应用、真实 Actions 发布、质量实测和 A/B 归档来验证工程机制。线上 Agent 任务是模拟协议演示，Benchmark 只有有限历史配对，不宣称全面提效或真实生产指标。

### 三个深入讲解点

- 架构：不要求强制脚手架生成，统一检查实际源码；解析不完整不宣告通过。
- Agent：连接状态不等于任务状态，服务器合法事件决定 UI；审批要绑定提案 ID、摘要和修订版本。
- CI/CD：增量范围来自可解释依赖关系，发布必须基于全量验证产物，远程任务成功后须核对线上文件身份。


## M01 开放生成路径，统一架构治理

**工程问题：** AI 可以直接编辑源码，不一定调用脚手架；只控制创建命令无法保证业务模块、依赖边界和公开入口长期一致。

**设计决策：** 生成是可选能力，事实索引与确定性约束才是持续研发的基础。将规则和事实分离，避免依赖 Agent 自我声明。

### 执行链路及输入输出

| 阶段 | 输入 / 输出 |
|---|---|
| 人工 / AI / 生成器 | 标准 Vue 工作区或符合约定的现有工程 |
| ProjectIndex | 扫描源码、配置、包和导入；生成文件、模块、依赖及指纹 |
| PolicyReport | 按规则检查真实依赖图；passed / failed / incomplete |
| CLI / CI | 提供 JSON 上下文，失败或不完整阻断 |

### 源码阅读顺序（固定公开快照）

- [模块生成计划](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/templates/src/index.ts#L64)：`packages/templates/src/index.ts:64`
- [源码事实索引](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/project-indexer/src/index.ts#L43)：`packages/project-indexer/src/index.ts:43`
- [架构规则裁决](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/policy-engine/src/index.ts#L11)：`packages/policy-engine/src/index.ts:11`

### 证据验证

- 当前提交架构检查与生成预览：从技术案例页与对应工作台打开当前发布投影。
- [CLI 实验室](https://coding-man-wang.github.io/weavefe-studio/cli/) · [后台应用](https://coding-man-wang.github.io/weavefe-studio/admin/)

### 面试答辩

**Q：不使用脚手架命令，架构约束还能生效吗？**

能。buildIndex 按实际源码和工程配置发现模块，而不是根据生成日志注册；evaluatePolicy 消费索引判定规则。生成器只负责标准化创建计划、不覆盖既有文件，不能替代索引与 CI。

**追问：** 为什么不让模型直接判断架构？因为模型的分析适合辅助定位，但规则是否违背可以根据实际文件和依赖边确定性核验；分析范围不足时应阻断或人工补证。

**边界：** 索引是源码事实的派生物，不是权威源码，也不承担业务语义推断；未解析动态依赖或不支持的结构应当明确 incomplete。模块 dry-run 不创建真实文件。

## M02 从组件库到可消费的组件知识

**工程问题：** 名称相近不代表组件适合任务；模型可能编造 props、重复造轮子，或者为了复用破坏复杂交互。

**设计决策：** 让同一真实组件具备可检索元数据、公开 API、可执行契约和运行预览。组件负责展示/交互输入输出，业务模块拥有状态和请求。

### 执行链路及输入输出

| 阶段 | 输入 / 输出 |
|---|---|
| Vue SFC + 公开入口 | 真实实现、registry.json 和属性/事件声明 |
| Registry Check | 解析 Vue/TS 支持范围，检查导出、props/events、preview |
| Search → Inspect | 可验证的关键词候选和 API 契约 |
| 业务 / 工作台 | 复用同一包；实际交互测试及组件身份断言 |

### 源码阅读顺序（固定公开快照）

- [组件契约校验](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/component-registry/src/index.ts#L174)：`packages/component-registry/src/index.ts:174`
- [确定性组件检索](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/component-registry/src/index.ts#L297)：`packages/component-registry/src/index.ts:297`
- [FilterBar 受控输入](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/packages/ui/src/FilterBar.vue#L2)：`packages/ui/src/FilterBar.vue:2`
- [工作台消费组件清单](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/apps/workbench/src/app/App.vue#L4)：`apps/workbench/src/app/App.vue:4`

### 证据验证

- 真实组件发现及契约：从技术案例页与对应工作台打开当前发布投影。
- [组件工作台](https://coding-man-wang.github.io/weavefe-studio/workbench/) · [CLI 契约回放](https://coding-man-wang.github.io/weavefe-studio/cli/) · [复用与避免误用断言](https://coding-man-wang.github.io/weavefe-studio/benchmark/)

### 面试答辩

**Q：为什么不是给 Agent 一套 Schema，让它自动拼页面？**

结构化知识降低组件发现和 API 使用成本，但 Schema 渲染复杂交互容易把业务状态耦合到解释器。保留 Vue 源码作为执行层，Agent 自主选择合适的组件，独立检查实际业务行为。

**追问：** Agent 无需强制调用查询工具；AGENTS.md、CLI JSON、源码入口兼容不同 Agent。查询命中只是候选，不等于必须复用。

**边界：** 受控 FilterBar 采用单状态字符串，复杂多选可以另建业务筛选界面并继续复用状态与空态组件。关键词检索不是向量/RAG；AST 检查不证明业务适用性，也不覆盖任意 Vue API。

## M03 事件驱动的 Agent 前端 SDK

**工程问题：** 长运行 Agent 不等于一次 HTTP 请求；断流、重复事件、迟到事件及审批确认可能造成 UI 与服务器状态不一致。

**设计决策：** 协议、传输、确定性状态归约、Vue 绑定和展示分离；只有已验证的服务器事件能推进运行事实。

### 执行链路及输入输出

| 阶段 | 输入 / 输出 |
|---|---|
| Agent backend / demo | runId、seq、type、payload 与审批身份 |
| HttpTransport / decodeSse | 解析 SSE，保留最后游标，连接重试 |
| reduceEvent / AgentClient | 幂等、序号缺口、身份校验；审批 ACK 不直接推进状态 |
| Vue + 控制台 | 订阅快照、Diff、批准/拒绝、终态、只读工件 |

### 源码阅读顺序（固定公开快照）

- [可靠 SSE 解码](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/agent-core/src/transport.ts#L29)：`packages/agent-core/src/transport.ts:29`
- [确定性事件归约](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/agent-core/src/reducer.ts#L33)：`packages/agent-core/src/reducer.ts:33`
- [连接、游标、请求与审批](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/agent-core/src/client.ts#L52)：`packages/agent-core/src/client.ts:52`
- [实际 SDK 控制台](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/apps/agent-console/src/app/App.vue#L3)：`apps/agent-console/src/app/App.vue:3`

### 证据验证

- 当前提交浏览器任务及协议演示范围：从技术案例页与对应工作台打开当前发布投影。
- [Agent 控制台](https://coding-man-wang.github.io/weavefe-studio/agent/)

### 面试答辩

**Q：如果 SSE 断开了，为什么不能把任务标记失败？**

连接状态与业务运行状态分离。AgentClient 从已消费游标重连并处理重复事件；只有合法 run.failed、run.cancelled 或 run.completed 事件决定业务终态。HTTP 审批 ACK 只说明请求响应，审批决定来自绑定提案身份的服务器事件。

**追问：** 审批需要绑定 runId、proposalId、摘要和修订版本；拒绝审批、非法序号以及跨运行事件都不允许伪造完成。暂停观察不等于取消任务。

**边界：** 在线 Pages 使用真实 SDK 与浏览器内存事件引擎，固定模拟场景；不调用真实模型、不操作仓库。前端身份校验不是后端权限安全保证；生产服务须自行实现认证、授权及持久化。

## M04 影响分析与证据门禁驱动的交付

**工程问题：** 全量验证成本随工作区增大而增长，但只看改动目录会漏掉共享包消费者；CI 成功也不一定意味着制品真实发布。

**设计决策：** 保守影响分析支持按工作区验证，完整发布只接受全量门禁和同一制品。GitHub Actions 提供真实 Runner，不自建调度平台。

### 执行链路及输入输出

| 阶段 | 输入 / 输出 |
|---|---|
| Git base / HEAD | 干净固定提交；旧/新索引与变更路径 |
| Impact + Plan | 按文件及声明包依赖反向传播；不明确全量降级 |
| Task DAG + Execution | 有界并发、前置任务失败阻断、日志和制品清单 |
| Gate → Pages | 重验当前 HEAD、任务及 SHA-256；显式发布并远程逐文件核验 |

### 源码阅读顺序（固定公开快照）

- [依赖影响传播](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/ci-engine/src/planner.ts#L101)：`packages/ci-engine/src/planner.ts:101`
- [有界并发任务调度](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/ci-engine/src/runner.ts#L46)：`packages/ci-engine/src/runner.ts:46`
- [重验任务与制品证据](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/ci-engine/src/runner.ts#L128)：`packages/ci-engine/src/runner.ts:128`
- [Pages 同一制品组装](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/scripts/prepare-pages.mjs#L28)：`scripts/prepare-pages.mjs:28`
- [远程发布后摘要核验](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/.github/workflows/ci.yml#L155)：`.github/workflows/ci.yml:155`

### 证据验证

- 当前完整门禁与历史真实部署：从技术案例页与对应工作台打开当前发布投影。
- [工程工作台](https://coding-man-wang.github.io/weavefe-studio/engineering/) · [发布清单](https://coding-man-wang.github.io/weavefe-studio/release.json)

### 面试答辩

**Q：共享组件变化时怎么确定哪些应用需要验证？**

analyzeImpact 将旧、新索引的文件依赖反向可达关系与 workspace 声明依赖取保守并集；配置、依赖变更、无法解析或旧索引不完整时走全量。createTasks 生成 DAG，schedule 限制并发，verifyEvidence 再基于真实任务和文件核验门禁。

**追问：** 构建与发布分离：CI 组装已通过验证的同一批文件，不在 deploy 重新 build。GitHub Actions 发布需要维护者明确触发，之后远程 HTTP 验证制品身份。

**边界：** 增量验证通过不等于全量可发布；本地 promote/rollback 是指针切换，不等于生产回滚。没有在此设计自建分布式 Runner 或生产环境监控。

## M05 从质量检查到证据驱动的回归

**工程问题：** Lint 和单元测试不足以衡量浏览器性能；只看一次 LCP 数字也容易将环境波动归因于代码。

**设计决策：** 静态制品分析与独立浏览器样本分离，记录原始证据和可解释预算；测量缺失或样本跨阈值不能判为通过。

### 执行链路及输入输出

| 阶段 | 输入 / 输出 |
|---|---|
| Vite dist + manifest | 递归静态 imports 唯一入口；压缩体积估算 |
| Chromium 独立样本 | Performance API、CDP、页面/网络错误、axe 观察 |
| Budget + Regression | 静态体积、最大错误、样本区间；同环境基线才可比 |
| Quality Receipt → CI | 报告与完整性清单绑定提交，Gate 重验后公开投影 |

### 源码阅读顺序（固定公开快照）

- [构建静态体积](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/quality-engine/src/bundle.ts#L7)：`packages/quality-engine/src/bundle.ts:7`
- [真实浏览器样本](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/quality-engine/src/browser.ts#L30)：`packages/quality-engine/src/browser.ts:30`
- [预算与测量裁决](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/packages/quality-engine/src/analyze.ts#L15)：`packages/quality-engine/src/analyze.ts:15`
- [工程证据公开投影](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/scripts/project-engineering-evidence.mjs#L35)：`scripts/project-engineering-evidence.mjs:35`

### 证据验证

- 当前 lab 实测样本及预算：从技术案例页与对应工作台打开当前发布投影。
- [质量报告工作台](https://coding-man-wang.github.io/weavefe-studio/engineering/) · [质量证据 JSON](https://coding-man-wang.github.io/weavefe-studio/engineering-evidence.json)

### 面试答辩

**Q：同一个页面多次测量结果不一样，如何做门禁？**

浏览器每个样本在独立上下文采集，误差敏感的 LCP/CLS 等用样本区间判断：同侧通过或失败、跨阈值保留不完整；错误数用最大值。体积根据固定制品计算。中位数用于可读的诊断展示，不替代门禁规则。

**追问：** 回归需要相同场景和环境，区间重叠不强行断言性能退化；观察与根因假设分开，修复后重跑质量报告和门禁。

**边界：** 这是实验室测量（Lab），不是生产真实用户监测（RUM）、INP 认证或完整 WCAG 审计。gzip 为构建文件估算，不是 HTTP 实际传输；不宣称自动根因确认。

## M06 以独立验收衡量 AI 研发价值

**工程问题：** Coding Agent 自述完成不代表功能正确；一次耗时更短也不能证明工具有普遍提效价值。

**设计决策：** 固定 Git 基线和任务，A 原生研发 / B 主动知识查询指引，两组共享工程工具。冻结修改面，独立执行工程检查与隐藏业务断言，保留完整配对和约束。

### 执行链路及输入输出

| 阶段 | 输入 / 输出 |
|---|---|
| Suite / A 与 B | 固定任务、基线和计划；模型、模式为操作者声明 |
| Candidate / Snapshot | 独立工作区冻结源码修改；校验保护范围 |
| Evaluator / Oracle | 规范、测试、构建、功能和真实组件身份断言 |
| Archive / Report | 本地校验原始记录；公开字段白名单、整对排除人工干预 |

### 源码阅读顺序（固定公开快照）

- [独立候选评估](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/benchmark/src/suite.mjs#L82)：`benchmark/src/suite.mjs:82`
- [多状态筛选业务断言](https://github.com/coding-man-wang/weavefe/blob/b83c7ce1a16b65d820cbc437b2b5a3a465fdd685/benchmark/cases/CASE-003.ts#L1)：`benchmark/cases/CASE-003.ts:1`
- [本地原始记录导入](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/scripts/benchmark-evidence.mjs#L97)：`scripts/benchmark-evidence.mjs:97`
- [配对统计与排除](https://github.com/coding-man-wang/weavefe-studio/blob/3c71b2eeb5a3513c14150510324dcd4dbf091d3d/scripts/benchmark-evidence.mjs#L154)：`scripts/benchmark-evidence.mjs:154`

### 证据验证

- 真实已归档配对（历史实验基线）：从技术案例页与对应工作台打开当前发布投影。
- [Benchmark 工作台](https://coding-man-wang.github.io/weavefe-studio/benchmark/) · [公开实验 JSON](https://coding-man-wang.github.io/weavefe-studio/benchmark-evidence.json)

### 面试答辩

**Q：CASE-003 为什么没有强制复用 FilterBar？**

因为其单选契约与多选 OR + 金额区间不匹配。Oracle 应独立验证功能和保留的 StatusBadge、EmptyState，并检查不再使用旧状态单选入口，避免把盲目复用当成收益。

**追问：** 两组均具备工具能力，B 加的是主动查询指引；只有扩大任务覆盖、固定并确认模型/模式、重复配对、记录调用与等待，才能进一步解释稳定收益。

**边界：** 当前归档未独立验证模型会话或实际运行模式，原始日志不公开；CASE-001/003 的墙钟含等待，单次对照不支持因果或统计显著结论。功能完成、组件复用、避免误用分别衡量。

## 真实问题案例：合理复用比复用数量更重要

2026-12-28 核对 Studio V0.9.2 远程提交的真实公开归档：CASE-001 A/B 功能均 4/4，指定组件复用均 3/3；操作者记录 A 未查询 WeaveFE、B 查询。墙钟分别为 1692.954s 和 608.609s（含等待）。CASE-003 A/B 功能均 4/4、指定组件复用均 2/2、避免误用均 1/1，墙钟分别为 541.217s 和 540.446s；工具调用未确认。

解释：CASE-001 提供一次观察，与工具调用记录相伴但不能证明因果；CASE-003 结果相近，并展示不适用组件约束的价值。两轮模式均未确认，用户所报模型名称 GPT6.3 Astra 未独立认证。不能将少量样本解释为统一提效比例。原始 JSON/日志由操作者本机校验，公开归档并非模型遥测或签名。后续在更多场景、多次重复、确认运行条件与等待记录后再讨论稳定收益。

真实 CI/CD 例证：[V0.9.2 Actions #17](https://github.com/coding-man-wang/weavefe-studio/actions/runs/52250686320) 已确认验证和 Deploy Job 成功，部署后逐文件摘要核验步骤成功。该记录是历史发布，不表示 V0.9.3 已上线。

## V0.9.3 实现与本地验收

- 入口：门户「技术案例与源码」→ `/cases/`。三个阅读路径通过同一组六个案例的锚点导航。
- 静态内容：`scripts/casebook-content.mjs`；24 处来源固定到已读 GitHub 文件行号，目录在 `scripts/casebook-sources.mjs`，不依赖 main 移动引用。
- 当前源码讲解快照：核心 WeaveFE V0.7.0（b83c7ce1a16b65d820cbc437b2b5a3a465fdd685）与 Studio V0.9.2（3c71b2eeb5a3513c14150510324dcd4dbf091d3d）。当前安装包版本由门户实际读取，讲解源码快照不等于正在运行的制品逐字源码或 npm provenance。
- 证据投影：`scripts/casebook-evidence.mjs` 从已通过门禁的 release、工程、CLI 和 Benchmark 公开投影提取允许字段，校验身份和关键领域约束。没有数据时不虚构实验；不重复采集、不新增服务。
- 静态页面：`scripts/casebook-page.mjs`；与既有 Pages 组装在同一次发布中生成 `cases/index.html` 与 `casebook-evidence.json`，纳入 release.json 文件清单。浏览器只读 HTML，不运行源码或模型；不将当前 build 当作远程已部署。

在 Studio 根目录应用增量，再执行：

```powershell
pnpm test:publication
git status --short
```

按已有方式提交、推送，等待完整 CI；手动 Run workflow → main → publish_pages，确认部署和线上摘要核验。若先本地验证，干净 Git HEAD 下执行：

```powershell
pnpm exec weavefe ci run --base HEAD^ --full --concurrency 2 --json
$RunId = "<实际 runId>"
node scripts/prepare-pages.mjs --run-id $RunId
node scripts/smoke-pages.mjs $RunId
node scripts/preview-pages.mjs $RunId 8089
```

访问 http://127.0.0.1:8089/weavefe-studio/cases/。已导入的真实 Benchmark JSON 保留原样，不需要重新导入或重跑付费模型。独立预览包含公开实验记录和当前本地验证制品，但它不等于远程已发布。
