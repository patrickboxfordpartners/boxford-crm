'use client'

import { useState, useEffect } from 'react'
import { getAgentStatus } from '@/lib/agents'

interface ActivityEvent {
  id: string
  timestamp: string
  type: 'execution' | 'handoff' | 'completion' | 'error'
  agent: string
  status: string
  message: string
  details?: any
}

export function AgentActivityFeed() {
  const [events, setEvents] = useState<ActivityEvent[]>([])
  const [filter, setFilter] = useState<'all' | 'executions' | 'handoffs' | 'errors'>('all')
  const [isPaused, setIsPaused] = useState(false)

  useEffect(() => {
    if (isPaused) return

    fetchActivity()
    const interval = setInterval(fetchActivity, 2000) // Refresh every 2s for "real-time" feel
    return () => clearInterval(interval)
  }, [isPaused])

  async function fetchActivity() {
    try {
      const status = await getAgentStatus()

      const newEvents: ActivityEvent[] = []

      // Add execution events
      status.executions.forEach(exec => {
        if (exec.status === 'completed') {
          newEvents.push({
            id: `${exec.id}-completed`,
            timestamp: exec.completed_at || exec.started_at,
            type: 'completion',
            agent: exec.agent,
            status: 'completed',
            message: `${exec.agent} completed successfully`,
            details: { duration: exec.duration_ms },
          })
        } else if (exec.status === 'failed') {
          newEvents.push({
            id: `${exec.id}-error`,
            timestamp: exec.completed_at || exec.started_at,
            type: 'error',
            agent: exec.agent,
            status: 'failed',
            message: `${exec.agent} execution failed`,
          })
        } else if (exec.status === 'running') {
          newEvents.push({
            id: `${exec.id}-running`,
            timestamp: exec.started_at,
            type: 'execution',
            agent: exec.agent,
            status: 'running',
            message: `${exec.agent} is processing...`,
          })
        }
      })

      // Add handoff events
      status.handoffs.forEach(handoff => {
        newEvents.push({
          id: handoff.id,
          timestamp: handoff.timestamp,
          type: 'handoff',
          agent: handoff.from,
          status: handoff.status,
          message: `${handoff.from} → ${handoff.to}`,
          details: { to: handoff.to, reason: handoff.reason },
        })
      })

      // Sort by timestamp (newest first)
      newEvents.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

      setEvents(prev => {
        // Merge new events with existing, removing duplicates
        const merged = [...newEvents]
        prev.forEach(event => {
          if (!merged.find(e => e.id === event.id)) {
            merged.push(event)
          }
        })
        return merged.slice(0, 100) // Keep last 100 events
      })
    } catch (error) {
      console.error('Failed to fetch activity:', error)
    }
  }

  const filteredEvents = events.filter(event => {
    if (filter === 'all') return true
    if (filter === 'executions') return event.type === 'execution' || event.type === 'completion'
    if (filter === 'handoffs') return event.type === 'handoff'
    if (filter === 'errors') return event.type === 'error'
    return true
  })

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Real-Time Activity Feed</h1>
          <p className="text-sm text-gray-500">
            Live stream of agent executions, handoffs, and events
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsPaused(!isPaused)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              isPaused
                ? 'bg-green-100 text-green-700 hover:bg-green-200'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>
          <div className="flex items-center gap-2">
            <div className={`h-2 w-2 rounded-full ${isPaused ? 'bg-gray-400' : 'bg-green-500 animate-pulse'}`} />
            <span className="text-sm text-gray-600">{isPaused ? 'Paused' : 'Live'}</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        {(['all', 'executions', 'handoffs', 'errors'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ${
              filter === f
                ? 'bg-blue-100 text-blue-700'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Activity Stream */}
      <div className="space-y-2">
        {filteredEvents.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
            No activity yet
          </div>
        ) : (
          filteredEvents.map((event) => (
            <ActivityCard key={event.id} event={event} />
          ))
        )}
      </div>
    </div>
  )
}

function ActivityCard({ event }: { event: ActivityEvent }) {
  const typeConfig = {
    execution: {
      icon: '▶',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200',
      iconColor: 'text-blue-600',
    },
    handoff: {
      icon: '→',
      bgColor: 'bg-purple-50',
      borderColor: 'border-purple-200',
      iconColor: 'text-purple-600',
    },
    completion: {
      icon: '✓',
      bgColor: 'bg-green-50',
      borderColor: 'border-green-200',
      iconColor: 'text-green-600',
    },
    error: {
      icon: '✗',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200',
      iconColor: 'text-red-600',
    },
  }

  const config = typeConfig[event.type]
  const timeAgo = getTimeAgo(event.timestamp)

  return (
    <div className={`rounded-lg border p-4 ${config.bgColor} ${config.borderColor} transition-all hover:shadow-md`}>
      <div className="flex items-start gap-3">
        <div className={`flex h-8 w-8 items-center justify-center rounded-full bg-white text-lg font-bold ${config.iconColor}`}>
          {config.icon}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-medium text-gray-900">{event.agent}</span>
            <span className="text-xs text-gray-500">•</span>
            <span className="text-xs text-gray-500">{timeAgo}</span>
            {event.status === 'running' && (
              <span className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-blue-500" />
            )}
          </div>
          <div className="mt-1 text-sm text-gray-700">{event.message}</div>
          {event.details && (
            <div className="mt-2 rounded bg-white p-2 text-xs text-gray-600">
              {event.type === 'handoff' && (
                <div>
                  <span className="font-medium">Reason:</span> {event.details.reason}
                </div>
              )}
              {event.type === 'completion' && (
                <div>
                  <span className="font-medium">Duration:</span> {event.details.duration}ms
                </div>
              )}
            </div>
          )}
        </div>
        <div className="text-xs text-gray-400">
          {new Date(event.timestamp).toLocaleTimeString()}
        </div>
      </div>
    </div>
  )
}

function getTimeAgo(timestamp: string): string {
  const now = Date.now()
  const then = new Date(timestamp).getTime()
  const seconds = Math.floor((now - then) / 1000)

  if (seconds < 10) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}
