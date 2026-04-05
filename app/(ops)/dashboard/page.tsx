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

export default function OpsDashboard() {
  const [data, setData] = useState<OpsStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
    const interval = setInterval(fetchStatus, 30000) // Refresh every 30s
    return () => clearInterval(interval)
  }, [fetchStatus])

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

      {/* Product grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {data.products.map((product) => (
          <ProductCard key={product.slug} product={product} />
        ))}
      </div>
    </div>
  )
}
