import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync,spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {assert,auditCandidate,inspectRegistry,makeReceipt,PUBLIC_REGISTRY} from './registry-release.mjs'
import {TARGETS,RECEIPT,dependencySpecs,isBundled,verifyRegistryLock} from './registry-lock.mjs'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const git=(dir,args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8',maxBuffer:16*1024*1024})
const read=(dir,file)=>fs.readFileSync(path.join(dir,file))
const put=(dir,file,value)=>fs.writeFileSync(path.join(dir,file),value)
const json=buf=>JSON.parse(buf.toString('utf8'))
const stringify=o=>JSON.stringify(o,null,2)+'\n'
const CHANGED=[...Object.keys(TARGETS),'pnpm-lock.yaml',RECEIPT]
function clean(dir){
  assert(git(dir,['status','--porcelain','--untracked-files=all']).trim()==='','请先提交或妥善保存现有工作区改动（迁移需要干净 Git HEAD）')
  return git(dir,['rev-parse','HEAD']).trim()
}
function runLock(dir,{env=process.env,args=[]}={}){
  return new Promise((resolve,reject)=>{
    const cmd=['install','--lockfile-only','--no-frozen-lockfile','--ignore-scripts',...args]
    // Windows pnpm.cmd 需要 shell；生产参数均为固定字符串，不拼接用户输入。
    const child=spawn('pnpm',cmd,{cwd:dir,env,shell:process.platform==='win32',stdio:['ignore','inherit','inherit']})
    const timer=setTimeout(()=>{child.kill();reject(Error('依赖解析超时'))},300000)
    child.once('error',e=>{clearTimeout(timer);reject(e)})
    child.once('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error('pnpm lockfile 生成失败：'+code))})
  })
}
export function switchManifests(stage,version){
  for(const [file,deps] of Object.entries(TARGETS)){
    const p=json(read(stage,file))
    for(const [name,kind] of Object.entries(deps))p[kind][name]=version
    put(stage,file,stringify(p))
  }
}
// 生成锁文件和验证发生在隔离目录；未通过之前原仓库保持不变。
export async function stageMigration(dir,receipt,{testRegistry,lockOptions}={}){
  const head=clean(dir)
  assert(isBundled(dependencySpecs(dir))&&!fs.existsSync(path.join(dir,RECEIPT)),'仅支持从已提交 bundled 模式迁移；当前不是预期状态')
  assert(receipt.version==='0.8.3','本次迁移仅接受已约定的 0.8.3 公共工具包')
  const stage=fs.mkdtempSync(path.join(os.tmpdir(),'weavefe-registry-migration-'))
  try{
    const files=git(dir,['ls-files','-z']).split('\0').filter(Boolean)
    for(const file of files){
      const src=path.resolve(dir,file)
      assert(src.startsWith(dir+path.sep)&&fs.lstatSync(src).isFile()&&!fs.lstatSync(src).isSymbolicLink(),'无法安全复制 Git 跟踪文件：'+file)
      const dst=path.join(stage,file);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst)
    }
    // 当前 Studio 没有跟踪 .npmrc，拒绝无审查合并自定义 Registry 配置。
    assert(!fs.existsSync(path.join(stage,'.npmrc')),'已有项目 .npmrc，需人工审查后迁移')
    put(stage,'.npmrc','@weavefe:registry='+(testRegistry??PUBLIC_REGISTRY)+'\n')
    const workspace=read(stage,'pnpm-workspace.yaml')
    switchManifests(stage,receipt.version)
    put(stage,RECEIPT,stringify(receipt))
    await runLock(stage,lockOptions)
    // 不改变真实工程的依赖安全策略；pnpm 若更新临时 workspace 配置，应由人评审。
    assert(read(stage,'pnpm-workspace.yaml').equals(workspace),'pnpm 修改了 workspace 设置；请审查策略，不自动覆盖')
    verifyRegistryLock(stage,receipt,{testRegistry})
    assert(clean(dir)===head,'生成锁文件期间 Git HEAD 已变化，拒绝应用')
    const before=new Map(CHANGED.filter(p=>p!==RECEIPT).map(p=>[p,read(dir,p)]))
    const written=[]
    try{
      for(const file of CHANGED){
        fs.writeFileSync(path.join(dir,file),read(stage,file),file===RECEIPT?{flag:'wx'}:undefined)
        written.push(file)
      }
    }catch(e){
      for(const f of written)if(f===RECEIPT)fs.unlinkSync(path.join(dir,f));else put(dir,f,before.get(f))
      throw e
    }
    return {status:'migrated',version:receipt.version,baseHead:head,changedFiles:CHANGED,source:receipt.source}
  }finally{fs.rmSync(stage,{recursive:true,force:true})}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const {values}=parseArgs({options:{candidate:{type:'string'},apply:{type:'boolean',default:false}},strict:true})
    assert(values.candidate,'用法：node scripts/use-registry-tooling.mjs --candidate <候选制品目录> [--apply]')
    const candidate=auditCandidate(path.resolve(values.candidate))
    assert(candidate.manifest.version==='0.8.3','本次 Studio 仅接入 0.8.3')
    const report=await inspectRegistry(candidate)
    console.log(JSON.stringify({status:report.status,version:report.version,packages:report.packages.map(({name,status,reason})=>({name,status,reason})),plannedFiles:CHANGED},null,2))
    assert(report.status==='verified','公共 npm 尚未全部验证，保留 bundled 模式及原锁文件')
    const receipt=makeReceipt(report)
    if(values.apply)console.log(JSON.stringify(await stageMigration(root,receipt),null,2))
    else console.log('预览完成；--apply 才会在隔离目录生成锁文件并更新本仓库的四个文件。')
  }catch(e){console.error('Studio 迁移停止：'+e.message);process.exitCode=1}
}
