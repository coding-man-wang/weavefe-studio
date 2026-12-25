// 公共证据契约。与 Node 端公开字段投影对应，不读取内部日志或 Trace。
export interface ActionsIdentity { repository: string; runId: string; runAttempt: string; url: string }
export interface Task { id: string; kind: string; workspace: string | null; dependsOn: string[]; status: 'passed'; durationMs: number }
export interface Budget { id: string; actual: number | null; limit: number; unit: string; status: 'passed' | 'failed' | 'incomplete' }
export interface Quality {
  app: string; runId: string; status: 'passed'; browser: string | null; startedAt: string; finishedAt: string
  sampleCount: number; measuredSamples: number; checks: Budget[]; omittedCheckCount: number
  metrics: { fcpMedianMs: number | null; lcpMedianMs: number | null; clsMedian: number | null; maxLongTaskMedianMs: number | null }
  a11yRules: string[]; warningCount: number
}
export interface Evidence {
  schemaVersion: 1; source: 'local' | 'github-actions'; headSha: string; runId: string; artifactDigest: string
  actions: ActionsIdentity | null
  verification: { strategy: 'full'; status: 'passed'; startedAt: string; finishedAt: string; durationMs: number; plannedTasks: number; passedTasks: number; changedFileCount: number; affectedWorkspaces: string[]; tasks: Task[] }
  quality: Quality[]
}
export interface Release {
  schemaVersion: 1; source: Evidence['source']; headSha: string; runId: string; artifactDigest: string; actions: ActionsIdentity | null
  verification: { strategy: 'full'; plannedTasks: number; passedTasks: number }
  apps: string[]; files: { path: string; size: number; sha256: string }[]
}
export interface HistoryRun {
  id: string; attempt: string; status: string; conclusion: string | null; event: string; branch: string | null; sha: string; createdAt: string; url: string
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const string = (v: unknown): v is string => typeof v === 'string'
const nonnegative = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const numeric = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v))
const count = (v: unknown): v is number => nonnegative(v) && Number.isSafeInteger(v)
const date = (v: unknown) => string(v) && Number.isFinite(Date.parse(v))
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(string)
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const sha = /^[0-9a-f]{40}$/
const hash = /^[0-9a-f]{64}$/
const match = (v: unknown, re: RegExp) => string(v) && re.test(v)
const kinds = new Set(['lint','architecture','components','typecheck','test','build','quality','browser'])
function validIdentity(v: Record<string, unknown>) {
  return v.schemaVersion === 1 && match(v.headSha, sha) && match(v.runId, uuid) && match(v.artifactDigest, hash) &&
    ((v.source === 'local' && v.actions === null) || (v.source === 'github-actions' && object(v.actions) &&
      match(v.actions.repository, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/) && match(v.actions.runId, /^\d+$/) && match(v.actions.runAttempt, /^\d+$/) &&
      v.actions.url === 'https://github.com/' + v.actions.repository + '/actions/runs/' + v.actions.runId))
}
function validTask(t: unknown): t is Task {
  return object(t) && string(t.id) && string(t.kind) && kinds.has(t.kind) && (string(t.workspace) || t.workspace === null) &&
    ids(t.dependsOn) && t.status === 'passed' && nonnegative(t.durationMs)
}
function validQuality(q: unknown): q is Quality {
  return object(q) && string(q.app) && match(q.runId, uuid) && q.status === 'passed' &&
    (q.browser === null || string(q.browser)) && date(q.startedAt) && date(q.finishedAt) &&
    count(q.sampleCount) && q.sampleCount > 0 && count(q.measuredSamples) && q.measuredSamples === q.sampleCount &&
    Array.isArray(q.checks) && q.checks.every((c: unknown) => object(c) && string(c.id) && numeric(c.actual) && nonnegative(c.limit) && string(c.unit) && c.status === 'passed') &&
    count(q.omittedCheckCount) && object(q.metrics) && ['fcpMedianMs','lcpMedianMs','clsMedian','maxLongTaskMedianMs'].every(k => numeric((q.metrics as Record<string, unknown>)[k])) &&
    ids(q.a11yRules) && count(q.warningCount)
}
// 按前置依赖分层，不把持续时间误认为任务开始时刻。
export function taskLayers(tasks: Task[]): Task[][] {
  const layers: Task[][] = [], done = new Set<string>()
  const remaining = [...tasks]
  if (new Set(tasks.map(t => t.id)).size !== tasks.length) throw Error('任务 ID 重复')
  while (remaining.length) {
    const layer = remaining.filter(t => t.dependsOn.every(id => done.has(id)))
    if (!layer.length) throw Error('任务依赖缺失或存在循环')
    layers.push(layer)
    layer.forEach(t => { done.add(t.id); remaining.splice(remaining.indexOf(t), 1) })
  }
  return layers
}
export function parseEvidence(v: unknown): Evidence {
  if (!object(v) || !validIdentity(v) || !object(v.verification) || v.verification.status !== 'passed' || v.verification.strategy !== 'full') throw Error('工程证据身份或版本无效')
  const x = v.verification
  if (!date(x.startedAt) || !date(x.finishedAt) || !nonnegative(x.durationMs) || !count(x.changedFileCount) || !ids(x.affectedWorkspaces) ||
    !Array.isArray(x.tasks) || !x.tasks.length || !x.tasks.every(validTask) || x.plannedTasks !== x.tasks.length || x.passedTasks !== x.tasks.length ||
    !Array.isArray(v.quality) || !v.quality.every(validQuality)) throw Error('工程证据缺失或不完整')
  taskLayers(x.tasks)
  const qualityTasks = x.tasks.filter(t => t.kind === 'quality')
  if (qualityTasks.length !== v.quality.length || qualityTasks.some(t => v.quality instanceof Array && v.quality.filter(q => q.app === t.workspace).length !== 1)) throw Error('质量任务与报告不一致')
  return v as unknown as Evidence
}
export function parseRelease(v: unknown): Release {
  if (!object(v) || !validIdentity(v) || !object(v.verification) || v.verification.strategy !== 'full' || !count(v.verification.plannedTasks) ||
    v.verification.passedTasks !== v.verification.plannedTasks || !ids(v.apps) || !v.apps.includes('engineering') ||
    !Array.isArray(v.files) || !v.files.every((f: unknown) => object(f) && string(f.path) && count(f.size) && match(f.sha256, hash)) ||
    new Set(v.files.map(f => f.path)).size !== v.files.length) throw Error('发布清单无效')
  return v as unknown as Release
}
export async function loadEvidence(base: URL, request: typeof fetch = globalThis.fetch): Promise<{ evidence: Evidence; release: Release }> {
  const get = async (file: string) => {
    const r = await request(new URL(file, base), { cache: 'no-store', signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw Error(file + ' HTTP ' + r.status)
    return r
  }
  const [releaseResponse, evidenceResponse] = await Promise.all([get('release.json'), get('engineering-evidence.json')])
  const release = parseRelease(await releaseResponse.json())
  const bytes = await evidenceResponse.arrayBuffer()
  const entry = release.files.find(f => f.path === 'engineering-evidence.json')
  if (!entry || bytes.byteLength !== entry.size || !globalThis.crypto?.subtle) throw Error('证据清单、文件长度或安全上下文不满足校验条件')
  const checksum = Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join('')
  if (checksum !== entry.sha256) throw Error('工程证据摘要不匹配，请刷新或联系维护者')
  const evidence = parseEvidence(JSON.parse(new TextDecoder().decode(bytes)))
  if (release.source !== evidence.source || release.headSha !== evidence.headSha || release.runId !== evidence.runId ||
    release.artifactDigest !== evidence.artifactDigest || ['repository','runId','runAttempt','url'].some(k => release.actions?.[k as keyof ActionsIdentity] !== evidence.actions?.[k as keyof ActionsIdentity]) ||
    release.verification.plannedTasks !== evidence.verification.plannedTasks) throw Error('发布清单与证据身份不一致')
  return { evidence, release }
}
export function parseHistory(data: unknown, repository: string): HistoryRun[] {
  if (!object(data) || !Array.isArray(data.workflow_runs)) throw Error('GitHub 响应格式异常')
  return data.workflow_runs.slice(0, 20).map((r: unknown) => {
    if (!object(r) || !count(r.id) || !count(r.run_attempt) || !string(r.status) || !(r.conclusion === null || string(r.conclusion)) ||
      !string(r.event) || !(r.head_branch === null || string(r.head_branch)) || !match(r.head_sha, sha) || !string(r.created_at) || !date(r.created_at)) throw Error('GitHub 运行记录不完整')
    return { id: String(r.id), attempt: String(r.run_attempt), status: r.status, conclusion: r.conclusion, event: r.event, branch: r.head_branch,
      sha: r.head_sha as string, createdAt: r.created_at, url: 'https://github.com/' + repository + '/actions/runs/' + r.id }
  })
}
export async function fetchHistory(repository: string, request: typeof fetch = globalThis.fetch): Promise<HistoryRun[]> {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) throw Error('仓库身份无效')
  const response = await request('https://api.github.com/repos/' + repository + '/actions/workflows/ci.yml/runs?per_page=20', {
    headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) throw Error('GitHub 请求失败（HTTP ' + response.status + '），可能是访问限制或仓库不可公开访问')
  return parseHistory(await response.json(), repository)
}
