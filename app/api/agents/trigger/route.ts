import { NextRequest, NextResponse } from 'next/server'
import { executions, handoffs, generateId, simulateAgentExecution } from '../shared'

export async function POST(request: NextRequest) {
  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { agent, input, workflow_id } = body

    if (!agent || !input) {
      return NextResponse.json(
        { error: 'Missing required fields: agent, input' },
        { status: 400 }
      )
    }

    const executionId = workflow_id || generateId()

    const execution = {
      id: executionId,
      agent,
      status: 'pending' as const,
      startedAt: Date.now(),
      input,
    }

    executions.set(executionId, execution)

    // Simulate async agent execution
    setImmediate(async () => {
      execution.status = 'running'
      executions.set(executionId, execution)

      try {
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
      message: `Agent ${agent} workflow triggered`,
    })
  } catch (error) {
    console.error('Agent trigger error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}
