import { NextRequest, NextResponse } from 'next/server'

/**
 * Agent Orchestration API
 *
 * POST /api/agents/trigger
 * Triggers agent workflows programmatically
 *
 * POST /api/agents/handoff
 * Creates agent-to-agent handoff with structured logging
 *
 * GET /api/agents/status
 * Returns status of active agent workflows
 */

// In-memory agent execution tracking
interface AgentExecution {
  id: string
  agent: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  startedAt: number
  completedAt?: number
  input: any
  output?: any
  error?: string
}

interface AgentHandoff {
  id: string
  from_agent: string
  to_agent: string
  timestamp: number
  reason: string
  context: any
  status: 'pending' | 'accepted' | 'rejected'
}

const executions = new Map<string, AgentExecution>()
const handoffs = new Map<string, AgentHandoff>()

// Cleanup old executions (>1 hour)
setInterval(() => {
  const oneHourAgo = Date.now() - (60 * 60 * 1000)
  for (const [id, execution] of executions.entries()) {
    if (execution.completedAt && execution.completedAt < oneHourAgo) {
      executions.delete(id)
    }
  }
  for (const [id, handoff] of handoffs.entries()) {
    if (handoff.timestamp < oneHourAgo) {
      handoffs.delete(id)
    }
  }
}, 10 * 60 * 1000) // Every 10 minutes

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

export async function POST(request: NextRequest) {
  const { pathname } = new URL(request.url)

  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()

    // Route to appropriate handler
    if (pathname.includes('/trigger')) {
      return handleTrigger(body)
    } else if (pathname.includes('/handoff')) {
      return handleHandoff(body)
    } else {
      return NextResponse.json({ error: 'Invalid endpoint' }, { status: 404 })
    }
  } catch (error) {
    console.error('Agent API error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  const { pathname } = new URL(request.url)

  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (pathname.includes('/status')) {
    return handleStatus()
  } else {
    return NextResponse.json({ error: 'Invalid endpoint' }, { status: 404 })
  }
}

async function handleTrigger(body: any) {
  const { agent, input, workflow_id } = body

  if (!agent || !input) {
    return NextResponse.json(
      { error: 'Missing required fields: agent, input' },
      { status: 400 }
    )
  }

  const executionId = workflow_id || generateId()

  const execution: AgentExecution = {
    id: executionId,
    agent,
    status: 'pending',
    startedAt: Date.now(),
    input,
  }

  executions.set(executionId, execution)

  // Simulate async agent execution
  // In real implementation, this would dispatch to actual agent runtime
  setImmediate(async () => {
    execution.status = 'running'
    executions.set(executionId, execution)

    try {
      // TODO: Replace with actual agent invocation
      const result = await simulateAgentExecution(agent, input)

      execution.status = 'completed'
      execution.completedAt = Date.now()
      execution.output = result
      executions.set(executionId, execution)
    } catch (error) {
      execution.status = 'failed'
      execution.completedAt = Date.now()
      execution.error = error instanceof Error ? error.message : 'Unknown error'
      executions.set(executionId, execution)
    }
  })

  return NextResponse.json({
    success: true,
    execution_id: executionId,
    status: 'pending',
    message: `Agent ${agent} workflow triggered`
  })
}

async function handleHandoff(body: any) {
  const { from_agent, to_agent, reason, context, recommended_next_step } = body

  if (!from_agent || !to_agent || !reason) {
    return NextResponse.json(
      { error: 'Missing required fields: from_agent, to_agent, reason' },
      { status: 400 }
    )
  }

  const handoffId = generateId()

  const handoff: AgentHandoff = {
    id: handoffId,
    from_agent,
    to_agent,
    timestamp: Date.now(),
    reason,
    context: context || {},
    status: 'pending',
  }

  handoffs.set(handoffId, handoff)

  // Log handoff for audit trail
  console.log(`[AGENT HANDOFF] ${from_agent} → ${to_agent}: ${reason}`)

  // TODO: Auto-trigger target agent if configured
  // For now, handoffs are logged and can be processed manually

  return NextResponse.json({
    success: true,
    handoff_id: handoffId,
    status: 'pending',
    message: `Handoff from ${from_agent} to ${to_agent} created`,
    recommended_next_step: recommended_next_step || null
  })
}

async function handleStatus() {
  const activeExecutions = Array.from(executions.values())
    .filter(e => e.status === 'pending' || e.status === 'running')

  const recentHandoffs = Array.from(handoffs.values())
    .filter(h => h.timestamp > Date.now() - (60 * 60 * 1000)) // Last hour
    .sort((a, b) => b.timestamp - a.timestamp)

  const recentExecutions = Array.from(executions.values())
    .filter(e => e.startedAt > Date.now() - (60 * 60 * 1000))
    .sort((a, b) => b.startedAt - a.startedAt)

  return NextResponse.json({
    active_executions: activeExecutions.length,
    recent_handoffs: recentHandoffs.length,
    executions: recentExecutions.map(e => ({
      id: e.id,
      agent: e.agent,
      status: e.status,
      started_at: new Date(e.startedAt).toISOString(),
      completed_at: e.completedAt ? new Date(e.completedAt).toISOString() : null,
      duration_ms: e.completedAt ? e.completedAt - e.startedAt : Date.now() - e.startedAt,
    })),
    handoffs: recentHandoffs.map(h => ({
      id: h.id,
      from: h.from_agent,
      to: h.to_agent,
      timestamp: new Date(h.timestamp).toISOString(),
      reason: h.reason,
      status: h.status,
    })),
  })
}

async function simulateAgentExecution(agent: string, input: any): Promise<any> {
  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 400))

  // Return mock output based on agent type
  switch (agent) {
    case 'Trigger-Cartographer':
      return {
        trigger_type: 'REVIEW_POSTED',
        downstream_agents: ['reputation-signal-engine', 'Opportunity-Engine'],
        confidence: 0.95,
      }

    case 'reputation-signal-engine':
      return {
        sentiment: 0.85,
        intent: 'testimonial_share',
        opportunity: 'proof_asset',
        urgency: 'medium',
      }

    case 'Opportunity-Engine':
      return {
        classification: 'high_value',
        action: 'sdr_activation',
        urgency: 'within_48hr',
        expected_value: 7500,
      }

    case 'Decision-Governor':
      return {
        decision: 'HITL_REQUIRED',
        reason: 'Public-facing communication requires approval',
      }

    default:
      return {
        processed: true,
        agent,
        timestamp: new Date().toISOString(),
      }
  }
}
