'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, PieChart, Pie, Cell,
} from 'recharts'

interface DayBucket { date: string; count: number }
interface WorkspacePipeline { workspace: string; stage: string; count: number; value: number }
interface ProductLeads { product: string; data: DayBucket[] }
interface LabelValue { label: string; value: number }

interface AnalyticsData {
  leadsByProduct: ProductLeads[]
  pipelineByWorkspace: WorkspacePipeline[]
  activityByDay: DayBucket[]
  reviewSniper: LabelValue[]
  signals: LabelValue[]
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899']

function mergeLeadSeries(products: ProductLeads[]): Record<string, number | string>[] {
  const map = new Map<string, Record<string, number | string>>()
  for (const product of products) {
    for (const bucket of product.data) {
      const d = bucket.date.slice(5) // MM-DD
      if (!map.has(d)) map.set(d, { date: d })
      map.get(d)![product.product] = bucket.count
    }
  }
  return Array.from(map.values()).sort((a, b) => String(a.date).localeCompare(String(b.date)))
}

function aggregatePipeline(items: WorkspacePipeline[]): { workspace: string; deals: number; value: number }[] {
  const map = new Map<string, { deals: number; value: number }>()
  for (const item of items) {
    const existing = map.get(item.workspace) || { deals: 0, value: 0 }
    existing.deals += item.count
    existing.value += item.value
    map.set(item.workspace, existing)
  }
  return Array.from(map.entries()).map(([workspace, data]) => ({ workspace, ...data }))
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
      <h3 className="text-sm font-medium text-gray-400 mb-4">{title}</h3>
      {children}
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded border border-gray-800 bg-gray-950 px-4 py-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-lg font-semibold text-gray-100">{value.toLocaleString()}</p>
    </div>
  )
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [days, setDays] = useState(30)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(`/api/ops/analytics?days=${days}`)
      if (!res.ok) throw new Error(`${res.status}`)
      setData(await res.json())
    } catch (e) {
      console.error('Analytics fetch failed:', e)
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    setLoading(true)
    fetchData()
  }, [fetchData])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-gray-500">Loading analytics...</div>
      </div>
    )
  }

  if (!data) return null

  const leadsSeries = mergeLeadSeries(data.leadsByProduct)
  const productNames = data.leadsByProduct.map(p => p.product)
  const pipelineAgg = aggregatePipeline(data.pipelineByWorkspace)

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-100">Cross-Product Analytics</h2>
        <div className="flex gap-1 bg-gray-900 rounded-lg p-1">
          {[7, 30, 90].map(d => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                days === d
                  ? 'bg-gray-700 text-gray-100'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Leads by Product */}
      <Section title={`Leads by Product (${days} days)`}>
        {leadsSeries.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={leadsSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="date" tick={{ fill: '#6b7280', fontSize: 11 }} />
              <YAxis tick={{ fill: '#6b7280', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 8 }}
                labelStyle={{ color: '#9ca3af' }}
              />
              <Legend wrapperStyle={{ fontSize: 12, color: '#9ca3af' }} />
              {productNames.map((name, i) => (
                <Bar key={name} dataKey={name} fill={COLORS[i % COLORS.length]} radius={[2, 2, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-gray-600 py-8 text-center">No lead data for this period</p>
        )}
      </Section>

      {/* Pipeline by Workspace + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Pipeline by Workspace">
          {pipelineAgg.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={pipelineAgg}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="workspace" tick={{ fill: '#6b7280', fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fill: '#6b7280', fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6b7280', fontSize: 11 }}
                  tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 8 }}
                  formatter={(value: number, name: string) =>
                    name === 'value' ? [`$${value.toLocaleString()}`, 'Value'] : [value, 'Deals']
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12, color: '#9ca3af' }} />
                <Bar yAxisId="left" dataKey="deals" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                <Bar yAxisId="right" dataKey="value" fill="#10b981" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-gray-600 py-8 text-center">No pipeline data</p>
          )}
        </Section>

        <Section title={`Activity Trend (${days} days)`}>
          {data.activityByDay.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data.activityByDay.map(d => ({ ...d, date: d.date.slice(5) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="date" tick={{ fill: '#6b7280', fontSize: 11 }} />
                <YAxis tick={{ fill: '#6b7280', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 8 }}
                  labelStyle={{ color: '#9ca3af' }}
                />
                <Line type="monotone" dataKey="count" stroke="#8b5cf6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-gray-600 py-8 text-center">No activity data</p>
          )}
        </Section>
      </div>

      {/* Product snapshots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data.reviewSniper.length > 0 && (
          <Section title="ReviewSniper">
            <div className="grid grid-cols-3 gap-3">
              {data.reviewSniper.map(item => (
                <StatCard key={item.label} label={item.label} value={item.value} />
              ))}
            </div>
          </Section>
        )}

        {data.signals.length > 0 && (
          <Section title="Market Signals">
            <div className="grid grid-cols-3 gap-3">
              {data.signals.map(item => (
                <StatCard key={item.label} label={item.label} value={item.value} />
              ))}
            </div>
          </Section>
        )}
      </div>

      {/* Pipeline stage breakdown */}
      {data.pipelineByWorkspace.length > 0 && (
        <Section title="Pipeline Stage Breakdown">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {data.pipelineByWorkspace.map((item, i) => (
              <div key={`${item.workspace}-${item.stage}`} className="flex items-center gap-3">
                <div
                  className="h-3 w-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: COLORS[i % COLORS.length] }}
                />
                <div className="min-w-0">
                  <p className="text-xs text-gray-500 truncate">{item.workspace} / {item.stage}</p>
                  <p className="text-sm text-gray-200">
                    {item.count} deals{item.value > 0 && ` / $${item.value.toLocaleString()}`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}
