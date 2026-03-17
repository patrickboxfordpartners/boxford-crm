'use client'

import { useState, useEffect } from 'react'
import { getAgentStatus } from '@/lib/agents'

interface PerformanceMetrics {
  agent: string
  total_executions: number
  avg_duration_ms: number
  success_rate: number
  last_execution: string
  error_count: number
  trend: 'up' | 'down' | 'stable'
}

export function AgentPerformanceAnalytics() {
  const [metrics, setMetrics] = useState<PerformanceMetrics[]>([])
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<'1h' | '24h' | '7d'>('1h')

  useEffect(() => {
    fetchMetrics()
    const interval = setInterval(fetchMetrics, 10000) // Refresh every 10s
    return () => clearInterval(interval)
  }, [timeRange])

  async function fetchMetrics() {
    try {
      const status = await getAgentStatus()

      // Calculate metrics per agent
      const agentMap = new Map<string, any>()

      status.executions.forEach(exec => {
        if (!agentMap.has(exec.agent)) {
          agentMap.set(exec.agent, {
            agent: exec.agent,
            executions: [],
            errors: 0,
          })
        }

        const data = agentMap.get(exec.agent)
        data.executions.push(exec)
        if (exec.status === 'failed') data.errors++
      })

      const metricsData: PerformanceMetrics[] = Array.from(agentMap.values()).map(data => {
        const durations = data.executions.map((e: any) => e.duration_ms)
        const avgDuration = durations.reduce((a: number, b: number) => a + b, 0) / durations.length
        const successCount = data.executions.filter((e: any) => e.status === 'completed').length
        const successRate = (successCount / data.executions.length) * 100

        return {
          agent: data.agent,
          total_executions: data.executions.length,
          avg_duration_ms: Math.round(avgDuration),
          success_rate: Math.round(successRate),
          last_execution: data.executions[0]?.started_at || '',
          error_count: data.errors,
          trend: successRate > 95 ? 'up' : successRate > 80 ? 'stable' : 'down',
        }
      })

      metricsData.sort((a, b) => b.total_executions - a.total_executions)
      setMetrics(metricsData)
    } catch (error) {
      console.error('Failed to fetch performance metrics:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading analytics...</div>
  }

  const totalExecutions = metrics.reduce((sum, m) => sum + m.total_executions, 0)
  const avgSuccessRate = metrics.length > 0
    ? Math.round(metrics.reduce((sum, m) => sum + m.success_rate, 0) / metrics.length)
    : 0
  const totalErrors = metrics.reduce((sum, m) => sum + m.error_count, 0)

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Agent Performance Analytics</h1>
          <p className="text-sm text-gray-500">
            Execution metrics, success rates, and performance trends
          </p>
        </div>
        <div className="flex gap-2">
          {(['1h', '24h', '7d'] as const).map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                timeRange === range
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {range === '1h' ? 'Last Hour' : range === '24h' ? '24 Hours' : '7 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <SummaryCard
          label="Total Executions"
          value={totalExecutions}
          color="blue"
          icon="▶"
        />
        <SummaryCard
          label="Avg Success Rate"
          value={`${avgSuccessRate}%`}
          color={avgSuccessRate > 95 ? 'green' : avgSuccessRate > 80 ? 'yellow' : 'red'}
          icon="✓"
        />
        <SummaryCard
          label="Total Errors"
          value={totalErrors}
          color={totalErrors === 0 ? 'green' : 'red'}
          icon="✗"
        />
        <SummaryCard
          label="Active Agents"
          value={metrics.length}
          color="purple"
          icon="◆"
        />
      </div>

      {/* Performance Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Agent
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Executions
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Avg Duration
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Success Rate
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Errors
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Last Run
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Trend
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {metrics.map((metric) => (
              <tr key={metric.agent} className="hover:bg-gray-50">
                <td className="px-6 py-4">
                  <div className="font-mono text-sm font-medium text-gray-900">{metric.agent}</div>
                </td>
                <td className="px-6 py-4 text-sm text-gray-900">{metric.total_executions}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-900">{metric.avg_duration_ms}ms</span>
                    <PerformanceBar duration={metric.avg_duration_ms} />
                  </div>
                </td>
                <td className="px-6 py-4">
                  <SuccessRateBadge rate={metric.success_rate} />
                </td>
                <td className="px-6 py-4">
                  <span className={`text-sm font-medium ${metric.error_count > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                    {metric.error_count}
                  </span>
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {metric.last_execution ? new Date(metric.last_execution).toLocaleTimeString() : 'Never'}
                </td>
                <td className="px-6 py-4">
                  <TrendIndicator trend={metric.trend} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Performance Distribution Chart */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Execution Time Distribution</h2>
        <div className="space-y-3">
          {metrics.slice(0, 10).map((metric) => (
            <div key={metric.agent} className="flex items-center gap-3">
              <div className="w-40 truncate text-sm text-gray-600">{metric.agent}</div>
              <div className="flex-1">
                <div className="h-8 overflow-hidden rounded bg-gray-200">
                  <div
                    className="h-full bg-blue-500"
                    style={{
                      width: `${Math.min(100, (metric.avg_duration_ms / Math.max(...metrics.map(m => m.avg_duration_ms))) * 100)}%`,
                    }}
                  />
                </div>
              </div>
              <div className="w-20 text-right text-sm font-medium text-gray-900">
                {metric.avg_duration_ms}ms
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function SummaryCard({ label, value, color, icon }: { label: string; value: string | number; color: string; icon: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
  }

  return (
    <div className={`rounded-lg border p-4 ${colors[color]}`}>
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium opacity-75">{label}</div>
        <span className="text-2xl opacity-50">{icon}</span>
      </div>
      <div className="mt-1 text-3xl font-bold">{value}</div>
    </div>
  )
}

function PerformanceBar({ duration }: { duration: number }) {
  const getColor = (ms: number) => {
    if (ms < 500) return 'bg-green-500'
    if (ms < 2000) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  return (
    <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-200">
      <div className={`h-full ${getColor(duration)}`} style={{ width: `${Math.min(100, (duration / 5000) * 100)}%` }} />
    </div>
  )
}

function SuccessRateBadge({ rate }: { rate: number }) {
  const getColor = () => {
    if (rate >= 95) return 'bg-green-100 text-green-800'
    if (rate >= 80) return 'bg-yellow-100 text-yellow-800'
    return 'bg-red-100 text-red-800'
  }

  return (
    <span className={`rounded px-2 py-1 text-xs font-medium ${getColor()}`}>
      {rate}%
    </span>
  )
}

function TrendIndicator({ trend }: { trend: 'up' | 'down' | 'stable' }) {
  const config = {
    up: { icon: '↗', color: 'text-green-600' },
    stable: { icon: '→', color: 'text-gray-600' },
    down: { icon: '↘', color: 'text-red-600' },
  }

  const { icon, color } = config[trend]

  return (
    <span className={`text-xl font-bold ${color}`}>
      {icon}
    </span>
  )
}
