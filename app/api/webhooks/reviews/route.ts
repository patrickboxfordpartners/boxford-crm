import { NextRequest, NextResponse } from 'next/server'
import { triggerAgent, createHandoff } from '@/lib/agents'
import { sql } from '@/lib/db'

/**
 * Review Webhook Handler
 *
 * Receives review notifications from Google, Zillow, Realtor.com, etc.
 * Triggers agent workflow: Trigger-Cartographer → reputation-signal-engine → Opportunity-Engine
 */

export async function POST(request: NextRequest) {
  // Validate webhook secret — prevents arbitrary review injection
  const secret = request.headers.get('x-webhook-secret')
    || request.headers.get('authorization')?.replace('Bearer ', '')
  if (!process.env.REVIEWS_WEBHOOK_SECRET || secret !== process.env.REVIEWS_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { platform, rating, review_text, reviewer_name, review_url, posted_at } = body

    if (!platform || !rating || !review_text) {
      return NextResponse.json(
        { error: 'Missing required fields: platform, rating, review_text' },
        { status: 400 }
      )
    }

    console.log(`[Review Webhook] ${rating}-star review from ${platform}`)

    // Step 1: Store review in database
    const reviewResult = await sql`
      INSERT INTO reviews (
        platform, rating, review_text, reviewer_name, review_url, posted_at, status
      )
      VALUES (
        ${platform}, ${rating}, ${review_text}, ${reviewer_name || 'Anonymous'},
        ${review_url || null}, ${posted_at || new Date().toISOString()}, 'pending_review'
      )
      RETURNING id
    `
    const reviewId = reviewResult[0].id

    // Step 2: Trigger agent workflow
    const pipelineResult = await processReviewPipeline({
      review_id: reviewId,
      platform,
      rating,
      review_text,
      reviewer_name,
      posted_at,
    })

    return NextResponse.json({
      success: true,
      review_id: reviewId,
      pipeline: pipelineResult,
    })
  } catch (error) {
    console.error('[Review Webhook] Error:', error)
    return NextResponse.json(
      {
        error: 'Webhook processing failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}

interface ReviewPipelineInput {
  review_id: string
  platform: string
  rating: number
  review_text: string
  reviewer_name?: string
  posted_at?: string
}

async function processReviewPipeline(input: ReviewPipelineInput) {
  const execution_ids: string[] = []
  const handoff_ids: string[] = []

  // Step 1: Trigger-Cartographer
  console.log('[Review Pipeline] Step 1: Trigger-Cartographer')
  const triggerResult = await triggerAgent({
    agent: 'Trigger-Cartographer',
    input: {
      event_type: 'review_posted',
      platform: input.platform,
      rating: input.rating,
      review_text: input.review_text,
    },
  })
  execution_ids.push(triggerResult.execution_id)

  // Handoff to reputation-signal-engine
  const handoff1 = await createHandoff({
    from_agent: 'Trigger-Cartographer',
    to_agent: 'reputation-signal-engine',
    reason: `${input.rating}-star ${input.platform} review requires signal classification`,
    context: {
      summary: `Review from ${input.platform}: ${input.rating}/5 stars`,
      related_entities: ['review', input.platform, input.review_id],
      supporting_evidence: [
        `Rating: ${input.rating}/5`,
        `Platform: ${input.platform}`,
        `Posted: ${input.posted_at || 'today'}`,
      ],
    },
    recommended_next_step: 'Classify sentiment, extract themes, assess opportunity level',
  })
  handoff_ids.push(handoff1.handoff_id)

  // Step 2: reputation-signal-engine
  console.log('[Review Pipeline] Step 2: reputation-signal-engine')
  const signalResult = await triggerAgent({
    agent: 'reputation-signal-engine',
    input: {
      event: input,
      review_text: input.review_text,
      rating: input.rating,
    },
  })
  execution_ids.push(signalResult.execution_id)

  // Determine sentiment and opportunity
  const sentiment = calculateSentiment(input.rating, input.review_text)
  const themes = extractThemes(input.review_text)

  // Handoff to Opportunity-Engine (if positive review)
  if (input.rating >= 4) {
    const handoff2 = await createHandoff({
      from_agent: 'reputation-signal-engine',
      to_agent: 'Opportunity-Engine',
      reason: 'Positive review presents testimonial/referral opportunity',
      context: {
        summary: `${input.rating}-star review with ${sentiment.toFixed(2)} sentiment`,
        related_entities: ['review', input.review_id],
        supporting_evidence: [
          `Sentiment score: ${sentiment.toFixed(2)}`,
          `Themes: ${themes.join(', ')}`,
          `Opportunity type: proof_asset`,
        ],
      },
      recommended_next_step: 'Evaluate testimonial request and referral seed timing',
    })
    handoff_ids.push(handoff2.handoff_id)

    // Step 3: Opportunity-Engine
    console.log('[Review Pipeline] Step 3: Opportunity-Engine')
    const opportunityResult = await triggerAgent({
      agent: 'Opportunity-Engine',
      input: {
        signal: { sentiment, themes, opportunity: 'proof_asset' },
        review: input,
      },
    })
    execution_ids.push(opportunityResult.execution_id)

    // Handoff to SDR-Shadow-Agent for draft generation
    const handoff3 = await createHandoff({
      from_agent: 'Opportunity-Engine',
      to_agent: 'SDR-Shadow-Agent',
      reason: 'Generate testimonial request and thank-you response',
      context: {
        summary: 'High-value positive review requires follow-up',
        related_entities: ['review', input.review_id],
        supporting_evidence: [
          `Rating: ${input.rating}/5`,
          `Themes support brand positioning`,
          'Window: 48 hours optimal',
        ],
      },
      recommended_next_step: 'Draft public reply + private testimonial request',
    })
    handoff_ids.push(handoff3.handoff_id)

    // Step 4: SDR-Shadow-Agent
    console.log('[Review Pipeline] Step 4: SDR-Shadow-Agent')
    const sdrResult = await triggerAgent({
      agent: 'SDR-Shadow-Agent',
      input: {
        review: input,
        themes,
        action: 'review_response_and_testimonial_request',
      },
    })
    execution_ids.push(sdrResult.execution_id)
  }

  // Update review status
  await sql`
    UPDATE reviews
    SET status = 'processed', processed_at = NOW()
    WHERE id = ${input.review_id}
  `

  return {
    execution_ids,
    handoff_ids,
    sentiment,
    themes,
    recommended_action: input.rating >= 4 ? 'testimonial_request' : 'monitor',
  }
}

function calculateSentiment(rating: number, text: string): number {
  // Simple sentiment calculation
  // In production would use more sophisticated NLP
  let score = (rating - 1) / 4 // Normalize to 0-1

  // Adjust based on keywords
  const positive = ['excellent', 'amazing', 'wonderful', 'great', 'best', 'responsive', 'professional']
  const negative = ['disappointed', 'poor', 'terrible', 'unresponsive', 'unprofessional']

  const lowerText = text.toLowerCase()
  positive.forEach(word => {
    if (lowerText.includes(word)) score += 0.05
  })
  negative.forEach(word => {
    if (lowerText.includes(word)) score -= 0.1
  })

  return Math.max(0, Math.min(1, score)) // Clamp to 0-1
}

function extractThemes(text: string): string[] {
  const themes: string[] = []
  const lowerText = text.toLowerCase()

  const themeKeywords = {
    responsiveness: ['responsive', 'quick', 'prompt', 'timely', 'fast'],
    expertise: ['expert', 'knowledge', 'experienced', 'professional', 'skilled'],
    communication: ['communicate', 'explained', 'kept me informed', 'clear'],
    speed_to_close: ['quick close', 'fast closing', 'weeks', 'closed quickly'],
    market_knowledge: ['market', 'pricing', 'competitive', 'value'],
    personal_service: ['personal', 'care', 'attention', 'genuine', 'patient'],
  }

  for (const [theme, keywords] of Object.entries(themeKeywords)) {
    if (keywords.some(keyword => lowerText.includes(keyword))) {
      themes.push(theme)
    }
  }

  return themes
}
