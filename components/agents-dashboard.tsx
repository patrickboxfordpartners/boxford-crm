'use client'

import { useState, useEffect } from 'react'
import { getAgentStatus, type AgentStatusResponse } from '@/lib/agents'

export function AgentsDashboard() {
  const [status, setStatus] = useState<AgentStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchStatus()
    const interval = setInterval(fetchStatus, 5000) // Refresh every 5s
    return () => clearInterval(interval)
  }, [])

  async function fetchStatus() {
    try {
      const data = await getAgentStatus()
      setStatus(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch status')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading agent status...
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="rounded-lg bg-red-50 p-4 text-red-800">
          <strong>Error:</strong> {error}
        </div>
      </div>
    )
  }

  if (!status) return null

  return (
    <div className="space-y-6 p-6">
      {/* Header Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Active Executions"
          value={status.active_executions}
          trend={status.active_executions > 0 ? 'running' : 'idle'}
        />
        <StatCard
          label="Recent Handoffs (1h)"
          value={status.recent_handoffs}
          trend="neutral"
        />
        <StatCard
          label="Total Executions (1h)"
          value={status.executions.length}
          trend="neutral"
        />
      </div>

      {/* Active Executions */}
      {status.executions.filter(e => e.status === 'running' || e.status === 'pending').length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">
            Active Executions
          </h2>
          <div className="space-y-2">
            {status.executions
              .filter(e => e.status === 'running' || e.status === 'pending')
              .map(exec => (
                <ExecutionCard key={exec.id} execution={exec} active />
              ))}
          </div>
        </section>
      )}

      {/* Recent Executions */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-900">
          Recent Executions
        </h2>
        {status.executions.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
            No recent agent executions
          </div>
        ) : (
          <div className="space-y-2">
            {status.executions.slice(0, 10).map(exec => (
              <ExecutionCard key={exec.id} execution={exec} />
            ))}
          </div>
        )}
      </section>

      {/* Recent Handoffs */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-900">
          Recent Handoffs
        </h2>
        {status.handoffs.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
            No recent agent handoffs
          </div>
        ) : (
          <div className="space-y-2">
            {status.handoffs.slice(0, 10).map(handoff => (
              <HandoffCard key={handoff.id} handoff={handoff} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function StatCard({ label, value, trend }: { label: string; value: number; trend: 'running' | 'idle' | 'neutral' }) {
  const colors = {
    running: 'bg-green-50 text-green-700 border-green-200',
    idle: 'bg-gray-50 text-gray-700 border-gray-200',
    neutral: 'bg-blue-50 text-blue-700 border-blue-200',
  }

  return (
    <div className={`rounded-lg border p-4 ${colors[trend]}`}>
      <div className="text-sm font-medium opacity-75">{label}</div>
      <div className="mt-1 text-3xl font-bold">{value}</div>
    </div>
  )
}

function ExecutionCard({ execution, active }: { execution: any; active?: boolean }) {
  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-800',
    running: 'bg-blue-100 text-blue-800',
    completed: 'bg-green-100 text-green-800',
    failed: 'bg-red-100 text-red-800',
  }

  return (
    <div className={`rounded-lg border p-4 ${active ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-white'}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-medium text-gray-900">
              {execution.agent}
            </span>
            <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusColors[execution.status as keyof typeof statusColors]}`}>
              {execution.status}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-4 text-xs text-gray-500">
            <span>ID: {execution.id.slice(0, 12)}...</span>
            <span>Duration: {execution.duration_ms}ms</span>
            {execution.started_at && (
              <span>Started: {new Date(execution.started_at).toLocaleTimeString()}</span>
            )}
          </div>
        </div>
        {active && (
          <div className="flex h-2 w-2 items-center justify-center">
            <span className="absolute inline-flex h-2 w-2 animate-ping rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500"></span>
          </div>
        )}
      </div>
    </div>
  )
}

function HandoffCard({ handoff }: { handoff: any }) {
  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-800',
    accepted: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm text-gray-600">{handoff.from}</span>
            <span className="text-gray-400">→</span>
            <span className="font-mono text-sm font-medium text-gray-900">{handoff.to}</span>
            <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusColors[handoff.status as keyof typeof statusColors]}`}>
              {handoff.status}
            </span>
          </div>
          <div className="mt-1 text-sm text-gray-600">{handoff.reason}</div>
          <div className="mt-1 text-xs text-gray-500">
            {new Date(handoff.timestamp).toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  )
}
