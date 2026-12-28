import { afterEach, expect, it, vi } from 'vitest'
import { AgentClient, HttpTransport, type ClientSnapshot } from '@weavefe/agent-core'
import { createDemoEngine } from './demo-engine'

const cleanups:(()=>void)[]=[]
afterEach(()=>{for(const close of cleanups.splice(0).reverse())close();vi.restoreAllMocks()})
function fixture(){
  const engine=createDemoEngine({stepDelayMs:8});cleanups.push(engine.close)
  const createClient=()=>{
    const client=new AgentClient(new HttpTransport('/api/agent',engine.fetcher),{retryDelayMs:8})
    cleanups.push(()=>client.dispose())
    return client
  }
  return {engine,createClient}
}
function waitFor(client:AgentClient,check:(s:ClientSnapshot)=>boolean){
  return new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(()=>{stop();reject(Error('等待状态超时：'+JSON.stringify(client.getSnapshot())))},5000)
    let stop=()=>{}
    stop=client.subscribe(s=>{if(check(s)){clearTimeout(timer);queueMicrotask(()=>stop());resolve()}})
  })
}
it('内存响应经过真实 SDK SSE 解码、断流重连及独立重放，没有网络请求',async()=>{
  const network=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('不允许外部网络'))
  const {engine,createClient}=fixture(),client=createClient()
  const connections:string[]=[];client.subscribe(s=>connections.push(s.connection))
  const runId=await client.start('浏览器需求',{demoScenario:'disconnect'})
  await waitFor(client,s=>s.run?.status==='awaiting_approval'&&s.connection==='connected')
  expect(connections).toContain('reconnecting')
  const pending=client.getSnapshot().run!.pending!
  const invalid=await engine.fetcher('/api/agent/runs/'+runId+'/decisions',{method:'POST',body:JSON.stringify({...pending,proposalSha256:'0'.repeat(64),expectedSeq:client.getSnapshot().run!.cursor,decision:'approve',requestId:'wrong'})})
  expect(invalid.status).toBe(409)
  await client.decide('approve')
  await waitFor(client,s=>s.connection==='closed')
  const final=client.getSnapshot().run!
  expect(final.status).toBe('completed')
  expect(final.trace.map(e=>e.seq)).toEqual(Array.from({length:final.cursor},(_,i)=>i+1))
  const replay=createClient();replay.attach(runId)
  await waitFor(replay,s=>s.connection==='closed')
  expect(replay.getSnapshot().run).toEqual(final)
  expect(network).not.toHaveBeenCalled()
})
it('暂停观察不取消模拟任务，恢复从游标继续并可拒绝审批',async()=>{
  const {createClient}=fixture(),client=createClient()
  await client.start('pause')
  await waitFor(client,s=>s.connection==='connected')
  client.pause()
  expect(client.getSnapshot().connection).toBe('disconnected')
  await new Promise(r=>setTimeout(r,140))
  client.resume()
  await waitFor(client,s=>s.run?.status==='awaiting_approval')
  await client.decide('reject')
  await waitFor(client,s=>s.connection==='closed')
  expect(client.getSnapshot().run?.terminal?.code).toBe('approval_denied')
  expect(client.getSnapshot().run?.trace.some(e=>e.type==='phase.changed'&&e.payload.phase==='apply')).toBe(false)
})
it('失败、取消及隔离运行不会被宣告完成',async()=>{
  const {createClient}=fixture()
  const failure=createClient();await failure.start('失败',{demoScenario:'failure'})
  await waitFor(failure,s=>s.run?.status==='awaiting_approval')
  await failure.decide('approve');await waitFor(failure,s=>s.connection==='closed')
  expect(failure.getSnapshot().run?.terminal?.code).toBe('verification_failed')
  const cancel=createClient();const id=await cancel.start('cancel')
  await waitFor(cancel,s=>s.run?.status==='running')
  await cancel.cancel();await waitFor(cancel,s=>s.connection==='closed')
  expect(cancel.getSnapshot().run?.status).toBe('cancelled')
  const other=createDemoEngine();cleanups.push(other.close)
  expect((await other.fetcher('/api/agent/runs/'+id+'/events')).status).toBe(404)
})
it('并发幂等启动、冲突、非法路由与关闭边界',async()=>{
  const {engine}=fixture()
  const start=(task:string)=>engine.fetcher('/api/agent/runs',{method:'POST',body:JSON.stringify({task,requestId:'same'})})
  const [a,b]=await Promise.all([start('test'),start('test')])
  expect([a.status,b.status].sort()).toEqual([200,201])
  expect(await a.json()).toEqual(await b.json())
  expect((await start('different')).status).toBe(409)
  expect((await engine.fetcher('https://example.invalid/api/agent/runs')).status).toBe(404)
  engine.close()
  expect((await start('closed')).status).toBe(410)
})
