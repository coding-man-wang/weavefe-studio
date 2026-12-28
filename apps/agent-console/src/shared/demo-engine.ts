// 浏览器和本地 HTTP 共用同一有限演示状态机。只生成固定协议事件，不调用模型、终端或文件系统。
import { startRequestSchema, decisionRequestSchema, cancelRequestSchema, initialRun, reduceEvent, isTerminal, type AgentEvent, type RunState } from '@weavefe/agent-core'

type Body = AgentEvent extends infer E ? E extends AgentEvent ? Pick<E,'type'|'payload'> : never : never
type Subscriber = { send:(event:AgentEvent)=>boolean; close:()=>void }
type Run = { state:RunState; subscribers:Set<Subscriber>; timer:ReturnType<typeof setTimeout>|null; scenario:string; cut:boolean; commands:Map<string,string> }
class DemoError extends Error {constructor(readonly status:number,message:string){super(message)}}
const stringify = (value:unknown) => JSON.stringify(value)
const encoder = new TextEncoder()
const digest = async (algorithm:'SHA-1'|'SHA-256', value:string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest(algorithm,encoder.encode(value))),b=>b.toString(16).padStart(2,'0')).join('')
const json = (status:number,value:unknown) => new Response(stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}})
const frame = (event:AgentEvent) => encoder.encode('id: '+event.seq+'\nevent: agent\ndata: '+stringify(event)+'\n\n')
function body(init?:RequestInit):unknown {
  if(typeof init?.body!=='string')throw new DemoError(400,'无效请求体')
  if(encoder.encode(init.body).length>32768)throw new DemoError(413,'请求体过大')
  try{return JSON.parse(init.body)}catch{throw new DemoError(400,'无效 JSON')}
}

async function createFixture(){
  const revision=await digest('SHA-1','weavefe-demo-fixture-revision')
  const files=[{path:'src/features/orders/services/orders.ts',diff:'--- a/src/features/orders/services/orders.ts\n+++ b/src/features/orders/services/orders.ts\n@@ -1,3 +1,4 @@\n-export function filterOrders(orders, query) {\n+export function filterOrders(orders, query, status = "") {\n-  return orders.filter(o => o.name.includes(query))\n+  return orders.filter(o => o.name.includes(query))\n+    .filter(o => !status || o.status === status)\n }'},{path:'src/features/orders/services/orders.test.ts',diff:'--- a/src/features/orders/services/orders.test.ts\n+++ b/src/features/orders/services/orders.test.ts\n@@ -1,2 +1,3 @@\n describe("filterOrders", () => {\n+  it("supports status filtering", () => { /* fixture */ })\n })'}]
  const summary='演示提案：订单筛选与测试修改（非真实仓库补丁）'
  return {revision,files,summary,proposalSha256:await digest('SHA-256',stringify({revision,files,summary}))}
}

export function createDemoEngine(options:{stepDelayMs?:number}={}){
  const delay=options.stepDelayMs??150
  const runs=new Map<string,Run>()
  const starts=new Map<string,{runId:string;request:string}>()
  let fixture:ReturnType<typeof createFixture>|undefined
  let closed=false

  function deliver(run:Run,sub:Subscriber,event:AgentEvent){
    if(!sub.send(event))return false
    if(run.scenario==='disconnect'&&!run.cut&&event.seq>=4&&!isTerminal(run.state)){
      run.cut=true;sub.close();return false
    }
    return true
  }
  function emit(run:Run,event:Body){
    run.state=reduceEvent(run.state,{version:1,runId:run.state.runId,seq:run.state.cursor+1,timestamp:new Date().toISOString(),...event})
    const accepted=run.state.trace.at(-1)!
    for(const sub of [...run.subscribers])deliver(run,sub,accepted)
    if(isTerminal(run.state)){
      if(run.timer)clearTimeout(run.timer)
      run.timer=null
      for(const sub of [...run.subscribers])sub.close()
    }
  }
  function schedule(run:Run,events:Body[]){
    let i=0
    function step(){
      if(closed||isTerminal(run.state)||i>=events.length){run.timer=null;return}
      emit(run,events[i++]!)
      run.timer=!isTerminal(run.state)&&i<events.length?setTimeout(step,delay):null
    }
    if(run.timer)clearTimeout(run.timer)
    run.timer=setTimeout(step,delay)
  }
  function createRun(task:string,scenario:string,data:Awaited<ReturnType<typeof createFixture>>){
    if(runs.size>=50)throw new DemoError(429,'演示最多保留 50 次运行，请刷新页面或重启本地服务')
    const runId=crypto.randomUUID(),run:Run={state:initialRun(runId),subscribers:new Set(),timer:null,scenario,cut:false,commands:new Map()}
    runs.set(runId,run)
    const proposal={proposalId:'proposal-'+crypto.randomUUID(),...data}
    const identity={approvalId:'approval-'+crypto.randomUUID(),proposalId:proposal.proposalId,proposalSha256:proposal.proposalSha256,revision:proposal.revision}
    emit(run,{type:'run.started',payload:{task,source:'demo'}})
    schedule(run,[
      {type:'phase.changed',payload:{phase:'planning'}},
      {type:'message.delta',payload:{messageId:'m1',text:'演示：先明确需求验收条件。'}},
      {type:'phase.changed',payload:{phase:'retrieval'}},
      {type:'tool.started',payload:{callId:'search-1',name:'repository_search',summary:'演示检索订单模块相关源码'}},
      {type:'tool.finished',payload:{callId:'search-1',status:'succeeded',summary:'模拟发现订单服务和测试文件'}},
      {type:'phase.changed',payload:{phase:'investigation'}},
      {type:'message.delta',payload:{messageId:'m1',text:' 已生成固定模拟候选，未实际读取你的仓库。'}},
      {type:'phase.changed',payload:{phase:'surface'}},
      {type:'phase.changed',payload:{phase:'proposal'}},
      {type:'proposal.ready',payload:proposal},
      {type:'approval.requested',payload:identity},
    ])
    return runId
  }

  function stream(run:Run,after:number,signal?:AbortSignal|null){
    let dispose=()=>{}
    const readable=new ReadableStream<Uint8Array>({
      start(controller){
        let active=true
        const heartbeat=setInterval(()=>{if(active&&(controller.desiredSize??0)>0)controller.enqueue(encoder.encode(': heartbeat\n\n'))},5000)
        const sub:Subscriber={
          send(event){if(!active)return false;controller.enqueue(frame(event));return true},
          close(){if(!active)return;dispose();controller.close()},
        }
        const abort=()=>sub.close()
        dispose=()=>{
          if(!active)return
          active=false;run.subscribers.delete(sub)
          signal?.removeEventListener('abort',abort)
          clearInterval(heartbeat)
        }
        run.subscribers.add(sub)
        signal?.addEventListener('abort',abort,{once:true})
        if(signal?.aborted){sub.close();return}
        // 预设事件数量有限，重放完整日志；空闲时心跳不累积队列。
        for(const e of run.state.trace.slice(after))if(!deliver(run,sub,e))return
        if(isTerminal(run.state)){sub.close();return}
      },
      cancel(){dispose()},
    })
    return new Response(readable,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'}})
  }

  // 注入真实 HttpTransport 的 fetcher。所有请求只进入此内存路由，没有网络 fallback。
  const fetcher:typeof fetch=async(input,init)=>{
    const signal=init?.signal
    signal?.throwIfAborted()
    try{
      if(closed)throw new DemoError(410,'演示已结束')
      if(typeof input!=='string')throw new DemoError(400,'只接受固定演示 API 路径')
      const url=new URL(input,'https://weavefe-demo.invalid')
      if(url.origin!=='https://weavefe-demo.invalid'||!url.pathname.startsWith('/api/agent/'))throw new DemoError(404,'未知演示接口')
      const route=url.pathname.slice('/api/agent'.length),method=init?.method??'GET'
      if(method==='POST'&&route==='/runs'){
        const input=startRequestSchema.safeParse(body(init))
        if(!input.success)throw new DemoError(400,'无效启动请求')
        const scenario=input.data.metadata?.demoScenario??'normal'
        if(!['normal','disconnect','failure'].includes(scenario))throw new DemoError(400,'未知模拟场景')
        const data=await (fixture??=createFixture())
        signal?.throwIfAborted()
        if(closed)throw new DemoError(410,'演示已结束')
        // 等待共享 fixture 后同步检查幂等 ID，避免并发启动创建两个运行。
        const prior=starts.get(input.data.requestId),request=stringify(input.data)
        if(prior){if(prior.request!==request)throw new DemoError(409,'启动请求 ID 被其他参数使用');return json(200,{runId:prior.runId})}
        const runId=createRun(input.data.task,scenario,data)
        starts.set(input.data.requestId,{runId,request})
        return json(201,{runId})
      }
      const match=/^\/runs\/([a-zA-Z0-9_-]+)\/(events|decisions|cancel)$/.exec(route)
      if(!match)throw new DemoError(404,'未找到接口')
      const run=runs.get(match[1]!)
      if(!run)throw new DemoError(404,'运行不存在或演示已重置')
      if(method==='GET'&&match[2]==='events'){
        const value=url.searchParams.get('after')??'0',after=Number(value)
        if(!/^\d+$/.test(value)||!Number.isSafeInteger(after)||after>run.state.cursor)throw new DemoError(409,'无效重放游标')
        return stream(run,after,signal)
      }
      if(method==='POST'&&match[2]==='decisions'){
        const parsed=decisionRequestSchema.safeParse(body(init));if(!parsed.success)throw new DemoError(400,'无效审批请求')
        const d=parsed.data,prior=run.commands.get(d.requestId),key=stringify(d)
        if(prior){if(prior!==key)throw new DemoError(409,'控制请求 ID 冲突');return json(200,{accepted:true})}
        const pending=run.state.pending
        if(!pending||run.state.status!=='awaiting_approval'||d.expectedSeq!==run.state.cursor||pending.approvalId!==d.approvalId||pending.proposalId!==d.proposalId||pending.proposalSha256!==d.proposalSha256||pending.revision!==d.revision)throw new DemoError(409,'审批与当前提案、摘要、仓库版本或游标不匹配')
        run.commands.set(d.requestId,key)
        emit(run,{type:'approval.resolved',payload:{...pending,decision:d.decision}})
        if(d.decision==='reject')emit(run,{type:'run.failed',payload:{code:'approval_denied',message:'用户拒绝演示提案，未应用任何补丁。'}})
        else schedule(run,[
          {type:'phase.changed',payload:{phase:'apply',proposalId:d.proposalId}},
          {type:'tool.started',payload:{callId:'apply-1',name:'demo_apply',summary:'模拟补丁应用（不修改文件）'}},
          {type:'tool.finished',payload:{callId:'apply-1',status:'succeeded',summary:'模拟应用结果'}},
          {type:'phase.changed',payload:{phase:'verify'}},
          {type:'tool.started',payload:{callId:'verify-1',name:'demo_validation',summary:'生成固定测试结果，不执行真实项目命令'}},
          {type:'tool.finished',payload:{callId:'verify-1',status:run.scenario==='failure'?'failed':'succeeded',summary:run.scenario==='failure'?'模拟测试失败':'模拟测试通过'}},
          run.scenario==='failure'?{type:'run.failed',payload:{code:'verification_failed',message:'演示验证失败，不宣告任务完成。'}}:{type:'run.completed',payload:{summary:'演示流程结束；审批、事件重放和状态机已实际执行，未修改仓库。'}},
        ])
        return json(200,{accepted:true})
      }
      if(method==='POST'&&match[2]==='cancel'){
        const parsed=cancelRequestSchema.safeParse(body(init));if(!parsed.success)throw new DemoError(400,'无效取消请求')
        const key='cancel:'+stringify(parsed.data),prior=run.commands.get(parsed.data.requestId)
        if(prior){if(prior!==key)throw new DemoError(409,'控制请求 ID 冲突');return json(200,{accepted:true})}
        if(isTerminal(run.state))throw new DemoError(409,'运行已结束')
        run.commands.set(parsed.data.requestId,key);emit(run,{type:'run.cancelled',payload:{reason:'用户取消演示运行'}});return json(200,{accepted:true})
      }
      throw new DemoError(405,'不支持请求方法')
    }catch(e){
      signal?.throwIfAborted()
      return json(e instanceof DemoError?e.status:500,{error:e instanceof DemoError?e.message:'演示内部错误'})
    }
  }
  function close(){
    closed=true
    for(const run of runs.values()){
      if(run.timer)clearTimeout(run.timer)
      for(const sub of [...run.subscribers])sub.close()
    }
    runs.clear();starts.clear()
  }
  return {fetcher,close}
}
