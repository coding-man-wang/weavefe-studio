// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { fetchOrderPage } from './liveOrders'
import { useOrderSource } from './useOrderSource'

const item = { id: 'ORD-1001', customer: '林晓', amount: 1299, status: '已完成' }
const data = { items: [item], total: 1, page: 1, page_size: 20 }
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('真实订单 API 模式', () => {
  it('同源 URL、筛选与分页参数，验证响应契约', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(data))
    vi.stubGlobal('fetch', fetcher)
    const signal = new AbortController().signal
    expect(await fetchOrderPage(' 林晓 ', '已完成', 1, 20, signal)).toEqual(data)
    const url = new URL(fetcher.mock.calls[0]![0] as string, 'http://localhost')
    expect(url.pathname).toBe('/api/orders')
    expect(url.searchParams.get('keyword')).toBe('林晓')
    expect(url.searchParams.get('status')).toBe('已完成')
    expect(url.searchParams.get('page_size')).toBe('20')
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ signal, cache: 'no-store' })
    expect(Object.keys(fetcher.mock.calls[0]![1].headers)).not.toContain('Authorization')
  })

  it('无效数据与 HTTP 失败明确拒绝', async () => {
    const signal = new AbortController().signal
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ ...data, items: [{ ...item, amount: '1299' }] })))
    await expect(fetchOrderPage('', '', 1, 20, signal)).rejects.toThrow('响应结构')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ error: 'failed' }, 503)))
    await expect(fetchOrderPage('', '', 1, 20, signal)).rejects.toThrow('503')
  })

  it('默认静态数据不访问网络', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const scope = effectScope()
    try {
      const source = scope.run(() => useOrderSource(false))!
      expect(source.rows.value).toHaveLength(6)
      source.keyword.value = 'ORD-1002'
      await nextTick()
      expect(source.rows.value).toHaveLength(1)
      expect(fetcher).not.toHaveBeenCalled()
    } finally { scope.stop() }
  })

  it('真实模式请求失败不回退，重试成功后展示真实结果', async () => {
    vi.useFakeTimers()
    const fetcher = vi.fn().mockResolvedValueOnce(response({}, 503)).mockResolvedValueOnce(response(data))
    vi.stubGlobal('fetch', fetcher)
    const scope = effectScope()
    try {
      const source = scope.run(() => useOrderSource(true))!
      expect(source.loading.value).toBe(true)
      await vi.advanceTimersByTimeAsync(150)
      expect(source.error.value).toContain('503')
      expect(source.rows.value).toEqual([])
      source.retry()
      await nextTick()
      await vi.advanceTimersByTimeAsync(150)
      expect(source.error.value).toBe('')
      expect(source.rows.value).toEqual([item])
    } finally { scope.stop() }
  })

  it('切换筛选条件取消旧请求且不消费旧结果', async () => {
    vi.useFakeTimers()
    let finish: (value: Response) => void = () => {}
    const fetcher = vi.fn().mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve }))
      .mockResolvedValueOnce(response({ items: [], total: 0, page: 1, page_size: 20 }))
    vi.stubGlobal('fetch', fetcher)
    const scope = effectScope()
    try {
      const source = scope.run(() => useOrderSource(true))!
      await vi.advanceTimersByTimeAsync(150)
      const oldSignal = fetcher.mock.calls[0]![1].signal as AbortSignal
      source.keyword.value = 'missing'
      await nextTick()
      expect(oldSignal.aborted).toBe(true)
      await vi.advanceTimersByTimeAsync(150)
      finish(response(data))
      await vi.advanceTimersByTimeAsync(0)
      expect(source.rows.value).toEqual([])
      expect(source.total.value).toBe(0)
      expect(source.loading.value).toBe(false)
    } finally { scope.stop() }
  })
})
