// 只读发布证据工具：无 npm publish、无凭据、无写入 Registry 的能力。
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

export const PUBLIC_REGISTRY='https://registry.npmjs.org/'
export const PACKAGE_NAMES=Object.freeze(['@weavefe/agent-core','@weavefe/agent-vue','@weavefe/agent-ui','@weavefe/cli','create-weavefe'])
export const assert=(ok,message)=>{if(!ok)throw Error(message)}
export const sha256=b=>createHash('sha256').update(b).digest('hex')
export const sri=b=>'sha512-'+createHash('sha512').update(b).digest('base64')
const plainFile=p=>{const s=fs.lstatSync(p);assert(s.isFile()&&!s.isSymbolicLink(),'不是普通文件：'+p);return fs.readFileSync(p)}
const jsonFile=p=>JSON.parse(plainFile(p).toString('utf8'))
const semver=/^\d+\.\d+\.\d+$/
const shaPattern=/^[0-9a-f]{64}$/
const integrityPattern=/^sha512-[A-Za-z0-9+/]{86}==$/
const fileName=(name,version)=>name.replace(/^@/,'').replace('/','-')+'-'+version+'.tgz'
export function validateManifest(m){
  assert(m?.schemaVersion===1&&typeof m.version==='string'&&semver.test(m.version),'制品清单版本不合法')
  assert(Array.isArray(m.packages)&&m.packages.length===PACKAGE_NAMES.length,'必须有完整五包')
  for(const [i,p] of m.packages.entries()){
    const name=PACKAGE_NAMES[i]
    assert(p.name===name&&p.version===m.version&&p.file===fileName(name,m.version),'制品顺序、名称、文件或版本不一致：'+name)
    assert(Number.isSafeInteger(p.size)&&p.size>0&&p.size<=8*1024*1024&&shaPattern.test(p.sha256)&&integrityPattern.test(p.integrity),'制品摘要或大小无效：'+name)
  }
  return m
}
// 使用同一次成功 Actions 的下载目录；不调用 build 重打包，亦不把摘要声明当作签名。
export function auditCandidate(directory){
  const raw=plainFile(path.join(directory,'release-manifest.json'))
  const manifest=validateManifest(JSON.parse(raw.toString('utf8')))
  for(const p of manifest.packages){
    const bytes=plainFile(path.join(directory,p.file))
    assert(bytes.length===p.size&&sha256(bytes)===p.sha256&&sri(bytes)===p.integrity,'候选制品字节不一致：'+p.name)
  }
  const e=jsonFile(path.join(directory,'e2e-summary.json')),d=jsonFile(path.join(directory,'distribution-summary.json'))
  const steps=(x,min)=>x.status==='passed'&&Array.isArray(x.steps)&&x.steps.length>=min&&x.steps.every(s=>Number.isInteger(s.expected)&&s.expected===s.actual)
  assert(steps(e,41)&&e.ciBenchmark?.browserExecuted===true&&e.ciBenchmark.incremental?.status==='passed'&&e.ciBenchmark.full?.status==='passed'&&Number.isInteger(e.ciBenchmark.full?.plannedTasks)&&e.ciBenchmark.full.plannedTasks>0&&e.ciBenchmark.full.passedTasks===e.ciBenchmark.full.plannedTasks,'候选包缺少完整 E2E/浏览器/全量 CI 证据')
  assert(steps(d,14)&&d.version===manifest.version&&d.source==='local-test-registry'&&d.publicRegistryPublished===false&&d.generatedRegistryVerify===true&&d.existingArchitectureViolationBlocked===true&&PACKAGE_NAMES.slice(0,4).every(n=>d.downloads?.includes(n)),'候选包缺少独立消费验证证据')
  return {manifest,manifestSha256:sha256(raw)}
}
function trustedUrl(value,registry){
  const u=new URL(value)
  assert(u.origin===new URL(registry).origin&&!u.username&&!u.password&&!u.search&&!u.hash,'Registry 制品 URL 来源不可信')
  return u.href
}
// 注入 registry/fetch 仅供自动化测试；生产 CLI 始终固定公共 npm。
// 404 = 当前精确版本不存在，并不代表有发布权限；其他 HTTP/网络错误一律阻断。
export async function inspectRegistry(candidate,{registry=PUBLIC_REGISTRY,fetcher=fetch}={}){
  const {manifest}=candidate
  validateManifest(manifest)
  const request=u=>fetcher(u,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000),headers:{accept:'application/json,application/octet-stream'}})
  const packages=await Promise.all(manifest.packages.map(async p=>{
    try{
      const metadata=await request(new URL(encodeURIComponent(p.name)+'/'+p.version,registry).href)
      if(metadata.status===404)return {...p,status:'missing'}
      assert(metadata.ok,'版本查询失败 HTTP '+metadata.status)
      const m=await metadata.json()
      assert(m.name===p.name&&m.version===p.version,'Registry 包身份不一致')
      assert(m.dist?.integrity===p.integrity,'Registry 已有版本，但摘要与候选不同；不得覆盖')
      const tarball=trustedUrl(m.dist.tarball,registry)
      const r=await request(tarball)
      assert(r.ok,'制品下载失败 HTTP '+r.status)
      const contentLength=r.headers.get('content-length')
      if(contentLength!==null)assert(Number(contentLength)===p.size,'Registry 制品大小不同')
      const bytes=Buffer.from(await r.arrayBuffer())
      assert(bytes.length===p.size&&sha256(bytes)===p.sha256&&sri(bytes)===p.integrity,'Registry 实际制品字节与候选不一致')
      return {...p,status:'matched',tarball}
    }catch(e){return {...p,status:'blocked',reason:String(e.message||e)}}
  }))
  return {schemaVersion:1,version:manifest.version,registry,manifestSha256:candidate.manifestSha256,checkedAt:new Date().toISOString(),packages,status:packages.some(p=>p.status==='blocked')?'blocked':packages.every(p=>p.status==='matched')?'verified':'pending'}
}
export function makeReceipt(report){
  assert(report.registry===PUBLIC_REGISTRY&&report.status==='verified'&&report.packages.every(p=>p.status==='matched'),'只有五包公网实际字节全部匹配才可生成发布回执')
  const receipt={schemaVersion:1,source:'public-npm-registry',registry:report.registry,version:report.version,checkedAt:report.checkedAt,manifestSha256:report.manifestSha256,packages:report.packages.map(({name,version,file,size,sha256,integrity,tarball})=>({name,version,file,size,sha256,integrity,tarball}))}
  return validateReceipt(receipt)
}
export function validateReceipt(r){
  assert(r?.source==='public-npm-registry'&&r.registry===PUBLIC_REGISTRY&&shaPattern.test(r.manifestSha256)&&Number.isFinite(Date.parse(r.checkedAt)),'需要公网 Registry 验证回执')
  validateManifest(r)
  for(const p of r.packages)trustedUrl(p.tarball,PUBLIC_REGISTRY)
  return r
}
