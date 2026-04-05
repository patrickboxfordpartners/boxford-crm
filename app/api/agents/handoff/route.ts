import { NextRequest, NextResponse } from 'next/server'
import { handoffs, generateId, isValidAgent } from '../shared'

export async function POST(request: NextRequest) {
  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { from_agent, to_agent, reason, context, recommended_next_step } = body

    if (!from_agent || !to_agent || !reason) {
      return NextResponse.json(
        { error: 'Missing required fields: from_agent, to_agent, reason' },
        { status: 400 }
      )
    }

    if (!isValidAgent(from_agent) || !isValidAgent(to_agent)) {
      return NextResponse.json(
        { error: `Unknown agent in handoff: ${!isValidAgent(from_agent) ? from_agent : to_agent}` },
        { status: 400 }
      )
    }

    const handoffId = generateId()

    handoffs.set(handoffId, {
      id: handoffId,
      from_agent,
      to_agent,
      timestamp: Date.now(),
      reason,
      context: context || {},
      status: 'pending',
    })

    return NextResponse.json({
      success: true,
      handoff_id: handoffId,
      status: 'pending',
      message: `Handoff created: ${from_agent} → ${to_agent}`,
      recommended_next_step: recommended_next_step || `Execute ${to_agent}`,
    })
  } catch (error) {
    console.error('Handoff creation error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}
