import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { portfolioTooling, renderPortfolio } from '../scripts/portfolio-page.mjs'

function fixture() {
  return {
    schemaVersion:1,source:'local',headSha:'a'.repeat(40),
    runId:'12345678-1234-1234-1234-123456789abc',artifactDigest:'b'.repeat(64),
    verification:{strategy:'full',plannedTasks:18,passedTasks:18},actions:null,
    apps:['admin','workbench','engineering','agent']
  }
}
const bundled={mode:'bundled',version:'0.7.0'}

test('门户仅使用当前验证制品身份，在线入口与本地指南分离',()=>{
  const r=fixture(),html=renderPortfolio(r,bundled)
  for(const value of [r.headSha,r.runId,r.artifactDigest,'18/18','本地 CI','v0.7.0','本地锁定 tarball'])assert(html.includes(value))
  for(const href of ['./admin/','./workbench/','./engineering/','./cli/','./agent/','./release.json','./engineering-evidence.json','./cli-evidence.json','./benchmark/','./cases/'])assert(html.includes('href="'+href+'"'))
  assert(html.includes('在线 · 浏览器模拟'))
  assert(html.includes('在线 · 真实命令回放'))
  assert(html.includes('本版本尚未归档完整原始证据'))
  assert(renderPortfolio(r,bundled,1).includes('已导入 1 个实验批次'))
  assert(html.includes('未切换公共 npm 依赖'))
  assert(!html.includes('<script'))
})

test('远程与本地身份、工具版本按真实输入切换',()=>{
  const r=fixture()
  r.source='github-actions';r.actions={repository:'owner/studio',runId:'123',runAttempt:'2',url:'https://github.com/owner/studio/actions/runs/123'}
  const html=renderPortfolio(r,{mode:'registry',version:'0.8.3'})
  assert(html.includes('href="'+r.actions.url+'"'))
  assert(html.includes('v0.8.3'))
  assert(html.includes('精确 Registry 依赖'))
  assert(!html.includes('未切换公共 npm 依赖'))
  assert(!html.includes('本地验证：无远程运行链接'))
})

test('拒绝不完整身份、异常计数、未验证目标以及恶意 URL',()=>{
  for(const mutate of [
    r=>{r.verification.passedTasks=17},
    r=>{r.verification.plannedTasks=r.verification.passedTasks=0},
    r=>{r.verification.strategy='affected'},
    r=>{r.apps=['admin','workbench','engineering']},
    r=>{r.apps='admin workbench engineering agent'},
    r=>{r.headSha='<script>'},
    r=>{r.source='github-actions'},
    r=>{r.actions={}},
    r=>{r.source='github-actions';r.actions={repository:'owner/repo',runId:'123',runAttempt:'1',url:'javascript:alert(1)'}}
  ]) {
    const r=fixture();mutate(r);assert.throws(()=>renderPortfolio(r,bundled))
  }
  assert.throws(()=>renderPortfolio(fixture(),{mode:'bundled',version:'<img>'}))
})

test('读取实际工程依赖声明，不硬编码工具包版本，拒绝混用',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-portal-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const agent=path.join(dir,'apps/agent-console');fs.mkdirSync(agent,{recursive:true})
  const write=(cli,sdk)=>{
    fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({devDependencies:{'@weavefe/cli':cli}}))
    fs.writeFileSync(path.join(agent,'package.json'),JSON.stringify({dependencies:Object.fromEntries(['core','vue','ui'].map(n=>['@weavefe/agent-'+n,sdk(n)]))}))
  }
  write('file:./.weavefe-tooling/weavefe-cli-0.7.0.tgz',n=>'file:../../.weavefe-tooling/weavefe-agent-'+n+'-0.7.0.tgz')
  assert.deepEqual(portfolioTooling(dir),bundled)
  write('0.8.3',()=> '0.8.3')
  assert.deepEqual(portfolioTooling(dir),{mode:'registry',version:'0.8.3'})
  write('0.8.3',n=>n==='ui'?'file:../../.weavefe-tooling/weavefe-agent-ui-0.7.0.tgz':'0.8.3')
  assert.throws(()=>portfolioTooling(dir),/一致/)
})
