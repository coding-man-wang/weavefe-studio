import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const id=process.argv[2]
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id??'')||process.argv.length!==3)throw Error('用法：node scripts/smoke-pages.mjs <runId>')
const dir=path.join(root,'.weavefe/pages',id)
const release=JSON.parse(fs.readFileSync(path.join(dir,'release.json'),'utf8'))
assert.equal(release.runId,id)
const prefix='/weavefe-studio/'
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'}
for(const file of release.files){
  const absolute=path.resolve(dir,file.path)
  assert(absolute.startsWith(dir+path.sep))
  const data=fs.readFileSync(absolute)
  assert.equal(data.length,file.size)
  assert.equal(createHash('sha256').update(data).digest('hex'),file.sha256)
}
const server=http.createServer((req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'), pathname=decodeURIComponent(url.pathname)
    if(!pathname.startsWith(prefix)){res.writeHead(404).end();return}
    const name=pathname.slice(prefix.length)+(pathname.endsWith('/')?'index.html':'')
    const absolute=path.resolve(dir,name)
    if(!absolute.startsWith(dir+path.sep)||!fs.existsSync(absolute)||!fs.statSync(absolute).isFile()){res.writeHead(404).end();return}
    res.writeHead(200,{'content-type':types[path.extname(absolute)]??'application/octet-stream','cache-control':'no-store'})
    res.end(fs.readFileSync(absolute))
  }catch{res.writeHead(400).end()}
})
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
const base='http://127.0.0.1:'+server.address().port+prefix
const require=createRequire(path.join(root,'apps/agent-console/package.json'))
const {chromium}=require('@playwright/test')
let browser
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.WEAVEFE_CHROMIUM_PATH||undefined})
  const page=await browser.newPage()
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('requestfailed',r=>errors.push(r.url()+': '+r.failure()?.errorText))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+': '+r.status())})
  page.on('request',r=>{if(/^https?:/.test(r.url())){requests.push(r.url());if(!r.url().startsWith(base))errors.push('前缀外请求：'+r.url())}})
  await page.goto(base,{waitUntil:'load'})
  await page.getByRole('link',{name:'订单管理 →'}).click()
  await page.getByRole('heading',{name:'订单管理',exact:true}).waitFor()
  await page.goto(base+'workbench/',{waitUntil:'load'})
  await page.getByRole('button',{name:/组件库/}).waitFor()
  assert(errors.length===0,errors.join('\n'))
  assert(requests.some(url=>url.includes('/admin/assets/')&&url.endsWith('.js')))
  assert(requests.some(url=>url.includes('/workbench/assets/')&&url.endsWith('.js')))
  assert.equal((await page.request.get(base+'release.json')).status(),200)
  console.log(JSON.stringify({status:'passed',prefix,headSha:release.headSha,runId:id,verifiedFiles:release.files.length,requests:requests.length,apps:['admin','workbench'],browser:browser.version(),errors},null,2))
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
