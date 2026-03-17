'use client'

import { useState, useEffect } from 'react'

interface DecisionLog {
  id: string
  timestamp: number
  agent: string
  action_type: string
  decision: 'AUTO_EXECUTE' | 'HITL_REQUIRED' | 'FORBIDDEN'
  reason: string
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  reversibility: 'HIGH' | 'MEDIUM' | 'LOW'
  affected_components: string[]
}

interface AuditLog {
  id: string
  timestamp: number
  from_agent: string
  to_agent?: string
  action: string
  status: 'APPROVED' | 'BLOCKED' | 'ESCALATED'
  details: any
}

export function DecisionLogsViewer() {
  const [decisionLogs, setDecisionLogs] = useState<DecisionLog[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [activeTab, setActiveTab] = useState<'decisions' | 'audit'>('decisions')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchLogs()
    const interval = setInterval(fetchLogs, 10000) // Refresh every 10s
    return () => clearInterval(interval)
  }, [])

  async function fetchLogs() {
    try {
      const response = await fetch('/api/agents/logs', {
        headers: {
          'x-api-key': process.env.NEXT_PUBLIC_INTEGRATION_API_KEY || '',
        },
      })
      if (response.ok) {
        const data = await response.json()
        setDecisionLogs(data.decision_logs || [])
        setAuditLogs(data.audit_logs || [])
      }
    } catch (error) {
      console.error('Failed to fetch logs:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading logs...</div>
  }

  return (
    <div className="space-y-6 p-6">
      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('decisions')}
            className={`border-b-2 px-1 py-4 text-sm font-medium ${
              activeTab === 'decisions'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            }`}
          >
            Decision Logs
            <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs">
              {decisionLogs.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`border-b-2 px-1 py-4 text-sm font-medium ${
              activeTab === 'audit'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            }`}
          >
            Audit Trail
            <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs">
              {auditLogs.length}
            </span>
          </button>
        </nav>
      </div>

      {/* Content */}
      {activeTab === 'decisions' ? (
        <DecisionLogsTable logs={decisionLogs} />
      ) : (
        <AuditLogsTable logs={auditLogs} />
      )}
    </div>
  )
}

function DecisionLogsTable({ logs }: { logs: DecisionLog[] }) {
  const decisionColors = {
    AUTO_EXECUTE: 'bg-green-100 text-green-800',
    HITL_REQUIRED: 'bg-yellow-100 text-yellow-800',
    FORBIDDEN: 'bg-red-100 text-red-800',
  }

  const riskColors = {
    LOW: 'text-green-600',
    MEDIUM: 'text-yellow-600',
    HIGH: 'text-orange-600',
    CRITICAL: 'text-red-600',
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
        No decision logs available
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Time
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Action
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Decision
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Risk
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Reason
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {logs.map((log) => (
            <tr key={log.id} className="hover:bg-gray-50">
              <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                {new Date(log.timestamp).toLocaleTimeString()}
              </td>
              <td className="px-6 py-4 text-sm">
                <div className="font-medium text-gray-900">{log.action_type}</div>
                <div className="text-gray-500">{log.agent}</div>
              </td>
              <td className="px-6 py-4 text-sm">
                <span className={`rounded px-2 py-1 text-xs font-medium ${decisionColors[log.decision]}`}>
                  {log.decision}
                </span>
              </td>
              <td className="px-6 py-4 text-sm">
                <span className={`font-medium ${riskColors[log.risk_level]}`}>
                  {log.risk_level}
                </span>
                <div className="text-xs text-gray-500">
                  Rev: {log.reversibility}
                </div>
              </td>
              <td className="px-6 py-4 text-sm text-gray-900">
                {log.reason}
                {log.affected_components.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {log.affected_components.map((c) => (
                      <span key={c} className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AuditLogsTable({ logs }: { logs: AuditLog[] }) {
  const statusColors = {
    APPROVED: 'bg-green-100 text-green-800',
    BLOCKED: 'bg-red-100 text-red-800',
    ESCALATED: 'bg-yellow-100 text-yellow-800',
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
        No audit logs available
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Time
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Agent
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Action
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Status
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              Details
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {logs.map((log) => (
            <tr key={log.id} className="hover:bg-gray-50">
              <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                {new Date(log.timestamp).toLocaleTimeString()}
              </td>
              <td className="px-6 py-4 text-sm">
                <div className="font-medium text-gray-900">{log.from_agent}</div>
                {log.to_agent && (
                  <div className="text-xs text-gray-500">→ {log.to_agent}</div>
                )}
              </td>
              <td className="px-6 py-4 text-sm font-medium text-gray-900">
                {log.action}
              </td>
              <td className="px-6 py-4 text-sm">
                <span className={`rounded px-2 py-1 text-xs font-medium ${statusColors[log.status]}`}>
                  {log.status}
                </span>
              </td>
              <td className="px-6 py-4 text-sm text-gray-600">
                {log.details.reason && <div>{log.details.reason}</div>}
                {log.details.severity && (
                  <span className="mt-1 inline-block rounded bg-gray-100 px-2 py-0.5 text-xs">
                    {log.details.severity}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
