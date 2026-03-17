'use client'

import { useState, useEffect } from 'react'
import { getAgentStatus } from '@/lib/agents'

interface AgentHealth {
  agent: string
  status: 'healthy' | 'degraded' | 'unhealthy' | 'inactive'
  uptime: number
  last_success: string
  last_failure?: string
  error_rate: number
  avg_latency_ms: number
  total_requests: number
  failed_requests: number
  health_score: number
  issues: string[]
}

export function AgentHealthDashboard() {
  const [healthData, setHealthData] = useState<AgentHealth[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedAgent, setSelectedAgent] = useState<AgentHealth | null>(null)

  useEffect(() => {
    fetchHealth()
    const interval = setInterval(fetchHealth, 5000) // Refresh every 5s
    return () => clearInterval(interval)
  }, [])

  async function fetchHealth() {
    try {
      const status = await getAgentStatus()

      // Calculate health metrics per agent
      const agentMap = new Map<string, any>()

      status.executions.forEach(exec => {
        if (!agentMap.has(exec.agent)) {
          agentMap.set(exec.agent, {
            agent: exec.agent,
            successes: [],
            failures: [],
            latencies: [],
            lastSuccess: null,
            lastFailure: null,
          })
        }

        const data = agentMap.get(exec.agent)

        if (exec.status === 'completed') {
          data.successes.push(exec)
          data.lastSuccess = exec.completed_at
          data.latencies.push(exec.duration_ms)
        } else if (exec.status === 'failed') {
          data.failures.push(exec)
          data.lastFailure = exec.completed_at
        }
      })

      const healthMetrics: AgentHealth[] = Array.from(agentMap.values()).map(data => {
        const totalRequests = data.successes.length + data.failures.length
        const failedRequests = data.failures.length
        const errorRate = totalRequests > 0 ? (failedRequests / totalRequests) * 100 : 0
        const avgLatency = data.latencies.length > 0
          ? data.latencies.reduce((a: number, b: number) => a + b, 0) / data.latencies.length
          : 0

        // Calculate health score (0-100)
        let healthScore = 100
        if (errorRate > 0) healthScore -= errorRate * 2
        if (avgLatency > 2000) healthScore -= 20
        if (avgLatency > 5000) healthScore -= 30
        if (failedRequests > 5) healthScore -= 10
        healthScore = Math.max(0, Math.min(100, healthScore))

        // Determine status
        let healthStatus: 'healthy' | 'degraded' | 'unhealthy' | 'inactive'
        if (healthScore >= 90) healthStatus = 'healthy'
        else if (healthScore >= 70) healthStatus = 'degraded'
        else if (healthScore >= 50) healthStatus = 'unhealthy'
        else healthStatus = 'unhealthy'

        if (totalRequests === 0) healthStatus = 'inactive'

        // Identify issues
        const issues: string[] = []
        if (errorRate > 10) issues.push(`High error rate: ${errorRate.toFixed(1)}%`)
        if (avgLatency > 3000) issues.push(`Slow response time: ${Math.round(avgLatency)}ms`)
        if (failedRequests > 3) issues.push(`Multiple failures: ${failedRequests} errors`)
        if (data.failures.length > 0 && !data.lastSuccess) {
          issues.push('No successful executions')
        }

        return {
          agent: data.agent,
          status: healthStatus,
          uptime: totalRequests > 0 ? ((data.successes.length / totalRequests) * 100) : 0,
          last_success: data.lastSuccess || 'Never',
          last_failure: data.lastFailure,
          error_rate: errorRate,
          avg_latency_ms: Math.round(avgLatency),
          total_requests: totalRequests,
          failed_requests: failedRequests,
          health_score: Math.round(healthScore),
          issues,
        }
      })

      healthMetrics.sort((a, b) => a.health_score - b.health_score) // Show unhealthy first
      setHealthData(healthMetrics)
    } catch (error) {
      console.error('Failed to fetch health data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading health data...</div>
  }

  const healthyCount = healthData.filter(h => h.status === 'healthy').length
  const degradedCount = healthData.filter(h => h.status === 'degraded').length
  const unhealthyCount = healthData.filter(h => h.status === 'unhealthy').length
  const avgHealthScore = healthData.length > 0
    ? Math.round(healthData.reduce((sum, h) => sum + h.health_score, 0) / healthData.length)
    : 0

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Agent Health Dashboard</h1>
        <p className="text-sm text-gray-500">
          Monitor individual agent performance, errors, and health metrics
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-700">
          <div className="text-sm font-medium opacity-75">Total Agents</div>
          <div className="mt-1 text-3xl font-bold">{healthData.length}</div>
        </div>
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-green-700">
          <div className="text-sm font-medium opacity-75">Healthy</div>
          <div className="mt-1 text-3xl font-bold">{healthyCount}</div>
        </div>
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-yellow-700">
          <div className="text-sm font-medium opacity-75">Degraded</div>
          <div className="mt-1 text-3xl font-bold">{degradedCount}</div>
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          <div className="text-sm font-medium opacity-75">Unhealthy</div>
          <div className="mt-1 text-3xl font-bold">{unhealthyCount}</div>
        </div>
        <div className="rounded-lg border border-purple-200 bg-purple-50 p-4 text-purple-700">
          <div className="text-sm font-medium opacity-75">Avg Health</div>
          <div className="mt-1 text-3xl font-bold">{avgHealthScore}</div>
        </div>
      </div>

      {/* Agent Health Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Agent
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Health Score
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Uptime
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Avg Latency
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Errors
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Last Success
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {healthData.map((health) => (
              <tr key={health.agent} className="hover:bg-gray-50">
                <td className="px-6 py-4">
                  <div className="font-mono text-sm font-medium text-gray-900">{health.agent}</div>
                </td>
                <td className="px-6 py-4">
                  <HealthBadge status={health.status} />
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">{health.health_score}</span>
                    <HealthBar score={health.health_score} />
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className="text-sm text-gray-900">{health.uptime.toFixed(1)}%</span>
                </td>
                <td className="px-6 py-4">
                  <span className={`text-sm font-medium ${health.avg_latency_ms > 2000 ? 'text-red-600' : 'text-gray-900'}`}>
                    {health.avg_latency_ms}ms
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span className={`text-sm font-medium ${health.failed_requests > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                    {health.failed_requests} / {health.total_requests}
                  </span>
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {health.last_success !== 'Never'
                    ? new Date(health.last_success).toLocaleTimeString()
                    : 'Never'}
                </td>
                <td className="px-6 py-4 text-right">
                  <button
                    onClick={() => setSelectedAgent(health)}
                    className="text-sm font-medium text-blue-600 hover:text-blue-700"
                  >
                    Details →
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      {selectedAgent && (
        <AgentDetailModal health={selectedAgent} onClose={() => setSelectedAgent(null)} />
      )}
    </div>
  )
}

function HealthBadge({ status }: { status: string }) {
  const config = {
    healthy: { label: 'Healthy', color: 'bg-green-100 text-green-800', icon: '✓' },
    degraded: { label: 'Degraded', color: 'bg-yellow-100 text-yellow-800', icon: '⚠' },
    unhealthy: { label: 'Unhealthy', color: 'bg-red-100 text-red-800', icon: '✗' },
    inactive: { label: 'Inactive', color: 'bg-gray-100 text-gray-800', icon: '○' },
  }

  const { label, color, icon } = config[status as keyof typeof config]

  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${color}`}>
      {icon} {label}
    </span>
  )
}

function HealthBar({ score }: { score: number }) {
  const getColor = (s: number) => {
    if (s >= 90) return 'bg-green-500'
    if (s >= 70) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  return (
    <div className="h-2 w-20 overflow-hidden rounded-full bg-gray-200">
      <div className={`h-full ${getColor(score)}`} style={{ width: `${score}%` }} />
    </div>
  )
}

function AgentDetailModal({ health, onClose }: { health: AgentHealth; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="w-full max-w-2xl rounded-lg bg-white p-6">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{health.agent}</h2>
            <HealthBadge status={health.status} />
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Health Metrics */}
        <div className="mb-6 grid grid-cols-2 gap-4">
          <div className="rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600">Health Score</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-2xl font-bold text-gray-900">{health.health_score}</span>
              <HealthBar score={health.health_score} />
            </div>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600">Uptime</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{health.uptime.toFixed(2)}%</div>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600">Avg Latency</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{health.avg_latency_ms}ms</div>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600">Error Rate</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{health.error_rate.toFixed(1)}%</div>
          </div>
        </div>

        {/* Request Stats */}
        <div className="mb-6 rounded-lg border border-gray-200 p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Request Statistics</h3>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Total Requests</span>
              <span className="font-medium text-gray-900">{health.total_requests}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Successful</span>
              <span className="font-medium text-green-600">{health.total_requests - health.failed_requests}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Failed</span>
              <span className="font-medium text-red-600">{health.failed_requests}</span>
            </div>
          </div>
        </div>

        {/* Issues */}
        {health.issues.length > 0 && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <h3 className="mb-3 text-sm font-semibold text-red-900">Active Issues</h3>
            <ul className="space-y-2">
              {health.issues.map((issue, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-red-800">
                  <span className="text-red-600">⚠</span>
                  <span>{issue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Last Activity */}
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Last Activity</h3>
          <div className="space-y-2 text-sm">
            <div>
              <span className="text-gray-600">Last Success:</span>
              <span className="ml-2 font-medium text-gray-900">
                {health.last_success !== 'Never'
                  ? new Date(health.last_success).toLocaleString()
                  : 'Never'}
              </span>
            </div>
            {health.last_failure && (
              <div>
                <span className="text-gray-600">Last Failure:</span>
                <span className="ml-2 font-medium text-red-600">
                  {new Date(health.last_failure).toLocaleString()}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
