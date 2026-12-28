import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { projectCliResult, renderCliLab } from '../scripts/cli-lab.mjs'

const base={schemaVersion:1,status:'passed',fingerprint:'a'.repeat(64),private:'DO_NOT_EXPOSE'}
const component={id:'filter-bar',exportName:'FilterBar',packageName:'@weavefe-studio/ui',description:'<script>alert(1)</script>',category:'复合',props:[{name:'query',required:true,type:'string',description:'关键词',private:'DO_NOT_EXPOSE'}],events:[{name:'reset',payload:'none',description:'重置'}],absolutePath:'DO_NOT_EXPOSE'}
const root=path.resolve('fixture')
const generation={status:'preview',operation:'create_feature',target:path.resolve(root,'apps/admin/src/features/customers'),operations:[{type:'create',path:'index.ts'},{type:'create',path:'README.md'}],conflict:false}
test('CLI 投影只保留组件契约和固定查询结果',()=>{
  const search=projectCliResult('search',{...base,query:'订单 筛选',results:[{component,score:6}]},root)
  const inspect=projectCliResult('inspect',{...base,component},root)
  assert.equal(search.results[0].component.id,'filter-bar')
  assert.equal(inspect.component.props[0].required,true)
  assert(!JSON.stringify([search,inspect]).includes('DO_NOT_EXPOSE'))
  assert.throws(()=>projectCliResult('search',{...base,query:'伪造',results:[]},root))
  assert.throws(()=>projectCliResult('inspect',{...base,status:'incomplete',component},root))
})
test('模块 dry-run 路径归一化，拒绝实际创建、冲突或越界',()=>{
  const result=projectCliResult('generate',generation,root)
  assert.equal(result.target,'apps/admin/src/features/customers')
  assert(!JSON.stringify(result).includes(root))
  for(const raw of [{...generation,status:'created'},{...generation,conflict:true},{...generation,target:path.resolve(root,'../outside')},{...generation,operations:[{type:'delete',path:'index.ts'}]}])assert.throws(()=>projectCliResult('generate',raw,root))
})
test('架构汇总仅使用实际计数，失败和未知命令阻断',()=>{
  const raw={...base,summary:{files:30,modules:2,edges:4,errors:0,warnings:1},violations:[],diagnostics:['DO_NOT_EXPOSE']}
  const result=projectCliResult('architecture',raw,root)
  assert.deepEqual(result.summary,raw.summary)
  assert(!JSON.stringify(result).includes('DO_NOT_EXPOSE'))
  assert.throws(()=>projectCliResult('architecture',{...raw,summary:{...raw.summary,errors:1}},root))
  assert.throws(()=>projectCliResult('exec',{},root))
})
test('回放仅接受固定命令集合，所有结果 HTML 转义，无执行脚本',()=>{
  const entries=[
    {id:'search',command:'pnpm exec weavefe components search "订单 筛选" --json'},
    {id:'inspect',command:'pnpm exec weavefe components inspect filter-bar --json'},
    {id:'generate',command:'pnpm exec weavefe generate feature customers --app admin --dry-run --json'},
    {id:'architecture',command:'pnpm exec weavefe check architecture --json'}
  ].map(e=>({...e,exitCode:0,result:{description:component.description}}))
  const evidence={mode:'captured-readonly-cli',source:'local',headSha:'a'.repeat(40),runId:'12345678-1234-1234-1234-123456789abc',capturedAt:'2026-01-01T00:00:00Z',entries}
  const html=renderCliLab(evidence)
  assert.equal((html.match(/<details /g)??[]).length,4)
  assert(!html.includes('<script>'))
  assert(html.includes('&lt;script&gt;'))
  assert(html.includes('浏览器不执行终端命令'))
  assert.throws(()=>renderCliLab({...evidence,entries:entries.slice(1)}))
  assert.throws(()=>renderCliLab({...evidence,entries:[{...entries[0],command:'arbitrary'},...entries.slice(1)]}))
})
