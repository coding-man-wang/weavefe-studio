import { describe, expect, it, vi } from 'vitest'
import { fetchHistory, loadEvidence, parseEvidence, parseHistory, taskLayers, type Task } from './model'
const head = 'a'.repeat(40), run = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', now = '2026-01-01T00:00:00Z'
const first: Task = {id:'build:admin',kind:'build',workspace:'admin',status:'passed',durationMs:10,dependsOn:[]}
const second: Task = {id:'quality:admin',kind:'quality',workspace:'admin',status:'passed',durationMs:20,dependsOn:[first.id]}
function fixture(){
  return {schemaVersion:1,source:'local',headSha:head,runId:run,artifactDigest:'b'.repeat(64),actions:null,verification:{strategy:'full',status:'passed',startedAt:now,finishedAt:now,durationMs:30,plannedTasks:2,passedTasks:2,changedFileCount:1,affectedWorkspaces:['admin'],tasks:[first,second]},quality:[{app:'admin',runId:run,status:'passed',browser:'140.0.0.0',startedAt:now,finishedAt:now,sampleCount:1,measuredSamples:1,checks:[{id:'lcpMs',actual:20,limit:2500,unit:'ms',status:'passed'}],omittedCheckCount:0,metrics:{fcpMedianMs:20,lcpMedianMs:20,clsMedian:0,maxLongTaskMedianMs:0},a11yRules:[],warningCount:0}]}
}
async function responses(tamper=false, mismatch=false){
  const evidence=fixture(), raw=JSON.stringify(evidence)
  const bytes=new TextEncoder().encode(raw)
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
  const release={schemaVersion:1,source:'local',headSha:mismatch?'c'.repeat(40):head,runId:run,artifactDigest:evidence.artifactDigest,verification:{strategy:'full',plannedTasks:2,passedTasks:2},actions:null,apps:['engineering'],files:[{path:'engineering-evidence.json',size:bytes.byteLength,sha256:tamper?'0'.repeat(64):sha256}]}
  return vi.fn<typeof fetch>(async (url)=>new Response(String(url).endsWith('release.json')?JSON.stringify(release):raw))
}
describe('public engineering evidence',()=>{
  it('layers actual dependencies and rejects cycles/missing tasks',()=>{
    expect(taskLayers([second,first])).toEqual([[first],[second]])
    expect(()=>taskLayers([second])).toThrow()
    expect(()=>taskLayers([{...first,dependsOn:[second.id]},second])).toThrow()
  })
  it('rejects absent quality or incomplete verification',()=>{
    expect(()=>parseEvidence({...fixture(),quality:[]})).toThrow()
    const f=fixture();f.verification.passedTasks=1;expect(()=>parseEvidence(f)).toThrow()
  })
  it('verifies manifest hash and identity; rejects tampering',async()=>{
    const base=new URL('https://example.org/weavefe-studio/')
    expect((await loadEvidence(base,await responses())).evidence.runId).toBe(run)
    await expect(loadEvidence(base,await responses(true))).rejects.toThrow('摘要')
    await expect(loadEvidence(base,await responses(false,true))).rejects.toThrow('身份')
  })
  it('models real API shape without claiming deployment',()=>{
    const runs=parseHistory({workflow_runs:[{id:123,run_attempt:2,status:'completed',conclusion:'success',event:'push',head_branch:'main',head_sha:head,created_at:now}]},'owner/repo')
    expect(runs[0]).toMatchObject({id:'123',attempt:'2',url:'https://github.com/owner/repo/actions/runs/123',conclusion:'success'})
    expect(()=>parseHistory({workflow_runs:[{}]},'owner/repo')).toThrow()
  })
  it('does not substitute fabricated runs for network failure',async()=>{
    const request=vi.fn<typeof fetch>(async()=>new Response('',{status:403}))
    await expect(fetchHistory('owner/repo',request)).rejects.toThrow('403')
    expect(request).toHaveBeenCalledOnce()
    await expect(fetchHistory('invalid',request)).rejects.toThrow('身份')
  })
})
