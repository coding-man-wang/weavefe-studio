# V0.8.1 · 远程交付接入说明

## 目标与边界

Studio 使用 WeaveFE V0.7 CLI，保留既有架构、组件、功能和浏览器质量门禁。GitHub Actions 提供真实 Runner；不另造 CI 平台。本次不发布 npm、不自动合并主分支、不自动启用 Pages、不修改分支保护。

## 已发现的远程故障

远程 V0.7.0 的 Actions run 51547658638 在 pnpm install --frozen-lockfile 失败：.weavefe-tooling 被 .gitignore 排除，CLI tarball 未进入 Git。同目录三个 SDK 包也不存在。把原始四个本地 tarball 提交到仓库，并校验锁文件 SHA-512；不重新打包、不修改锁文件、不关闭 frozen install。脚本 verify-tooling.mjs 在安装前检查。

## 执行链路

1. PR 检查检出 merge candidate（实际 HEAD），使用 PR base SHA 计算影响；main push、手动运行使用全量验证。
2. pnpm install --frozen-lockfile；CI Engine 计算计划并真实执行，失败或 incomplete 阻断。
3. 完整验证后重新执行 weavefe ci gate，核对 HEAD 与制品摘要。prepare-pages.mjs 只复制 apps/admin、apps/workbench 已验证制品，不重新构建，不发布 .vite/manifest.json、source map、日志、Trace 或 Agent 模拟后端。
4. 生成公开 release.json，包含真实 run ID、Git HEAD、制品摘要、Actions 运行链接及发布文件 SHA-256。静态应用使用相对 Vite base，以适配 /weavefe-studio/ 与子目录。页面不自行声明已部署。
5. smoke-pages.mjs 用 Chromium 在实际子路径加载两个应用，检查运行异常、前缀错误、网络错误及静态资源；证据随 Actions artifact 上传。
6. 默认验证，不发布。仅 main workflow_dispatch 勾选 publish_pages 且验证与 smoke 通过，才上传 Pages artifact。
7. 仅 deploy job 拥有 pages:write/id-token:write；不重新构建、不执行 PR 代码。发布后远程 HTTP 核查 release.json 的 SHA-256、Git HEAD、运行 ID及全部发布文件摘要。此检查失败时 deploy job 失败。

## 管理员一次性启用

- Studio Settings → Pages → Build and deployment → Source：GitHub Actions。
- 建议配置 main Ruleset / Branch protection，要求 PR 和 WeaveFE verification 状态检查。不会自动修改仓库权限。
- Actions → WeaveFE Studio CI → Run workflow → main → publish_pages 勾选后执行。先确认示例数据和公开发布范围。
- 访问 deployment 输出的真实 page_url；查看 verify/deploy job 和对应 artifact。
- 对照线上 release.json 里的 headSha、runId 和 artifactDigest。

## Windows 本地复验

    git add .gitignore .weavefe-tooling/ scripts/ apps/admin/vite.config.ts apps/workbench/vite.config.ts .github/workflows/ci.yml docs/ README.md
    git commit -m "feat(ci): 接入真实远程验证与 Pages 制品交付"
    node scripts/verify-tooling.mjs
    pnpm install --frozen-lockfile
    pnpm --dir apps/agent-console exec playwright install chromium
    pnpm exec weavefe ci run --full --json
    node scripts/prepare-pages.mjs --run-id <runId>
    node scripts/smoke-pages.mjs <runId>

已存在的 .weavefe/pages/<runId> 禁止覆盖；使用新 run，或备份后移走旧目录。

## 不应混淆的状态

- PR/Push 远程验证通过，不等于公开部署完成。
- Pages 制品已组装且 smoke 通过，不等于 Pages 服务上线。
- 线上版本摘要核验通过，才算真实部署验证完成。
- 本次只规划一个 Pages 实际环境。独立 Preview/Staging 环境与跨运行版本回滚尚未实现；不能把旧本地 promote/rollback 当成真实部署或回滚。需在至少两个实际部署版本后补齐基于保留制品的回滚机制。
- Agent 控制台保留真实浏览器测试，其模拟 API 只在本地开发/预览服务运行，不放进静态 Pages。

## Runner 兼容性

远程 PR 首次执行 run 51550567549 已通过工具包检查、冻结安装和计划生成，但 ubuntu-latest 使用 Ubuntu 26.04，锁定 Playwright 1.56.1 无法安装 Chromium。验证与部署 Runner 固定 ubuntu-24.04（该 Playwright 版本的 nativeDeps 与下载映射均包含 Ubuntu 24.04）。不升级或修改现有 lockfile，不跳过浏览器。
