// 本地 Vite HTTP 适配器：与静态 Pages 共用演示引擎，保留真正的 HTTP/SSE 链路。
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createDemoEngine } from '../src/shared/demo-engine.js'

export function createDemoMiddleware(options:{stepDelayMs?:number}={}){
  const engine=createDemoEngine(options)
  function reject(res:ServerResponse,status:number,message:string){
    if(res.destroyed||res.writableEnded)return
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
    res.end(JSON.stringify({error:message}))
  }
  function handler(req:IncomingMessage,res:ServerResponse,next:()=>void){
    const url=new URL(req.url??'/','http://localhost')
    if(!url.pathname.startsWith('/api/agent/')){next();return}
    if(req.method==='POST'&&req.headers.origin&&req.headers.origin!=='http://'+req.headers.host&&req.headers.origin!=='https://'+req.headers.host){
      reject(res,403,'拒绝跨站控制请求');return
    }
    const abort=new AbortController()
    res.once('close',()=>abort.abort())
    void (async()=>{
      let body:string|undefined
      if(req.method==='POST'){
        const chunks:Buffer[]=[];let length=0
        for await(const part of req){
          const chunk=Buffer.isBuffer(part)?part:Buffer.from(part)
          length+=chunk.length
          if(length>32768){reject(res,413,'请求体过大');return}
          chunks.push(chunk)
        }
        body=Buffer.concat(chunks).toString('utf8')
      }
      const response=await engine.fetcher(url.pathname+url.search,{method:req.method,body,signal:abort.signal})
      if(res.destroyed||abort.signal.aborted){await response.body?.cancel();return}
      res.writeHead(response.status,Object.fromEntries(response.headers.entries()));res.flushHeaders()
      const reader=response.body?.getReader()
      try{
        if(reader)while(!abort.signal.aborted){
          const {value,done}=await reader.read()
          if(done||abort.signal.aborted)break
          // 演示慢客户端直接结束连接，由 SDK 从最后游标恢复。
          if(!res.write(value))break
        }
      }finally{
        try{await reader?.cancel()}catch{/* 已断开 */}
        reader?.releaseLock()
        if(!res.destroyed&&!res.writableEnded)res.end()
      }
    })().catch(()=>{
      if(!res.headersSent)reject(res,500,'演示服务内部错误')
      else if(!res.destroyed&&!res.writableEnded)res.end()
    })
  }
  return {handler,close:engine.close}
}
