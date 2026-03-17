'use client'

import { useState, useEffect } from 'react'
import { getAgentStatus } from '@/lib/agents'

interface Alert {
  id: string
  timestamp: number
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL'
  category: string
  description: string
  agent: string
}

export function MonitoringDashboard() {
  const [status, setStatus] = useState<any>(null)
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [systemHealth, setSystemHealth] = useState<'healthy' | 'degraded' | 'critical'>('healthy')

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 3000) // Refresh every 3s
    return () => clearInterval(interval)
  }, [])

  async function fetchData() {
    try {
      const agentStatus = await getAgentStatus()
      setStatus(agentStatus)

      // Generate sample alerts for demo
      if (alerts.length === 0) {
        setAlerts(generateSampleAlerts())
      }

      // Determine system health
      const hasErrors = alerts.some(a => a.severity === 'ERROR' || a.severity === 'CRITICAL')
      const hasWarnings = alerts.some(a => a.severity === 'WARN')

      if (hasErrors) {
        setSystemHealth('critical')
      } else if (hasWarnings) {
        setSystemHealth('degraded')
      } else {
        setSystemHealth('healthy')
      }
    } catch (error) {
      console.error('Failed to fetch monitoring data:', error)
    }
  }

  if (!status) {
    return <div className="p-8 text-center text-gray-500">Loading monitoring data...</div>
  }

  return (
    <div className="space-y-6 p-6">
      {/* System Health Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">System Monitoring</h1>
          <p className="text-sm text-gray-500">
            Real-time agent activity and state-sentinel alerts
          </p>
        </div>
        <SystemHealthBadge health={systemHealth} />
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <MetricCard
          label="Active Agents"
          value={status.active_executions}
          trend={status.active_executions > 0 ? 'up' : 'stable'}
          color="blue"
        />
        <MetricCard
          label="Recent Handoffs"
          value={status.recent_handoffs}
          trend="stable"
          color="purple"
        />
        <MetricCard
          label="Total Executions (1h)"
          value={status.executions.length}
          trend="stable"
          color="green"
        />
        <MetricCard
          label="Alerts (24h)"
          value={alerts.length}
          trend={alerts.some(a => a.severity === 'ERROR') ? 'down' : 'stable'}
          color={alerts.some(a => a.severity === 'ERROR') ? 'red' : 'gray'}
        />
      </div>

      {/* Active Agents Timeline */}
      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Active Agent Activity</h2>
        {status.executions.filter((e: any) => e.status === 'running' || e.status === 'pending').length === 0 ? (
          <div className="py-8 text-center text-gray-500">No active agents</div>
        ) : (
          <div className="space-y-3">
            {status.executions
              .filter((e: any) => e.status === 'running' || e.status === 'pending')
              .map((exec: any) => (
                <ActiveAgentRow key={exec.id} execution={exec} />
              ))}
          </div>
        )}
      </section>

      {/* Alerts */}
      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">state-sentinel Alerts</h2>
        {alerts.length === 0 ? (
          <div className="py-8 text-center text-gray-500">No alerts</div>
        ) : (
          <div className="space-y-2">
            {alerts.slice(0, 10).map((alert) => (
              <AlertCard key={alert.id} alert={alert} />
            ))}
          </div>
        )}
      </section>

      {/* Performance Metrics */}
      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Performance Metrics</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PerformanceChart
            title="Agent Execution Time"
            data={status.executions.map((e: any) => ({
              agent: e.agent.split('-')[0],
              duration: e.duration_ms,
            }))}
          />
          <PerformanceChart
            title="Success Rate (Last Hour)"
            data={[
              { label: 'Completed', value: status.executions.filter((e: any) => e.status === 'completed').length },
              { label: 'Failed', value: status.executions.filter((e: any) => e.status === 'failed').length },
            ]}
          />
        </div>
      </section>
    </div>
  )
}

function SystemHealthBadge({ health }: { health: 'healthy' | 'degraded' | 'critical' }) {
  const config = {
    healthy: { label: 'Healthy', color: 'bg-green-100 text-green-800', dot: 'bg-green-500' },
    degraded: { label: 'Degraded', color: 'bg-yellow-100 text-yellow-800', dot: 'bg-yellow-500' },
    critical: { label: 'Critical', color: 'bg-red-100 text-red-800', dot: 'bg-red-500' },
  }

  const { label, color, dot } = config[health]

  return (
    <div className={`flex items-center gap-2 rounded-lg px-4 py-2 ${color}`}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <span className="font-medium">{label}</span>
    </div>
  )
}

function MetricCard({
  label,
  value,
  trend,
  color,
}: {
  label: string
  value: number
  trend: 'up' | 'down' | 'stable'
  color: string
}) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    gray: 'bg-gray-50 text-gray-700 border-gray-200',
  }

  const trendIcon = {
    up: '↗',
    down: '↘',
    stable: '→',
  }

  return (
    <div className={`rounded-lg border p-4 ${colors[color]}`}>
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium opacity-75">{label}</div>
        <span className="text-xl opacity-50">{trendIcon[trend]}</span>
      </div>
      <div className="mt-1 text-3xl font-bold">{value}</div>
    </div>
  )
}

function ActiveAgentRow({ execution }: { execution: any }) {
  const elapsed = Date.now() - new Date(execution.started_at).getTime()

  return (
    <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center">
          <span className="absolute inline-flex h-8 w-8 animate-ping rounded-full bg-blue-400 opacity-75"></span>
          <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-white text-xs font-medium">
            {execution.agent.charAt(0)}
          </span>
        </div>
        <div>
          <div className="font-mono text-sm font-medium text-gray-900">{execution.agent}</div>
          <div className="text-xs text-gray-600">
            Status: {execution.status} • Elapsed: {Math.round(elapsed / 1000)}s
          </div>
        </div>
      </div>
      <div className="text-xs text-gray-500">ID: {execution.id.slice(0, 8)}...</div>
    </div>
  )
}

function AlertCard({ alert }: { alert: Alert }) {
  const severityColors = {
    INFO: 'border-blue-200 bg-blue-50',
    WARN: 'border-yellow-200 bg-yellow-50',
    ERROR: 'border-red-200 bg-red-50',
    CRITICAL: 'border-red-300 bg-red-100',
  }

  const severityBadge = {
    INFO: 'bg-blue-100 text-blue-800',
    WARN: 'bg-yellow-100 text-yellow-800',
    ERROR: 'bg-red-100 text-red-800',
    CRITICAL: 'bg-red-200 text-red-900',
  }

  return (
    <div className={`rounded-lg border p-4 ${severityColors[alert.severity]}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${severityBadge[alert.severity]}`}>
              {alert.severity}
            </span>
            <span className="text-xs text-gray-600">{alert.category}</span>
            <span className="text-xs text-gray-500">
              {new Date(alert.timestamp).toLocaleTimeString()}
            </span>
          </div>
          <div className="mt-2 text-sm font-medium text-gray-900">{alert.description}</div>
          <div className="mt-1 text-xs text-gray-600">Source: {alert.agent}</div>
        </div>
      </div>
    </div>
  )
}

function PerformanceChart({ title, data }: { title: string; data: any[] }) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-medium text-gray-700">{title}</h3>
      <div className="space-y-2">
        {data.slice(0, 5).map((item, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="w-32 truncate text-xs text-gray-600">
              {item.agent || item.label}
            </div>
            <div className="flex-1">
              <div className="h-6 overflow-hidden rounded bg-gray-200">
                <div
                  className="h-full bg-blue-500"
                  style={{
                    width: `${Math.min(100, ((item.duration || item.value) / Math.max(...data.map(d => d.duration || d.value))) * 100)}%`,
                  }}
                />
              </div>
            </div>
            <div className="w-16 text-right text-xs font-medium text-gray-900">
              {item.duration ? `${item.duration}ms` : item.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function generateSampleAlerts(): Alert[] {
  const now = Date.now()
  return [
    {
      id: '1',
      timestamp: now - 300000, // 5 min ago
      severity: 'CRITICAL',
      category: 'PERSONA',
      description: 'SDR-Shadow-Agent Email 1 exhibits severe persona drift',
      agent: 'Persona-Integrity-Auditor',
    },
    {
      id: '2',
      timestamp: now - 600000, // 10 min ago
      severity: 'WARN',
      category: 'WORKFLOW',
      description: 'Lead processing pipeline exceeded 5s threshold (actual: 7.2s)',
      agent: 'state-sentinel',
    },
    {
      id: '3',
      timestamp: now - 900000, // 15 min ago
      severity: 'INFO',
      category: 'MEMORY',
      description: 'Memory consolidation completed: 3 items merged',
      agent: 'Memory-Arbiter',
    },
  ]
}
