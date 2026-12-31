<script setup lang="ts">
import { computed } from 'vue'
import { FilterBar, StatusBadge, EmptyState, MetricCard } from '@weavefe-studio/ui'
import { useOrderSource } from '../services/useOrderSource'
import type { OrderStatus } from '../types'

const { live, keyword, status, rows, total, page, pages, loading, error, retry } = useOrderSource()
const metricNote = computed(() => live ? '当前页统计' : '按筛选条件统计')
const amount = computed(() => rows.value.reduce((sum, order) => sum + order.amount, 0).toFixed(2))
const tones: Record<OrderStatus, string> = { 已完成: 'success', 处理中: 'info', 待支付: 'warning' }
</script>

<template>
  <div class="metric-grid">
    <MetricCard label="当前订单" :value="String(rows.length)" :note="metricNote" />
    <MetricCard label="订单金额" :value="'¥' + amount" :note="live ? '当前页汇总' : '按筛选条件汇总'" />
    <MetricCard label="已完成" :value="String(rows.filter(row => row.status === '已完成').length)" :note="live ? '当前页范围' : '当前筛选范围'" />
  </div>
  <section class="panel" aria-label="订单列表">
    <FilterBar v-model:query="keyword" v-model:selected="status" :options="['已完成','处理中','待支付']" placeholder="订单编号 / 客户" />
    <div v-if="loading" class="summary" role="status">正在从数据库读取订单…</div>
    <div v-else-if="error" class="api-error" role="alert">{{ error }} <button type="button" @click="retry">重试</button></div>
    <div v-else class="table-wrap">
      <table>
        <thead><tr><th>订单编号</th><th>客户</th><th>金额</th><th>订单状态</th></tr></thead>
        <tbody>
          <tr v-for="order in rows" :key="order.id">
            <td>{{ order.id }}</td><td>{{ order.customer }}</td><td>¥{{ order.amount.toFixed(2) }}</td>
            <td><StatusBadge :label="order.status" :tone="tones[order.status]" /></td>
          </tr>
          <tr v-if="rows.length === 0"><td colspan="4"><EmptyState title="没有匹配的订单" description="修改搜索条件或重置筛选。" /></td></tr>
        </tbody>
      </table>
    </div>
    <div v-if="!loading && !error" class="summary" aria-live="polite">共 {{ total }} 条订单 · {{ live ? '真实 API / PostgreSQL 示例数据' : '本地模拟数据' }}</div>
    <div v-if="live && !loading && !error" class="pagination">
      <button type="button" :disabled="page <= 1" @click="page--">上一页</button>
      <span>第 {{ page }} / {{ pages }} 页</span>
      <button type="button" :disabled="page >= pages" @click="page++">下一页</button>
    </div>
  </section>
</template>

<style scoped>
.metric-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-top:24px}
.table-wrap{margin-top:24px}
.api-error{margin-top:20px;color:#a33027;font-size:14px}
.pagination{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:16px;font-size:13px}
.pagination button,.api-error button{border:1px solid #cfd9e2;border-radius:6px;background:white;padding:6px 10px;color:#30495d;cursor:pointer}
.pagination button:disabled{opacity:.5;cursor:default}
</style>
