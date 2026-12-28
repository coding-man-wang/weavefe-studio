// 问题与决策是技术讲解，不是生产统计。实时证据由 casebook.mjs 在发布组装时注入。
export const stories = [
  {
    id:'architecture',title:'开放生成路径，统一架构治理',tag:'脚手架 / 索引 / Policy',
    problem:'AI 可以直接编辑源码，不一定调用脚手架；只控制创建命令无法保证业务模块、依赖边界和公开入口长期一致。',
    decision:'生成是可选能力，事实索引与确定性约束才是持续研发的基础。将规则和事实分离，避免依赖 Agent 自我声明。',
    flow:[['人工 / AI / 生成器','标准 Vue 工作区或符合约定的现有工程'],['ProjectIndex','扫描源码、配置、包和导入；生成文件、模块、依赖及指纹'],['PolicyReport','按规则检查真实依赖图；passed / failed / incomplete'],['CLI / CI','提供 JSON 上下文，失败或不完整阻断']],
    evidenceTitle:'当前提交架构检查与生成预览',experience:[['CLI 实验室','../cli/'],['后台应用','../admin/']],
    boundary:'索引是源码事实的派生物，不是权威源码，也不承担业务语义推断；未解析动态依赖或不支持的结构应当明确 incomplete。模块 dry-run 不创建真实文件。',
    question:'不使用脚手架命令，架构约束还能生效吗？',
    answer:'能。buildIndex 按实际源码和工程配置发现模块，而不是根据生成日志注册；evaluatePolicy 消费索引判定规则。生成器只负责标准化创建计划、不覆盖既有文件，不能替代索引与 CI。',
    followup:'为什么不让模型直接判断架构？因为模型的分析适合辅助定位，但规则是否违背可以根据实际文件和依赖边确定性核验；分析范围不足时应阻断或人工补证。',
    sources:['template','index','policy']
  },
  {
    id:'components',title:'从组件库到可消费的组件知识',tag:'Registry / Contract / Vue',
    problem:'名称相近不代表组件适合任务；模型可能编造 props、重复造轮子，或者为了复用破坏复杂交互。',
    decision:'让同一真实组件具备可检索元数据、公开 API、可执行契约和运行预览。组件负责展示/交互输入输出，业务模块拥有状态和请求。',
    flow:[['Vue SFC + 公开入口','真实实现、registry.json 和属性/事件声明'],['Registry Check','解析 Vue/TS 支持范围，检查导出、props/events、preview'],['Search → Inspect','可验证的关键词候选和 API 契约'],['业务 / 工作台','复用同一包；实际交互测试及组件身份断言']],
    evidenceTitle:'真实组件发现及契约',experience:[['组件工作台','../workbench/'],['CLI 契约回放','../cli/'],['复用与避免误用断言','../benchmark/']],
    boundary:'受控 FilterBar 采用单状态字符串，复杂多选可以另建业务筛选界面并继续复用状态与空态组件。关键词检索不是向量/RAG；AST 检查不证明业务适用性，也不覆盖任意 Vue API。',
    question:'为什么不是给 Agent 一套 Schema，让它自动拼页面？',
    answer:'结构化知识降低组件发现和 API 使用成本，但 Schema 渲染复杂交互容易把业务状态耦合到解释器。保留 Vue 源码作为执行层，Agent 自主选择合适的组件，独立检查实际业务行为。',
    followup:'Agent 无需强制调用查询工具；AGENTS.md、CLI JSON、源码入口兼容不同 Agent。查询命中只是候选，不等于必须复用。',
    sources:['contracts','search','filter','workbench']
  },
  {
    id:'agent',title:'事件驱动的 Agent 前端 SDK',tag:'SSE / Reducer / Approval',
    problem:'长运行 Agent 不等于一次 HTTP 请求；断流、重复事件、迟到事件及审批确认可能造成 UI 与服务器状态不一致。',
    decision:'协议、传输、确定性状态归约、Vue 绑定和展示分离；只有已验证的服务器事件能推进运行事实。',
    flow:[['Agent backend / demo','runId、seq、type、payload 与审批身份'],['HttpTransport / decodeSse','解析 SSE，保留最后游标，连接重试'],['reduceEvent / AgentClient','幂等、序号缺口、身份校验；审批 ACK 不直接推进状态'],['Vue + 控制台','订阅快照、Diff、批准/拒绝、终态、只读工件']],
    evidenceTitle:'当前提交浏览器任务及协议演示范围',experience:[['Agent 控制台','../agent/']],
    boundary:'在线 Pages 使用真实 SDK 与浏览器内存事件引擎，固定模拟场景；不调用真实模型、不操作仓库。前端身份校验不是后端权限安全保证；生产服务须自行实现认证、授权及持久化。',
    question:'如果 SSE 断开了，为什么不能把任务标记失败？',
    answer:'连接状态与业务运行状态分离。AgentClient 从已消费游标重连并处理重复事件；只有合法 run.failed、run.cancelled 或 run.completed 事件决定业务终态。HTTP 审批 ACK 只说明请求响应，审批决定来自绑定提案身份的服务器事件。',
    followup:'审批需要绑定 runId、proposalId、摘要和修订版本；拒绝审批、非法序号以及跨运行事件都不允许伪造完成。暂停观察不等于取消任务。',
    sources:['transport','reducer','client','agentview']
  },
  {
    id:'delivery',title:'影响分析与证据门禁驱动的交付',tag:'Git / DAG / CI/CD',
    problem:'全量验证成本随工作区增大而增长，但只看改动目录会漏掉共享包消费者；CI 成功也不一定意味着制品真实发布。',
    decision:'保守影响分析支持按工作区验证，完整发布只接受全量门禁和同一制品。GitHub Actions 提供真实 Runner，不自建调度平台。',
    flow:[['Git base / HEAD','干净固定提交；旧/新索引与变更路径'],['Impact + Plan','按文件及声明包依赖反向传播；不明确全量降级'],['Task DAG + Execution','有界并发、前置任务失败阻断、日志和制品清单'],['Gate → Pages','重验当前 HEAD、任务及 SHA-256；显式发布并远程逐文件核验']],
    evidenceTitle:'当前完整门禁与历史真实部署',experience:[['工程工作台','../engineering/'],['发布清单','../release.json']],
    boundary:'增量验证通过不等于全量可发布；本地 promote/rollback 是指针切换，不等于生产回滚。没有在此设计自建分布式 Runner 或生产环境监控。',
    question:'共享组件变化时怎么确定哪些应用需要验证？',
    answer:'analyzeImpact 将旧、新索引的文件依赖反向可达关系与 workspace 声明依赖取保守并集；配置、依赖变更、无法解析或旧索引不完整时走全量。createTasks 生成 DAG，schedule 限制并发，verifyEvidence 再基于真实任务和文件核验门禁。',
    followup:'构建与发布分离：CI 组装已通过验证的同一批文件，不在 deploy 重新 build。GitHub Actions 发布需要维护者明确触发，之后远程 HTTP 验证制品身份。',
    sources:['impact','dag','gate','pages','workflow']
  },
  {
    id:'quality',title:'从质量检查到证据驱动的回归',tag:'Vite / Playwright / CDP',
    problem:'Lint 和单元测试不足以衡量浏览器性能；只看一次 LCP 数字也容易将环境波动归因于代码。',
    decision:'静态制品分析与独立浏览器样本分离，记录原始证据和可解释预算；测量缺失或样本跨阈值不能判为通过。',
    flow:[['Vite dist + manifest','递归静态 imports 唯一入口；压缩体积估算'],['Chromium 独立样本','Performance API、CDP、页面/网络错误、axe 观察'],['Budget + Regression','静态体积、最大错误、样本区间；同环境基线才可比'],['Quality Receipt → CI','报告与完整性清单绑定提交，Gate 重验后公开投影']],
    evidenceTitle:'当前 lab 实测样本及预算',experience:[['质量报告工作台','../engineering/'],['质量证据 JSON','../engineering-evidence.json']],
    boundary:'这是实验室测量（Lab），不是生产真实用户监测（RUM）、INP 认证或完整 WCAG 审计。gzip 为构建文件估算，不是 HTTP 实际传输；不宣称自动根因确认。',
    question:'同一个页面多次测量结果不一样，如何做门禁？',
    answer:'浏览器每个样本在独立上下文采集，误差敏感的 LCP/CLS 等用样本区间判断：同侧通过或失败、跨阈值保留不完整；错误数用最大值。体积根据固定制品计算。中位数用于可读的诊断展示，不替代门禁规则。',
    followup:'回归需要相同场景和环境，区间重叠不强行断言性能退化；观察与根因假设分开，修复后重跑质量报告和门禁。',
    sources:['bundle','browser','budgets','projection']
  },
  {
    id:'benchmark',title:'以独立验收衡量 AI 研发价值',tag:'A/B / Oracle / Evidence',
    problem:'Coding Agent 自述完成不代表功能正确；一次耗时更短也不能证明工具有普遍提效价值。',
    decision:'固定 Git 基线和任务，A 原生研发 / B 主动知识查询指引，两组共享工程工具。冻结修改面，独立执行工程检查与隐藏业务断言，保留完整配对和约束。',
    flow:[['Suite / A 与 B','固定任务、基线和计划；模型、模式为操作者声明'],['Candidate / Snapshot','独立工作区冻结源码修改；校验保护范围'],['Evaluator / Oracle','规范、测试、构建、功能和真实组件身份断言'],['Archive / Report','本地校验原始记录；公开字段白名单、整对排除人工干预']],
    evidenceTitle:'真实已归档配对（历史实验基线）',experience:[['Benchmark 工作台','../benchmark/'],['公开实验 JSON','../benchmark-evidence.json']],
    boundary:'当前归档未独立验证模型会话或实际运行模式，原始日志不公开；CASE-001/003 的墙钟含等待，单次对照不支持因果或统计显著结论。功能完成、组件复用、避免误用分别衡量。',
    question:'CASE-003 为什么没有强制复用 FilterBar？',
    answer:'因为其单选契约与多选 OR + 金额区间不匹配。Oracle 应独立验证功能和保留的 StatusBadge、EmptyState，并检查不再使用旧状态单选入口，避免把盲目复用当成收益。',
    followup:'两组均具备工具能力，B 加的是主动查询指引；只有扩大任务覆盖、固定并确认模型/模式、重复配对、记录调用与等待，才能进一步解释稳定收益。',
    sources:['bench','oracle','archive','pairs']
  }
]
export const tracks = [
  {title:'3 分钟 · 整体方案',description:'讲清生成开放、治理统一，以及为什么组件知识与确定性门禁能共同服务 AI 研发。',ids:['architecture','components','delivery']},
  {title:'10 分钟 · 前端架构与工程化',description:'从模块约束、组件契约到保守增量验证和基于制品的质量闭环。',ids:['architecture','components','delivery','quality']},
  {title:'15 分钟 · AI 工程与 Agent SDK',description:'结合真实交互、审批语义和 A/B 独立评估，讲清模型能力与工程证据的边界。',ids:['components','agent','delivery','benchmark']}
]
