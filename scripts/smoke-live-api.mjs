// 仅测试本机真实 API 模式；不写入、不调用 Agent 或模型。
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const require = createRequire(new URL('../apps/agent-console/package.json', import.meta.url))
const {chromium, expect} = require('@playwright/test')
const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5173/')
assert.equal(base.protocol, 'http:')
assert.equal(base.hostname, '127.0.0.1', '仅允许本机工作区')
let browser
try {
  browser = await chromium.launch({headless:true, executablePath: process.env.WEAVEFE_CHROMIUM_PATH || undefined})
  const page = await browser.newPage()
  const responses = []
  page.on('response', r => { if (new URL(r.url()).pathname === '/api/orders') responses.push(r.status()) })
  await page.goto(base.href)
  await expect(page.getByText('共 6 条订单 · 真实 API / PostgreSQL 示例数据')).toBeVisible()
  await page.locator('input').fill('ord-1002')
  await page.locator('select').selectOption('处理中')
  await expect(page.getByText('共 1 条订单 · 真实 API / PostgreSQL 示例数据')).toBeVisible()
  await expect(page.getByText('ORD-1002', {exact:true})).toBeVisible()
  await page.locator('input').fill('missing')
  await expect(page.getByText('没有匹配的订单')).toBeVisible()
  await page.getByRole('button', {name:'重置'}).click()
  await expect(page.getByText('共 6 条订单 · 真实 API / PostgreSQL 示例数据')).toBeVisible()
  assert(responses.length >= 4 && responses.every(status => status === 200))
  // 模拟 HTTP 故障只用于前端错误处理断言，已独立验证上面真实请求。
  await page.route('**/api/orders?*', route => route.fulfill({status:503, body:'服务不可用'}))
  await page.locator('input').fill('ORD-1001')
  await expect(page.getByRole('alert')).toContainText('503')
  await expect(page.getByText('本地模拟数据')).toHaveCount(0)
  await page.unroute('**/api/orders?*')
  await page.getByRole('button', {name:'重试'}).click()
  await expect(page.getByText('共 1 条订单 · 真实 API / PostgreSQL 示例数据')).toBeVisible()
  console.log(JSON.stringify({status:'passed', realResponses:responses.filter(s=>s===200).length, scenarios:['初始数据','联合筛选','空态','重置','HTTP故障不回退','重试']},null,2))
} finally {
  await browser?.close()
}
