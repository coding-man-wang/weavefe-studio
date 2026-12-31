# V0.10.1 · 真实业务 API
默认 `pnpm dev`、`pnpm verify`、Pages 构建继续使用原有六条订单模拟数据。未改动 WeaveFE CLI / SDK 安装包、组件库契约、CI 规则及现有 Benchmark 数据。

## 双模式

1. 先按 FE-Agent `apps/agent_api/README.md` 启动 PostgreSQL + FastAPI。
2. 在 Studio 根目录安装锁定依赖：`pnpm install --frozen-lockfile`。
3. 显式启动实时模式：

```powershell
pnpm --filter @weavefe-studio/admin dev --mode live
```

Vite 的 /api 代理指向本机 127.0.0.1:8000。打开终端给出的地址。真实模式使用服务器筛选、分页、响应契约校验、取消过期请求及超时；指标为当前页统计，总数为服务端筛选总数。错误显示并可重试，绝不自动切回本地数据。重新使用 `pnpm dev` 则回到静态模式。

前端读取接口不传管理员 token，写入接口目前通过 API 或 Swagger 验证。客户查询 API 已实现，不额外引入客户页面。后端订单/客户表使用原有六条虚构种子记录。

## 构建及验证

```powershell
pnpm verify
pnpm test:publication
pnpm --filter @weavefe-studio/admin exec vite build --mode live
```

最后一条生成实时制品，需与真实后端同源代理部署；不要用它替换现有 Pages 的静态门禁制品。日常制品仍由正常 `pnpm build` 生成。

本阶段不接通真实 Agent、SSE 或自动测评。下一阶段才实现运行协议、持久队列、Worker 与审批。历史静态评测报告不受影响。

## 真实浏览器验收

使用**全新六条种子数据**的本地数据库，先运行真实 API 和 live 模式开发服务，然后在 Studio 根目录执行：

```powershell
pnpm --dir apps/agent-console exec playwright install chromium
node scripts/smoke-live-api.mjs http://127.0.0.1:5173/
```

若 Vite 选择了其他端口，请替换 URL。脚本只读，验证真实 HTTP 查询、筛选、空态、重置、故障不回退以及重试。其中 HTTP 503 由 Playwright 显式故障注入，不代表后端真的发生了该故障。
