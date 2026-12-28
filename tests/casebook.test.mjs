import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCasebook,evidenceSourceLinks } from '../scripts/casebook-evidence.mjs'
import { renderCasebook } from '../scripts/casebook-page.mjs'
import { stories,tracks } from '../scripts/casebook-content.mjs'
import { cases } from '../scripts/benchmark-cases.mjs'

const headSha='a'.repeat(40),runId='12345678-1234-1234-1234-123456789abc',artifactDigest='b'.repeat(64),fingerprint='c'.repeat(64)
function fixture(){
  const release={schemaVersion:1,source:'local',headSha,runId,artifactDigest,actions:null,verification:{strategy:'full',passedTasks:2,plannedTasks:2}}
  const engineering={schemaVersion:1,source:release.source,headSha,runId,artifactDigest,actions:null,verification:{strategy:'full',status:'passed',passedTasks:2,plannedTasks:2,durationMs:3000,tasks:[{kind:'browser',workspace:'@weavefe-studio/agent-console',status:'passed'},{kind:'quality',workspace:'@weavefe-studio/admin',status:'passed'}]},quality:[{app:'@weavefe-studio/admin',runId,status:'passed',sampleCount:3,measuredSamples:3,checks:[{id:'initialJsGzipKb',actual:27,limit:200,unit:'KiB',status:'passed'},{id:'lcpMs',actual:380,limit:2500,unit:'ms',status:'passed'}]}]}
  const cli={schemaVersion:1,source:'local',headSha,runId,mode:'captured-readonly-cli',entries:[
    {id:'search',exitCode:0,result:{status:'passed',fingerprint,query:'订单 筛选',results:[{component:{id:'filter-bar'},score:6}]}},
    {id:'inspect',exitCode:0,result:{status:'passed',fingerprint,component:{id:'filter-bar',exportName:'FilterBar',props:[{name:'selected',type:'string',required:true}],events:[{name:'update:selected',payload:'string'}]}}},
    {id:'generate',exitCode:0,result:{status:'preview',operation:'create_feature',conflict:false,target:'apps/admin/src/features/customers',operations:[{type:'create',path:'index.ts'},{type:'create',path:'README.md'}]}},
    {id:'architecture',exitCode:0,result:{status:'passed',fingerprint,summary:{files:28,modules:2,edges:21,errors:0,warnings:0}}}
  ]}
  return {release,engineering,cli,benchmark:{schemaVersion:1,batches:[]},tooling:{mode:'bundled',version:'0.7.0'}}
}
// 测试构造一个完整的单轮配对，不写入真实归档、不用于发布。
function batch(){
  const caseId='CASE-003',c=cases[caseId],checks=[...c.requirements.map(name=>({kind:'REQ',name,status:'passed'})),...c.reuse.map(name=>({kind:'REUSE',name,status:'passed'})),...c.avoid.map(name=>({kind:'AVOID',name,status:'passed'}))]
  const commands=['install','lint','typecheck','check-arch','check-components','test','build','hidden-oracle'].map(name=>({name,exitCode:0,status:'passed',durationMs:10,sha256:fingerprint}))
  return {schemaVersion:1,id:'test-only',origin:'operator',toolVersion:'0.6.1',sourceCommit:'d'.repeat(40),sourceDigest:fingerprint,suiteSha256:fingerprint,agent:'codex',model:'test model',mode:'未确认',metadataSource:{model:'suite',mode:'suite'},caseIds:[caseId],repeat:1,runs:['A','B'].map((arm,i)=>({id:'case-003-t1-'+arm.toLowerCase(),caseId,trial:1,arm,status:'passed',snapshotDigest:fingerprint,oracleDigest:c.oracleDigest,runSha256:String(i+1).repeat(64),resultSha256:fingerprint,oracleResultDigest:fingerprint,durationMs:i===0?5000:4900,interventions:0,query:'unknown',changedFiles:1,protectedCount:0,commands,checks}))}
}
test('六个案例与三条阅读路径引用 24 处固定仓库、提交、源码行号',()=>{
  const links=evidenceSourceLinks()
  assert.equal(stories.length,6);assert.equal(tracks.length,3);assert.equal(Object.keys(links).length,24)
  for(const s of stories)for(const ref of s.sources)assert(Object.hasOwn(links,ref))
  for(const t of tracks)for(const id of t.ids)assert(stories.some(s=>s.id===id))
  for(const s of Object.values(links)){assert.match(s.url,/^https:\/\/github\.com\/coding-man-wang\/(weavefe|weavefe-studio)\/blob\/[a-f0-9]{40}\/.+#L\d+$/);assert.match(s.blobSha,/^[a-f0-9]{40}$/)}
})
test('当前门禁、架构、CLI、质量实际值与公开投影一致，空实验明确无数据',()=>{
  const f=fixture(),d=buildCasebook(f),html=renderCasebook(d)
  assert.equal(d.headSha,headSha);assert.equal(d.delivery.durationMs,3000)
  assert.deepEqual(d.architecture.summary,f.cli.entries[3].result.summary)
  assert.equal(d.quality.budgets[1].actual,380);assert.equal(d.component.candidates[0].score,6)
  assert.equal(d.benchmark.eligiblePairs,0)
  assert(html.includes('尚未归档真实实验'));assert(html.includes('2/2'));assert(html.includes('380 / 2500 ms'))
  assert(html.includes('本地 CI（并非当前 GitHub Actions 部署）'));assert(html.includes('历史发布'))
  assert.equal((html.match(/data-story=/g)||[]).length,6)
  assert(!html.includes('<script'))
})
test('拒绝错误提交、运行 ID、制品摘要、不完整任务、CLI/质量证据与无效工具版本',()=>{
  for(const mutate of [
    f=>{f.cli.headSha='d'.repeat(40)},f=>{f.engineering.runId='bad'},f=>{f.engineering.artifactDigest='d'.repeat(64)},f=>{f.release.verification.strategy='affected'},
    f=>{f.engineering.verification.tasks.pop()},f=>{f.engineering.verification.tasks[0].status='failed'},
    f=>{f.engineering.verification.tasks[0].kind='build'},f=>{f.cli.entries[0].exitCode=2},
    f=>{f.cli.entries[2].result.conflict=true},f=>{f.cli.entries[3].result.summary.errors=1},
    f=>{f.cli.entries[1].result.component.props[0].type='string[]'},f=>{f.cli.entries[0].result.fingerprint='d'.repeat(64)},
    f=>{f.engineering.quality[0].measuredSamples=2},f=>{f.engineering.quality[0].checks[1].actual=3000},
    f=>{f.tooling.version='<img>'}
  ]){const f=fixture();mutate(f);assert.throws(()=>buildCasebook(f))}
})
test('远程来源须绑定同一 Actions 运行；历史部署独立存在',()=>{
  const f=fixture()
  f.release.source=f.engineering.source=f.cli.source='github-actions'
  f.release.actions=f.engineering.actions={repository:'owner/studio',runId:'123',runAttempt:'1',url:'https://github.com/owner/studio/actions/runs/123'}
  const d=buildCasebook(f)
  assert(d.actions.url.endsWith('/123'));assert.notEqual(d.actions.runId,d.historicalDeployment.runId)
  assert(renderCasebook(d).includes('https://github.com/owner/studio/actions/runs/123'))
  f.engineering.actions={...f.release.actions,runAttempt:'2'};assert.throws(()=>buildCasebook(f),/远程运行/)
})
test('真实格式配对分别展示功能、复用、避免误用及含等待耗时，不生成普遍提效',()=>{
  const f=fixture();f.benchmark.batches=[batch()]
  const d=buildCasebook(f),html=renderCasebook(d)
  assert.equal(d.benchmark.eligiblePairs,1);assert.equal(d.benchmark.batches[0].pairs[0].b.metrics.avoid.passed,1)
  assert(html.includes('CASE-003'));assert(html.includes('5.0 s'));assert(html.includes('4.9 s'));assert(html.includes('未确认'));assert(html.includes('不合并耗时'))
  f.benchmark.batches[0].runs[1].interventions=1
  const excluded=buildCasebook(f)
  assert.equal(excluded.benchmark.eligiblePairs,0);assert(renderCasebook(excluded).includes('人为干预，排除统计'))
})
test('重复实验与伪造结果拒绝；保护阻断显示未测量',()=>{
  const f=fixture();f.benchmark.batches=[batch(),batch()];assert.throws(()=>buildCasebook(f),/重复/)
  f.benchmark.batches=[batch()];f.benchmark.batches[0].runs[0].checks[0].status='failed';assert.throws(()=>buildCasebook(f))
  f.benchmark.batches=[batch()];const a=f.benchmark.batches[0].runs[0]
  Object.assign(a,{status:'blocked',protectedCount:1,commands:[],checks:[],oracleResultDigest:null})
  const d=buildCasebook(f);assert.equal(d.benchmark.batches[0].pairs[0].a.metrics,null)
  assert(renderCasebook(d).includes('未测量'))
})
