import { NextRequest, NextResponse } from 'next/server'
import { executions, generateId, isValidAgent } from '../shared'

const XAI_API_KEY = process.env.XAI_API_KEY

async function dispatchToGrok(agent: string, input: Record<string, unknown>): Promise<string> {
  if (!XAI_API_KEY) throw new Error('XAI_API_KEY not configured')

  const systemPrompts: Record<string, string> = {
    'Boxford-Consulting-Engine': `You are a senior consulting advisor at Boxford Partners. Analyze the provided contact and context, then produce:
1. A one-paragraph strategic assessment of the opportunity
2. A recommended next action (be specific: call, email, proposal, wait)
3. A short draft outreach message (email or note) the user can send immediately
Format as JSON: { assessment, next_action, draft_message }`,

    'Opportunity-Engine': `You are a revenue signal analyzer. Given a contact and their recent activity, determine:
1. Intent signals (high/medium/low) with reasoning
2. Best channel to reach them (email/call/LinkedIn)
3. Ideal timing and message angle
Format as JSON: { intent_level, reasoning, channel, timing, message_angle }`,

    'SDR-Shadow-Agent': `You are an outbound SDR coach. Review the provided prospect data and produce:
1. Lead quality score (1-10) with justification
2. Personalized first-touch email subject line and body (under 100 words)
3. Two follow-up angles if no response
Format as JSON: { score, justification, email_subject, email_body, followup_angles }`,
  }

  const systemPrompt = systemPrompts[agent] || `You are ${agent}, an AI assistant for Boxford Partners CRM. Analyze the provided input and return a helpful, structured JSON response with your analysis and recommended actions.`

  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
    body: JSON.stringify({
      model: 'grok-3-latest',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: JSON.stringify(input) },
      ],
      max_tokens: 800,
      temperature: 0.4,
      response_format: { type: 'json_object' },
    }),
  })

  if (!response.ok) throw new Error(`Grok API error: ${response.status}`)
  const data = await response.json()
  return data.choices[0]?.message?.content || '{}'
}

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { agent, input, workflow_id } = body

    if (!agent || !input) {
      return NextResponse.json({ error: 'Missing required fields: agent, input' }, { status: 400 })
    }

    if (!isValidAgent(agent)) {
      return NextResponse.json({ error: `Unknown agent: ${agent}` }, { status: 400 })
    }

    const executionId = workflow_id || generateId()

    executions.set(executionId, {
      id: executionId,
      agent,
      status: 'running',
      startedAt: Date.now(),
      input,
    })

    // Dispatch to Grok asynchronously — update execution on completion
    dispatchToGrok(agent, input as Record<string, unknown>)
      .then(output => {
        const execution = executions.get(executionId)
        if (execution) {
          execution.status = 'completed'
          execution.completedAt = Date.now()
          try { execution.output = JSON.parse(output) } catch { execution.output = { raw: output } }
        }
      })
      .catch(err => {
        const execution = executions.get(executionId)
        if (execution) {
          execution.status = 'failed'
          execution.completedAt = Date.now()
          execution.error = err.message
        }
      })

    return NextResponse.json({
      success: true,
      execution_id: executionId,
      status: 'running',
      message: `Agent ${agent} dispatched to Grok`,
    })
  } catch (error) {
    console.error('Agent trigger error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}
