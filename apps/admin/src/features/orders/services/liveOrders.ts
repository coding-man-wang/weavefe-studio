import type { Order, OrderStatus } from '../types'

export interface OrderPage {
  items: Order[]
  total: number
  page: number
  page_size: number
}

const validStatuses: readonly OrderStatus[] = ['已完成', '处理中', '待支付']

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validOrder(value: unknown): value is Order {
  return object(value) && typeof value.id === 'string' && typeof value.customer === 'string'
    && typeof value.amount === 'number' && Number.isFinite(value.amount) && value.amount >= 0
    && validStatuses.some(status => status === value.status)
}

/** 仅请求同源后端；不注入密钥、不自动回退到模拟数据。 */
export async function fetchOrderPage(
  keyword: string, status: string, page: number, pageSize: number, signal: AbortSignal,
): Promise<OrderPage> {
  const params = new URLSearchParams({
    keyword: keyword.trim(), page: String(page), page_size: String(pageSize),
  })
  if (status) params.set('status', status)
  const response = await globalThis.fetch('/api/orders?' + params.toString(), {
    signal, headers: { Accept: 'application/json' }, cache: 'no-store',
  })
  if (!response.ok) throw new Error('订单 API 请求失败（HTTP ' + response.status + '）')
  const data: unknown = await response.json()
  if (!object(data) || !Array.isArray(data.items) || !data.items.every(validOrder)
    || typeof data.total !== 'number' || !Number.isSafeInteger(data.total) || data.total < 0
    || data.page !== page || data.page_size !== pageSize || data.items.length > pageSize
    || data.items.length !== Math.max(0, Math.min(pageSize, data.total - (page - 1) * pageSize))) {
    throw new Error('订单 API 响应结构不正确')
  }
  return { items: data.items, total: data.total, page, page_size: pageSize }
}
