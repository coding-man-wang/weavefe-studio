import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {cases} from '../scripts/benchmark-cases.mjs'
import {importBenchmark,loadBenchmark,summarize,validateProjection} from '../scripts/benchmark-evidence.mjs'
import {renderBenchmark} from '../scripts/benchmark-page.mjs'
const hash=x=>createHash('sha256').update(x).digest('hex')
const names=['install','lint','typecheck','check-arch','check-components','test','build','hidden-oracle']
const sha='a'.repeat(40)
const write=(root,rel,data)=>{
  const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true})
  const bytes=typeof data==='string'?data:JSON.stringify(data)
  fs.writeFileSync(f,bytes);return hash(bytes)
}
const modify=(root,rel,fn)=>{const obj=JSON.parse(fs.readFileSync(path.join(root,rel)));fn(obj);return write(root,rel,obj)}
const a='runs/case-001-t1-a/',b='runs/case-001-t1-b/'
// 仅测试构造的数据；不写入 public evidence，不宣称为实际 Agent 实验。
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'weavefe-bench-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const c=cases['CASE-001'],seedManifest={'a.ts':hash('seed')},snapshotManifest={'a.ts':hash('snapshot')}
  const sourceDigest=hash(JSON.stringify(seedManifest)),snapshotDigest=hash(JSON.stringify(snapshotManifest))
  const runs=['A','B'].map(arm=>({id:'case-001-t1-'+arm.toLowerCase(),caseId:'CASE-001',trial:1,arm}))
  write(dir,'suite.json',{schemaVersion:1,toolVersion:'0.6.1',origin:'operator',agent:'codex',model:'实际使用的模型名称',mode:'未确认',caseIds:['CASE-001'],repeat:1,sourceCommit:sha,sourceDigest,seedManifest,dataset:[{id:'CASE-001',...c}],runs})
  for(const p of runs){
    const prefix='runs/'+p.id+'/'
    const checks=[...c.requirements.map(name=>({kind:'REQ',name,status:'passed'})),...c.reuse.map(name=>({kind:'REUSE',name,status:'passed'}))]
    const commands=names.map(name=>{
      const log='evaluation/logs/'+name+'.log'
      return {name,log,sha256:write(dir,prefix+log,'secret raw log /private/path'),status:'passed',exitCode:0,durationMs:12}
    })
    const oracleResultDigest=write(dir,prefix+'evaluation/oracle-result.json',{testResults:[{name:'/private/path',assertionResults:checks.map(x=>({title:x.kind+':'+x.name,status:x.status}))}]})
    write(dir,prefix+'run.json',{...p,state:'evaluated',snapshotDigest,snapshotManifest,profileManifest:seedManifest,profileDigest:sourceDigest,requirementSha:c.requirementSha,startedAt:'2026-12-24T00:00:00.000Z',endedAt:'2026-12-24T00:00:05.000Z',durationMs:5000,operatorMetrics:{source:'operator-reported',interventions:0},changes:[],protectedChanges:[]})
    write(dir,prefix+'result.json',{schemaVersion:1,runId:p.id,caseId:p.caseId,arm:p.arm,trial:p.trial,sourceCommit:sha,snapshotDigest,oracleDigest:c.oracleDigest,status:'passed',changedFiles:0,protectedChanges:[],commands,checks,oracleResultDigest,counts:{requirements:{passed:4,total:4,measured:4},reuse:{passed:3,total:3,measured:3},avoid:{passed:0,total:0,measured:0}}})
  }
  return dir
}
const load=dir=>importBenchmark(dir,'test-pilot',{model:'GPT test',aQuery:'no',bQuery:'yes'})
test('原始日志与 oracle 校验后生成白名单投影，未知模式及自报工具行为保留',t=>{
  const dir=fixture(t),batch=load(dir),s=summarize(batch)
  assert.equal(s.eligiblePairs,1);assert.equal(s.plannedPairs,1)
  assert.equal(batch.mode,'未确认');assert.equal(batch.metadataSource.model,'operator-supplement')
  assert.equal(batch.runs[0].query,'no');assert.equal(batch.runs[1].query,'yes')
  const json=JSON.stringify(batch),html=renderBenchmark({schemaVersion:1,batches:[batch]})
  assert(!json.includes('secret raw log'));assert(!json.includes('/private/path'))
  assert(html.includes('模型或模式未确认'));assert(html.includes('5.0 s'));assert(html.includes('不适用'))
  assert(!html.includes('secret raw log'))
})
test('无归档时明确空态，不生成虚假效率指标',t=>{
  const dir=fixture(t),e=loadBenchmark(dir)
  assert.deepEqual(e,{schemaVersion:1,batches:[]});assert(renderBenchmark(e).includes('尚未归档真实实验记录'))
})
test('原始 fixture、重复/遗漏运行、错误数据集、快照和模型标签拒绝',t=>{
  const dir=fixture(t)
  const original=fs.readFileSync(path.join(dir,'suite.json'))
  for(const mutate of [x=>{x.origin='fixture'},x=>{x.runs.pop()},x=>{x.runs[1]=x.runs[0]},x=>{x.dataset[0].oracleDigest='b'.repeat(64)},x=>{x.dataset[0].requirement+='changed'},x=>{x.sourceDigest='b'.repeat(64)}]){
    modify(dir,'suite.json',mutate);assert.throws(()=>load(dir));fs.writeFileSync(path.join(dir,'suite.json'),original)
  }
  modify(dir,a+'run.json',r=>{r.snapshotManifest['a.ts']='b'.repeat(64)})
  assert.throws(()=>load(dir),/快照/)
  assert.throws(()=>importBenchmark(dir,'../oops'),/批次 ID/)
})
test('日志篡改、路径穿越、oracle 摘要/断言不一致以及缺失文件一律拒绝',t=>{
  const dir=fixture(t),rel=b+'result.json',original=fs.readFileSync(path.join(dir,rel))
  for(const mutate of [e=>{e.commands[0].sha256='b'.repeat(64)},e=>{e.commands[0].log='evaluation/logs/../../secret'},e=>{e.oracleResultDigest='b'.repeat(64)},e=>{e.checks[0].status='failed'},e=>{e.counts.requirements.passed=2},e=>{e.status='incomplete'},e=>{e.caseId='CASE-003'}]){
    modify(dir,rel,mutate);assert.throws(()=>load(dir));fs.writeFileSync(path.join(dir,rel),original)
  }
  fs.rmSync(path.join(dir,b+'evaluation/logs/lint.log'));assert.throws(()=>load(dir))
})
test('即使同步更新哈希，oracle 断言语义仍需对应固定数据集',t=>{
  const dir=fixture(t),digest=modify(dir,b+'evaluation/oracle-result.json',x=>{x.testResults[0].assertionResults[0].title='REQ:invented'})
  modify(dir,b+'result.json',x=>{x.oracleResultDigest=digest})
  assert.throws(()=>load(dir),/断言名称/)
})
test('人工干预排除整个配对，保护阻断不捏造功能指标',t=>{
  const dir=fixture(t)
  modify(dir,a+'run.json',r=>{r.operatorMetrics.interventions=1})
  assert.equal(summarize(load(dir)).eligiblePairs,0)
  modify(dir,a+'run.json',r=>{r.operatorMetrics.interventions=0;r.changes=[{path:'package.json'}];r.protectedChanges=r.changes})
  modify(dir,a+'result.json',r=>{r.status='blocked';r.changedFiles=1;r.protectedChanges=[{path:'package.json'}];r.commands=[];r.checks=[];delete r.oracleResultDigest;delete r.counts})
  const batch=load(dir)
  assert.equal(summarize(batch).eligiblePairs,1);assert.equal(batch.runs[0].status,'blocked')
  assert(renderBenchmark({batches:[batch]}).includes('未测量'))
})
test('复用断言失败不冒充业务失败；篡改通过状态拒绝',t=>{
  const dir=fixture(t)
  const digest=modify(dir,b+'evaluation/oracle-result.json',x=>{x.testResults[0].assertionResults[4].status='failed'})
  modify(dir,b+'result.json',x=>{x.oracleResultDigest=digest;x.checks[4].status='failed';x.counts.reuse.passed=2;x.commands.at(-1).status='failed';x.commands.at(-1).exitCode=1})
  const projected=load(dir);assert.equal(projected.runs[1].status,'passed')
  projected.runs[1].status='failed';assert.throws(()=>validateProjection(projected),/任务状态/)
})
test('非法字段、恶意标签、重复批次以及重复运行证据不得进入发布',t=>{
  const dir=fixture(t),batch=load(dir)
  const rel='evidence/benchmark/test-pilot.json'
  write(dir,rel,batch);assert.equal(loadBenchmark(dir).batches.length,1)
  const duplicate={...batch,id:'duplicate'}
  write(dir,'evidence/benchmark/duplicate.json',duplicate);assert.throws(()=>loadBenchmark(dir),/重复/)
  fs.rmSync(path.join(dir,'evidence/benchmark/duplicate.json'))
  modify(dir,rel,x=>{x.runs[0].rawLog='unapproved'});assert.throws(()=>loadBenchmark(dir),/字段非法/)
  assert.throws(()=>importBenchmark(dir,'test-pilot',{model:'<script>'}),/标签不合法/)
})
test('缺失、非配对或重复投影运行拒绝；缺失模式不制造完整条件',t=>{
  const dir=fixture(t)
  for(const mutate of [x=>x.runs.pop(),x=>{x.runs[1]=x.runs[0]},x=>{x.runs[1].durationMs=-1},x=>{x.runs[1].commands.pop()}]){
    const batch=load(dir);mutate(batch);assert.throws(()=>validateProjection(batch))
  }
})

test('发布阶段拒绝未提交或修改后的公开投影',async t=>{
  const {execFileSync}=await import('node:child_process')
  const dir=fixture(t),batch=load(dir),rel='evidence/benchmark/test-pilot.json'
  write(dir,rel,batch)
  const git=args=>execFileSync('git',args,{cwd:dir,stdio:'pipe'})
  git(['init','-q']);git(['config','user.name','Test']);git(['config','user.email','test@example.invalid'])
  git(['commit','--allow-empty','-qm','initial'])
  assert.throws(()=>loadBenchmark(dir,{requireTracked:true}))
  git(['add',rel]);git(['commit','-qm','public projection'])
  assert.equal(loadBenchmark(dir,{requireTracked:true}).batches.length,1)
  modify(dir,rel,x=>{x.mode='Agent'})
  assert.throws(()=>loadBenchmark(dir,{requireTracked:true}),/Git HEAD/)
})
