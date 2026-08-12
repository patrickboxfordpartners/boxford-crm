'use client'

import { useState, useEffect, useCallback } from 'react'
import type { OpsStatusResponse, ProductStatus } from '@/types/ops'

const STATUS_COLORS: Record<ProductStatus['status'], string> = {
  healthy: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  down: 'bg-red-500',
  unknown: 'bg-gray-600',
}

const STATUS_TEXT: Record<ProductStatus['status'], string> = {
  healthy: 'Healthy',
  degraded: 'Degraded',
  down: 'Down',
  unknown: 'Unknown',
}

function formatMetricKey(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, s => s.toUpperCase())
    .replace(/This Week/, 'this week')
}

function formatMetricValue(key: string, value: number | string | null): string {
  if (value === null) return '-'
  if (typeof value === 'string') return value
  if (key.toLowerCase().includes('value') || key.toLowerCase().includes('mrr')) {
    return `$${value.toLocaleString()}`
  }
  return value.toLocaleString()
}

function timeAgo(iso: string): string {
  if (!iso) return 'never'
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

function ProductCard({ product }: { product: ProductStatus }) {
  const metricEntries = Object.entries(product.metrics).filter(
    ([, v]) => v !== null && v !== undefined
  )

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-medium text-gray-100">{product.name}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{product.slug}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[product.status]}`} />
          <span className="text-xs text-gray-400">{STATUS_TEXT[product.status]}</span>
        </div>
      </div>

      {product.lastDeploy && (
        <div className="text-xs text-gray-500 mb-3">
          Last deploy: {timeAgo(product.lastDeploy.createdAt)}
          {product.lastDeploy.url && (
            <>
              {' '}
              <a
                href={product.lastDeploy.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:text-blue-300"
              >
                view
              </a>
            </>
          )}
        </div>
      )}

      {metricEntries.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {metricEntries.map(([key, value]) => (
            <div key={key}>
              <p className="text-xs text-gray-500">{formatMetricKey(key)}</p>
              <p className="text-sm font-medium text-gray-200">
                {formatMetricValue(key, value)}
              </p>
            </div>
          ))}
        </div>
      )}

      {product.error && (
        <p className="mt-3 text-xs text-red-400 truncate" title={product.error}>
          {product.error}
        </p>
      )}
    </div>
  )
}

interface MercuryCash {
  totalCash: number
  cashIn: number
  cashOut: number
  netFlow: number
  period: { start: string; end: string }
  accounts: Array<{ id: string; name: string; kind: string; availableBalance: number }>
  topInbound: Array<{ name: string; total: number }>
  topOutbound: Array<{ name: string; total: number }>
  recentTransactions: Array<{
    id: string; date: string; amount: number
    direction: 'credit' | 'debit'; counterparty: string; note: string | null; status: string
  }>
}

interface RevenueIntel {
  mrr: number; arr: number; active_subscriptions: number
  churned_mrr_90d: number; churn_risk_count: number
  churn_risk: Array<{ name: string; product: string; mrr: number; reason: string }>
  total_customers: number; multi_product_customers: number; attach_rate: number
  crm_matches: number
  mercury: MercuryCash | null
}

export default function OpsDashboard() {
  const [data, setData] = useState<OpsStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revenueIntel, setRevenueIntel] = useState<RevenueIntel | null>(null)

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/ops/status')
      if (!res.ok) throw new Error(`${res.status}`)
      const json: OpsStatusResponse = await res.json()
      setData(json)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to fetch')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStatus()
    const interval = setInterval(fetchStatus, 30000)
    return () => clearInterval(interval)
  }, [fetchStatus])

  useEffect(() => {
    fetch('/api/ops/revenue').then(r => r.json()).then(d => {
      if (!d.error) setRevenueIntel(d)
    }).catch(() => {})
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-gray-500">Loading ops data...</div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-red-400">Error: {error}</div>
      </div>
    )
  }

  if (!data) return null

  const healthyCt = data.products.filter(p => p.status === 'healthy').length
  const totalCt = data.products.length

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Summary bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-2xl font-bold text-gray-100">{healthyCt}/{totalCt}</span>
            <span className="text-sm text-gray-500 ml-2">products healthy</span>
          </div>
          {data.revenue && (
            <div className="border-l border-gray-800 pl-4">
              <span className="text-2xl font-bold text-emerald-400">
                ${data.revenue.mrr.toLocaleString()}
              </span>
              <span className="text-sm text-gray-500 ml-2">MRR</span>
            </div>
          )}
        </div>
        <div className="text-xs text-gray-600">
          Updated {timeAgo(data.timestamp)}
          {error && <span className="ml-2 text-amber-500">(refresh failed)</span>}
        </div>
      </div>

      {/* Revenue Intelligence */}
      {revenueIntel && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Revenue Intelligence</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-gray-500 mb-1">MRR</div>
              <div className="text-xl font-bold text-emerald-400">${revenueIntel.mrr.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">ARR</div>
              <div className="text-xl font-bold text-emerald-300">${revenueIntel.arr.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Active Subs</div>
              <div className="text-xl font-bold text-gray-100">{revenueIntel.active_subscriptions}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Churned MRR (90d)</div>
              <div className="text-xl font-bold text-red-400">${revenueIntel.churned_mrr_90d.toLocaleString()}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-gray-800">
            <div>
              <div className="text-xs text-gray-500 mb-1">Customers</div>
              <div className="text-base font-semibold text-gray-200">{revenueIntel.total_customers}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Product Attach Rate</div>
              <div className="text-base font-semibold text-blue-400">{revenueIntel.attach_rate}%</div>
              <div className="text-xs text-gray-600">{revenueIntel.multi_product_customers} multi-product</div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">CRM Matches</div>
              <div className="text-base font-semibold text-gray-200">{revenueIntel.crm_matches} clients linked</div>
            </div>
          </div>
          {revenueIntel.churn_risk.length > 0 && (
            <div className="pt-2 border-t border-gray-800">
              <div className="text-xs text-amber-500 font-semibold uppercase tracking-wider mb-2">Churn Risk ({revenueIntel.churn_risk_count})</div>
              <div className="space-y-1.5">
                {revenueIntel.churn_risk.slice(0, 5).map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-sm bg-gray-800/50 rounded-lg px-3 py-2">
                    <div>
                      <span className="text-gray-200 font-medium">{r.name}</span>
                      <span className="text-gray-500 ml-2 text-xs">{r.product}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-red-400 font-mono text-xs">${r.mrr}/mo</span>
                      <span className="text-gray-600 ml-2 text-xs">{r.reason}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mercury Cash */}
      {revenueIntel?.mercury && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Mercury — Cash Position</h2>
            <span className="text-xs text-gray-600">
              {revenueIntel.mercury.period.start} → {revenueIntel.mercury.period.end}
            </span>
          </div>

          {/* Top-line numbers */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-gray-500 mb-1">Cash on Hand</div>
              <div className="text-xl font-bold text-blue-400">
                ${revenueIntel.mercury.totalCash.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Cash In (30d)</div>
              <div className="text-xl font-bold text-emerald-400">
                ${revenueIntel.mercury.cashIn.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Cash Out (30d)</div>
              <div className="text-xl font-bold text-red-400">
                ${revenueIntel.mercury.cashOut.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Net Flow (30d)</div>
              <div className={`text-xl font-bold ${revenueIntel.mercury.netFlow >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {revenueIntel.mercury.netFlow >= 0 ? '+' : ''}${revenueIntel.mercury.netFlow.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </div>
            </div>
          </div>

          {/* Accounts */}
          {revenueIntel.mercury.accounts.length > 1 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-800">
              {revenueIntel.mercury.accounts.map(a => (
                <div key={a.id} className="flex items-center gap-2 bg-gray-800/60 rounded-lg px-3 py-1.5 text-xs">
                  <span className="text-gray-400">{a.name}</span>
                  <span className="text-gray-600">·</span>
                  <span className="text-gray-200 font-mono">
                    ${a.availableBalance.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Top counterparties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-800">
            {revenueIntel.mercury.topInbound.length > 0 && (
              <div>
                <div className="text-xs text-emerald-600 font-semibold uppercase tracking-wider mb-2">Top Inbound</div>
                <div className="space-y-1">
                  {revenueIntel.mercury.topInbound.map((r, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <span className="text-gray-400 truncate max-w-[160px]">{r.name}</span>
                      <span className="text-emerald-400 font-mono ml-2">
                        +${r.total.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {revenueIntel.mercury.topOutbound.length > 0 && (
              <div>
                <div className="text-xs text-red-600 font-semibold uppercase tracking-wider mb-2">Top Outbound</div>
                <div className="space-y-1">
                  {revenueIntel.mercury.topOutbound.map((r, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <span className="text-gray-400 truncate max-w-[160px]">{r.name}</span>
                      <span className="text-red-400 font-mono ml-2">
                        -${r.total.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Recent transactions */}
          {revenueIntel.mercury.recentTransactions.length > 0 && (
            <div className="pt-2 border-t border-gray-800">
              <div className="text-xs text-gray-600 font-semibold uppercase tracking-wider mb-2">Recent Transactions</div>
              <div className="space-y-1">
                {revenueIntel.mercury.recentTransactions.slice(0, 8).map(t => (
                  <div key={t.id} className="flex items-center justify-between text-xs bg-gray-800/40 rounded px-3 py-1.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-gray-600 font-mono shrink-0">
                        {new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      <span className="text-gray-300 truncate">{t.counterparty}</span>
                      {t.note && <span className="text-gray-600 truncate hidden sm:inline">{t.note}</span>}
                    </div>
                    <span className={`font-mono ml-3 shrink-0 ${t.direction === 'credit' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {t.direction === 'credit' ? '+' : '-'}${t.amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Product grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {data.products.map((product) => (
          <ProductCard key={product.slug} product={product} />
        ))}
      </div>
    </div>
  )
}
