// 已通过全量 Gate 的发布数据汇总。不是新的 Gate 或远程部署证明。
import { summarize, countChecks } from './benchmark-evidence.mjs'
import { sourceCatalog } from './casebook-sources.mjs'
import { stories } from './casebook-content.mjs'

const requireThat=(ok,message)=>{if(!ok)throw Error('技术案例证据：'+message)}
const exact=(regex,v)=>typeof v==='string'&&regex.test(v)
const sha=v=>exact(/^[a-f0-9]{40}$/,v)
const digest=v=>exact(/^[a-f0-9]{64}$/,v)
const uuid=v=>exact(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,v)
const integer=v=>Number.isSafeInteger(v)&&v>=0
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
// 此链接是核实过的历史部署，而不是当前本地构建的来源。
const historicalDeployment = Object.freeze({headSha:'3c71b2eeb5a3513c14150510324dcd4dbf091d3d',runId:'52250686320',runNumber:17,url:'https://github.com/coding-man-wang/weavefe-studio/actions/runs/52250686320',status:'deployed-and-verified'})
export function evidenceSourceLinks(){
  const {snapshots,sources}=sourceCatalog
  const expected={core:'coding-man-wang/weavefe',studio:'coding-man-wang/weavefe-studio'}
  for(const [id,s] of Object.entries(snapshots))requireThat(s.repo===expected[id]&&sha(s.ref),'源码快照身份非法')
  requireThat(new Set(stories.flatMap(s=>s.sources)).size===Object.keys(sources).length,'源码索引未完整使用')
  return Object.fromEntries(Object.entries(sources).map(([id,s])=>{
    requireThat(Object.hasOwn(expected,s.key)&&Object.hasOwn(snapshots,s.key)&&sha(s.blobSha)&&integer(s.line)&&s.line>0&&typeof s.path==='string'&&s.path.split('/').every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..'),'非法源码引用')
    const snap=snapshots[s.key]
    return [id,{...s,repo:snap.repo,ref:snap.ref,url:'https://github.com/'+snap.repo+'/blob/'+snap.ref+'/'+s.path+'#L'+s.line}]
  }))
}
function sameIdentity(release,data){
  requireThat(data?.schemaVersion===1&&data.source===release.source&&data.headSha===release.headSha&&data.runId===release.runId,'公开证据与当前发布身份不一致')
}
export function buildCasebook({release,engineering,cli,benchmark,tooling}){
  requireThat(release?.schemaVersion===1&&sha(release.headSha)&&uuid(release.runId)&&digest(release.artifactDigest)&&['local','github-actions'].includes(release.source),'发布身份非法')
  const v=release.verification,ev=engineering?.verification
  requireThat(v?.strategy==='full'&&integer(v.plannedTasks)&&v.plannedTasks>0&&v.passedTasks===v.plannedTasks,'仅接受全量已通过门禁')
  requireThat(['bundled','registry'].includes(tooling?.mode)&&exact(/^\d+\.\d+\.\d+$/,tooling.version),'工具包身份非法')
  sameIdentity(release,engineering);sameIdentity(release,cli)
  requireThat(engineering.artifactDigest===release.artifactDigest&&ev?.strategy==='full'&&ev.status==='passed'&&ev.passedTasks===v.passedTasks&&ev.plannedTasks===v.plannedTasks&&Array.isArray(ev.tasks)&&ev.tasks.length===v.plannedTasks&&ev.tasks.every(t=>t.status==='passed')&&finite(ev.durationMs),'工程任务证据不完整')
  if(release.source==='github-actions'){
    const a=release.actions
    requireThat(exact(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,a?.repository)&&exact(/^\d+$/,a.runId)&&exact(/^\d+$/,a.runAttempt)&&a.url==='https://github.com/'+a.repository+'/actions/runs/'+a.runId&&a.url===engineering.actions?.url&&a.runAttempt===engineering.actions?.runAttempt,'远程运行身份不一致')
  }else requireThat(release.actions===null&&engineering.actions===null,'本地不得声称为远程运行')
  requireThat(cli.mode==='captured-readonly-cli'&&Array.isArray(cli.entries)&&cli.entries.length===4&&cli.entries.every(c=>c.exitCode===0),'CLI 命令证据缺失')
  const results={}
  for(const id of ['architecture','generate','search','inspect']){
    const found=cli.entries.filter(c=>c.id===id);requireThat(found.length===1,'CLI 记录重复或缺失：'+id);results[id]=found[0].result
  }
  const arch=results.architecture
  requireThat(arch?.status==='passed'&&digest(arch.fingerprint)&&['files','modules','edges','errors','warnings'].every(k=>integer(arch.summary?.[k]))&&arch.summary.errors===0,'架构检查不完整')
  const gen=results.generate
  requireThat(gen?.status==='preview'&&gen.operation==='create_feature'&&gen.conflict===false&&gen.target==='apps/admin/src/features/customers'&&Array.isArray(gen.operations)&&gen.operations.length===2&&new Set(gen.operations.map(x=>x.path)).size===2&&gen.operations.every(x=>x.type==='create'&&['index.ts','README.md'].includes(x.path)),'生成预览不完整')
  const search=results.search,inspect=results.inspect
  requireThat(search?.status==='passed'&&search.query==='订单 筛选'&&digest(search.fingerprint)&&digest(inspect?.fingerprint)&&inspect.status==='passed'&&search.fingerprint===inspect.fingerprint&&Array.isArray(search.results)&&search.results.every(v=>integer(v.score)&&exact(/^[a-z0-9-]+$/,v.component?.id)),'组件查询证据非法')
  const c=inspect.component
  requireThat(c?.id==='filter-bar'&&c.exportName==='FilterBar'&&Array.isArray(c.props)&&Array.isArray(c.events)&&c.props.every(p=>exact(/^[a-zA-Z][a-zA-Z0-9-]*$/,p.name)&&['string','number','boolean','string[]'].includes(p.type)&&typeof p.required==='boolean')&&c.events.every(e=>exact(/^[a-zA-Z][a-zA-Z0-9:-]*$/,e.name)&&['none','string'].includes(e.payload)),'组件契约不完整')
  requireThat(c.props.some(p=>p.name==='selected'&&p.type==='string')&&c.events.some(e=>e.name==='update:selected'&&e.payload==='string'),'单选契约已变化，需评审讲解案例')
  const browserTasks=ev.tasks.filter(t=>t.kind==='browser'&&t.workspace==='@weavefe-studio/agent-console')
  requireThat(browserTasks.length>0,'缺少 Agent 浏览器验证')
  requireThat(Array.isArray(engineering.quality),'缺少当前质量实测')
  const adminQuality=engineering.quality.filter(x=>x.app==='@weavefe-studio/admin')
  requireThat(adminQuality.length===1,'缺少唯一的 Admin 质量实测')
  const q=adminQuality[0]
  requireThat(q.app==='@weavefe-studio/admin'&&q.status==='passed'&&uuid(q.runId)&&integer(q.sampleCount)&&q.sampleCount>=3&&q.measuredSamples===q.sampleCount&&Array.isArray(q.checks)&&q.checks.every(x=>x.status==='passed'),'质量测量不完整')
  const check=(id,unit)=>{
    const list=q.checks.filter(x=>x.id===id)
    requireThat(list.length===1&&list[0].unit===unit&&finite(list[0].actual)&&finite(list[0].limit)&&list[0].actual<=list[0].limit,'质量预算证据非法 '+id)
    return {id,actual:list[0].actual,limit:list[0].limit,unit,status:list[0].status}
  }
  requireThat(benchmark?.schemaVersion===1&&Array.isArray(benchmark.batches),'实验归档非法')
  const seen=new Set(),seenSuite=new Set(),seenRun=new Set()
  const batches=benchmark.batches.map(b=>{
    const s=summarize(b)
    requireThat(!seen.has(b.id)&&!seenSuite.has(b.suiteSha256),'重复实验批次');seen.add(b.id);seenSuite.add(b.suiteSha256)
    for(const r of b.runs){requireThat(!seenRun.has(r.runSha256),'重复实验运行');seenRun.add(r.runSha256)}
    const armSummary=(r,caseId)=>({
      status:r.status,durationMs:r.durationMs,query:r.query,interventions:r.interventions,
      metrics:r.status==='blocked'?null:countChecks(r.checks,caseId)
    })
    return {id:b.id,sourceCommit:b.sourceCommit,agent:b.agent,model:b.model,mode:b.mode,eligiblePairs:s.eligiblePairs,plannedPairs:s.plannedPairs,pairs:s.pairs.map(p=>({caseId:p.caseId,trial:p.trial,eligible:p.eligible,a:armSummary(p.a,p.caseId),b:armSummary(p.b,p.caseId)}))}
  })
  return {schemaVersion:1,source:release.source,headSha:release.headSha,runId:release.runId,artifactDigest:release.artifactDigest,actions:release.actions,tooling:{...tooling},
    historicalDeployment,sourceSnapshots:sourceCatalog.snapshots,sources:evidenceSourceLinks(),
    architecture:{summary:Object.fromEntries(['files','modules','edges','errors','warnings'].map(k=>[k,arch.summary[k]])),previewTarget:gen.target,previewFiles:gen.operations.map(op=>op.path)},
    component:{query:search.query,candidates:search.results.map(x=>({id:x.component.id,score:x.score})),props:c.props.map(p=>({name:p.name,type:p.type,required:p.required})),events:c.events.map(e=>({name:e.name,payload:e.payload}))},
    agent:{browserTaskCount:browserTasks.length,simulation:'browser-memory-protocol-demo'},
    delivery:{passedTasks:v.passedTasks,plannedTasks:v.plannedTasks,durationMs:ev.durationMs},
    quality:{app:q.app,runId:q.runId,measuredSamples:q.measuredSamples,sampleCount:q.sampleCount,budgets:[check('initialJsGzipKb','KiB'),check('lcpMs','ms')]},
    benchmark:{batches,eligiblePairs:batches.reduce((sum,b)=>sum+b.eligiblePairs,0),plannedPairs:batches.reduce((sum,b)=>sum+b.plannedPairs,0)}}
}
