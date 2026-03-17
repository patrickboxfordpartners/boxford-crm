import { NextRequest, NextResponse } from 'next/server'
import { executions, handoffs } from '../shared'

export async function GET(request: NextRequest) {
  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = Date.now()
  const oneHourAgo = now - (60 * 60 * 1000)

  // Get executions from last hour
  const recentExecutions = Array.from(executions.values())
    .filter(e => e.startedAt > oneHourAgo)
    .sort((a, b) => b.startedAt - a.startedAt)
    .map(e => ({
      id: e.id,
      agent: e.agent,
      status: e.status,
      started_at: new Date(e.startedAt).toISOString(),
      completed_at: e.completedAt ? new Date(e.completedAt).toISOString() : undefined,
      duration_ms: e.completedAt ? e.completedAt - e.startedAt : now - e.startedAt,
    }))

  // Get handoffs from last hour
  const recentHandoffs = Array.from(handoffs.values())
    .filter(h => h.timestamp > oneHourAgo)
    .sort((a, b) => b.timestamp - a.timestamp)
    .map(h => ({
      id: h.id,
      from: h.from_agent,
      to: h.to_agent,
      timestamp: new Date(h.timestamp).toISOString(),
      reason: h.reason,
      status: h.status,
    }))

  return NextResponse.json({
    active_executions: recentExecutions.filter(e => e.status === 'running' || e.status === 'pending').length,
    recent_handoffs: recentHandoffs.length,
    executions: recentExecutions,
    handoffs: recentHandoffs,
  })
}
