import { NextRequest, NextResponse } from 'next/server'
import { executions, generateId, isValidAgent } from '../shared'

export async function POST(request: NextRequest) {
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

    if (!isValidAgent(agent)) {
      return NextResponse.json(
        { error: `Unknown agent: ${agent}` },
        { status: 400 }
      )
    }

    const executionId = workflow_id || generateId()

    executions.set(executionId, {
      id: executionId,
      agent,
      status: 'pending',
      startedAt: Date.now(),
      input,
    })

    // TODO: Dispatch to real agent runtime (Claude API, Inngest, etc.)
    // For now, execution is recorded but not processed.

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
