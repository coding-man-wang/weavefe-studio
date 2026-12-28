import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dependencySpecs, isBundled, verifyRegistryLock, RECEIPT } from './registry-lock.mjs'

// 仅依赖 Node 内置模块，能在 pnpm install 之前发现丢失的本地安装包。
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const specs=dependencySpecs(root)
const receiptPath=path.join(root,RECEIPT)
if(!isBundled(specs)){
  if(!fs.existsSync(receiptPath))throw Error('Registry 模式缺少发布回执；请先完成公开发布与迁移')
  execFileSync('git',['ls-files','--error-unmatch','--',RECEIPT],{cwd:root,stdio:'pipe'})
  const verified=verifyRegistryLock(root,JSON.parse(fs.readFileSync(receiptPath,'utf8')))
  console.log('Registry 工具包版本与回执、锁文件一致：'+verified.version)
}else{
if(fs.existsSync(receiptPath))throw Error('bundled 模式不能携带 Registry 发布回执')
const expected=new Set(['@weavefe/cli','@weavefe/agent-core','@weavefe/agent-vue','@weavefe/agent-ui'])
const seen=new Set(), lock=fs.readFileSync(path.join(root,'pnpm-lock.yaml'),'utf8')
for(const name of ['package.json','apps/agent-console/package.json']){
  const pkg=JSON.parse(fs.readFileSync(path.join(root,name),'utf8'))
  for(const [dep,spec] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
    if(!expected.has(dep))continue
    if(typeof spec!=='string'||!spec.startsWith('file:'))throw Error('当前版本要求受版本控制的工具包：'+dep)
    const absolute=path.resolve(root,path.dirname(name),spec.slice(5))
    const rel=path.relative(root,absolute).split(path.sep).join('/')
    if(!/^\.weavefe-tooling\/weavefe-[a-z-]+-\d+\.\d+\.\d+\.tgz$/.test(rel))throw Error('不安全的工具包路径：'+rel)
    if(!fs.existsSync(absolute)||!fs.lstatSync(absolute).isFile()||fs.lstatSync(absolute).isSymbolicLink())throw Error('缺少工具安装包：'+rel+'，需提交与 pnpm-lock.yaml 一致的原始 tarball')
    execFileSync('git',['ls-files','--error-unmatch','--',rel],{cwd:root,stdio:'pipe'})
    const sri='sha512-'+createHash('sha512').update(fs.readFileSync(absolute)).digest('base64')
    // 按 pnpm 当前 lockfile 的 tarball resolution 字段验证，不修改锁文件。
    const matching=lock.split(/\r?\n/).filter(line=>line.includes('tarball: file:'+rel+'}')&&line.includes('integrity: '+sri+','))
    if(matching.length!==1)throw Error('工具包摘要与锁文件不一致：'+rel)
    seen.add(dep)
    console.log('工具包已跟踪且匹配锁文件：'+rel)
  }
}
if(seen.size!==expected.size)throw Error('工具依赖集合不完整：'+[...expected].filter(n=>!seen.has(n)).join(', '))

}
