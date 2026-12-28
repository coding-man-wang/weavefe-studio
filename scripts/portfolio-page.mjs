// 门户由经过门禁的 Pages 组装流程生成，不单独构建、不请求实时 API。
import { dependencySpecs } from './registry-lock.mjs'

const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const studioRepo = 'https://github.com/coding-man-wang/weavefe-studio'
const coreRepo = 'https://github.com/coding-man-wang/weavefe'
const semver = /^\d+\.\d+\.\d+$/

// 只描述当前工程依赖方式，不将本地包或精确版本声明当作公网发布证明。
export function portfolioTooling(root) {
  const specs = dependencySpecs(root)
  const bundled = specs.every(x => typeof x.spec === 'string' && x.spec.startsWith('file:'))
  const versions = specs.map(x => bundled
    ? x.spec.match(/\/weavefe-[a-z-]+-(\d+\.\d+\.\d+)\.tgz$/)?.[1]
    : x.spec)
  if (specs.length !== 4 || versions.some(v => typeof v !== 'string' || !semver.test(v)) || new Set(versions).size !== 1) {
    throw Error('门户无法识别一致的工具包版本')
  }
  return { mode: bundled ? 'bundled' : 'registry', version: versions[0] }
}

function validate(release, tooling) {
  if (!release || release.schemaVersion !== 1 || !['local','github-actions'].includes(release.source)
    || !/^[a-f0-9]{40}$/.test(release.headSha)
    || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(release.runId)
    || !/^[a-f0-9]{64}$/.test(release.artifactDigest)
    || release.verification?.strategy !== 'full'
    || !Number.isSafeInteger(release.verification.plannedTasks) || release.verification.plannedTasks <= 0
    || release.verification.plannedTasks !== release.verification.passedTasks
    || !Array.isArray(release.apps) || release.apps.length !== 4
    || !['admin','workbench','engineering','agent'].every(app => release.apps.includes(app))) {
    throw Error('门户只接受身份完整的全量验证制品')
  }
  if (release.source === 'github-actions') {
    const a = release.actions
    if (!a || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(a.repository)
      || !/^\d+$/.test(a.runId) || !/^\d+$/.test(a.runAttempt)
      || a.url !== 'https://github.com/' + a.repository + '/actions/runs/' + a.runId) throw Error('Actions 来源不合法')
  } else if (release.actions !== null) throw Error('本地制品不得携带 Actions 身份')
  if (!['bundled','registry'].includes(tooling?.mode) || !semver.test(tooling.version)) throw Error('门户工具包信息不合法')
}

const css = `
:root{font:15px/1.65 "Inter","PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#172c34;background:#f7f9f7;font-synthesis:none;--green:#146f60;--ink:#162e35;--muted:#546d70;--line:#dbe5df}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:22px}body{margin:0}a{color:var(--green);text-decoration:none}a:hover{text-decoration:underline}a:focus-visible,button:focus-visible{outline:3px solid #319b85;outline-offset:4px}h1,h2,h3,p{margin:0}h1,h2,h3{line-height:1.28}code,pre{font-family:"SFMono-Regular",Consolas,monospace}code{overflow-wrap:anywhere}pre{margin:14px 0;padding:15px 17px;background:#edf3ef;border:1px solid var(--line);border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.75;color:#21443b}.wrap{width:min(1180px,calc(100% - 48px));margin:auto}.skip{position:absolute;left:18px;top:-70px;padding:10px 14px;background:white;z-index:3}.skip:focus{top:10px}
header{background:#19362f;color:#f0f8f1;border-bottom:1px solid #315048}.header-inner{height:72px;display:flex;align-items:center;gap:34px}.brand{font-size:20px;font-weight:740;letter-spacing:-.7px;color:white;display:flex;align-items:center;gap:10px;white-space:nowrap}.mark{width:32px;height:32px;display:grid;place-items:center;background:#bde9d0;color:#173c31;border-radius:8px;font-weight:850}.brand small{color:#c2d5c9;font-size:15px;font-weight:500;letter-spacing:0}.header-inner nav{display:flex;align-items:center;gap:27px;margin-left:auto}.header-inner nav a{font-size:14px;color:#dae9df;white-space:nowrap}.header-inner .repo{border:1px solid #709387;padding:8px 13px;border-radius:7px}.hero{background:#edf3ec;border-bottom:1px solid var(--line)}.hero-inner{display:grid;grid-template-columns:1.08fr .92fr;gap:64px;align-items:center;padding:58px 0 52px}.label{font-size:12px;font-weight:730;color:var(--green);letter-spacing:1.1px}.hero h1{max-width:660px;font-size:clamp(37px,4.3vw,58px);line-height:1.14;letter-spacing:-2.1px;margin:15px 0 18px}.hero h1 span{color:var(--green)}.hero-copy{font-size:16px;color:#46605a;max-width:600px}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:25px}.button{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:9px 17px;border-radius:7px;border:1px solid #b4c9bf;font-weight:650;background:white;color:var(--green)}.button.primary{background:var(--green);color:white;border-color:var(--green)}.button:hover{box-shadow:0 2px 7px #143c3020;text-decoration:none}.stack{font-size:12px;color:#526d62;margin-top:18px}.flow-card{background:#19362f;color:#eaf5ed;padding:24px;border-radius:14px;border:1px solid #2d5548;box-shadow:0 15px 35px #173b2910}.flow-card h2{font-size:17px;margin-bottom:16px}.flow-line{display:grid;grid-template-columns:25px 1fr;gap:13px;align-items:start}.flow-track{display:flex;flex-direction:column;align-items:center;height:100%}.dot{width:12px;height:12px;background:#a4dcbc;border-radius:50%;margin-top:13px;flex:none;box-shadow:0 0 0 5px #bde9d018}.flow-line:not(:last-child) .flow-track:after{content:"";height:100%;width:1px;background:#6d9282}.flow-node{padding:10px 13px;background:#25473c;border:1px solid #416658;border-radius:8px;margin-bottom:10px}.flow-node strong{font-size:14px;color:#f1fbf3;display:block}.flow-node span{font-size:12px;color:#c1d8c8}.flow-line:last-child .flow-node{margin:0}.flow-card p{color:#c5ded0;font-size:12px;margin-top:15px}
.strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);border-radius:12px;background:white;margin:24px auto 0;overflow:hidden}.stat{padding:20px 23px;min-width:0}.stat+.stat{border-left:1px solid var(--line)}.stat span{color:var(--muted);font-size:13px;display:block}.stat strong{font-size:27px;line-height:1.3;display:block;margin:7px 0 2px;letter-spacing:-.7px;overflow-wrap:anywhere}.stat small{font-size:12px;color:#526b63;display:block}.stat:first-child strong{color:var(--green)}
.section{padding-top:44px}.section-title{display:flex;align-items:end;justify-content:space-between;gap:15px;margin-bottom:18px}.section-title h2{font-size:27px;letter-spacing:-.7px}.section-title p{color:var(--muted);font-size:13px;margin-top:6px}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.card{background:white;border:1px solid var(--line);border-radius:12px;padding:23px;display:flex;flex-direction:column;align-items:start;min-width:0}.card h3{font-size:20px;margin:15px 0 9px;letter-spacing:-.3px}.card p{font-size:14px;color:#546b67;margin:0 0 16px}.card a{font-weight:650;margin-top:auto}.card .tag{font-size:11px;font-weight:630;border-radius:5px;background:#e7f3eb;color:#2d6652;padding:4px 8px}.card .tag.local{background:#f0f1ed;color:#58665d}.card .icon{color:var(--green);font-size:13px;font-family:Consolas,monospace;font-weight:700;margin-bottom:12px;letter-spacing:.2px}.card .command{font-size:12px;color:#345749;background:#f1f5f1;padding:7px 10px;border-radius:6px;margin-bottom:13px;max-width:100%}
.arch-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.panel{border:1px solid var(--line);border-radius:12px;background:#fff;padding:24px;min-width:0}.panel h3{font-size:19px;margin-bottom:12px}.panel p{font-size:14px;color:var(--muted);margin:10px 0}.layers{display:grid;gap:9px}.layer{display:grid;grid-template-columns:110px 1fr;gap:13px;background:#f4f7f4;border:1px solid #dbe6dc;padding:12px 14px;border-radius:8px;align-items:center}.layer strong{font-size:13px;color:#315b4d}.layer span{font-size:13px;color:#4d635e}.layer:last-child{background:#e8f3ed}.chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.chip{font-size:12px;color:#3f6758;border:1px solid #d3e4d9;border-radius:4px;padding:4px 7px;background:#f4f8f5}.boundary{padding:12px 14px;border-left:3px solid #84aa95;background:#f2f6f1;color:#48645a;font-size:13px;margin-top:15px}.boundary strong{color:#234338}
.evidence-grid{display:grid;grid-template-columns:1.2fr .8fr;gap:16px}.evidence-panel dl{display:grid;grid-template-columns:115px minmax(0,1fr);gap:11px 10px;font-size:13px;margin:14px 0}.evidence-panel dt{color:var(--muted)}.evidence-panel dd{margin:0;overflow-wrap:anywhere}.link-row{display:flex;gap:16px;flex-wrap:wrap;margin:18px 0 0;font-size:13px;font-weight:650}.evidence-note{font-size:12px!important;line-height:1.7}.guide-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.guide-grid p{margin:8px 0}.guide-grid h3{margin-bottom:8px}footer{margin-top:48px;border-top:1px solid var(--line);padding:22px 0 30px;color:#576f64;font-size:12px}footer .wrap{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}
@media(max-width:920px){.header-inner{gap:12px}.header-inner nav{gap:16px}.hero-inner{gap:25px}.stat{padding:17px 14px}.stat strong{font-size:23px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.arch-grid,.evidence-grid{grid-template-columns:1fr}}
@media(max-width:680px){.wrap{width:calc(100% - 32px)}.header-inner{height:auto;padding:15px 0 13px;flex-wrap:wrap}.brand{font-size:18px}.header-inner nav{order:3;width:100%;margin:0;gap:18px;flex-wrap:wrap}.header-inner nav a{font-size:13px}.header-inner .repo{padding:0;border:0}.hero-inner{grid-template-columns:1fr;gap:28px;padding:32px 0}.hero h1{font-size:clamp(25px,8vw,36px);letter-spacing:-.8px}.hero-copy{font-size:15px}.flow-card{padding:18px}.strip{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:16px}.stat:nth-child(3){border-left:0}.stat:nth-child(n+3){border-top:1px solid var(--line)}.stat strong{font-size:25px}.section{padding-top:32px}.section-title{align-items:start;flex-direction:column}.section-title h2{font-size:24px}.cards,.guide-grid{grid-template-columns:1fr}.card,.panel{padding:19px}.layer{grid-template-columns:85px 1fr;padding:10px}.evidence-panel dl{grid-template-columns:1fr;gap:5px}.evidence-panel dd{margin-bottom:7px}footer{margin-top:32px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`

const cards = [
  {icon:'APP / Vue',state:'在线 · 示例数据',title:'业务管理后台',description:'从标准订单管理模块理解应用分层、业务模块、共享组件以及真实筛选交互。',link:'./admin/',action:'订单管理 →'},
  {icon:'UI / Registry',state:'在线 · 可交互',title:'组件工作台',description:'查看真实组件、属性、事件、使用示例与适用边界。组件契约与源码由工程检查校验。',link:'./workbench/',action:'组件工作台 →'},
  {icon:'CI / Gate',state:'在线 · 制品证据',title:'工程工作台',description:'查阅当前制品的任务依赖、门禁结果、性能预算、实测样本与远程运行查询。',link:'./engineering/',action:'工程工作台 →'},
  {icon:'CLI / Context',state:'在线 · 真实命令回放',title:'脚手架与工程知识',description:'查看当前提交的实际组件检索、契约、模块 dry-run 与架构检查结果；在线只读回放。',link:'./cli/',action:'CLI 实验室 →'},
  {icon:'SDK / SSE',state:'在线 · 浏览器模拟',title:'Agent 前端 SDK',description:'实际运行 SDK 的事件归约、断流重连、审批绑定与只读工件检查；模拟事件，不执行模型或仓库操作。',link:'./agent/',action:'Agent 控制台 →'},
  {icon:'A/B / Benchmark',state:'证据待归档',title:'AI 研发效能评测',description:'对同一任务开展原生 Agent 与 WeaveFE 辅助的配对实验，独立检查功能、复用、约束和耗时。',link:'./benchmark/',action:'研发效能评测 →'}
]
function renderCard(c) {
  return `<article class="card"><span class="icon">${c.icon}</span><span class="tag${c.state.startsWith('在线')?'':' local'}">${c.state}</span><h3>${c.title}</h3><p>${c.description}</p>${c.command?`<code class="command">${c.command}</code>`:''}<a href="${c.link}">${c.action}</a></article>`
}

// 调用者必须先重新核验 CI gate；这里不是独立的门禁或部署证明。
export function renderPortfolio(release, tooling, benchmarkBatches = 0) {
  if (!Number.isSafeInteger(benchmarkBatches) || benchmarkBatches < 0) throw Error('评测批次数量非法')
  validate(release, tooling)
  const remote = release.source === 'github-actions'
  const {passedTasks,plannedTasks} = release.verification
  const toolingLabel = tooling.mode === 'bundled' ? '本地锁定 tarball' : '精确 Registry 依赖'
  const npmNote = tooling.mode === 'bundled'
    ? '本次 Studio 使用 Git 跟踪的本地工具包。未切换公共 npm 依赖，不把候选包当作已公开发布。'
    : '本次 Studio 使用精确 Registry 版本；公网回执与锁文件需由发布工具独立核验。此门户不实时查询 npm。'
  const pipelineLink = remote
    ? `<a href="${escape(release.actions.url)}">原始 GitHub Actions ↗</a>`
    : '<span>本地验证：无远程运行链接</span>'
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="WeaveFE Studio：面向 AI 研发的前端工程平台，展示组件生态、Agent SDK、质量门禁和可追溯的工程交付。"><title>WeaveFE Studio · AI 前端工程平台</title><style>${css}</style></head>
<body><a class="skip" href="#main">跳到主要内容</a>
<header><div class="wrap header-inner"><a class="brand" href="./" aria-label="WeaveFE Studio 首页"><span class="mark" aria-hidden="true">W</span>WeaveFE <small>Studio</small></a><nav aria-label="门户导航"><a href="#workspaces">体验工作台</a><a href="#architecture">工程架构</a><a href="#evidence">验证证据</a><a href="#start">本地接入</a><a class="repo" href="${coreRepo}">GitHub ↗</a></nav></div></header>
<main id="main">
<section class="hero"><div class="wrap hero-inner"><div><div class="label">AI-READY FRONTEND ENGINEERING</div><h1>让 AI 研发建立在<br><span>可验证的工程体系</span>之上</h1><p class="hero-copy">WeaveFE 将前端工程规范、组件知识、Agent 交互协议和持续交付串联起来，让开发者与 Coding Agent 在同一套真实项目约束下协作。</p><div class="actions"><a class="button primary" href="#workspaces">体验工作台</a><a class="button" href="./cases/">技术案例与源码 →</a></div><p class="stack">Vue 3 · TypeScript · Vite · pnpm Monorepo</p></div>
<div class="flow-card"><h2>从需求到交付</h2>
<div class="flow-line"><span class="flow-track" aria-hidden="true"><i class="dot"></i></span><div class="flow-node"><strong>项目知识与约束</strong><span>源码索引 · 组件契约 · 工程 Policy</span></div></div>
<div class="flow-line"><span class="flow-track" aria-hidden="true"><i class="dot"></i></span><div class="flow-node"><strong>开发者 / Coding Agent</strong><span>CLI / MCP 按需查询 · 自主实现源码</span></div></div>
<div class="flow-line"><span class="flow-track" aria-hidden="true"><i class="dot"></i></span><div class="flow-node"><strong>确定性工程验证</strong><span>架构与组件检查 · CI DAG · 质量门禁</span></div></div>
<div class="flow-line"><span class="flow-track" aria-hidden="true"><i class="dot"></i></span><div class="flow-node"><strong>可追溯交付制品</strong><span>Git HEAD · SHA-256 清单 · Pages</span></div></div>
<p>不要求所有代码通过生成器创建；门禁不依赖 LLM 自我判断。</p></div></div></section>
<div class="wrap">
<section class="strip" aria-label="当前制品摘要"><div class="stat"><span>全量 CI 门禁</span><strong>${passedTasks}/${plannedTasks}</strong><small>任务通过 / 应执行</small></div><div class="stat"><span>验证来源</span><strong>${remote?'Actions':'本地 CI'}</strong><small>${remote?'GitHub Actions 制品':'非远程流水线'}</small></div><div class="stat"><span>可体验应用</span><strong>${release.apps.length}</strong><small>后台 · 组件 · 工程 · Agent</small></div><div class="stat"><span>Studio 工具包</span><strong>v${escape(tooling.version)}</strong><small>${toolingLabel}</small></div></section>
<section class="section" id="workspaces"><div class="section-title"><div><h2>工程能力与体验入口</h2><p>四个应用与 CLI 回放来自当前制品；Agent 使用浏览器模拟协议事件。</p></div></div><div class="cards">${cards.map(c=>renderCard(c.link==='./benchmark/'?{...c,state:benchmarkBatches?'在线 · 真实记录投影':'在线 · 证据待导入'}:c)).join('')}</div></section>
<section class="section" id="architecture"><div class="section-title"><div><h2>整体架构</h2><p>WeaveFE 是工程基础设施，Studio 是应用与验证场景；两者独立迭代。</p></div></div>
<div class="arch-grid"><article class="panel"><h3>WeaveFE · 工具链与工程约束</h3><div class="layers"><div class="layer"><strong>项目接入</strong><span>create-weavefe / CLI · 新建与存量接入</span></div><div class="layer"><strong>事实层</strong><span>源码索引 · 组件 Registry · Policy</span></div><div class="layer"><strong>消费入口</strong><span>CLI / MCP · 自研与外部 Coding Agent</span></div><div class="layer"><strong>验证层</strong><span>架构检查 · 组件契约 · CI / Quality</span></div></div><div class="boundary"><strong>设计边界：</strong>知识帮助生成，确定性验证负责阻断。不内置 LLM，不用 Schema 代替复杂业务源码。</div><div class="link-row"><a href="${coreRepo}">工具链源码 ↗</a></div></article>
<article class="panel"><h3>WeaveFE Studio · 应用与运行生态</h3><div class="layers"><div class="layer"><strong>应用层</strong><span>admin · workbench · engineering-console · agent-console</span></div><div class="layer"><strong>共享层</strong><span>packages/ui · 真实 Vue 组件与契约</span></div><div class="layer"><strong>Agent 交互</strong><span>agent-core / agent-vue / agent-ui</span></div><div class="layer"><strong>交付层</strong><span>GitHub Actions · 验证制品 · Pages</span></div></div><div class="boundary"><strong>设计边界：</strong>Agent SDK 管理客户端事件与交互，不是 Coding Agent 执行引擎；后端任务状态由服务端事件推进。</div><div class="link-row"><a href="${studioRepo}">Studio 源码 ↗</a></div></article></div></section>
<section class="section" id="evidence"><div class="section-title"><div><h2>验证证据</h2><p>当前门户、四个应用、案例与 CLI 证据绑定同一次完整验证与交付制品；Benchmark 绑定历史实验，Agent 业务事件仍是模拟。</p></div></div><div class="evidence-grid"><article class="panel evidence-panel"><h3>当前制品身份</h3><dl><dt>验证来源</dt><dd>${remote?'GitHub Actions':'本地 CI（未执行远程部署）'}</dd><dt>验证结果</dt><dd>全量门禁通过 · ${passedTasks}/${plannedTasks} 项</dd><dt>Git Commit</dt><dd><code>${escape(release.headSha)}</code></dd><dt>WeaveFE Run</dt><dd><code>${escape(release.runId)}</code></dd><dt>制品 SHA-256</dt><dd><code>${escape(release.artifactDigest)}</code></dd></dl><div class="link-row"><a href="./engineering/">查看任务与质量证据</a><a href="./release.json">发布清单 JSON</a><a href="./engineering-evidence.json">工程证据 JSON</a><a href="./cli-evidence.json">CLI 证据 JSON</a>${pipelineLink}</div><p class="evidence-note">门禁通过只证明此制品在对应提交及环境下通过验证；是否已上线以 Pages deploy 与线上逐文件核验为准。摘要一致不等于数字签名。性能实测是实验室数据，不代表生产监控。</p></article>
<article class="panel"><h3>工具包与发布状态</h3><div class="chips"><span class="chip">${toolingLabel}</span><span class="chip">v${escape(tooling.version)}</span></div><p>${npmNote}</p><p>Registry 发布与迁移独立推进，不影响本地工程、组件工作台和已有 Pages 交付。</p><div class="link-row"><a href="${studioRepo}/blob/main/docs/REGISTRY_TOOLING.md">查看 Registry 接入指南 ↗</a></div></article></div></section>
<section class="section" id="start"><div class="section-title"><div><h2>本地接入与研发</h2><p>使用已提交的锁文件和本地工具包，不依赖公共 npm 发布完成。</p></div></div><div class="guide-grid"><article class="panel"><h3>启动 Studio 与工程检查</h3><pre>git clone ${studioRepo}.git
cd weavefe-studio
pnpm install --frozen-lockfile
pnpm dev</pre><p>使用与 packageManager 一致的 pnpm 版本。另开终端执行：</p><pre>pnpm dev:workbench
pnpm context
pnpm components search "订单 筛选" --json
pnpm check:arch
pnpm check:components</pre><p>既可通过 CLI 生成模块，也可手写模块；索引和约束检查基于实际源码。</p></article><article class="panel" id="agent"><h3>Agent SDK · 本地 HTTP 演示</h3><pre>pnpm dev:agent</pre><p>在启动输出的本地地址访问 Agent 控制台，体验 SSE 事件流、正常审批、断流自动重连或验证失败场景。无需 API Key。</p><div class="boundary"><strong>运行边界：</strong>本地 HTTP/SSE 与静态 Pages 共用固定事件引擎。Pages 的内存 fetch 适配器不请求 API；FE-Agent 工件只读解析，不上传。真实后端接入需要独立协议服务、认证与授权。</div><div class="link-row"><a href="${studioRepo}/tree/main/apps/agent-console">Agent 控制台源码 ↗</a></div></article><article class="panel" id="benchmark"><h3>AI Benchmark · 研发效能评测</h3><p>同一 Git 基线、同一任务、同一 Agent / 模型 / 模式，比较原生研发（A）与 WeaveFE 辅助（B）。独立验证功能覆盖、组件复用、不适用约束与墙钟耗时。</p><div class="boundary">${benchmarkBatches?'已导入 '+benchmarkBatches+' 个实验批次；公开投影不等于原始会话核验。':'本版本尚未归档完整原始证据，不展示效率提升百分比。'} <a href="./benchmark/">查看实验记录与评测边界</a>。</div></article><article class="panel"><h3>完整交付路径</h3><p>全量 CI → 重新核验 Gate → 组装同一构建制品 → 浏览器检查 → 维护者明确授权发布 → 线上文件摘要校验。</p><p>日常 PR 保留增量验证；仅全量验证制品进入 Pages 组装，发布默认关闭。</p><div class="link-row"><a href="${studioRepo}/actions">查看仓库 Actions ↗</a><a href="${studioRepo}/blob/main/docs/REMOTE_DELIVERY.md">交付指南 ↗</a></div></article></div></section>
</div></main>
<footer><div class="wrap"><span>WeaveFE Studio · 个人开源工程作品集</span><span><a href="${coreRepo}">WeaveFE</a> · <a href="${studioRepo}">Studio</a> · 门户 V0.9.3</span></div></footer></body></html>`
}
