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
  assert.equal(await page.locator('a[href="./agent/"]').count(),1)
  assert.equal(await page.locator('a[href="./cli/"]').count(),1)
  await page.getByRole('link',{name:'研发效能评测 →'}).click()
  await page.getByRole('heading',{name:'AI 研发效能评测',exact:true}).waitFor()
  const benchmarkResponse=await page.request.get(base+'benchmark-evidence.json')
  assert.equal(benchmarkResponse.status(),200)
  const benchmark=await benchmarkResponse.json()
  assert.equal(await page.locator('[data-batches]').textContent(),String(benchmark.batches.length))
  assert.equal(await page.locator('[data-case]').count(),benchmark.batches.reduce((n,b)=>n+b.caseIds.length*b.repeat,0))
  if(!benchmark.batches.length)await page.getByRole('heading',{name:'尚未归档真实实验记录'}).waitFor()
  else await page.locator('[data-case]').first().locator('summary').first().click()
  const benchmarkMobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true})
  await benchmarkMobile.goto(base+'benchmark/',{waitUntil:'load'})
  assert(await benchmarkMobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'评测页移动端横向溢出')
  await benchmarkMobile.close()
  await page.goto(base,{waitUntil:'load'})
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
  // CLI：发布阶段真实命令的公开投影，与 JSON 逐项相等。
  await page.goto(base,{waitUntil:'load'})
  await page.getByRole('link',{name:'CLI 实验室 →'}).click()
  await page.getByRole('heading',{name:'工程 CLI 实验室',exact:true}).waitFor()
  const cliResponse=await page.request.get(base+'cli-evidence.json')
  assert.equal(cliResponse.status(),200)
  const cli=await cliResponse.json()
  assert.equal(cli.headSha,release.headSha)
  assert.equal(cli.runId,release.runId)
  assert.equal(cli.source,release.source)
  assert.equal(cli.mode,'captured-readonly-cli')
  assert.equal(cli.entries.length,4)
  for(const [i,entry] of cli.entries.entries()){
    const details=page.locator('details').nth(i)
    if(!await details.evaluate(e=>e.open))await details.locator('summary').click()
    await details.locator('pre[data-output]').waitFor()
    assert.deepEqual(JSON.parse(await details.locator('pre[data-output]').textContent()),entry.result)
    assert.equal(entry.exitCode,0)
  }
  assert.equal(cli.entries[2].result.status,'preview')
  assert.equal(cli.entries[2].result.target,'apps/admin/src/features/customers')
  if(process.env.WEAVEFE_CLI_SCREENSHOT)await page.screenshot({path:process.env.WEAVEFE_CLI_SCREENSHOT,fullPage:true})
  // Agent：同一实际构建产物在静态子路径运行，禁止网络 API fallback。
  await page.goto(base,{waitUntil:'load'})
  const beforeAgent=requests.length
  await page.getByRole('link',{name:'Agent 控制台 →'}).click()
  await page.getByRole('heading',{name:'Agent 运行控制台',exact:true}).waitFor()
  assert.equal(await page.locator('.local-tag').textContent(),'浏览器模拟 · 无后端')
  const start=async scenario=>{
    await page.locator('#scenario').selectOption(scenario)
    await page.getByRole('button',{name:'启动运行'}).click()
    await page.getByText('等待人工审批',{exact:true}).waitFor({timeout:15000})
  }
  await start('normal')
  if(process.env.WEAVEFE_AGENT_SCREENSHOT)await page.screenshot({path:process.env.WEAVEFE_AGENT_SCREENSHOT,fullPage:true})
  await page.getByRole('button',{name:'批准此提案'}).click()
  await page.locator('.run-bar').getByText('已完成',{exact:true}).waitFor({timeout:15000})
  const runId=await page.locator('#run-id').inputValue()
  assert(runId.length>0)
  await page.getByRole('button',{name:'重放并连接'}).click()
  await page.locator('.run-bar').getByText('已完成',{exact:true}).waitFor({timeout:15000})
  assert.equal(await page.locator('#run-id').inputValue(),runId)
  await start('disconnect')
  await page.getByRole('button',{name:'拒绝',exact:true}).click()
  await page.locator('.run-bar').getByText('失败 / 阻塞',{exact:true}).waitFor({timeout:15000})
  await start('failure')
  await page.getByRole('button',{name:'批准此提案'}).click()
  await page.locator('.run-bar').getByText('失败 / 阻塞',{exact:true}).waitFor({timeout:15000})
  assert.equal(await page.evaluate(()=>localStorage.getItem('weavefe-agent-run-id')),null)
  await page.goto(base+'agent/?transport=http',{waitUntil:'load'})
  await page.getByRole('heading',{name:'Agent 运行控制台',exact:true}).waitFor()
  assert.equal(await page.locator('.local-tag').textContent(),'浏览器模拟 · 无后端')
  assert.equal(await page.locator('#run-id').inputValue(),'')
  assert(requests.slice(beforeAgent).some(url=>url.includes('/agent/assets/')&&url.endsWith('.js')))
  assert(!requests.slice(beforeAgent).some(url=>url.includes('/api/agent/')),'静态演示不应发送 API 请求')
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
  console.log(JSON.stringify({status:'passed',prefix,headSha:release.headSha,runId:id,verifiedFiles:release.files.length,requests:requests.length,apps:['admin','workbench','engineering','agent'],evidenceTamperRejected:true,portfolio:{cards:6,mobileOverflow:false,cliReplayCommands:4,agentBrowserScenarios:3,agentReplay:true,agentNoNetworkApi:true,benchmarkEvidence:true,benchmarkBatches:benchmark.batches.length},browser:browser.version(),errors},null,2))
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
