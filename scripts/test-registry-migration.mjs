// 可重复的迁移验收：临时只读 Registry 实际供应候选 tarball，明确不是 npm 发布。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {auditCandidate,inspectRegistry,PACKAGE_NAMES} from './registry-release.mjs'
import {stageMigration} from './use-registry-tooling.mjs'
import {verifyRegistryLock} from './registry-lock.mjs'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const {values}=parseArgs({options:{candidate:{type:'string'},browser:{type:'boolean',default:false}},strict:true})
assert.ok(values.candidate,'用法：node scripts/test-registry-migration.mjs --candidate <候选目录> [--browser]')
const candidateDir=path.resolve(values.candidate),candidate=auditCandidate(candidateDir)
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-registry-test-')),fixture=path.join(tmp,'studio')
const version=candidate.manifest.version,steps=[],requests=[],pkgs=new Map()
for(const p of candidate.manifest.packages){
  const bytes=fs.readFileSync(path.join(candidateDir,p.file))
  const pkg=JSON.parse(execFileSync('tar',['-xOf',path.join(candidateDir,p.file),'package/package.json'],{encoding:'utf8'}))
  pkgs.set(p.name,{p,bytes,pkg})
}
let base,phase='inspect'
const server=http.createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  const pathname=decodeURIComponent(new URL(req.url,base).pathname.slice(1))
  for(const {p,bytes,pkg} of pkgs.values()){
    const tarball=base+'tarballs/'+p.file
    if(pathname==='tarballs/'+p.file){
      requests.push({phase,name:p.name,kind:'tarball'})
      res.writeHead(200,{'content-type':'application/octet-stream','content-length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);return
    }
    if(pathname===p.name||pathname===p.name+'/'+version){
      requests.push({phase,name:p.name,kind:'metadata'})
      const metadata={...pkg,dist:{tarball,integrity:p.integrity}}
      // 固定测试时间，仅用于独立 Registry fixture，不改变用户 release-age 策略。
      const stamp='2025-01-01T00:00:00.000Z'
      res.writeHead(200,{'content-type':'application/json'})
      res.end(JSON.stringify(pathname===p.name?{name:p.name,'dist-tags':{latest:version,next:version},versions:{[version]:metadata},time:{created:stamp,modified:stamp,[version]:stamp}}:metadata));return
    }
  }
  res.writeHead(404).end()
})
const git=(args,cwd=root)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']})
const env={...process.env,NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',npm_config_noproxy:'127.0.0.1,localhost'}
// pnpm 11 不一定读取 npm_config_store_dir；强制隔离 store，避免缓存命中冒充下载。
const store=path.join(tmp,'isolated-store')
const storeArgs=['--store-dir',process.platform==='win32'?'+store+':store]
function run(args,expected=0){
  return new Promise((resolve,reject)=>{
    const child=spawn('pnpm',args,{cwd:fixture,env,stdio:'inherit',shell:process.platform==='win32'})
    const timer=setTimeout(()=>{child.kill();reject(Error('执行超时：'+args.join(' ')))},300000)
    child.once('error',e=>{clearTimeout(timer);reject(e)})
    child.once('close',code=>{clearTimeout(timer);steps.push({command:args.join(' '),expected,actual:code});code===expected?resolve():reject(Error('退出码不匹配：'+args.join(' ')))})
  })
}
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  base='http://127.0.0.1:'+server.address().port+'/'
  const report=await inspectRegistry(candidate,{registry:base})
  assert.equal(report.status,'verified')
  const receipt={schemaVersion:1,source:'local-test-registry',registry:base,version,checkedAt:report.checkedAt,manifestSha256:report.manifestSha256,packages:report.packages.map(({name,version,file,size,sha256,integrity,tarball})=>({name,version,file,size,sha256,integrity,tarball}))}
  git(['clone','--local','--no-hardlinks',root,fixture])
  git(['config','user.name','WeaveFE Migration Test'],fixture);git(['config','user.email','test@example.invalid'],fixture)
  // 这是临时副本，明确固定 pnpm 当前默认发布年龄配置以避免 install 自动补写。
  const workspace=path.join(fixture,'pnpm-workspace.yaml')
  if(!fs.readFileSync(workspace,'utf8').includes('minimumReleaseAge:'))fs.appendFileSync(workspace,'\nminimumReleaseAge: 1440\n')
  git(['add','pnpm-workspace.yaml'],fixture);git(['commit','--allow-empty','-m','test: fixture release-age policy'],fixture)
  fs.writeFileSync(path.join(fixture,'dirty-test.txt'),'uncommitted')
  await assert.rejects(stageMigration(fixture,receipt,{testRegistry:base}),/干净 Git HEAD/)
  fs.unlinkSync(path.join(fixture,'dirty-test.txt'))
  phase='lock'
  const migration=await stageMigration(fixture,receipt,{testRegistry:base,lockOptions:{env,args:storeArgs}})
  assert.equal(migration.status,'migrated')
  verifyRegistryLock(fixture,receipt,{testRegistry:base})
  assert.equal(migration.changedFiles.length,4)
  git(['add','package.json','apps/agent-console/package.json','pnpm-lock.yaml','tooling-release.json'],fixture)
  git(['commit','-m','test: consume candidate via local registry'],fixture)
  // 已跟踪的测试回执也必须因来源而被拒绝，不能把未跟踪文件错误算作通过。
  const guard=spawn(process.execPath,['scripts/verify-tooling.mjs'],{cwd:fixture,env,stdio:['ignore','ignore','pipe']})
  let guardError=''
  guard.stderr.on('data',b=>{guardError+=b})
  const guardCode=await new Promise((resolve,reject)=>{guard.once('error',reject);guard.once('close',resolve)})
  assert.notEqual(guardCode,0);assert.match(guardError,/需要公网 Registry 验证回执/)
  fs.appendFileSync(path.join(fixture,'.git/info/exclude'),'\n.npmrc\n')
  fs.writeFileSync(path.join(fixture,'.npmrc'),'@weavefe:registry='+base+'\n')
  phase='install'
  await run(['install','--frozen-lockfile',...storeArgs])
  await run(['test:publication'])
  await run(['verify'])
  for(const name of PACKAGE_NAMES.slice(0,4))assert.ok(requests.some(r=>r.phase==='install'&&r.name===name&&r.kind==='tarball'),'未实际下载：'+name)
  if(values.browser){
    await run(['--filter','@weavefe-studio/agent-console','test:browser'])
    await run(['exec','weavefe','ci','run','--base','HEAD^','--full','--concurrency','2','--json'])
  }
  const result={schemaVersion:1,status:'passed',source:'local-test-registry',publicRegistryPublished:false,version,manifestSha256:candidate.manifestSha256,steps,migration,downloadedDuringInstall:[...new Set(requests.filter(r=>r.phase==='install'&&r.kind==='tarball').map(r=>r.name))],dirtyWorktreeRejected:true,testReceiptRejectedByProductionGuard:true,browserExecuted:values.browser}
  console.log('MIGRATION_RESULT '+JSON.stringify(result))
}catch(e){console.error('迁移验收失败：'+e.message+'；诊断目录：'+tmp);process.exitCode=1}
finally{await new Promise(resolve=>server.close(resolve));if(!process.exitCode)fs.rmSync(tmp,{recursive:true,force:true})}
