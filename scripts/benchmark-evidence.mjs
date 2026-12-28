// V0.6.1 实验公开投影。只读原始记录，不执行候选源码、不复制日志/提示词/绝对路径。
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {cases} from './benchmark-cases.mjs'

const sha = /^[a-f0-9]{40}$/
const digest = /^[a-f0-9]{64}$/
const slug = /^[a-z0-9][a-z0-9-]{0,63}$/
const statuses = ['passed','failed']
const queries = ['yes','no','unknown']
const steps = ['install','lint','typecheck','check-arch','check-components','test','build','hidden-oracle']
const kinds = {requirements:'REQ',reuse:'REUSE',avoid:'AVOID'}
const exact = (regex,value) => typeof value==='string' && regex.test(value)
const hash = data => createHash('sha256').update(data).digest('hex')
const requireThat = (condition,message) => { if(!condition) throw Error(message) }
const integer = n => Number.isSafeInteger(n) && n>=0
const date = v => typeof v==='string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v
const same = (a,b,message) => {try{assert.deepStrictEqual(a,b)}catch{throw Error(message)}}
const expectedChecks = id => Object.entries(kinds).flatMap(([key,kind])=>cases[id][key].map(name=>({kind,name})))
const runId = (caseId,trial,arm) => caseId.toLowerCase()+'-t'+trial+'-'+arm.toLowerCase()
const cleanLabel = value => {
  requireThat(typeof value==='string'&&value.length>0&&value.length<=100&&/^[\p{L}\p{N} ._+()/-]+$/u.test(value)&&value.trim()===value&&!value.includes('..')&&!value.includes('/'),'模型或模式标签不合法；请使用简短公开名称')
  return /实际使用|填写|未确认|无法确认|^unknown$|^auto$/i.test(value)?'未确认':value
}

// 相对路径均由固定名称或受约束 ID 构造；禁止链接、越界和超大文件。
function plain(root,rel,max=8*1024*1024) {
  let p=root
  const parts=rel.split('/')
  requireThat(parts.every(x=>x&&x!=='.'&&x!=='..'&&!x.includes('\\')&&!x.includes(':')),'不安全证据路径')
  for(const [i,part] of parts.entries()){
    p=path.join(p,part);const stat=fs.lstatSync(p)
    requireThat(!stat.isSymbolicLink()&&(i===parts.length-1?stat.isFile():stat.isDirectory()),'非法证据文件 '+rel)
    if(i===parts.length-1)requireThat(stat.size<=max,'证据文件过大 '+rel)
  }
  return fs.readFileSync(p)
}
const read = (root,rel) => {
  const data=plain(root,rel)
  return {value:JSON.parse(data.toString('utf8')),sha256:hash(data)}
}
const countChecks = (checks,id) => Object.fromEntries(Object.entries(kinds).map(([key,kind])=>{
  const set=checks.filter(c=>c.kind===kind)
  return [key,{passed:set.filter(c=>c.status==='passed').length,total:cases[id][key].length,measured:set.length}]
}))
function validateKeys(value,keys,message) {
  requireThat(value&&typeof value==='object'&&!Array.isArray(value),message)
  same(Object.keys(value).sort(),keys.slice().sort(),message)
}
function checkIdentity(run,caseId,trial,arm) {
  requireThat(run&&run.id===runId(caseId,trial,arm)&&run.caseId===caseId&&run.trial===trial&&run.arm===arm,'运行身份不匹配')
}
function validateProjection(batch) {
  validateKeys(batch,['schemaVersion','id','origin','toolVersion','sourceCommit','sourceDigest','suiteSha256','agent','model','mode','metadataSource','caseIds','repeat','runs'],'公开批次字段不合法')
  requireThat(batch.schemaVersion===1&&batch.origin==='operator'&&batch.toolVersion==='0.6.1'&&exact(slug,batch.id)&&exact(sha,batch.sourceCommit)&&exact(digest,batch.sourceDigest)&&exact(digest,batch.suiteSha256),'公开批次身份不合法')
  requireThat(['codex','cursor'].includes(batch.agent)&&cleanLabel(batch.model)===batch.model&&cleanLabel(batch.mode)===batch.mode,'Agent 元数据不合法')
  validateKeys(batch.metadataSource,['model','mode'],'元数据来源非法')
  requireThat(Object.values(batch.metadataSource).every(x=>['suite','operator-supplement'].includes(x)),'元数据来源非法')
  requireThat(Array.isArray(batch.caseIds)&&batch.caseIds.length>0&&batch.caseIds.length<=3&&batch.caseIds.every(id=>Object.hasOwn(cases,id))&&new Set(batch.caseIds).size===batch.caseIds.length&&Number.isInteger(batch.repeat)&&batch.repeat>=1&&batch.repeat<=5,'实验计划不合法')
  requireThat(Array.isArray(batch.runs)&&batch.runs.length===batch.caseIds.length*batch.repeat*2,'必须保留整个实验批次')
  const seen=new Set()
  for(const run of batch.runs){
    validateKeys(run,['id','caseId','trial','arm','status','snapshotDigest','oracleDigest','runSha256','resultSha256','oracleResultDigest','durationMs','interventions','query','changedFiles','protectedCount','commands','checks'],'公开运行字段非法')
    requireThat(batch.caseIds.includes(run.caseId)&&Number.isInteger(run.trial)&&run.trial>=1&&run.trial<=batch.repeat&&['A','B'].includes(run.arm),'运行超出计划')
    checkIdentity(run,run.caseId,run.trial,run.arm)
    requireThat(!seen.has(run.id),'重复运行');seen.add(run.id)
    requireThat(['passed','failed','blocked'].includes(run.status)&&[run.snapshotDigest,run.runSha256,run.resultSha256].every(x=>exact(digest,x))&&run.oracleDigest===cases[run.caseId].oracleDigest,'运行证据身份不合法')
    requireThat([run.durationMs,run.interventions,run.changedFiles,run.protectedCount].every(integer)&&run.protectedCount<=run.changedFiles&&queries.includes(run.query),'运行数字或查询记录不合法')
    requireThat(Array.isArray(run.commands)&&Array.isArray(run.checks),'运行证据结构非法')
    if(run.status==='blocked'){
      requireThat(run.protectedCount>0&&run.commands.length===0&&run.checks.length===0&&run.oracleResultDigest===null,'保护阻断不应有伪造测量')
      continue
    }
    requireThat(run.protectedCount===0&&exact(digest,run.oracleResultDigest)&&run.commands.length===steps.length,'必需日志或 oracle 缺失')
    for(const [i,c] of run.commands.entries()){
      validateKeys(c,['name','status','exitCode','durationMs','sha256'],'公开命令字段非法')
      requireThat(c.name===steps[i]&&statuses.includes(c.status)&&integer(c.exitCode)&&((c.status==='passed')===(c.exitCode===0))&&integer(c.durationMs)&&exact(digest,c.sha256),'命令结果非法')
    }
    requireThat(run.commands[0].status==='passed','安装失败不能比较')
    same(run.checks.map(c=>{
      validateKeys(c,['kind','name','status'],'公开断言字段非法')
      requireThat(statuses.includes(c.status),'断言未完整测量')
      return {kind:c.kind,name:c.name}
    }),expectedChecks(run.caseId),'断言集合不匹配固定数据集')
    const gatesFailed=run.commands.slice(0,-1).some(c=>c.status==='failed')
    const requiredFailed=run.checks.some(c=>c.kind==='REQ'&&c.status==='failed')
    const oracleFailed=run.commands.at(-1).status==='failed'
    requireThat(oracleFailed===run.checks.some(c=>c.status==='failed'),'oracle 执行状态与断言不一致')
    requireThat(run.status===(gatesFailed||requiredFailed?'failed':'passed'),'任务状态与独立验证不一致')
  }
  return batch
}

export function importBenchmark(source,id,options={}){
  requireThat(typeof id==='string'&&slug.test(id),'批次 ID 仅允许小写字母、数字和连字符')
  const root=fs.realpathSync(source),{value:s,sha256:suiteSha256}=read(root,'suite.json')
  requireThat(s.schemaVersion===1&&s.toolVersion==='0.6.1'&&s.origin==='operator','仅接受 V0.6.1 操作者实验；拒绝 fixture')
  requireThat(exact(sha,s.sourceCommit)&&exact(digest,s.sourceDigest)&&['codex','cursor'].includes(s.agent),'实验身份不合法')
  requireThat(s.seedManifest&&hash(JSON.stringify(s.seedManifest))===s.sourceDigest,'基线清单摘要不一致')
  requireThat(Array.isArray(s.caseIds)&&s.caseIds.length>=1&&s.caseIds.length<=3&&s.caseIds.every(x=>Object.hasOwn(cases,x))&&new Set(s.caseIds).size===s.caseIds.length&&Number.isInteger(s.repeat)&&s.repeat>=1&&s.repeat<=5,'实验计划非法')
  requireThat(Array.isArray(s.dataset)&&s.dataset.length===s.caseIds.length,'数据集缺失')
  for(const cid of s.caseIds){
    const c=cases[cid],matches=s.dataset.filter(d=>d.id===cid)
    requireThat(matches.length===1,'数据集身份重复或缺失')
    const d=matches[0]
    requireThat(d.oracleDigest===c.oracleDigest&&hash(d.requirement)===c.requirementSha,'oracle 或需求文本版本不匹配')
    for(const key of Object.keys(kinds))same(d[key],c[key],'数据集断言不匹配')
  }
  const planned=s.caseIds.flatMap(caseId=>Array.from({length:s.repeat},(_,i)=>i+1).flatMap(trial=>['A','B'].map(arm=>({id:runId(caseId,trial,arm),caseId,trial,arm}))))
  requireThat(Array.isArray(s.runs)&&s.runs.length===planned.length,'计划未完整')
  for(const p of planned){
    const matches=s.runs.filter(x=>x.id===p.id)
    requireThat(matches.length===1,'计划运行重复或缺失')
    checkIdentity(matches[0],p.caseId,p.trial,p.arm)
  }
  requireThat((options.aQuery===undefined&&options.bQuery===undefined)||planned.length===2,'A/B 查询观察选项仅用于单配对实验，避免误标多轮')
  for(const v of [options.aQuery,options.bQuery])requireThat(v===undefined||queries.includes(v),'查询记录必须为 yes/no/unknown')
  const runs=planned.map(p=>{
    const prefix='runs/'+p.id+'/'
    const {value:r,sha256:runSha256}=read(root,prefix+'run.json')
    const {value:e,sha256:resultSha256}=read(root,prefix+'result.json')
    checkIdentity(r,p.caseId,p.trial,p.arm)
    requireThat(r.state==='evaluated'&&e.schemaVersion===1&&e.runId===r.id&&e.caseId===r.caseId&&e.trial===r.trial&&e.arm===r.arm&&e.sourceCommit===s.sourceCommit&&e.snapshotDigest===r.snapshotDigest&&exact(digest,r.snapshotDigest)&&r.requirementSha===cases[p.caseId].requirementSha&&e.oracleDigest===cases[p.caseId].oracleDigest,'运行、快照或测评身份不一致')
    requireThat(r.snapshotManifest&&hash(JSON.stringify(r.snapshotManifest))===r.snapshotDigest,'冻结快照清单摘要不一致')
    requireThat(r.profileManifest&&hash(JSON.stringify(r.profileManifest))===r.profileDigest,'实验配置清单摘要不一致')
    requireThat(date(r.startedAt)&&date(r.endedAt)&&r.durationMs===Date.parse(r.endedAt)-Date.parse(r.startedAt)&&integer(r.durationMs),'研发墙钟耗时不一致')
    requireThat(r.operatorMetrics?.source==='operator-reported'&&integer(r.operatorMetrics.interventions),'人工干预记录缺失')
    requireThat(Array.isArray(r.changes)&&Array.isArray(r.protectedChanges)&&e.changedFiles===r.changes.length,'变更记录不一致')
    same(r.protectedChanges,e.protectedChanges,'保护修改记录不一致')
    requireThat(['passed','failed','blocked'].includes(e.status),'批次含未完成测评；请保留原始记录并完成评估后再导入')
    requireThat(Array.isArray(e.commands)&&Array.isArray(e.checks),'结果结构非法')
    const commands=e.commands.map((c,i)=>{
      requireThat(c.name===steps[i]&&c.log==='evaluation/logs/'+steps[i]+'.log'&&hash(plain(root,prefix+c.log))===c.sha256,'命令日志摘要不一致 '+p.id+' '+steps[i])
      return {name:c.name,status:c.status,exitCode:c.exitCode,durationMs:c.durationMs,sha256:c.sha256}
    })
    const checks=e.checks.map(({kind,name,status})=>({kind,name,status}))
    const oracleResultDigest=e.oracleResultDigest??null
    if(e.status!=='blocked'){
      const oracle=read(root,prefix+'evaluation/oracle-result.json')
      requireThat(oracle.sha256===oracleResultDigest,'oracle 结果摘要不一致 '+p.id)
      const items=oracle.value.testResults.flatMap(x=>x.assertionResults)
      same(items.map(x=>x.title).sort(),expectedChecks(p.caseId).map(x=>x.kind+':'+x.name).sort(),'oracle 断言名称/数量不匹配')
      for(const c of checks)requireThat(items.find(x=>x.title===c.kind+':'+c.name)?.status===c.status,'oracle 与汇总结果不一致')
      same(e.counts,countChecks(checks,p.caseId),'断言计数不一致')
    }else requireThat(e.counts===undefined,'阻断不应声明测量结果')
    return {...p,status:e.status,snapshotDigest:r.snapshotDigest,oracleDigest:e.oracleDigest,runSha256,resultSha256,oracleResultDigest,durationMs:r.durationMs,interventions:r.operatorMetrics.interventions,query:(p.arm==='A'?options.aQuery:options.bQuery)??'unknown',changedFiles:r.changes.length,protectedCount:r.protectedChanges.length,commands,checks}
  })
  return validateProjection({schemaVersion:1,id,origin:'operator',toolVersion:'0.6.1',sourceCommit:s.sourceCommit,sourceDigest:s.sourceDigest,suiteSha256,agent:s.agent,model:cleanLabel(options.model??s.model),mode:cleanLabel(options.mode??s.mode),metadataSource:{model:options.model===undefined?'suite':'operator-supplement',mode:options.mode===undefined?'suite':'operator-supplement'},caseIds:s.caseIds,repeat:s.repeat,runs})
}

export function summarize(batch){
  validateProjection(batch)
  const pairs=batch.caseIds.flatMap(caseId=>Array.from({length:batch.repeat},(_,i)=>{
    const trial=i+1,a=batch.runs.find(x=>x.id===runId(caseId,trial,'A')),b=batch.runs.find(x=>x.id===runId(caseId,trial,'B'))
    const eligible=a.interventions===0&&b.interventions===0
    return {caseId,trial,a,b,eligible}
  }))
  return {pairs,eligiblePairs:pairs.filter(p=>p.eligible).length,plannedPairs:pairs.length}
}

// 只加载 Git 跟踪的公开归档；无记录时明确空态。禁止重复 suite/run 指纹重复计数。
export function loadBenchmark(root,{requireTracked=false}={}) {
  const dir=path.join(root,'evidence','benchmark')
  for(const p of [path.join(root,'evidence'),dir]){
    const stat=fs.lstatSync(p,{throwIfNoEntry:false})
    if(!stat)return {schemaVersion:1,batches:[]}
    requireThat(stat.isDirectory()&&!stat.isSymbolicLink(),'归档目录非法')
  }
  const names=fs.readdirSync(dir).filter(n=>n!=='README.md').sort()
  requireThat(names.length<=50,'批次过多')
  const batches=[],seen=new Set(),seenRuns=new Set()
  for(const name of names){
    requireThat(name.endsWith('.json')&&slug.test(name.slice(0,-5)),'归档只能包含批次 JSON')
    const b=validateProjection(read(dir,name).value)
    if(requireTracked){
      const gitPath='evidence/benchmark/'+name
      const committed=execFileSync('git',['show','HEAD:'+gitPath],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024})
      same(JSON.parse(committed),b,'公开归档必须与当前 Git HEAD 一致')
    }
    requireThat(name===b.id+'.json'&&!seen.has(b.suiteSha256),'归档名称不匹配或重复 suite')
    seen.add(b.suiteSha256)
    for(const r of b.runs){requireThat(!seenRuns.has(r.runSha256),'重复运行证据');seenRuns.add(r.runSha256)}
    batches.push(b)
  }
  return {schemaVersion:1,batches}
}
export { countChecks, validateProjection }
