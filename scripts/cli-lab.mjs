// 只在已核验的构建提交中执行固定只读命令；浏览器只回放公开投影。
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'

const commands = Object.freeze([
  {id:'search',title:'发现可复用组件',description:'用需求关键词寻找候选组件，而不是直接重新实现筛选功能。',args:['components','search','订单 筛选','--json'],command:'pnpm exec weavefe components search "订单 筛选" --json'},
  {id:'inspect',title:'核对组件契约',description:'检查真实公开组件的属性、事件与责任边界，判断是否适合当前需求。',args:['components','inspect','filter-bar','--json'],command:'pnpm exec weavefe components inspect filter-bar --json'},
  {id:'generate',title:'预览模块生成',description:'预览 customers 模块将新增的文件；dry-run 不创建模块。手写模块同样可被发现。',args:['generate','feature','customers','--app','admin','--dry-run','--json'],command:'pnpm exec weavefe generate feature customers --app admin --dry-run --json'},
  {id:'architecture',title:'验证架构约束',description:'基于实际源码和依赖边界验证当前工程；不依赖 Agent 的自我判断。',args:['check','architecture','--json'],command:'pnpm exec weavefe check architecture --json'}
])
const requireThat=(condition,message)=>{if(!condition)throw Error('CLI 实验室：'+message)}
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x)
const fingerprint=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
const integer=x=>Number.isSafeInteger(x)&&x>=0
const string=x=>{requireThat(typeof x==='string'&&x.length<=2000,'无效公开文本');return x}
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const array=x=>{requireThat(Array.isArray(x)&&x.length<=100,'无效公开数组');return x}

function projectComponent(c,{contract=false}={}){
  requireThat(c&&c.packageName==='@weavefe-studio/ui'&&/^[a-z0-9-]+$/.test(c.id),'组件身份不符')
  const base={id:c.id,exportName:string(c.exportName),packageName:c.packageName,description:string(c.description),category:string(c.category)}
  if(!contract)return base
  return {...base,props:array(c.props).map(p=>{
    requireThat(typeof p.required==='boolean','组件属性契约无效')
    return {name:string(p.name),type:string(p.type),required:p.required,description:string(p.description)}
  }),events:array(c.events).map(e=>({name:string(e.name),payload:string(e.payload),description:string(e.description)}))}
}
function checked(raw){
  requireThat(raw?.schemaVersion===1&&raw.status==='passed'&&fingerprint(raw.fingerprint),'命令检查不完整')
  return {schemaVersion:1,status:raw.status,fingerprint:raw.fingerprint}
}

export function projectCliResult(id,raw,root){
  if(id==='search'){
    const base=checked(raw)
    requireThat(raw.query==='订单 筛选','检索查询不符')
    return {...base,query:raw.query,results:array(raw.results).map(r=>{
      requireThat(integer(r.score),'无效匹配分数')
      return {component:projectComponent(r.component),score:r.score}
    })}
  }
  if(id==='inspect'){
    const base=checked(raw)
    requireThat(raw.component?.id==='filter-bar','指定组件不符')
    return {...base,component:projectComponent(raw.component,{contract:true})}
  }
  if(id==='generate'){
    const target='apps/admin/src/features/customers'
    requireThat(raw?.status==='preview'&&raw.operation==='create_feature'&&raw.conflict===false&&typeof raw.target==='string'&&path.resolve(raw.target)===path.resolve(root,target),'生成预览结果不符')
    const operations=array(raw.operations).map(op=>{
      requireThat(op.type==='create'&&['index.ts','README.md'].includes(op.path),'非预期生成操作')
      return {type:op.type,path:op.path}
    })
    requireThat(operations.length===2&&new Set(operations.map(op=>op.path)).size===2,'生成计划不完整')
    // 严格允许固定的相对路径；禁止将执行机绝对路径写入网站。
    return {status:raw.status,operation:raw.operation,target,operations,conflict:raw.conflict}
  }
  if(id==='architecture'){
    const base=checked(raw),summary={}
    for(const k of ['files','modules','edges','errors','warnings']){
      requireThat(integer(raw.summary?.[k]),'无效架构汇总');summary[k]=raw.summary[k]
    }
    requireThat(summary.errors===0&&Array.isArray(raw.violations),'架构检查未通过')
    return {...base,summary}
  }
  throw Error('CLI 实验室：未知命令')
}

export function captureCliEvidence(root,release){
  requireThat(sha(release.headSha)&&/^[0-9a-f-]{36}$/.test(release.runId)&&['local','github-actions'].includes(release.source),'无效制品身份')
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:15000}).trim()
  const assertClean=()=>requireThat(git(['rev-parse','HEAD'])===release.headSha&&!git(['status','--porcelain','--untracked-files=all']),'提交已变化或工作区不干净')
  assertClean()
  const entries=commands.map(c=>{
    const result=spawnSync(process.execPath,[path.join(root,'node_modules/@weavefe/cli/dist/index.js'),...c.args],{cwd:root,encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024})
    requireThat(result.status===0&&!result.error,'固定命令失败：'+c.id)
    const projected=projectCliResult(c.id,JSON.parse(result.stdout),root)
    assertClean()
    return {id:c.id,command:c.command,exitCode:result.status,result:projected}
  })
  return {schemaVersion:1,source:release.source,headSha:release.headSha,runId:release.runId,capturedAt:new Date().toISOString(),mode:'captured-readonly-cli',entries}
}

export function renderCliLab(evidence){
  requireThat(evidence?.mode==='captured-readonly-cli'&&sha(evidence.headSha)&&/^[0-9a-f-]{36}$/.test(evidence.runId)&&['local','github-actions'].includes(evidence.source)&&Array.isArray(evidence.entries)&&evidence.entries.length===commands.length,'回放身份或命令集合不完整')
  const panels=commands.map((c,i)=>{
    const entry=evidence.entries[i]
    requireThat(entry.id===c.id&&entry.command===c.command&&entry.exitCode===0,'回放命令不一致')
    return `<details name="cli-command" ${i===0?'open':''}><summary><span><strong>${escape(c.title)}</strong><small>${escape(c.description)}</small></span><span class="open-label">查看结果</span></summary><div class="terminal"><div class="terminal-head"><span class="dot" aria-hidden="true"></span>固定命令 · 退出码 ${entry.exitCode}</div><pre class="command">PS&gt; ${escape(c.command)}</pre><div class="output-label">实际 CLI 输出 · 公开字段投影</div><pre data-output="${c.id}">${escape(JSON.stringify(entry.result,null,2))}</pre></div></details>`
  }).join('')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WeaveFE · 工程 CLI 实验室</title><style>
  :root{font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif;color:#17342d;background:#f4f7f4}*{box-sizing:border-box}body{margin:0}a{color:#176f5e;text-decoration:none}a:hover{text-decoration:underline}a:focus-visible,summary:focus-visible{outline:3px solid #43a992;outline-offset:3px}header{background:#19362f;color:white;padding:19px 0}header a{color:#d3ebe0}header .wrap{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.wrap{width:min(1100px,calc(100% - 42px));margin:auto}main{padding:33px 0 50px}h1{font-size:clamp(27px,4vw,38px);line-height:1.2;margin:0 0 8px}p{color:#506a60;margin:8px 0}.notice{background:#e4f1e7;border:1px solid #ccdfd0;border-radius:9px;font-size:13px;padding:14px 16px;margin:20px 0}.layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,290px);gap:20px;align-items:start}.commands{display:grid;gap:12px}details,.identity{border:1px solid #d9e4dd;background:white;border-radius:10px;min-width:0}summary{list-style:none;cursor:pointer;display:flex;gap:14px;align-items:center;justify-content:space-between;padding:17px 19px}summary::-webkit-details-marker{display:none}summary strong,summary small{display:block}summary strong{font-size:17px}summary small{font-size:12px;color:#596e65;margin-top:3px}.open-label{font-size:12px;white-space:nowrap;color:#176f5e}details[open] .open-label{font-weight:700}details[open] summary{border-bottom:1px solid #d9e4dd}.terminal{background:#152d27;color:#dcf1e4;margin:12px 14px 14px;border-radius:8px;min-width:0;overflow:hidden}.terminal-head{font-size:12px;color:#b9d7c7;background:#224238;padding:10px 14px;display:flex;align-items:center;gap:9px}.dot{width:8px;height:8px;border-radius:50%;background:#8ac9a5}.terminal pre{font:13px/1.6 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:13px 16px}.terminal .command{color:#a9e0bf;border-bottom:1px solid #395a4a}.output-label{color:#a9c8b7;padding:12px 16px 0;font-size:12px}.terminal pre[data-output]{max-height:450px;overflow:auto}.identity{padding:19px}.identity h2{font-size:17px;margin:0 0 10px}.identity dl{margin:12px 0;font-size:13px}.identity dt{color:#61756a;margin-top:12px}.identity dd{margin:2px 0;overflow-wrap:anywhere}.identity code{font-size:12px}.identity a{display:block;margin:10px 0;font-size:13px;font-weight:650}.identity p{font-size:12px}@media(max-width:760px){.layout{grid-template-columns:1fr}.wrap{width:calc(100% - 28px)}.identity{grid-row:1}main{padding:23px 0}summary{padding:14px}.terminal{margin:9px}summary small{font-size:12px}}
  </style></head><body><header><div class="wrap"><a href="../">← WeaveFE Studio</a><span>工程工具 · CLI 实验室</span></div></header><main class="wrap"><h1>工程 CLI 实验室</h1><p>从组件发现到架构检查，沿真实研发任务看工具链如何提供可执行的知识与约束。</p><div class="notice"><strong>真实命令结果回放</strong>：以下四个固定命令在发布组装阶段由当前工具包实际执行，并经过公开字段投影。选择命令查看结果；浏览器不执行终端命令、不生成真实文件，也不接收任意命令输入。</div><div class="layout"><section class="commands" aria-label="命令回放">${panels}</section><aside class="identity"><h2>数据来源</h2><dl><dt>来源</dt><dd>${evidence.source==='github-actions'?'GitHub Actions 组装':'本地 CI 组装'}</dd><dt>Git Commit</dt><dd><code>${escape(evidence.headSha)}</code></dd><dt>WeaveFE Run</dt><dd><code>${escape(evidence.runId)}</code></dd><dt>采集时间（UTC）</dt><dd>${escape(evidence.capturedAt)}</dd></dl><a href="../cli-evidence.json">公开命令证据 JSON ↗</a><a href="../release.json">制品清单 ↗</a><a href="../workbench/">打开组件工作台 →</a><a href="../engineering/">查看完整工程门禁 →</a><p>结果仅绑定当前发布提交；不表示对访问者仓库执行了检查。完整性由发布清单及对应 Actions 流程核验。</p></aside></div></main></body></html>`
}
