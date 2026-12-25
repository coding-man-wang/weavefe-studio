import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const sha=/^[0-9a-f]{40}$/
const digest=/^[0-9a-f]{64}$/
const idPattern=/^[a-zA-Z0-9@/_.:-]{1,160}$/
const kinds=new Set(['lint','architecture','components','typecheck','test','build','quality','browser'])
const supportedChecks={initialJsGzipKb:'KiB',totalJsGzipKb:'KiB',maxRuntimeErrors:'条',maxNetworkErrors:'条',maxA11yViolations:'规则',lcpMs:'ms',cls:'',maxLongTaskMs:'ms',bundleGrowthPercent:'%',lcpGrowthPercent:'%'}
const textId=(x,label)=>{if(typeof x!=='string'||!idPattern.test(x))throw Error('非法 '+label);return x}
const number=(v,label)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw Error('无效 '+label);return v}
const metric=(v,label)=>{if(v===null)return null;if(typeof v!=='number'||!Number.isFinite(v))throw Error('无效 '+label);return v}
const time=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(x)||!Number.isFinite(Date.parse(x)))throw Error('无效测量时间');return x}
const hash=b=>createHash('sha256').update(b).digest('hex')
function median(values){const s=[...values].sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length?s.length%2?s[i]:(s[i-1]+s[i])/2:null}
function qualitySummary(report,task,release){
  if(report.status!=='passed'||report.gitHead!==release.headSha||report.gitDirty!==false||report.app!==task.workspace||!uuid.test(report.runId)||!Array.isArray(report.checks)||!Array.isArray(report.samples)||!Array.isArray(report.issues))throw Error('质量报告身份或结构不一致')
  const measured=report.samples.filter(s=>s.status==='measured')
  if(!measured.length||measured.length!==report.samples.length||report.checks.some(c=>c.status!=='passed'))throw Error('质量测量或门禁不完整')
  const series=key=>measured.flatMap(s=>typeof s[key]==='number'&&Number.isFinite(s[key])&&s[key]>=0?[s[key]]:[])
  const a11yRules=new Set()
  for(const s of measured){if(Array.isArray(s.a11y))for(const rule of s.a11y)if(typeof rule.id==='string'&&/^[a-z0-9-]{1,80}$/.test(rule.id))a11yRules.add(rule.id)}
  const checks=report.checks.filter(c=>Object.hasOwn(supportedChecks,c.id)).map(c=>{
    if(!['passed','failed','incomplete'].includes(c.status))throw Error('未知的质量门禁状态')
    if(c.unit!==supportedChecks[c.id])throw Error('质量门禁单位不一致')
    return {id:c.id,actual:metric(c.actual,'指标'),limit:number(c.limit,'预算'),unit:c.unit,status:c.status}
  })
  if(new Set(checks.map(c=>c.id)).size!==checks.length)throw Error('重复质量预算')
  return {app:report.app,runId:report.runId,status:report.status,browser:typeof report.environment?.browser==='string'&&/^\d+(\.\d+){2,4}$/.test(report.environment.browser)?report.environment.browser:null,startedAt:time(report.startedAt),finishedAt:time(report.finishedAt),sampleCount:report.samples.length,measuredSamples:measured.length,
    checks,omittedCheckCount:report.checks.length-checks.length,metrics:{fcpMedianMs:median(series('fcpMs')),lcpMedianMs:median(series('lcpMs')),clsMedian:median(series('cls')),maxLongTaskMedianMs:median(measured.flatMap(s=>Array.isArray(s.longTasks)&&s.longTasks.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0)?[Math.max(0,...s.longTasks)]:[]))},a11yRules:[...a11yRules].sort(),warningCount:report.issues.filter(i=>i.severity==='warning').length}
}

// 只投影明确允许公开的字段。禁止把原始计划、日志、Trace、URL、源码路径、异常堆栈直接序列化到 Pages。
export function projectEngineeringEvidence({release,plan,execution,qualityReports}){
  if(release.schemaVersion!==1||!uuid.test(release.runId)||!sha.test(release.headSha)||!digest.test(release.artifactDigest)||!['local','github-actions'].includes(release.source)||plan.headSha!==release.headSha||execution.headSha!==release.headSha||execution.runId!==release.runId||plan.impact.strategy!=='full'||!Array.isArray(plan.tasks)||!Array.isArray(execution.results)||plan.tasks.length!==execution.results.length)throw Error('投影身份不一致或非完整验证')
  const tasks=plan.tasks.map((task,i)=>{
    const result=execution.results[i]
    if(task.id!==result.id||!kinds.has(task.kind)||result.status!=='passed'||result.exitCode!==0||!Array.isArray(task.dependsOn))throw Error('任务证据不完整')
    return {id:textId(task.id,'任务 ID'),kind:task.kind,workspace:task.workspace===null?null:textId(task.workspace,'工作区'),dependsOn:task.dependsOn.map(x=>textId(x,'前置任务')),status:result.status,durationMs:number(result.durationMs,'任务耗时')}
  })
  const ids=new Set(tasks.map(t=>t.id));if(ids.size!==tasks.length||tasks.some(t=>t.dependsOn.some(d=>!ids.has(d))))throw Error('依赖任务集合不一致')
  const completed=new Set();while(completed.size<tasks.length){const ready=tasks.filter(t=>!completed.has(t.id)&&t.dependsOn.every(d=>completed.has(d)));if(!ready.length)throw Error('任务依赖循环');for(const t of ready)completed.add(t.id)}
  const qualityTasks=tasks.filter(t=>t.kind==='quality')
  const quality=qualityTasks.map(t=>{const report=qualityReports.get(t.id);if(!report)throw Error('缺少质量任务报告');return qualitySummary(report,t,release)})
  const affectedWorkspaces=plan.impact.affectedWorkspaces.map(x=>textId(x,'受影响工作区'))
  const source=release.source
  let actions=null
  if(source==='github-actions'){
    const a=release.actions
    if(!a||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(a.repository)||!/^\d+$/.test(a.runId)||!/^\d+$/.test(a.runAttempt)||a.url!=='https://github.com/'+a.repository+'/actions/runs/'+a.runId)throw Error('Actions 身份不合法')
    actions={repository:a.repository,runId:a.runId,runAttempt:a.runAttempt,url:a.url}
  }else if(release.actions!==null)throw Error('本地证据不能声明远程身份')
  return {schemaVersion:1,source,headSha:release.headSha,runId:release.runId,artifactDigest:release.artifactDigest,actions,
    verification:{strategy:'full',status:'passed',startedAt:time(execution.startedAt),finishedAt:time(execution.finishedAt),durationMs:number(execution.durationMs,'CI 耗时'),plannedTasks:tasks.length,passedTasks:tasks.length,changedFileCount:plan.changes.length,affectedWorkspaces,tasks},quality}
}

// 只有 prepare-pages 完成 V0.7 Gate 重验后才调用；再次绑定报告到任务收据与完整性清单。
export function readQualityReports(dir,plan,execution){
  const reports=new Map()
  for(const [i,task] of plan.tasks.entries()){
    if(task.kind!=='quality')continue
    const expected='quality/task-'+String(i+1).padStart(3,'0'), receipt=execution.results[i]?.quality
    if(!receipt||receipt.directory!==expected||!digest.test(receipt.integritySha256))throw Error('质量收据缺失或路径异常')
    const folder=path.join(dir,expected)
    const read=name=>{const p=path.join(folder,name);if(!fs.lstatSync(p).isFile()||fs.lstatSync(p).isSymbolicLink())throw Error('质量文件非法');return fs.readFileSync(p)}
    const manifest=read('integrity.json')
    if(hash(manifest)!==receipt.integritySha256)throw Error('质量收据摘要不一致')
    const integrity=JSON.parse(manifest), report=read('report.json')
    if(integrity['report.json']!==hash(report))throw Error('质量报告摘要不一致')
    reports.set(task.id,JSON.parse(report))
  }
  return reports
}
