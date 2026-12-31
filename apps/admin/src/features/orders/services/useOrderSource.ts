import { computed, ref, watch } from 'vue'
import { filterOrders, orders } from './orders'
import { fetchOrderPage } from './liveOrders'
import type { Order, OrderStatus } from '../types'

/** 默认保持静态示例；只有显式 live 模式才访问后端。 */
export function useOrderSource(live = import.meta.env.MODE === 'live' && import.meta.env.VITE_ORDER_SOURCE === 'api') {
  const keyword = ref('')
  const status = ref('')
  const page = ref(1)
  const pageSize = 20
  const reload = ref(0)
  const remote = ref<Order[]>([])
  const remoteTotal = ref(0)
  const loading = ref(false)
  const error = ref('')
  const rows = computed(() => live ? remote.value : filterOrders(orders, keyword.value, (status.value || '全部') as OrderStatus | '全部'))
  const total = computed(() => live ? remoteTotal.value : rows.value.length)
  const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

  if (live) {
    watch([keyword, status], () => { page.value = 1 }, { flush: 'sync' })
    watch([keyword, status, page, reload], (_current, _previous, onCleanup) => {
      const controller = new AbortController()
      let active = true
      loading.value = true
      error.value = ''
      remote.value = []
      remoteTotal.value = 0
      let timeout: ReturnType<typeof setTimeout> | undefined
      const delay = setTimeout(async () => {
        timeout = setTimeout(() => controller.abort(), 10000)
        try {
          const result = await fetchOrderPage(keyword.value, status.value, page.value, pageSize, controller.signal)
          if (!active) return
          remote.value = result.items
          remoteTotal.value = result.total
        } catch (cause) {
          if (active) error.value = controller.signal.aborted ? '订单 API 请求超时，请重试。'
            : cause instanceof Error ? cause.message : '订单 API 暂不可用，请重试。'
        } finally {
          if (timeout !== undefined) clearTimeout(timeout)
          if (active) loading.value = false
        }
      }, 150)
      onCleanup(() => {
        active = false
        clearTimeout(delay)
        if (timeout !== undefined) clearTimeout(timeout)
        controller.abort()
      })
    }, { immediate: true })
  }
  return { live, keyword, status, rows, total, page, pages, loading, error, retry: () => { reload.value++ } }
}
