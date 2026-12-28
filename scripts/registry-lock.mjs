import fs from 'node:fs'
import path from 'node:path'
import {assert,PACKAGE_NAMES,PUBLIC_REGISTRY,validateManifest,validateReceipt} from './registry-release.mjs'

export const TARGETS=Object.freeze({
  'package.json':{'@weavefe/cli':'devDependencies'},
  'apps/agent-console/package.json':{'@weavefe/agent-core':'dependencies','@weavefe/agent-vue':'dependencies','@weavefe/agent-ui':'dependencies'},
})
export const RECEIPT='tooling-release.json'
const read=(root,p)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'))
export function dependencySpecs(root){
  return Object.entries(TARGETS).flatMap(([file,deps])=>Object.entries(deps).map(([name,kind])=>({file,name,kind,spec:read(root,file)[kind]?.[name]})))
}
export const isBundled=specs=>specs.every(({spec})=>typeof spec==='string'&&spec.startsWith('file:'))
function quoteLess(s){return s.replace(/^'(.*)'$/,'$1').replace(/^"(.*)"$/,'$1')}
function section(lock,name){
  const starts=lock.split(/\r?\n/),at=starts.indexOf(name+':')
  assert(at>=0&&starts.lastIndexOf(name+':')===at,'锁文件缺少唯一区段：'+name)
  const rest=starts.slice(at+1),end=rest.findIndex(x=>/^[^\s#]/.test(x))
  return end<0?rest:rest.slice(0,end)
}
function blocks(lines){
  const values=new Map();let current
  for(const l of lines){
    const m=l.match(/^  (\S.*):\s*$/)
    if(m){current=quoteLess(m[1]);assert(!values.has(current),'锁文件重复键：'+current);values.set(current,[])}
    else if(current)values.get(current).push(l)
  }
  return values
}
const tools=PACKAGE_NAMES.slice(0,4)
function lockResolution(lines,p){
  const rs=lines.filter(l=>l.startsWith('    resolution:'))
  assert(rs.length===1,'缺少唯一包解析记录：'+p.name)
  const match=rs[0].match(/^    resolution: \{integrity: (sha512-[A-Za-z0-9+/=]+)(?:, tarball: ([^}]+))?\}$/)
  assert(match&&match[1]===p.integrity,'锁文件完整性摘要与公开回执不符：'+p.name)
  if(match[2])assert(quoteLess(match[2])===p.tarball,'锁文件指向非已核验的制品 URL：'+p.name)
}
export function verifyRegistryLock(root,receipt,{testRegistry}={}){
  // testRegistry 仅供独立临时 Registry 的代码测试；生产调用绝不传入。
  if(testRegistry){validateManifest(receipt);assert(receipt.registry===testRegistry&&receipt.source==='local-test-registry','测试回执来源无效')}
  else validateReceipt(receipt)
  const specs=dependencySpecs(root)
  assert(specs.length===4&&specs.every(d=>d.spec===receipt.version),'必须统一使用回执中的精确版本，不允许 file:、范围或混合模式')
  const lock=fs.readFileSync(path.join(root,'pnpm-lock.yaml'),'utf8')
  const packages=blocks(section(lock,'packages')),importers=blocks(section(lock,'importers'))
  const keys=[...packages.keys()].filter(k=>tools.some(n=>k.startsWith(n+'@')))
  assert(keys.length===4,'锁文件必须包含四个且仅四个工具包版本')
  for(const p of receipt.packages.filter(p=>tools.includes(p.name))){
    const key=p.name+'@'+p.version
    assert(packages.has(key),'锁文件未固定该版本：'+key)
    lockResolution(packages.get(key),p)
  }
  const allRefs=[]
  for(const [id,lines] of importers){
    for(let i=0;i<lines.length;i++){
      const m=lines[i].match(/^      (\S.*):\s*$/)
      if(!m||!tools.includes(quoteLess(m[1])))continue
      const name=quoteLess(m[1]),specifier=lines[i+1]?.match(/^        specifier: (.+)$/),version=lines[i+2]?.match(/^        version: (.+)$/)
      assert(specifier&&quoteLess(specifier[1])===receipt.version&&version,'锁文件 importer specifier 不一致：'+id+'/'+name)
      const v=quoteLess(version[1])
      assert(v===receipt.version||v.startsWith(receipt.version+'('),'锁文件 importer version 不一致：'+id+'/'+name)
      allRefs.push(id+'/'+name)
    }
  }
  const expected=specs.map(({file,name})=>(file==='package.json'?'.':path.posix.dirname(file))+'/'+name).sort()
  assert(JSON.stringify(allRefs.sort())===JSON.stringify(expected),'锁文件 importer 工具包引用集合不一致')
  assert(!lock.includes('file:.weavefe-tooling/weavefe-')&&!lock.includes('file:../../.weavefe-tooling/')&&!lock.includes('file:./.weavefe-tooling/'),'锁文件仍含本地工具包')
  return {version:receipt.version,registry:receipt.registry,packages:tools.length}
}
