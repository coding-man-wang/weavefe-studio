import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { projectEngineeringEvidence, readQualityReports } from './project-engineering-evidence.mjs'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const hash=buffer=>createHash('sha256').update(buffer).digest('hex')
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const sha=/^[0-9a-f]{40}$/
const digest=/^[0-9a-f]{64}$/
const safe=(parent,relative)=>{
  if(typeof relative!=='string'||!relative||relative.includes('\\')||relative.split('/').some(x=>!x||x==='.'||x==='..')||path.isAbsolute(relative))throw Error('不安全路径：'+relative)
  const resolved=path.resolve(parent,relative)
  if(!resolved.startsWith(parent+path.sep))throw Error('路径越界')
  let cursor=parent
  for(const part of relative.split('/')){cursor=path.join(cursor,part);if(fs.existsSync(cursor)&&fs.lstatSync(cursor).isSymbolicLink())throw Error('禁止制品符号链接：'+relative)}
  return resolved
}
const json=(base,file)=>JSON.parse(fs.readFileSync(safe(base,file),'utf8'))
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const writeJson=(file,v)=>fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n',{flag:'wx'})

function summary(verification,release){
  const pipeline=release.actions?'<a href="'+esc(release.actions.url)+'">查看 GitHub Actions 原始记录</a>':'<span>本地验证：尚未执行远程流水线。</span>'
<<<<<<< HEAD
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WeaveFE Studio · 交付制品</title><style>body{margin:0;background:#f4f6f8;color:#20313b;font:16px/1.65 system-ui,sans-serif}main{max-width:900px;margin:0 auto;padding:48px 24px}h1{font-size:36px;line-height:1.2;margin:0}p{color:#546575;overflow-wrap:anywhere}section{background:white;border:1px solid #dbe3ea;border-radius:14px;padding:22px;margin:20px 0}a{color:#097568}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}nav a{background:white;border:1px solid #dbe3ea;border-radius:12px;padding:20px;font-weight:600;text-decoration:none}small{color:#61717b}code{overflow-wrap:anywhere}</style><main><h1>WeaveFE Studio</h1><p>由完整 CI 验证制品生成 · 业务数据为示例数据</p><nav><a href="./admin/">订单管理 →</a><a href="./workbench/">组件工作台 →</a><a href="./engineering/">工程工作台 →</a></nav><section><h2>工程交付证据</h2><p>门禁：通过 · '+verification.passedTasks+'/'+verification.plannedTasks+' 项任务 · '+esc(release.source)+'</p><p>Git Commit：<code>'+esc(release.headSha)+'</code></p><p>WeaveFE Run：<code>'+esc(release.runId)+'</code></p><p>'+pipeline+' · <a href="./release.json">制品摘要（JSON）</a></p><small>此页面并不自行证明已经部署；实际部署结果以 GitHub Pages 部署及远程内容校验为准。Agent 控制台依赖本地模拟服务，暂不发布到静态站点。</small></section></main></html>'
=======
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WeaveFE Studio · 交付制品</title><style>body{margin:0;background:#f4f6f8;color:#20313b;font:16px/1.65 system-ui,sans-serif}main{max-width:900px;margin:0 auto;padding:48px 24px}h1{font-size:36px;line-height:1.2;margin:0}p{color:#546575;overflow-wrap:anywhere}section{background:white;border:1px solid #dbe3ea;border-radius:14px;padding:22px;margin:20px 0}a{color:#097568}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}nav a{background:white;border:1px solid #dbe3ea;border-radius:12px;padding:20px;font-weight:600;text-decoration:none}small{color:#61717b}code{overflow-wrap:anywhere}</style><main><h1>WeaveFE Studio</h1><p>由完整 CI 验证制品生成 · 业务数据为示例数据</p><nav><a href="./admin/">订单管理 →</a><a href="./workbench/">组件工作台 →</a></nav><section><h2>工程交付证据</h2><p>门禁：通过 · '+verification.passedTasks+'/'+verification.plannedTasks+' 项任务 · '+esc(release.source)+'</p><p>Git Commit：<code>'+esc(release.headSha)+'</code></p><p>WeaveFE Run：<code>'+esc(release.runId)+'</code></p><p>'+pipeline+' · <a href="./release.json">制品摘要（JSON）</a></p><small>此页面并不自行证明已经部署；实际部署结果以 GitHub Pages 部署及远程内容校验为准。Agent 控制台依赖本地模拟服务，暂不发布到静态站点。</small></section></main></html>'
>>>>>>> 71bb980d50660c958d84f469146a940846d459ca
}

export function preparePages({runId,expectedHead,expectedArtifactDigest}){
  if(!uuid.test(runId??''))throw Error('无效运行 ID')
  if(expectedHead&&!sha.test(expectedHead))throw Error('无效预期 commit')
  if(expectedArtifactDigest&&!digest.test(expectedArtifactDigest))throw Error('无效预期制品摘要')
  const actualHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
  if(expectedHead&&actualHead!==expectedHead)throw Error('Git HEAD 与流水线身份不一致')
  // 调用 V0.7 的真实门禁，不信任已有 gate.json 或脚本调用者传来的状态。
  const command=spawnSync(process.execPath,[path.join(root,'node_modules/@weavefe/cli/dist/index.js'),'ci','gate','--run-id',runId,'--json'],{cwd:root,encoding:'utf8',timeout:120000})
  if(command.status!==0)throw Error('重新验证发布门禁失败：'+(command.stdout||command.stderr||command.error||'无输出'))
  const gate=JSON.parse(command.stdout)
  if(gate.status!=='passed'||gate.runId!==runId||gate.headSha!==actualHead||!digest.test(gate.artifactDigest))throw Error('门禁身份不完整')
  if(expectedArtifactDigest&&expectedArtifactDigest!==gate.artifactDigest)throw Error('制品摘要与 CI 输出不一致')
  const dir=safe(root,'.weavefe/ci/runs/'+runId)
  const manifest=json(dir,'artifact-manifest.json'), plan=json(dir,'plan.json'), execution=json(dir,'execution.json')
  if(manifest.complete!==true||plan.impact.strategy!=='full'||manifest.runId!==runId||manifest.headSha!==actualHead||execution.headSha!==actualHead||execution.runId!==runId)throw Error('只接受绑定当前 HEAD 的全量验证制品')
  if(execution.results.length!==plan.tasks.length||!execution.results.every(t=>t.status==='passed'&&t.exitCode===0))throw Error('验证任务不完整或存在失败')
<<<<<<< HEAD
  const targets=[{app:'apps/admin',prefix:'admin'},{app:'apps/workbench',prefix:'workbench'},{app:'apps/engineering-console',prefix:'engineering'}]
=======
  const targets=[{app:'apps/admin',prefix:'admin'},{app:'apps/workbench',prefix:'workbench'}]
>>>>>>> 71bb980d50660c958d84f469146a940846d459ca
  const verifiedTargets=targets.every(x=>manifest.apps.includes(x.app))
  if(!verifiedTargets)throw Error('缺少部署应用的完整制品')
  const artifactRoot=safe(dir,'artifacts')
  const parent=safe(root,'.weavefe/pages')
  fs.mkdirSync(parent,{recursive:true})
  const output=safe(parent,runId)
  if(fs.existsSync(output))throw Error('输出已存在：'+output+'，为保护证据禁止覆盖')
  const temp=safe(parent,'.prepare-'+randomUUID())
  fs.mkdirSync(temp)
  try{
    const files=[]
    for(const target of targets){
      const refs=manifest.files.filter(x=>x.path.startsWith(target.app+'/'))
      if(!refs.some(x=>x.path===target.app+'/index.html'))throw Error('缺少制品入口：'+target.app)
      for(const file of refs){
        const rel=file.path.slice(target.app.length+1)
        // Manifest 是内部验证工件；不公开隐藏文件、源码映射或原始日志。
        if(rel==='.vite/manifest.json')continue
        if(rel.split('/').some(p=>p.startsWith('.'))||rel.endsWith('.map'))throw Error('制品包含非公开文件：'+rel)
        const src=safe(artifactRoot,file.path),data=fs.readFileSync(src)
        if(!fs.lstatSync(src).isFile()||data.length!==file.size||hash(data)!==file.sha256)throw Error('待发布源文件摘要不一致：'+file.path)
        const publishPath=target.prefix+'/'+rel, dst=safe(temp,publishPath)
        fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,data,{flag:'wx'})
        if(hash(fs.readFileSync(dst))!==file.sha256)throw Error('复制制品摘要不一致')
        files.push({path:publishPath,size:file.size,sha256:file.sha256})
      }
    }
    const verification={strategy:'full',plannedTasks:plan.tasks.length,passedTasks:execution.results.length}
    let actions=null
    if(process.env.GITHUB_ACTIONS==='true'){
      const repo=process.env.GITHUB_REPOSITORY, id=process.env.GITHUB_RUN_ID, attempt=process.env.GITHUB_RUN_ATTEMPT
      if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo??'')||!/^\d+$/.test(id??'')||!/^\d+$/.test(attempt??'')||process.env.GITHUB_SHA!==actualHead)throw Error('Actions 元数据与当前提交不一致')
      actions={repository:repo,runId:id,runAttempt:attempt,url:'https://github.com/'+repo+'/actions/runs/'+id}
    }
    const release={schemaVersion:1,source:actions?'github-actions':'local',headSha:actualHead,runId,artifactDigest:gate.artifactDigest,verification,actions,apps:targets.map(t=>t.prefix),files}
<<<<<<< HEAD
    const evidence=projectEngineeringEvidence({release,plan,execution,qualityReports:readQualityReports(dir,plan,execution)})
    writeJson(safe(temp,'engineering-evidence.json'),evidence)
    const publicEvidence=fs.readFileSync(safe(temp,'engineering-evidence.json'))
    files.push({path:'engineering-evidence.json',size:publicEvidence.length,sha256:hash(publicEvidence)})
=======
>>>>>>> 71bb980d50660c958d84f469146a940846d459ca
    fs.writeFileSync(safe(temp,'index.html'),summary(verification,release),{flag:'wx'})
    const landing=fs.readFileSync(safe(temp,'index.html'))
    files.push({path:'index.html',size:landing.length,sha256:hash(landing)})
    files.sort((a,b)=>a.path.localeCompare(b.path))
    writeJson(safe(temp,'release.json'),release)
    fs.renameSync(temp,output)
    return {output,release}
  }catch(e){fs.rmSync(temp,{recursive:true,force:true});throw e}
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2), values={}
    if(args.length%2!==0)throw Error('参数必须成对')
    for(let i=0;i<args.length;i+=2){const key={'--run-id':'runId','--expected-head':'expectedHead','--expected-artifact-digest':'expectedArtifactDigest'}[args[i]];if(!key||values[key])throw Error('无效参数：'+args[i]);values[key]=args[i+1]}
    const result=preparePages(values)
    console.log(JSON.stringify({output:result.output,runId:result.release.runId,artifactDigest:result.release.artifactDigest,files:result.release.files.length,source:result.release.source},null,2))
  }catch(e){console.error(e.message);process.exitCode=1}
}
