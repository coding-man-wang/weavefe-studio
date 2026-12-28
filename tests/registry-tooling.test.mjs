import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {PACKAGE_NAMES,sha256,sri,PUBLIC_REGISTRY} from '../scripts/registry-release.mjs'
import {verifyRegistryLock,dependencySpecs,isBundled} from '../scripts/registry-lock.mjs'

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-tooling-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const version='0.8.3',packages=PACKAGE_NAMES.map(name=>{
    const b=Buffer.from(name)
    return {name,version,file:name.replace(/^@/,'').replace('/','-')+'-'+version+'.tgz',size:b.length,integrity:sri(b),sha256:sha256(b),tarball:PUBLIC_REGISTRY+'fixture/'+name.replace('/','-')+'.tgz'}
  })
  const receipt={schemaVersion:1,source:'public-npm-registry',registry:PUBLIC_REGISTRY,version,manifestSha256:'0'.repeat(64),checkedAt:new Date().toISOString(),packages}
  const write=(file,data)=>{const p=path.join(root,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,typeof data==='string'?data:JSON.stringify(data))}
  write('package.json',{devDependencies:{'@weavefe/cli':version}})
  write('apps/agent-console/package.json',{dependencies:Object.fromEntries(PACKAGE_NAMES.slice(0,3).map(n=>[n,version]))})
  const refs=(names)=>names.map(n=>"      '"+n+"':\n        specifier: "+version+"\n        version: "+version).join('\n')
  const lock="lockfileVersion: '9.0'\n\nimporters:\n  .:\n    devDependencies:\n"+refs([PACKAGE_NAMES[3]])+"\n  apps/agent-console:\n    dependencies:\n"+refs(PACKAGE_NAMES.slice(0,3))+"\n\npackages:\n"+packages.slice(0,4).map(p=>"  '"+p.name+'@'+version+"':\n    resolution: {integrity: "+p.integrity+"}").join('\n')+"\n\nsnapshots:\n"
  write('pnpm-lock.yaml',lock)
  return {root,receipt,write,lock,version}
}
test('四包精确版本与公网回执一致才接受',t=>{const f=fixture(t);assert.equal(verifyRegistryLock(f.root,f.receipt).packages,4);assert.equal(isBundled(dependencySpecs(f.root)),false)})
test('不能混合 file: 与 Registry',t=>{const f=fixture(t);f.write('package.json',{devDependencies:{'@weavefe/cli':'file:./.weavefe-tooling/weavefe-cli-0.7.0.tgz'}});assert.throws(()=>verifyRegistryLock(f.root,f.receipt),/精确版本/)})
test('拒绝锁文件摘要被修改',t=>{const f=fixture(t);f.write('pnpm-lock.yaml',f.lock.replace(f.receipt.packages[0].integrity,'sha512-AAAA'));assert.throws(()=>verifyRegistryLock(f.root,f.receipt),/摘要/)})
test('拒绝锁文件解析到非已验证 tarball',t=>{const f=fixture(t);f.write('pnpm-lock.yaml',f.lock.replace(f.receipt.packages[0].integrity+'}',f.receipt.packages[0].integrity+', tarball: https://example.org/wrong.tgz}'));assert.throws(()=>verifyRegistryLock(f.root,f.receipt),/URL/)})
test('拒绝 importer 解析出其他版本',t=>{const f=fixture(t);f.write('pnpm-lock.yaml',f.lock.replace('version: 0.8.3','version: 0.8.4'));assert.throws(()=>verifyRegistryLock(f.root,f.receipt),/version/)})
test('拒绝把本地测试 Registry 回执当作公网事实',t=>{const f=fixture(t);f.receipt.source='local-test-registry';assert.throws(()=>verifyRegistryLock(f.root,f.receipt),/公网/)})
test('拒绝多工具包版本',t=>{const f=fixture(t);f.write('pnpm-lock.yaml',f.lock.replace('\nsnapshots:',"\n  '@weavefe/agent-core@0.9.0':\n    resolution: {integrity: sha512-AAAA}\n\nsnapshots:"));assert.throws(()=>verifyRegistryLock(f.root,f.receipt),/四个/)})
