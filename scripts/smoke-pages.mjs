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
  await page.getByRole('heading',{level:1}).getByText('可验证的工程体系').waitFor()
  assert.equal(await page.locator('#workspaces article').count(),6)
  assert.equal(await page.locator('.stat strong').first().textContent(),release.verification.passedTasks+'/'+release.verification.plannedTasks)
  assert.equal(await page.locator('a[href="./agent-console/"]').count(),0)
  await page.getByRole('link',{name:'本地演示指南 →'}).click()
  assert.equal(new URL(page.url()).hash,'#agent')
  await page.getByRole('heading',{name:'Agent SDK · 本地演示',exact:true}).waitFor()
  assert.equal(await page.locator('#agent pre').textContent(),'pnpm dev:agent')
  await page.getByRole('link',{name:'评测设计与边界 →'}).click()
  assert.equal(new URL(page.url()).hash,'#benchmark')
  if(process.env.WEAVEFE_PORTAL_SCREENSHOT){
    await page.goto(base,{waitUntil:'load'})
    await page.setViewportSize({width:1440,height:1000})
    await page.screenshot({path:process.env.WEAVEFE_PORTAL_SCREENSHOT,fullPage:true})
  }
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true})
  await mobile.goto(base,{waitUntil:'load'})
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'门户移动端横向溢出')
  if(process.env.WEAVEFE_PORTAL_MOBILE_SCREENSHOT)await mobile.screenshot({path:process.env.WEAVEFE_PORTAL_MOBILE_SCREENSHOT,fullPage:true})
  await mobile.close()
  await page.getByRole('link',{name:'订单管理 →'}).click()
  await page.getByRole('heading',{name:'订单管理',exact:true}).waitFor()
  await page.goto(base,{waitUntil:'load'})
  await page.getByRole('link',{name:'组件工作台 →'}).click()
  await page.getByRole('button',{name:/组件库/}).waitFor()
  await page.goto(base,{waitUntil:'load'})
  await page.getByRole('link',{name:'工程工作台 →'}).click()
  await page.getByRole('heading',{name:'工程工作台',exact:true}).waitFor()
  await page.getByText('全量门禁通过',{exact:true}).waitFor()
  await page.getByText('摘要一致',{exact:true}).waitFor()
  if(process.env.WEAVEFE_SMOKE_SCREENSHOT)await page.screenshot({path:process.env.WEAVEFE_SMOKE_SCREENSHOT,fullPage:true})
  await page.getByRole('button',{name:'CI 任务',exact:true}).click()
  await page.getByRole('heading',{name:'任务依赖分层'}).waitFor()
  assert.equal(await page.locator('.layer button').count(),release.verification.plannedTasks)
  await page.getByRole('textbox',{name:'搜索任务'}).fill('missing-task-for-smoke')
  await page.getByText('没有符合条件的任务。').waitFor()
  await page.getByRole('button',{name:'质量报告',exact:true}).click()
  await page.getByRole('heading',{name:'admin · 质量门禁'}).waitFor()
  await page.getByRole('heading',{name:'预算与实测'}).waitFor()
  await page.getByRole('button',{name:'远程运行',exact:true}).click()
  await page.getByRole('heading',{name:'最近 GitHub Actions 运行'}).waitFor()
  assert.equal(await page.getByRole('button',{name:'查询 / 刷新'}).isDisabled(),release.source==='local')
  assert(errors.length===0,errors.join('\n'))
  // 只在隔离的浏览器测试中模拟证据篡改，生产站点不含测试数据。
  const tamper=await browser.newPage()
  await tamper.route('**/engineering-evidence.json',async route=>{
    const original=await route.fetch()
    await route.fulfill({response:original,body:(await original.text())+' '})
  })
  await tamper.goto(base+'engineering/')
  await tamper.getByRole('heading',{name:'暂无法验证工程证据'}).waitFor()
  await tamper.close()
  assert(requests.some(url=>url.includes('/admin/assets/')&&url.endsWith('.js')))
  assert(requests.some(url=>url.includes('/workbench/assets/')&&url.endsWith('.js')))
  assert(requests.some(url=>url.includes('/engineering/assets/')&&url.endsWith('.js')))
  assert(requests.some(url=>url.endsWith('/engineering-evidence.json')))
  assert.equal((await page.request.get(base+'release.json')).status(),200)
  console.log(JSON.stringify({status:'passed',prefix,headSha:release.headSha,runId:id,verifiedFiles:release.files.length,requests:requests.length,apps:['admin','workbench','engineering'],evidenceTamperRejected:true,portfolio:{cards:6,mobileOverflow:false,localAgentGuide:true,benchmarkGuide:true},browser:browser.version(),errors},null,2))
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
