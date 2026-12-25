import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { projectEngineeringEvidence, readQualityReports } from '../scripts/project-engineering-evidence.mjs'

const head='a'.repeat(40), run='a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12), now='2026-01-01T00:00:00Z'
const digest=x=>createHash('sha256').update(x).digest('hex')
function fixture(){
  const task={id:'quality:@weavefe-studio/admin',kind:'quality',workspace:'@weavefe-studio/admin',dependsOn:['build:@weavefe-studio/admin']}
  const release={schemaVersion:1,source:'local',headSha:head,runId:run,artifactDigest:'b'.repeat(64),actions:null}
  const plan={headSha:head,impact:{strategy:'full',affectedWorkspaces:[task.workspace],reasons:['PRIVATE']},changes:[{path:'PRIVATE'}],tasks:[{id:task.dependsOn[0],kind:'build',workspace:task.workspace,dependsOn:[],command:'PRIVATE'},task]}
  const execution={runId:run,headSha:head,startedAt:now,finishedAt:now,durationMs:20,results:plan.tasks.map(t=>({id:t.id,status:'passed',exitCode:0,durationMs:10,log:'PRIVATE'}))}
  const report={app:task.workspace,gitHead:head,gitDirty:false,runId:run,startedAt:now,finishedAt:now,status:'passed',environment:{browser:'140.0.0.0',path:'PRIVATE'},checks:[{id:'lcpMs',actual:100,limit:2500,unit:'ms',status:'passed',detail:'PRIVATE'},{id:'futureMetric',actual:2,limit:3,unit:'ms',status:'passed',detail:'PRIVATE'}],samples:[{status:'measured',fcpMs:80,lcpMs:100,cls:0,longTasks:[50],a11y:[{id:'color-contrast',targets:['PRIVATE']}],trace:'PRIVATE'}],issues:[{severity:'warning',detail:'PRIVATE'}]}
  return {release,plan,execution,qualityReports:new Map([[task.id,report]])}
}
test('仅公开允许字段并绑定真实身份',()=>{
  const x=fixture(), p=projectEngineeringEvidence(x)
  assert.equal(p.verification.passedTasks,2)
  assert.equal(p.quality[0].checks[0].actual,100)
  assert.equal(p.quality[0].omittedCheckCount,1)
  assert.deepEqual(p.quality[0].a11yRules,['color-contrast'])
  assert.equal(p.quality[0].warningCount,1)
  assert(!JSON.stringify(p).includes('PRIVATE'))
})
test('拒绝提交、任务、质量身份不匹配或非全量',()=>{
  for(const mutate of [
    x=>{x.execution.headSha='c'.repeat(40)},
    x=>{x.plan.impact.strategy='affected'},
    x=>{x.execution.results[0].status='failed'},
    x=>{x.plan.tasks[1].dependsOn=['missing']},
    x=>{x.qualityReports.clear()},
    x=>{[...x.qualityReports.values()][0].gitDirty=true},
    x=>{[...x.qualityReports.values()][0].samples[0].status='failed'},
    x=>{[...x.qualityReports.values()][0].checks[0].status='failed'},
    x=>{x.plan.tasks[0].dependsOn=[x.plan.tasks[1].id]}
  ]){const x=fixture();mutate(x);assert.throws(()=>projectEngineeringEvidence(x))}
})
test('远程身份受约束，不接受任意 Actions URL',()=>{
  const x=fixture();x.release.source='github-actions';x.release.actions={repository:'owner/repo',runId:'123',runAttempt:'1',url:'https://github.com/owner/repo/actions/runs/123'}
  assert.equal(projectEngineeringEvidence(x).actions.runId,'123')
  x.release.actions.url='https://example.com/';assert.throws(()=>projectEngineeringEvidence(x))
})
test('质量收据与文件摘要必须均匹配',()=>{
  const x=fixture(), dir=fs.mkdtempSync(path.join(os.tmpdir(),'weavefe-public-'))
  try{
    const folder=path.join(dir,'quality/task-002');fs.mkdirSync(folder,{recursive:true})
    const raw=JSON.stringify([...x.qualityReports.values()][0]), manifest=JSON.stringify({'report.json':digest(raw)})
    fs.writeFileSync(path.join(folder,'report.json'),raw);fs.writeFileSync(path.join(folder,'integrity.json'),manifest)
    x.execution.results[1].quality={directory:'quality/task-002',integritySha256:digest(manifest)}
    assert.equal(readQualityReports(dir,x.plan,x.execution).size,1)
    fs.writeFileSync(path.join(folder,'report.json'),raw+' ');assert.throws(()=>readQualityReports(dir,x.plan,x.execution),/摘要/)
    fs.writeFileSync(path.join(folder,'report.json'),raw);fs.writeFileSync(path.join(folder,'integrity.json'),manifest+' ');assert.throws(()=>readQualityReports(dir,x.plan,x.execution),/摘要/)
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
