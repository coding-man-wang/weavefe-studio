<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { StatusBadge } from '@weavefe-studio/ui'
import { fetchHistory, loadEvidence, taskLayers, type Evidence, type Release, type HistoryRun, type Task } from './model'

const tabs = ['交付概览', 'CI 任务', '质量报告', '远程运行'] as const
const active = ref<typeof tabs[number]>('交付概览')
const evidence = ref<Evidence | null>(null)
const release = ref<Release | null>(null)
const error = ref('')
const loading = ref(true)
const history = ref<HistoryRun[]>([])
const historyLoading = ref(false)
const historyError = ref('')
const fetchedAt = ref('')
const query = ref('')
const kind = ref('')
const selected = ref('')
const names: Record<string,string> = {lint:'代码规范',architecture:'依赖边界',components:'组件契约',typecheck:'类型检查',test:'单元测试',build:'生产构建',quality:'质量门禁',browser:'浏览器测试'}
const metricNames: Record<string,string> = {initialJsGzipKb:'首屏 JS (gzip)',totalJsGzipKb:'总 JS (gzip)',maxRuntimeErrors:'运行时错误',maxNetworkErrors:'网络错误',maxA11yViolations:'无障碍规则违规',lcpMs:'LCP',cls:'CLS',maxLongTaskMs:'最长任务',bundleGrowthPercent:'体积增长',lcpGrowthPercent:'LCP 增长'}
const verification = computed(() => evidence.value?.verification)
const tasks = computed(() => verification.value?.tasks ?? [])
const layers = computed(() => taskLayers(tasks.value))
const shown = computed(() => tasks.value.filter(t => (!kind.value || t.kind === kind.value) && (t.id + ' ' + names[t.kind]).toLowerCase().includes(query.value.toLowerCase())))
const selection = computed(() => tasks.value.find(t => t.id === selected.value))
const firstQuality = computed(() => evidence.value?.quality[0])
const initialJs = computed(() => firstQuality.value?.checks.find(c => c.id === 'initialJsGzipKb')?.actual ?? null)
const workspace = (s: string | null) => s?.replace('@weavefe-studio/','') ?? '全局'
const short = (s: string) => s.slice(0, 8)
const fmt = (n: number | null | undefined, digits = 1) => n == null ? '—' : Number(n.toFixed(digits)).toLocaleString('zh-CN', {maximumFractionDigits:digits})
const duration = (n: number) => fmt(n / 1000) + ' s'
const timestamp = (s: string) => new Date(s).toLocaleString('zh-CN', {hour12:false})
const taskName = (t: Task) => names[t.kind] ?? t.kind
const conclusion = (r: HistoryRun) => ({success:'成功',failure:'失败',cancelled:'已取消',skipped:'跳过',timed_out:'超时',queued:'排队中',in_progress:'进行中',completed:'已完成'}[r.conclusion ?? r.status] ?? (r.conclusion ?? r.status))
const isRelease = (r: HistoryRun) => evidence.value?.actions?.runId === r.id && evidence.value?.actions?.runAttempt === r.attempt && evidence.value?.headSha === r.sha
async function load() {
  loading.value = true; error.value = ''; evidence.value = null; release.value = null
  try { const result = await loadEvidence(new URL('../', window.location.href)); evidence.value = result.evidence; release.value = result.release; selected.value = result.evidence.verification.tasks[0]?.id ?? '' }
  catch (e) { error.value = e instanceof Error ? e.message : '读取证据失败' }
  finally { loading.value = false }
}
async function refreshHistory() {
  const repository = evidence.value?.actions?.repository
  if (!repository || historyLoading.value) return
  historyLoading.value = true; historyError.value = ''
  try { history.value = await fetchHistory(repository); fetchedAt.value = new Date().toISOString() }
  catch (e) { historyError.value = e instanceof Error ? e.message : '远程请求失败' }
  finally { historyLoading.value = false }
}
function showTask(t: Task) { selected.value = t.id; active.value = 'CI 任务'; query.value = ''; kind.value = '' }
onMounted(load)
</script>

<template>
  <header class="topbar">
    <a class="brand" href="../"><span class="brandmark">W</span><span>WeaveFE <b>Studio</b></span></a>
    <nav aria-label="应用导航"><a href="../admin/">业务示例</a><a href="../workbench/">组件工作台</a><a href="./" aria-current="page">工程工作台</a></nav>
    <span class="version">V0.8.2</span>
  </header>
  <main class="shell">
    <div class="intro"><div><div class="eyebrow">ENGINEERING CONSOLE</div><h1>工程工作台</h1><p>研发验证、质量门禁与交付制品的可追溯证据。</p></div><a class="source-link" href="../">返回 Studio 首页 ↗</a></div>
    <section v-if="loading" class="empty" role="status">正在读取并校验工程证据…</section>
    <section v-else-if="error" class="empty error" role="alert">
      <h2>暂无法验证工程证据</h2><p>{{ error }}</p><p>请先完成全量 CI 并生成 Pages 制品，通过根目录 HTTP 服务访问；开发服务器不会生成虚构数据。</p><button @click="load">重新读取</button>
    </section>
    <template v-else-if="evidence && release && verification">
      <section class="release-strip">
        <div><StatusBadge label="全量门禁通过" tone="success" /><span class="origin">{{ evidence.source === 'local' ? '本地验证制品' : 'GitHub Actions 制品' }}</span></div>
        <div class="release-id"><span>Commit <code>{{ short(evidence.headSha) }}</code></span><span>验证完成 {{ timestamp(verification.finishedAt) }}</span><a v-if="evidence.actions" :href="evidence.actions.url" target="_blank" rel="noopener noreferrer">原始 Actions ↗</a></div>
      </section>
      <div class="tabs" role="group" aria-label="工程工作台视图">
        <button v-for="tab in tabs" :key="tab" :class="{current:active===tab}" :aria-pressed="active===tab" @click="active=tab">{{ tab }}</button>
      </div>
      <template v-if="active === '交付概览'">
        <div class="metrics">
          <article class="tile"><span>完整验证任务</span><strong>{{ verification.passedTasks }}<small> / {{ verification.plannedTasks }}</small></strong><div class="bar"><i style="width:100%"></i></div><p>全量计划任务全部通过</p></article>
          <article class="tile"><span>CI 执行耗时</span><strong>{{ fmt(verification.durationMs/1000) }} <small>s</small></strong><p>WeaveFE 执行记录墙钟时间</p></article>
          <article class="tile"><span>首屏 JS · gzip</span><strong>{{ fmt(initialJs) }} <small>KiB</small></strong><p>{{ firstQuality ? workspace(firstQuality.app) : '暂无质量报告' }} · 静态 import 闭包</p></article>
          <article class="tile"><span>LCP 中位数</span><strong>{{ fmt(firstQuality?.metrics.lcpMedianMs,0) }} <small>ms</small></strong><p>{{ firstQuality?.measuredSamples ?? 0 }} 个实验室有效样本</p></article>
        </div>
        <div class="overview-grid">
          <section class="panel"><div class="section-head"><div><h2>工程验证链路</h2><p>按任务类型汇总真实执行结果</p></div><button class="ghost" @click="active='CI 任务'">查看依赖 →</button></div>
            <div v-for="(label,key) in names" :key="key" class="task-group">
              <template v-if="tasks.some(t=>t.kind===key)"><span>{{ label }}</span><div class="group-bar"><i :style="{width:(tasks.filter(t=>t.kind===key).length/tasks.length*100)+'%'}"></i></div><b>{{ tasks.filter(t=>t.kind===key).length }} 项</b><StatusBadge label="通过" tone="success" /></template>
            </div>
          </section>
          <section class="panel"><div class="section-head"><div><h2>影响范围</h2><p>基于 CI 计划的全量验证范围</p></div></div>
            <div class="scope-stats"><div><strong>{{ verification.changedFileCount }}</strong><span>变更记录</span></div><div><strong>{{ verification.affectedWorkspaces.length }}</strong><span>工作区</span></div></div>
            <ul class="workspace-list"><li v-for="w in verification.affectedWorkspaces" :key="w"><span class="workspace-icon">□</span>{{ workspace(w) }}<span class="muted">已纳入</span></li></ul>
          </section>
        </div>
        <section class="panel delivery"><div class="section-head"><div><h2>交付身份</h2><p>公开证据与发布清单已在浏览器中完成 SHA-256 和身份一致性校验。</p></div><StatusBadge label="摘要一致" tone="success" /></div>
          <dl><dt>Git Commit</dt><dd><code>{{ evidence.headSha }}</code></dd><dt>WeaveFE Run ID</dt><dd><code>{{ evidence.runId }}</code></dd><dt>Artifact Digest</dt><dd><code>{{ evidence.artifactDigest }}</code></dd><dt>公开制品</dt><dd>{{ release.files.length }} 个清单文件 · {{ release.apps.join(' / ') }}</dd></dl>
          <div class="links"><a href="../release.json" target="_blank">发布清单 JSON ↗</a><a href="../engineering-evidence.json" target="_blank">工程证据 JSON ↗</a></div>
          <p class="note">摘要一致不等于数字签名或部署成功证明。远程发布是否成功，应以对应 Actions 部署和制品校验为准。</p>
        </section>
      </template>
      <template v-else-if="active === 'CI 任务'">
        <section class="panel"><div class="section-head"><div><h2>任务依赖分层</h2><p>按真实前置任务拓扑分层；点击任务查看直接依赖。非执行时间线。</p></div><StatusBadge :label="tasks.length+' 项'" tone="info" /></div>
          <div class="layers"><div v-for="(layer,i) in layers" :key="i" class="layer"><span class="layer-title">第 {{ i+1 }} 层</span><button v-for="t in layer" :key="t.id" :class="{chosen:selected===t.id}" @click="showTask(t)"><span class="task-dot"></span><span><b>{{ taskName(t) }}</b><small>{{ workspace(t.workspace) }}</small></span><small>{{ duration(t.durationMs) }}</small></button></div></div>
          <div v-if="selection" class="selected"><h3>{{ taskName(selection) }} · {{ workspace(selection.workspace) }}</h3><p><code>{{ selection.id }}</code> · {{ duration(selection.durationMs) }}</p><span>直接前置任务：</span><span v-if="!selection.dependsOn.length">无</span><button v-for="id in selection.dependsOn" :key="id" class="chip" @click="selected=id">{{ id }}</button></div>
        </section>
        <section class="panel"><div class="section-head"><h2>执行记录</h2><span class="muted">{{ shown.length }} / {{ tasks.length }} 项</span></div><div class="filters"><input v-model="query" aria-label="搜索任务" placeholder="搜索任务或工作区" /><select v-model="kind" aria-label="按任务类型筛选"><option value="">全部类型</option><option v-for="(label,key) in names" :key="key" :value="key">{{ label }}</option></select></div><div class="table-wrap"><table><thead><tr><th>任务</th><th>工作区</th><th>前置任务</th><th>耗时</th><th>状态</th></tr></thead><tbody><tr v-for="t in shown" :key="t.id"><td><button class="text-button" @click="showTask(t)">{{ taskName(t) }}</button></td><td>{{ workspace(t.workspace) }}</td><td>{{ t.dependsOn.length }}</td><td>{{ duration(t.durationMs) }}</td><td><StatusBadge label="通过" tone="success" /></td></tr></tbody></table><p v-if="!shown.length" class="note">没有符合条件的任务。</p></div><p class="note">任务可能并发执行，单项耗时不可相加推导完整 CI 耗时。</p></section>
      </template>
      <template v-else-if="active === '质量报告'">
        <div v-if="!evidence.quality.length" class="empty">此制品无对应质量任务。</div>
        <section v-for="q in evidence.quality" :key="q.runId" class="panel">
          <div class="section-head"><div><h2>{{ workspace(q.app) }} · 质量门禁</h2><p>Chromium {{ q.browser ?? '版本未记录' }} · {{ q.measuredSamples }}/{{ q.sampleCount }} 个样本 · {{ timestamp(q.finishedAt) }}</p></div><StatusBadge label="通过" tone="success" /></div>
          <div class="quality-metrics"><div><span>FCP 中位数</span><strong>{{ fmt(q.metrics.fcpMedianMs,0) }} ms</strong></div><div><span>LCP 中位数</span><strong>{{ fmt(q.metrics.lcpMedianMs,0) }} ms</strong></div><div><span>CLS 中位数</span><strong>{{ fmt(q.metrics.clsMedian,3) }}</strong></div><div><span>样本最长任务中位数</span><strong>{{ fmt(q.metrics.maxLongTaskMedianMs,0) }} ms</strong></div></div>
          <h3>预算与实测</h3>
          <div class="table-wrap"><table><thead><tr><th>指标</th><th>实测值</th><th>预算上限</th><th>预算占用</th><th>门禁</th></tr></thead><tbody><tr v-for="c in q.checks" :key="c.id"><td>{{ metricNames[c.id] ?? c.id }}</td><td><b>{{ fmt(c.actual,3) }} {{ c.unit }}</b></td><td>{{ fmt(c.limit,3) }} {{ c.unit }}</td><td><div v-if="c.limit>0 && c.actual!==null" class="budget"><div class="bar"><i :style="{width:Math.max(0,Math.min(100,c.actual/c.limit*100))+'%'}"></i></div><small>{{ fmt(c.actual/c.limit*100) }}%</small></div><span v-else>—</span></td><td><StatusBadge label="通过" tone="success" /></td></tr></tbody></table></div>
          <p v-if="q.omittedCheckCount" class="note">有 {{ q.omittedCheckCount }} 项门禁未纳入当前公开字段契约。</p>
          <div class="observation"><div class="section-head"><h3>诊断观察</h3><StatusBadge :tone="q.warningCount?'warning':'info'" :label="q.warningCount+' 条告警'" /></div><p>实测无障碍规则：{{ q.a11yRules.length ? q.a11yRules.join('、') : '未记录违规规则' }}。</p><p class="note">诊断观察不等同于门禁失败；该报告是当前提交的实验室测量，不代表生产真实用户体验或无障碍认证。</p></div>
        </section>
      </template>
      <template v-else>
        <section class="panel"><div class="section-head"><div><h2>最近 GitHub Actions 运行</h2><p>主动查询公开 API，最多返回 20 条；不把最新成功运行认作当前发布。</p></div><button :disabled="!evidence.actions || historyLoading" @click="refreshHistory">{{ historyLoading?'查询中…':'查询 / 刷新' }}</button></div>
          <p v-if="!evidence.actions" class="note">当前是本地制品，没有可验证的远程 Actions 身份，无法查询关联仓库。</p>
          <template v-else><p class="note">来源：{{ evidence.actions.repository }} / ci.yml · <a :href="evidence.actions.url" target="_blank" rel="noopener noreferrer">当前制品运行记录 ↗</a></p><p v-if="fetchedAt" class="note">最近成功查询：{{ timestamp(fetchedAt) }}</p><p v-if="historyError" class="error note" role="alert">{{ historyError }}{{ fetchedAt?'；下方为上次查询结果，可能已过时。':'' }}</p>
          <p v-if="!fetchedAt&&!historyError&&!historyLoading" class="note">尚未查询远程运行，请点击刷新。</p><p v-if="fetchedAt && !history.length" class="note">API 未返回运行记录。</p>
          <div v-if="history.length" class="table-wrap"><table><thead><tr><th>运行 / 尝试</th><th>Commit / 分支</th><th>事件</th><th>运行状态</th><th>创建时间</th></tr></thead><tbody><tr v-for="r in history" :key="r.id"><td><a :href="r.url" target="_blank" rel="noopener noreferrer">#{{ r.id }} / {{ r.attempt }} ↗</a><div v-if="isRelease(r)" class="current-run">当前制品</div></td><td><code>{{ short(r.sha) }}</code><div class="muted">{{ r.branch ?? '—' }}</div></td><td>{{ r.event }}</td><td><StatusBadge :label="conclusion(r)" :tone="r.conclusion==='success'?'success':r.conclusion==='failure'?'danger':'info'" /></td><td>{{ timestamp(r.createdAt) }}</td></tr></tbody></table></div></template>
        </section>
      </template>
      <footer>WeaveFE Studio · 工程证据工作台 <span>数据绑定当前制品；不展示未测量的历史质量趋势。</span></footer>
    </template>
  </main>
</template>
