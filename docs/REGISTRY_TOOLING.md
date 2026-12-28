# V0.8.4：Studio 真实 npm 依赖迁移

## 当前边界

本次增量只交付迁移工具与双模式制品检查。代码提交后，默认仍使用原有四个 V0.7.0 tarball；不修改原 CI 工作流、质量预算、部署权限或已发布网站。V0.8.3 五个 npm 包实际发布后，Studio 切换到四个精确的 0.8.3 Registry 依赖。Studio 自身的 version 字段不是 npm 公共包版本，本阶段不改它。

迁移前必须从 weavefe 仓库成功 Actions 下载同一份候选制品（不重新打包）并完成维护者手动发布。不要以本地测试 Registry 验证代替公开发布。

## 1. 先应用准备增量并提交

```powershell
node scripts/verify-tooling.mjs
pnpm test:publication
```

准备代码必须提交后再迁移，避免覆盖未提交改动。原有版本的 bundled verifier 继续工作；未来的 Registry 模式校验精确 specifier、锁文件 importer、四个唯一 package resolution、SHA-512 摘要、可选 tarball URL 及被 Git 跟踪的发布回执。混用模式、缺少回执、其他版本、摘要冲突都阻断。公共回执不是签名，仍需核对来源和正常 PR 评审。

## 2. 公开包已全部发布后执行

在 weavefe-studio 根目录（PowerShell）：

```powershell
$Candidate = "D:/project/weavefe-release/0.8.3"
node scripts/use-registry-tooling.mjs --candidate "$Candidate"
node scripts/use-registry-tooling.mjs --candidate "$Candidate" --apply
```

默认预览，执行 --apply 才修改本地。两条命令都会重新验证实际公共 npm 的五包字节，不能靠伪造回执或仅存在同名包通过。不支持其他 scope/版本自动迁移。

迁移要求干净 Git HEAD；在临时目录复制 Git 跟踪文件，生成新的 lockfile，验证四个依赖都与公网候选相符，然后才应用以下四个文件：

- package.json：@weavefe/cli 精确 0.8.3
- apps/agent-console/package.json：三个 SDK 精确 0.8.3
- pnpm-lock.yaml：真实 pnpm 解析结果
- tooling-release.json：公共 Registry 下载核验回执

不删除原 .weavefe-tooling 归档（保留回滚证据）；不覆盖工程规范、源代码或全局 npm 配置。现有跟踪 .npmrc 或 pnpm 自动改写 workspace 安全策略时拒绝应用，请人工审查。新包若触发 pnpm 发布年龄限制，请等待策略窗口；不全局降低 minimumReleaseAge。依赖解析失败时原工作区不变。

## 3. 安装及验证

```powershell
git diff --stat
git diff -- package.json apps/agent-console/package.json pnpm-lock.yaml
pnpm install --frozen-lockfile
pnpm test:publication
pnpm verify
git add package.json apps/agent-console/package.json pnpm-lock.yaml tooling-release.json
node scripts/verify-tooling.mjs
git commit -m "feat(studio): 使用已核验的 WeaveFE 0.8.3 npm 依赖"
```

回执须 Git 跟踪，所以在 git add 之后运行完整 pre-install verifier。推送由维护者自行完成，然后在 GitHub Actions 检查全量 gate、Pages 制品构建及 Browser Smoke。新版 Pages 部署仍使用原 workflow_dispatch 的 publish_pages 明确开关；不自动部署。

如本地迁移后安装或验证不通过，保留错误日志、不要推送。检查后可通过 git restore package.json apps/agent-console/package.json pnpm-lock.yaml 及手动删除本次新建的未提交 tooling-release.json 回到迁移前状态（若已暂存需先取消暂存，若已提交请用正常 revert），重新冻结安装；不要回滚用户其他文件。

## 4. 本地测试

```powershell
pnpm test:publication
node scripts/test-registry-migration.mjs --candidate "$Candidate"
```

第二个命令只在临时 Git 副本启动 loopback 只读 Registry，真实 pnpm 解析并下载 4 包，通过 freeze 安装与 verify；可另外加 --browser 运行浏览器测试与完整 CI。临时 Registry 的 fixture 回执生产 verifier 明确拒绝；不生成公网回执、不修改实际仓库。测试目录失败时暂时保留诊断文件。浏览器测试需要 Playwright Chromium 已安装。

## 5. 作品集展示边界

只有公开 npm 安装实际通过、Studio 新提交的 CI 门禁通过及新版 Pages 发布验证完成后，才能展示“公共 npm → Studio → Actions → Pages”真实闭环。当前的本地 Registry 迁移测试不能当作公开 npm 发布。
