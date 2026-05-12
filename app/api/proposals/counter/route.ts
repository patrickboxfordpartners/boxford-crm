import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { generateWithClaude } from '@/lib/claude'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const COUNTER_SYSTEM_PROMPT = `You are a senior consulting sales advisor at Boxford Partners. A prospect has viewed a proposal but not moved forward. Your job is to generate a counter-proposal strategy.

Return ONLY a JSON object with this structure:
{
  "diagnosis": "Why they likely haven't committed (2-3 sentences based on the signals)",
  "recommended_approach": "lean_in | soften_scope | offer_entry_point | add_guarantee",
  "approach_rationale": "Why this approach fits this specific situation",
  "adjusted_pitch": "A revised 2-3 paragraph pitch to send them - reframe ROI, address likely objection, create urgency without desperation",
  "entry_offer": {
    "name": "Entry point offer name",
    "price": 0,
    "what_it_includes": "Brief description",
    "why_it_works": "Why this lowers the barrier"
  },
  "subject_line": "Email subject line for the follow-up",
  "email_draft": "Full email draft they can send right now (under 150 words, professional, not pushy)"
}

Return ONLY JSON, no markdown fences, no explanation.`

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { proposalId } = await request.json()
    if (!proposalId) return NextResponse.json({ error: 'proposalId required' }, { status: 400 })

    const rows = await sql`SELECT * FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })

    const proposal = rows[0]

    const proposalData = proposal.proposal_data || {}
    const analysisData = proposal.analysis_data || {}

    const selectedTier = proposal.selected_tier_name || null
    const daysSinceViewed = proposal.first_viewed_at
      ? Math.floor((Date.now() - new Date(proposal.first_viewed_at).getTime()) / 86400000)
      : null

    const userPrompt = `CONTEXT:
- Company: ${proposal.company_name}
- Contact: ${proposal.contact_name}
- Brief/Problem: ${proposal.brief || 'Not provided'}
- Tier they looked at: ${selectedTier || 'Unknown - did not select'}
- Days since viewed: ${daysSinceViewed !== null ? daysSinceViewed : 'Unknown'}
- Website score: ${analysisData?.scores?.overall || 'N/A'}/100
- Critical issues found: ${(analysisData?.issues || []).filter((i: { severity: string }) => i.severity === 'critical').length}

ORIGINAL TIERS:
${JSON.stringify((proposalData?.pricing || []).map((t: { name: string; price: string; deliverables: string[] }) => ({ name: t.name, price: t.price, deliverables: t.deliverables })), null, 2)}

Generate the counter-proposal strategy now.`

    const counter = await generateWithClaude(COUNTER_SYSTEM_PROMPT, userPrompt, {
      project: 'boxford-crm',
      feature: 'counter-proposal',
      maxTokens: 1500,
      temperature: 0.5,
    })

    if (proposal.contact_id) {
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        VALUES (${proposal.contact_id}, 'note', 'AI counter-proposal generated for ' || ${proposal.company_name}, CURRENT_DATE)`
    }

    return NextResponse.json({ counter, proposal_id: proposalId })
  } catch (error) {
    console.error('POST /api/proposals/counter error:', error)
    return NextResponse.json({ error: 'Counter-proposal generation failed' }, { status: 500 })
  }
}
