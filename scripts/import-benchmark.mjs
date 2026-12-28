import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {importBenchmark,loadBenchmark,summarize} from './benchmark-evidence.mjs'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
try{
  const args=process.argv.slice(2),opts={},fields={'--source':'source','--id':'id','--model':'model','--mode':'mode','--a-query':'aQuery','--b-query':'bQuery'}
  if(args.length%2)throw Error('参数必须成对')
  for(let i=0;i<args.length;i+=2){const k=fields[args[i]];if(!k||Object.hasOwn(opts,k)||!args[i+1])throw Error('非法参数 '+args[i]);opts[k]=args[i+1]}
  if(!opts.source||!opts.id)throw Error('用法：node scripts/import-benchmark.mjs --source <实验目录> --id <批次ID> [--model <公开名称>] [--mode <公开模式>] [--a-query yes/no/unknown] [--b-query yes/no/unknown]')
  const batch=importBenchmark(opts.source,opts.id,opts)
  const existing=loadBenchmark(root)
  if(existing.batches.some(b=>b.id===batch.id||b.suiteSha256===batch.suiteSha256||b.runs.some(r=>batch.runs.some(x=>x.runSha256===r.runSha256))))throw Error('实验已归档，禁止重复或覆盖')
  const rel='evidence/benchmark/'+batch.id+'.json',dest=path.join(root,rel)
  fs.writeFileSync(dest,JSON.stringify(batch,null,2)+'\n',{flag:'wx'})
  const {eligiblePairs,plannedPairs}=summarize(batch)
  console.log(JSON.stringify({output:rel,eligiblePairs,plannedPairs,model:batch.model,mode:batch.mode,notice:'公开投影已生成；请审查 JSON 后自行提交。不包含原始日志或源码。'},null,2))
}catch(e){console.error('导入失败：'+e.message);process.exitCode=1}
